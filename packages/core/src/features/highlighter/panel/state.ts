import type { PanelContext } from '../../../panel/context'
import type { DetailTab } from './detail-tabs'

/** Inspector state retained across tab switches. */
export const highlighterState = {
  buildVersion: 0,
  requestedDetailTab: null as DetailTab | null,
  highlightsVisible: true,
  controller: new AbortController(),
}

/** Chooses the inspector detail view for the next component selection. */
export function requestDetailTab(tab: DetailTab): void {
  highlighterState.requestedDetailTab = tab
}

/** Keeps the client overlay aligned with panel activation. */
export function setupHighlighter(panel: PanelContext): () => void {
  let disposed = false
  let subscribed = false
  const cleanups: Array<() => void> = []
  const sync = (): void => {
    panel.sharedState?.get('component-highlighter:highlighter-tab-active')
      .then(state => {
        if (disposed) return
        state.mutate(value => {
          value.value = panel.activeTab === 'highlighter' && panel.visible
        })
      })
      .catch(() => {})
  }
  const subscribe = async (): Promise<void> => {
    if (!panel.sharedState || subscribed) return
    subscribed = true
    try {
      const [active, visible] = await Promise.all([
        panel.sharedState.get('component-highlighter:highlight-active'),
        panel.sharedState.get('component-highlighter:highlights-visible'),
      ])
      if (disposed) return
      highlighterState.highlightsVisible = visible.value()?.value ?? true
      cleanups.push(active.on('updated', sync))
      cleanups.push(visible.on('updated', value => {
        highlighterState.highlightsVisible = value?.value ?? true
      }))
      sync()
    } catch {
      subscribed = false
    }
  }
  cleanups.push(panel.on('ready', () => { void subscribe() }))
  cleanups.push(panel.on('tab', sync), panel.on('visibility', sync))
  void subscribe()
  return () => {
    disposed = true
    cleanups.forEach(cleanup => cleanup())
    panel.sharedState?.get('component-highlighter:highlighter-tab-active')
      .then(state => state.mutate(value => { value.value = false }))
      .catch(() => {})
  }
}
