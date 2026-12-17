import type { DevframeRpcClient } from 'devframe/client'
import type { PanelContext, PanelEvent } from './context'
import type { AgentSummary } from '../features/agents/types'
import type { RegistryInstance } from './types'

/** Creates the services shared by the panel shell and its contributions. */
export function createPanelState(openTab: PanelContext['openTab']) {
  const events = new Map<PanelEvent, Set<() => void>>()
  const actions = new Map<string, (data: unknown) => void>()
  let selectedComponent: RegistryInstance | null = null
  let client: DevframeRpcClient | null = null
  let registry: RegistryInstance[] = []
  let activeTab: string | null = null
  let visible = true
  let storybookUrl = 'http://localhost:6006'
  let storybookDocsUrl = 'https://storybook.js.org/docs'
  let agents: readonly AgentSummary[] = []
  let agentSettings = false

  const panel: PanelContext = {
    get rpcClient() { return client },
    get sharedState() { return client?.sharedState ?? null },
    get registry() { return registry },
    get activeTab() { return activeTab },
    get visible() { return visible },
    get storybookUrl() { return storybookUrl },
    get storybookDocsUrl() { return storybookDocsUrl },
    get agents() { return agents },
    get agentSettings() { return agentSettings },
    get selectedComponent() { return selectedComponent },
    set selectedComponent(next) {
      const changed = JSON.stringify(next) !== JSON.stringify(selectedComponent)
      selectedComponent = next
      if (changed) emit('selection')
    },
    rpcCall,
    openTab,
    on(event, handler) {
      const listeners = events.get(event) ?? new Set()
      events.set(event, listeners)
      listeners.add(handler)
      return () => { listeners.delete(handler) }
    },
    onAction(name, handler) {
      actions.set(name, handler as (data: unknown) => void)
      return () => { actions.delete(name) }
    },
    notify(message, level) {
      return rpcCall('component-highlighter:notify', { message, level })
    },
  }

  return {
    panel,
    actions,
    emit,
    setClient(next: DevframeRpcClient) { client = next },
    setConfig(config: { storybookUrl?: string; storybookDocsUrl?: string; agents?: AgentSummary[]; agentSettings?: boolean }) {
      storybookUrl = config.storybookUrl || storybookUrl
      storybookDocsUrl = config.storybookDocsUrl || storybookDocsUrl
      agents = config.agents ?? agents
      agentSettings = config.agentSettings ?? agentSettings
    },
    setRegistry(next: RegistryInstance[]) {
      registry = next
      emit('registry')
    },
    setActiveTab(next: string) {
      activeTab = next
      emit('tab')
    },
    setVisible(next: boolean) {
      if (next === visible) return
      visible = next
      emit('visibility')
    },
  }

  function emit(event: PanelEvent): void {
    events.get(event)?.forEach(listener => listener())
  }

  async function rpcCall(method: string, ...args: unknown[]): Promise<unknown> {
    return (client?.call as ((method: string, ...args: unknown[]) => Promise<unknown>) | undefined)?.(method, ...args)
  }
}
