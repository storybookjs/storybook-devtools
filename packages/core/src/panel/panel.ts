import { builtinPanelModules } from '../features/builtin-modules'
import { onPanelMessage, PANEL_HOME_TAB, postPanelMessage } from '../shared/panel-docks'
import { initRpcClient } from './rpc'
import { createPanelState } from './state'
import { createPanelTabs } from './tabs'

/** Boots the panel and tracks visibility inside the dock. */
function init(): void {
  const app = document.getElementById('app')!
  const state = createPanelState(async id => {
    // The dock follows, so it always marks the visible view.
    if (await tabs.openTab(id)) postPanelMessage(window.parent, { type: 'open', tab: id })
  })
  const tabs = createPanelTabs(app, builtinPanelModules, state.panel, id => {
    // A reload starts on the same view.
    history.replaceState(null, '', `#${id}`)
    state.setActiveTab(id)
  })
  const cleanups = builtinPanelModules.flatMap(({ ui }) => ui?.setup?.(state.panel) ?? [])
  const abort = new AbortController()

  const updateVisibility = (): void => {
    state.setVisible(!document.hidden && isDockVisible())
  }
  const stopMessages = onPanelMessage(window, () => window.parent, message => {
    if (message.type === 'open') void tabs.openTab(message.tab)
  })
  const visibilityCheck = setInterval(updateVisibility, 300)
  document.addEventListener('visibilitychange', updateVisibility)
  window.addEventListener('pagehide', event => {
    state.setVisible(false)
    if (event.persisted) return
    stopMessages()
    tabs.dispose()
    cleanups.forEach(cleanup => cleanup())
    abort.abort()
    clearInterval(visibilityCheck)
    document.removeEventListener('visibilitychange', updateVisibility)
  })
  window.addEventListener('pageshow', updateVisibility)

  updateVisibility()
  void tabs.openTab(location.hash.slice(1)).then(found => {
    if (!found) void tabs.openTab(PANEL_HOME_TAB)
  })
  postPanelMessage(window.parent, { type: 'ready' })
  void initRpcClient(state, abort.signal)
}

/** The dock keeps the iframe mounted when it hides the panel. */
function isDockVisible(): boolean {
  try {
    const frame = window.frameElement as HTMLElement | null
    return !frame || frame.offsetParent !== null
  } catch {
    return true
  }
}

init()
