import type { DockClientScriptContext } from '@vitejs/devtools-kit/client'
import {
  onPanelMessage,
  PANEL_DETAILS_TAB,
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

/** The panel view the selected dock shows, if any. */
export function selectedPanelTab(docks: Docks): string | undefined {
  return panelTabOf(docks.entries.find(({ id }) => id === docks.selectedId))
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

  function update(): void {
    const tab = selectedPanelTab(docks)
    if (tab === shown) return
    const isSwitch = !!tab && !!shown
    shown = tab
    showSelected()
    if (!tab) {
      // Without a last view, clicking the group shows its menu. The hub is
      // saving its session right now and would not store a change made here.
      setTimeout(() => { delete panel.session.groupLastChildIds?.[STORYBOOK_DOCK_GROUP_ID] })
    }
    if (isSwitch || tab === PANEL_DETAILS_TAB) return
    // The panel cannot report that it closed: some hosts remove its iframe.
    // Opening clears what a closed browser tab left, so the panel can set it.
    void rpc.sharedState.get('component-highlighter:highlighter-tab-active').then(state => {
      state.mutate(active => { active.value = false })
    }).catch(() => {})
  }

  function showSelected(): void {
    const tab = selectedPanelTab(docks)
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
      if (selectedPanelTab(docks)) void openPanelDock(docks, message.tab)
    })
  }
}
