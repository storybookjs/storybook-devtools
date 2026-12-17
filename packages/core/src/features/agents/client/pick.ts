import { setInspecting } from '../../../client/inspecting'
import { getHighlightActor } from '../../highlighter/client/highlight-machine'
import type { ComponentInstance } from '../../../kernel/framework'

let finish: ((instance: ComponentInstance | null) => void) | undefined

/** Resolves with the component the user clicks next, or `null` if they cancel. */
export function pickComponent(): Promise<ComponentInstance | null> {
  finish?.(null)
  return new Promise(resolve => {
    const { unsubscribe } = getHighlightActor().subscribe(({ context }) => {
      // Something else, such as a double Escape, turned the overlay off.
      if (context.mode !== 'panel') finish?.(null)
    })
    finish = instance => {
      finish = undefined
      unsubscribe()
      window.removeEventListener('keydown', cancelOnEscape, true)
      setInspecting('agent', false)
      resolve(instance)
    }
    setInspecting('agent', true)
    window.addEventListener('keydown', cancelOnEscape, true)
  })
}

export function cancelPick(): void {
  finish?.(null)
}

/** Takes a click on a highlight while picking, which then selects nothing. */
export function takePickedComponent(instance: ComponentInstance): boolean {
  if (!finish) return false
  finish(instance)
  return true
}

function cancelOnEscape(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  event.preventDefault()
  event.stopImmediatePropagation()
  cancelPick()
}
