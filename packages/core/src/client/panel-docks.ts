import type { DockClientScriptContext } from '@vitejs/devtools-kit/client'
import {
  onPanelMessage,
  panelTabOf,
  postPanelMessage,
  STORYBOOK_DOCK_GROUP_ID,
} from '../shared/panel-docks'

type Docks = DockClientScriptContext['docks']

const connected = new WeakSet<object>()

/** Opens the dock entry of a panel view. */
export async function openPanelDock(docks: Docks, tab: string): Promise<void> {
  const dock = docks.entries.find(entry => panelTabOf(entry) === tab)
  if (dock) await docks.switchEntry(dock.id)
}

/** Keeps the selected dock, the shared panel iframe and the app overlay in step. */
export function connectPanelDocks(
  { docks, panel, rpc }: Pick<DockClientScriptContext, 'docks' | 'panel' | 'rpc'>,
): void {
  if (connected.has(docks.entryToStateMap)) return
  connected.add(docks.entryToStateMap)
  const views = new WeakSet<Window>()
  let iframe: HTMLIFrameElement | undefined
  let shown: string | undefined

  for (const state of docks.entryToStateMap.values()) {
    if (!panelTabOf(state.entryMeta)) continue
    state.events.on('entry:activated', update)
    state.events.on('entry:deactivated', update)
    state.events.on('dom:iframe:mounted', attach)
    if (state.domElements.iframe) attach(state.domElements.iframe)
  }
  update()

  function selectedTab(): string | undefined {
    return panelTabOf(docks.entries.find(({ id }) => id === docks.selectedId))
  }

  function update(): void {
    const tab = selectedTab()
    if (tab === shown) return
    shown = tab
    showSelected()
    if (tab) return
    // Without a last view, clicking the group shows its menu.
    delete panel.session.groupLastChildIds?.[STORYBOOK_DOCK_GROUP_ID]
    // The panel cannot report that it closed: some hosts remove its iframe.
    void rpc.sharedState.get('component-highlighter:highlighter-tab-active').then(state => {
      state.mutate(active => { active.value = false })
    }).catch(() => {})
  }

  function showSelected(): void {
    const tab = selectedTab()
    if (tab) postPanelMessage(iframe?.contentWindow, { type: 'open', tab })
  }

  function attach(next: HTMLIFrameElement): void {
    iframe = next
    showSelected()
    // A popped-out dock lives in another window.
    const view = next.ownerDocument.defaultView
    if (!view || views.has(view)) return
    views.add(view)
    onPanelMessage(view, () => iframe?.contentWindow, message => {
      if (message.type === 'ready') return showSelected()
      // A hidden panel must not bring itself back.
      if (selectedTab()) void openPanelDock(docks, message.tab)
    })
  }
}
