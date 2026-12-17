/** The part of a dock entry that identifies a panel view. */
export interface PanelDockEntry {
  id: string
  frameId?: string
  url?: string
}

/** Messages between the dock and the panel iframe, which share an origin. */
export type PanelMessage =
  /** Dock → panel, or panel → dock when a view links to another one. */
  | { type: 'open'; tab: string }
  /** Panel → dock: tell me what to show. */
  | { type: 'ready' }

/** The dock-bar button that holds every Storybook entry. */
export const STORYBOOK_DOCK_GROUP_ID = 'storybook'

/** The panel's own dock, and the iframe every panel dock shares. */
export const PANEL_DOCK_ID = 'storybook-devtools'

/** The view of the panel's own dock; every other view has its own entry. */
export const PANEL_HOME_TAB = 'storybook'

/** Component Details: while open, clicks in the app select a component for it. */
export const PANEL_DETAILS_TAB = 'highlighter'

const CHANNEL = 'storybook-devtools:panel'

/**
 * The view a dock shows, or `undefined` for docks outside the panel.
 *
 * @example
 * panelTabOf({ id: 'any', frameId: 'storybook-devtools', url: '/base/#coverage' }) // 'coverage'
 */
export function panelTabOf(dock: PanelDockEntry | null | undefined): string | undefined {
  if (dock?.frameId !== PANEL_DOCK_ID) return undefined
  return dock.url?.split('#')[1] || PANEL_HOME_TAB
}

export function postPanelMessage(target: Window | null | undefined, message: PanelMessage): void {
  target?.postMessage({ channel: CHANNEL, ...message }, location.origin)
}

/** Calls `handler` for messages from `getSource`. Returns the cleanup. */
export function onPanelMessage(
  view: Window,
  getSource: () => Window | null | undefined,
  handler: (message: PanelMessage) => void,
): () => void {
  const listener = ({ data, origin, source }: MessageEvent): void => {
    if (origin !== location.origin || !source || source !== getSource()) return
    if (data?.channel === CHANNEL) handler(data as PanelMessage)
  }
  view.addEventListener('message', listener)
  return () => view.removeEventListener('message', listener)
}
