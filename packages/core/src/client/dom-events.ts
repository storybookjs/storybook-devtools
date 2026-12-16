import type { ComponentInstance } from '../kernel/framework'
import { updateInstanceRects } from '../features/highlighter/client/overlay/index'
import { isCurrentlyRecording } from '../features/story-generation/client/interaction-recorder'
import { getHighlightActor, isOverlayActive } from '../features/highlighter/client/highlight-machine'
import { componentRegistry } from './registry-sync'

// ─── Event handlers (send machine events) ────────────────────────────

export const handleMouseMove = debounce((event: MouseEvent) => {
  const actor = getHighlightActor()
  if (!isOverlayActive(actor)) return
  if (isCurrentlyRecording()) return

  updateInstanceRects()

  const instance = findComponentAtPoint(event.clientX, event.clientY)
  actor.send({ type: 'HOVER', componentId: instance?.id || null })

  if (instance) {
    instance.rect = instance.element.getBoundingClientRect()
  }
}, 16)

export function handleKeyDown(event: KeyboardEvent) {
  if (isCurrentlyRecording()) return

  const actor = getHighlightActor()
  if (!isOverlayActive(actor)) return

  if (event.key === 'Alt') {
    event.preventDefault()
    actor.send({ type: 'TOGGLE_CLICK_THROUGH' })
    return
  }

  if (event.key === 'Escape') {
    actor.send({ type: 'ESCAPE' })
    return
  }
}

// ─── Debounce ────────────────────────────────────────────────────────

function debounce(func: Function, wait: number) {
  let timeout: ReturnType<typeof setTimeout> | undefined
  return (...args: unknown[]) => {
    if (timeout) clearTimeout(timeout)
    timeout = setTimeout(() => func.apply(null, args), wait)
  }
}

// ─── Component finding ──────────────────────────────────────────────

function findComponentAtPoint(x: number, y: number): ComponentInstance | null {
  const highlightContainer = document.getElementById(
    'component-highlighter-container',
  )

  if (highlightContainer) {
    highlightContainer.style.display = 'none'
  }

  const elementAtPoint = document.elementFromPoint(x, y)

  if (highlightContainer) {
    highlightContainer.style.display = ''
  }

  if (!elementAtPoint) return null

  let currentElement: Element | null = elementAtPoint

  while (currentElement) {
    for (const instance of componentRegistry.values()) {
      if (instance.element === currentElement && instance.element.isConnected) {
        return instance
      }
    }
    currentElement = currentElement.parentElement
  }

  return null
}