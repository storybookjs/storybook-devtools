import type { ComponentInstance } from '../../../../kernel/framework'
import type { ContextMenuHandle } from '../context-menu/index'
import type { drawAllHighlights } from './highlights'

/** DOM-level overlay state, managed by the overlay rather than the machine. */
export const overlayState = {
  highlightContainer: null as HTMLDivElement | null,
  highlightElements: new Map<string, HTMLDivElement>(),
  contextMenuHandle: null as ContextMenuHandle | null,
  // Whether the selected component's persistent highlight (its own box and its
  // same-type siblings) is hidden. Toggled by the panel's "Show/Hide highlights"
  // action. Hover highlights and click-to-select keep working while hidden, and
  // selecting a different component shows highlights again.
  highlightsHidden: false,
  onHighlightsVisibilityChange: null as ((visible: boolean) => void) | null,
  lastDraw: null as Parameters<typeof drawAllHighlights> | null,
  lastSelectedId: null as string | null,
  clickThroughActive: false,
  /** Set by the listeners entry on startup. */
  componentRegistry: undefined as unknown as Map<string, ComponentInstance>,
}
