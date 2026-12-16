import type { ComponentInstance } from '../../../../kernel/framework'
import { UI_MARKER } from '../../../story-generation/client/interaction-recorder'
import { attachHighlightLabel, removeHighlightLabel } from '../highlight-label'
import { overlayState } from './state'
import { storyFileCache, checkStoryFile } from './story-status'
import { setHighlightsHidden, safeOverlayCall } from './index'
import { COLORS, OVERLAY_Z_INDEX } from './colors'

// ─── DOM overlay management ─────────────────────────────────────────

export function createHighlightContainer() {
  if (overlayState.highlightContainer) return

  overlayState.highlightContainer = document.createElement('div')
  overlayState.highlightContainer.id = 'component-highlighter-container'
  overlayState.highlightContainer.setAttribute(UI_MARKER, 'true')
  overlayState.highlightContainer.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: ${OVERLAY_Z_INDEX.container};
  `
  document.body.appendChild(overlayState.highlightContainer)
}

export function removeHighlightContainer() {
  if (overlayState.highlightContainer) {
    overlayState.highlightContainer.remove()
    overlayState.highlightContainer = null
  }
  overlayState.highlightElements.clear()
}

function getDOMDepth(element: HTMLElement): number {
  let depth = 0
  let current: HTMLElement | null = element
  while (current && current !== document.body) {
    depth++
    current = current.parentElement
  }
  return depth
}

function getEffectiveStackOrder(element: HTMLElement): number {
  let highestAncestorZIndex = 0
  let current: HTMLElement | null = element

  while (current && current !== document.body) {
    const computed = window.getComputedStyle(current)
    const parsed = Number.parseInt(computed.zIndex, 10)
    if (!Number.isNaN(parsed)) {
      highestAncestorZIndex = Math.max(highestAncestorZIndex, parsed)
    }
    current = current.parentElement
  }

  const depth = getDOMDepth(element)
  return highestAncestorZIndex * 10000 + depth
}

function createHighlightElement(instance: ComponentInstance): HTMLDivElement {
  const el = document.createElement('div')
  el.dataset['highlightId'] = instance.id
  el.style.cssText = `
    position: fixed;
    box-sizing: border-box;
    pointer-events: ${overlayState.clickThroughActive ? 'none' : 'auto'};
    cursor: pointer;
  `
  return el
}

function updateHighlightElement(
  el: HTMLDivElement,
  instance: ComponentInstance,
  type: 'hovered' | 'sameType' | 'other' | 'selected',
  hasStory = false,
) {
  if (!instance.rect) return

  const rect = instance.rect
  const colorConfig = hasStory ? COLORS.covered : COLORS.uncovered

  const stackOrder =
    instance.element?.isConnected &&
    instance.element?.nodeType === Node.ELEMENT_NODE
      ? getEffectiveStackOrder(instance.element as HTMLElement)
      : 0
  el.style.zIndex = String(stackOrder)

  el.style.left = `${rect.left}px`
  el.style.top = `${rect.top}px`
  el.style.width = `${rect.width}px`
  el.style.height = `${rect.height}px`
  el.style.backgroundColor = type === 'selected' ? colorConfig.selectedBg : colorConfig.bg

  el.style.border = 'none'
  if (type === 'sameType') {
    el.style.outline = `1px dashed ${colorConfig.stroke}`
  } else {
    el.style.outline = `1px solid ${colorConfig.stroke}`
  }
  el.style.outlineOffset = '-1px'

  if (type === 'hovered' || type === 'selected') {
    attachHighlightLabel(
      el,
      rect,
      instance.meta.componentName,
      colorConfig.stroke,
      hasStory,
    )
  } else {
    removeHighlightLabel(el)
  }
}

// Track pending story file fetches
const pendingStoryChecks = new Set<string>()

/**
 * Draw all highlight overlays for the current state.
 * Called by the machine's drawHighlights action.
 *
 * @param hoveredId  Currently hovered component ID
 * @param selectedId Currently selected component ID
 * @param clickThrough Whether click-through is active
 * @param onHighlightClick Callback when a highlight element is clicked
 */
export function drawAllHighlights(
  hoveredId: string | null,
  selectedId: string | null,
  clickThrough: boolean,
  onHighlightClick?: (instance: ComponentInstance, e: MouseEvent) => void,
) {
  overlayState.lastDraw = [hoveredId, selectedId, clickThrough, onHighlightClick]
  safeOverlayCall(() =>
    drawAllHighlightsImpl(hoveredId, selectedId, clickThrough, onHighlightClick),
  )
}

function drawAllHighlightsImpl(
  hoveredId: string | null,
  selectedId: string | null,
  clickThrough: boolean,
  onHighlightClick?: (instance: ComponentInstance, e: MouseEvent) => void,
) {
  if (!overlayState.highlightContainer) return

  if (selectedId && selectedId !== overlayState.lastSelectedId) setHighlightsHidden(false)
  overlayState.lastSelectedId = selectedId

  overlayState.clickThroughActive = clickThrough
  const instances = Array.from(overlayState.componentRegistry.values())

  // Find the component name to highlight
  let highlightComponentName: string | null = null
  if (selectedId) {
    const sel = instances.find((inst) => inst.id === selectedId)
    if (sel) highlightComponentName = sel.meta.componentName
  } else if (hoveredId) {
    const hov = instances.find((inst) => inst.id === hoveredId)
    if (hov) highlightComponentName = hov.meta.componentName
  }

  const usedIds = new Set<string>()

  // Prefetch story info
  for (const instance of instances) {
    const filePath = instance.meta.filePath
    if (!storyFileCache.has(filePath) && !pendingStoryChecks.has(filePath)) {
      pendingStoryChecks.add(filePath)
      checkStoryFile(filePath).then(() => {
        pendingStoryChecks.delete(filePath)
        if (overlayState.highlightContainer) {
          drawAllHighlights(hoveredId, selectedId, clickThrough, onHighlightClick)
        }
      })
    }
  }

  for (const instance of instances) {
    if (!instance.rect) continue

    const storyInfo = storyFileCache.get(instance.meta.filePath)
    const hasStory = storyInfo?.hasStory ?? false

    let shouldShow = false
    let type: 'hovered' | 'sameType' | 'other' | 'selected' = 'other'

    if (selectedId === instance.id) {
      type = 'selected'
      shouldShow = !overlayState.highlightsHidden
    } else if (hoveredId === instance.id) {
      type = 'hovered'
      shouldShow = true
    } else if (
      highlightComponentName &&
      instance.meta.componentName === highlightComponentName &&
      instance.id !== selectedId &&
      instance.id !== hoveredId
    ) {
      type = 'sameType'
      shouldShow = !(overlayState.highlightsHidden && selectedId)
    }

    if (shouldShow) {
      usedIds.add(instance.id)

      let el = overlayState.highlightElements.get(instance.id)
      if (!el) {
        el = createHighlightElement(instance)
        if (onHighlightClick) {
          const inst = instance
          el.addEventListener('click', (e) => {
            e.preventDefault()
            e.stopPropagation()
            onHighlightClick(inst, e)
          })
        }
        overlayState.highlightElements.set(instance.id, el)
        overlayState.highlightContainer!.appendChild(el)
      }

      updateHighlightElement(el, instance, type, hasStory)
    }
  }

  // Remove unused highlight elements
  for (const [id, el] of overlayState.highlightElements.entries()) {
    if (!usedIds.has(id)) {
      el.remove()
      overlayState.highlightElements.delete(id)
    }
  }

  // Update pointer-events
  const pointerEvents = clickThrough ? 'none' : 'auto'
  for (const el of overlayState.highlightElements.values()) {
    el.style.pointerEvents = pointerEvents
  }
}

export function clearAllHighlights() {
  for (const el of overlayState.highlightElements.values()) {
    el.remove()
  }
  overlayState.highlightElements.clear()
}
