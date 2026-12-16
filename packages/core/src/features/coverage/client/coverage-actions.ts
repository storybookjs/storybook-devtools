/**
 * Client-side actions triggered by the panel via RPC broadcast.
 * These run in the app's browser context so they can access the DOM directly.
 */
import type { ComponentInstance } from '../../../kernel/framework'
import { attachHighlightLabel } from '../../highlighter/client/highlight-label'

// Reference set by listeners.ts during initialization
let componentRegistry: Map<string, ComponentInstance> | null = null

export function setRegistryRef(registry: Map<string, ComponentInstance>) {
  componentRegistry = registry
}

// ─── Coverage highlight overlays ─────────────────────────────────────

const COVERAGE_HIGHLIGHT_ATTR = 'data-coverage-highlight'

export function clearCoverageHighlights() {
  const els = document.querySelectorAll(`[${COVERAGE_HIGHLIGHT_ATTR}]`)
  els.forEach((el) => el.remove())
}

/**
 * Create a highlight overlay box for a component instance with a name label.
 */
function createHighlightBox(
  rect: DOMRect,
  componentName: string,
  color: string,
): HTMLDivElement {
  const box = document.createElement('div')
  box.style.cssText = `
    position: fixed;
    left: ${rect.left}px;
    top: ${rect.top}px;
    width: ${rect.width}px;
    height: ${rect.height}px;
    outline: 2px solid ${color};
    outline-offset: -1px;
    background: ${color}22;
    pointer-events: none;
    z-index: 999999;
    transition: opacity 0.2s ease;
    border-radius: 2px;
  `
  box.setAttribute(COVERAGE_HIGHLIGHT_ATTR, 'true')

  // Attach the shared name label
  attachHighlightLabel(box, rect, componentName, color)

  return box
}

export function showCoverageHighlights(
  componentName: string,
  hasStory: boolean,
) {
  clearCoverageHighlights()
  if (!componentRegistry) return

  // Hardcoded hex — inline styles on the host page, CSS vars not available.
  // #86CE64 = --sb-fgcolor-positive (dark), #FF6933 = --sb-fgcolor-negative (dark)
  const color = hasStory ? '#86CE64' : '#FF6933'

  for (const instance of componentRegistry.values()) {
    if (
      instance.meta.componentName === componentName &&
      instance.element?.isConnected &&
      instance.element.nodeType === Node.ELEMENT_NODE
    ) {
      const rect = instance.element.getBoundingClientRect()
      const box = createHighlightBox(rect, componentName, color)
      document.body.appendChild(box)
    }
  }
}

/**
 * Highlight multiple components at once (used by Preview button).
 * Each entry specifies a componentName and hasStory flag.
 */
export function showBatchCoverageHighlights(
  components: Array<{ componentName: string; hasStory: boolean }>,
) {
  clearCoverageHighlights()
  if (!componentRegistry) return

  const nameToStory = new Map(
    components.map((c) => [c.componentName, c.hasStory]),
  )

  for (const instance of componentRegistry.values()) {
    const hasStory = nameToStory.get(instance.meta.componentName)
    if (
      hasStory !== undefined &&
      instance.element?.isConnected &&
      instance.element.nodeType === Node.ELEMENT_NODE
    ) {
      const color = hasStory ? '#86CE64' : '#FF6933'
      const rect = instance.element.getBoundingClientRect()
      const box = createHighlightBox(rect, instance.meta.componentName, color)
      document.body.appendChild(box)
    }
  }
}

// ─── Locate: scroll to a component and pulse its outline ─────────────

const LOCATE_PULSE_ATTR = 'data-locate-pulse'
// #FF4785 = --sb-color-brand, the interactive highlighter's focus color.
const FOCUS_COLOR = '#FF4785'
const PULSE_DURATION_MS = 1200
const PULSE_ITERATIONS = 2

function ensureLocatePulseStyle() {
  if (document.getElementById('ch-locate-pulse-style')) return
  const style = document.createElement('style')
  style.id = 'ch-locate-pulse-style'
  style.textContent = `
    @keyframes ch-locate-pulse {
      0%   { box-shadow: 0 0 0 2px ${FOCUS_COLOR}, 0 0 0 2px ${FOCUS_COLOR}59; }
      70%  { box-shadow: 0 0 0 2px ${FOCUS_COLOR}, 0 0 0 18px ${FOCUS_COLOR}00; }
      100% { box-shadow: 0 0 0 2px ${FOCUS_COLOR}00, 0 0 0 18px ${FOCUS_COLOR}00; }
    }
  `
  document.head.appendChild(style)
}

/**
 * Draw a "look here" pulse around a rect. Only the ring animates; the name
 * label sits on a static wrapper so it does not fade with the border.
 */
function drawLocatePulse(rect: DOMRect, componentName: string) {
  document.querySelectorAll(`[${LOCATE_PULSE_ATTR}]`).forEach((el) => el.remove())
  ensureLocatePulseStyle()

  const wrapper = document.createElement('div')
  wrapper.setAttribute(LOCATE_PULSE_ATTR, 'true')
  wrapper.style.cssText = `
    position: fixed;
    left: ${rect.left}px;
    top: ${rect.top}px;
    width: ${rect.width}px;
    height: ${rect.height}px;
    pointer-events: none;
    z-index: 999999;
  `
  const ring = document.createElement('div')
  ring.style.cssText = `
    position: absolute;
    inset: 0;
    border-radius: 3px;
    animation: ch-locate-pulse ${PULSE_DURATION_MS}ms ease-out ${PULSE_ITERATIONS};
  `
  ring.addEventListener('animationend', () => wrapper.remove())
  wrapper.appendChild(ring)
  attachHighlightLabel(wrapper, rect, componentName, FOCUS_COLOR)
  document.body.appendChild(wrapper)
}

function isInView(el: Element): boolean {
  const r = el.getBoundingClientRect()
  return (
    r.top >= 0 &&
    r.left >= 0 &&
    r.bottom <= window.innerHeight &&
    r.right <= window.innerWidth
  )
}

/**
 * Scroll to a component instance and pulse it. Matches by instance `id` when
 * given (highlighter panel, instance-level); otherwise the first instance with
 * that component name (Coverage tab, component-level).
 */
export function scrollToComponent(componentName: string, id?: string) {
  if (!componentRegistry) return

  const instance = id
    ? componentRegistry.get(id)
    : Array.from(componentRegistry.values()).find(
        (inst) => inst.meta.componentName === componentName,
      )
  const el = instance?.element
  if (!el?.isConnected) return

  clearCoverageHighlights()

  if (isInView(el)) {
    drawLocatePulse(el.getBoundingClientRect(), componentName)
    return
  }

  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  // Pulse once the scroll settles; the timeout covers browsers without `scrollend`.
  let fired = false
  const fire = () => {
    if (fired) return
    fired = true
    drawLocatePulse(el.getBoundingClientRect(), componentName)
  }
  window.addEventListener('scrollend', fire, { once: true })
  setTimeout(fire, 800)
}
