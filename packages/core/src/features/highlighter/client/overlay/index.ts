import type { ComponentInstance, SerializedProps } from '../../../../kernel/framework'
import type { Emitter } from 'nanoevents'
import { createNanoEvents } from 'nanoevents'
import { getHostClientContext } from '../../../../client/host-context'
import { debug, error as logError } from '../../../../client/logger'
import { overlayState } from './state'
import { checkStoryFile, invalidateStoryCache } from './story-status'
import { removeHighlightContainer, clearAllHighlights, createHighlightContainer, drawAllHighlights } from './highlights'

// The package's `client/overlay` entry keeps exposing these.
export { drawAllHighlights } from './highlights'
export {
  hideContextMenu,
  hideHoverMenu,
  showContextMenu,
  showHoverMenu,
} from './context-menu-bridge'
export { invalidateStoryCache, setComponentRegistry } from './story-status'
/**
 * Wraps an overlay operation in a try-catch so that errors in the
 * highlight/menu rendering never bubble up and break the host app.
 */
export function safeOverlayCall<T>(fn: () => T, fallback?: T): T | undefined {
  try {
    return fn()
  } catch (err) {
    logError('Overlay error — disabling to avoid breaking the host app:', err)
    try {
      disableOverlaySafe()
    } catch {
      /* best effort cleanup */
    }
    return fallback
  }
}

function disableOverlaySafe() {
  if (overlayState.highlightContainer) {
    overlayState.highlightContainer.remove()
    overlayState.highlightContainer = null
  }
  overlayState.highlightElements.clear()
  if (overlayState.contextMenuHandle) {
    overlayState.contextMenuHandle.destroy()
    overlayState.contextMenuHandle = null
  }
  document.body.style.cursor = ''
}

// Event emitter for overlay actions
export interface OverlayEvents {
  'log-info': (data: {
    meta: ComponentInstance['meta']
    serializedProps?: SerializedProps
    componentRegistry?: Record<string, string>
    storyName?: string
    playFunction?: string[]
    playImports?: string[]
  }) => void
}

export const overlayEvents: Emitter<OverlayEvents> =
  createNanoEvents<OverlayEvents>()

/** Called with the new visible state whenever it changes (panel label sync). */
export function setHighlightsVisibilityListener(cb: (visible: boolean) => void) {
  overlayState.onHighlightsVisibilityChange = cb
}

export function setHighlightsHidden(hidden: boolean) {
  if (overlayState.highlightsHidden === hidden) return
  overlayState.highlightsHidden = hidden
  overlayState.onHighlightsVisibilityChange?.(!hidden)
}

export function toggleHighlightsHidden() {
  setHighlightsHidden(!overlayState.highlightsHidden)
  if (overlayState.lastDraw) drawAllHighlights(...overlayState.lastDraw)
}

// ─── Public API (called by machine actions) ─────────────────────────

export function createOverlayDOM() {
  createHighlightContainer()
  setHighlightsHidden(false)
}

export function removeOverlayDOM() {
  clearAllHighlights()
  removeHighlightContainer()
  overlayState.lastDraw = null
  overlayState.lastSelectedId = null
}

export function setClickThroughDOM(enabled: boolean) {
  overlayState.clickThroughActive = enabled
  const pointerEvents = enabled ? 'none' : 'auto'
  for (const el of overlayState.highlightElements.values()) {
    el.style.pointerEvents = pointerEvents
  }
  if (enabled) {
    document.body.style.cursor = ''
  }
}

export function updateInstanceRects() {
  for (const instance of overlayState.componentRegistry.values()) {
    if (
      instance.element &&
      instance.element.isConnected &&
      instance.element.nodeType === Node.ELEMENT_NODE
    ) {
      instance.rect = instance.element.getBoundingClientRect()
    }
  }
}

/** Push selected component to panel via RPC shared state */
export function pushSelectedComponentRPC(
  instance: ComponentInstance | null,
) {
  try {
    const ctx = getHostClientContext()
    if (!ctx?.rpc) return

    const data = instance
      ? {
          id: instance.id,
          meta: { ...instance.meta },
          ...(instance.serializedProps !== undefined
            ? { serializedProps: instance.serializedProps }
            : {}),
          isConnected: instance.element?.isConnected ?? false,
        }
      : null

    if (ctx.rpc.call) {
      ctx.rpc
        .call('component-highlighter:select-component', data)
        .catch(() => {})
    }

    if (ctx.rpc.sharedState) {
      ctx.rpc.sharedState
        .get('component-highlighter:selected-component')
        .then((state: any) =>
          state.mutate((s: any) => {
            s.value = data
          }),
        )
        .catch(() => {})
    }
  } catch {
    // RPC not available
  }
}

/**
 * Test/automation hook: select a component by its registry ID.
 */
export function selectComponentById(
  id: string,
  onSelect: (instance: ComponentInstance, x: number, y: number) => void,
): boolean {
  if (!overlayState.componentRegistry) return false
  const instance = overlayState.componentRegistry.get(id)
  if (!instance) return false
  if (instance.element?.isConnected) {
    instance.rect = instance.element.getBoundingClientRect()
  }
  const rect = instance.rect
  if (!rect) return false
  onSelect(instance, rect.left + rect.width / 2, rect.top + rect.height / 2)
  return true
}

function updateOpenStoriesButton(storyPath: string) {
  if (!overlayState.contextMenuHandle) return
  overlayState.contextMenuHandle.enableGoToStory(storyPath)
  overlayState.contextMenuHandle.enableViewStory()
}

export function showStoryCreationFeedback(
  status: 'success' | 'error',
  filePath?: string,
  componentPath?: string,
): void {
  if (overlayState.contextMenuHandle) {
    overlayState.contextMenuHandle.showSaveFeedback(status)
  } else {
    debug('No context menu open for feedback (menu closed during recording)')
  }

  if (status === 'success') {
    debug('Story creation success feedback', filePath)

    if (componentPath) {
      invalidateStoryCache(componentPath)
      checkStoryFile(componentPath).then((storyInfo) => {
        if (storyInfo.hasStory && storyInfo.storyPath) {
          updateOpenStoriesButton(storyInfo.storyPath)
        }
      })
    }

    if (filePath) {
      updateOpenStoriesButton(filePath)
    }
  } else {
    debug('Story creation error feedback')
  }
}
