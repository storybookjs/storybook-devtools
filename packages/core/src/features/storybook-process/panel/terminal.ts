import type { PanelContext } from '../../../panel/context'

const TERMINALS_DOCK_ID = 'devframes_plugin_terminals'
const STORYBOOK_SESSION_ID = 'storybook-dev'

/** Opens the Terminals dock on the Storybook session. */
export function openStorybookTerminal(panel: PanelContext): void {
  void panel.rpcCall('hub:docks:activate', {
    dockId: TERMINALS_DOCK_ID,
    params: { sessionId: STORYBOOK_SESSION_ID },
  }).catch(() => {})
}
