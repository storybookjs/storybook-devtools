import { builtinPanelModules } from '../features/builtin-modules'
import { initRpcClient } from './rpc'
import { createPanelState } from './state'
import { createPanelTabs } from './tabs'

/** Boots the panel and tracks visibility inside the dock. */
function init(): void {
  const app = document.getElementById('app')!
  const state = createPanelState(id => tabs.openTab(id))
  const tabs = createPanelTabs(app, builtinPanelModules, state.panel, state.setActiveTab)
  const cleanups = builtinPanelModules.flatMap(({ ui }) => ui?.setup?.(state.panel) ?? [])
  const abort = new AbortController()

  const updateVisibility = (): void => {
    state.setVisible(!document.hidden && isDockVisible())
  }
  const visibilityCheck = setInterval(updateVisibility, 300)
  document.addEventListener('visibilitychange', updateVisibility)
  window.addEventListener('pagehide', event => {
    state.setVisible(false)
    if (event.persisted) return
    tabs.dispose()
    cleanups.forEach(cleanup => cleanup())
    abort.abort()
    clearInterval(visibilityCheck)
    document.removeEventListener('visibilitychange', updateVisibility)
  })
  window.addEventListener('pageshow', updateVisibility)

  updateVisibility()
  if (tabs.firstId) void tabs.openTab(tabs.firstId)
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
