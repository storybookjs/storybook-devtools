import { connectDevframe } from 'devframe/client'
import type { createPanelState } from './state'

/** Connects the panel to its host and subscribes to shared services. */
export async function initRpcClient(
  state: ReturnType<typeof createPanelState>,
  signal: AbortSignal,
): Promise<void> {
  const { panel, actions } = state
  const stop = (cleanup: () => void): void => {
    if (signal.aborted) cleanup()
    else signal.addEventListener('abort', cleanup, { once: true })
  }

  try {
    const client = await connectDevframe()
    await client.ensureTrusted()
    if (signal.aborted) return
    state.setClient(client)
    try {
      state.setConfig(await client.call('component-highlighter:get-config'))
    } catch { /* use the default URLs */ }
    if (signal.aborted) return

    panel.onAction('component-highlighter:do-switch-tab', ({ tab }: { tab: string }) => {
      void panel.openTab(tab)
    })
    panel.onAction('component-highlighter:do-select-component', value => {
      panel.selectedComponent = value
    })
    for (const name of actions.keys()) {
      client.client?.register({
        name,
        type: 'action',
        handler: (data: unknown) => actions.get(name)?.(data),
      })
    }

    const [registry, selected, pendingTab] = await Promise.all([
      client.sharedState.get('component-highlighter:registry'),
      client.sharedState.get('component-highlighter:selected-component'),
      client.sharedState.get('component-highlighter:pending-tab'),
    ])
    if (signal.aborted) return

    const consumeTab = ({ value }: { value: string | null }): void => {
      if (!value) return
      pendingTab.mutate(tab => { tab.value = null })
      void panel.openTab(value)
    }

    state.setRegistry(registry.value())
    panel.selectedComponent = selected.value().value
    stop(registry.on('updated', state.setRegistry))
    stop(selected.on('updated', value => { panel.selectedComponent = value.value }))
    stop(pendingTab.on('updated', consumeTab))
    consumeTab(pendingTab.value())
    state.emit('ready')
  } catch (error) {
    if (!signal.aborted) console.warn('Could not connect the Storybook panel', error)
  }
}
