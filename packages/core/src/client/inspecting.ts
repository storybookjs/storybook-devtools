import { getHighlightActor } from '../features/highlighter/client/highlight-machine'

/** Who wants clicks to choose a component without a context menu. */
export type Inspector = 'panel' | 'agent'

const inspectors = new Set<Inspector>()

/** Keeps the overlay on for as long as anyone needs it. */
export function setInspecting(inspector: Inspector, active: boolean): void {
  if (active) inspectors.add(inspector)
  else inspectors.delete(inspector)
  const actor = getHighlightActor()
  const isOn = actor.getSnapshot().context.mode === 'panel'
  if (inspectors.size > 0 && !isOn) actor.send({ type: 'PANEL_HIGHLIGHTER_ACTIVATE' })
  else if (!inspectors.size && isOn) actor.send({ type: 'PANEL_HIGHLIGHTER_DEACTIVATE' })
}

/** Turns the inspector off, along with its dock entry when that is selected. */
export function leaveInspector(): void {
  const { __componentHighlighterDeactivateDock: deactivate } =
    window as unknown as { __componentHighlighterDeactivateDock?: () => void }
  if (deactivate) deactivate()
  else getHighlightActor().send({ type: 'DOCK_DEACTIVATE' })
}
