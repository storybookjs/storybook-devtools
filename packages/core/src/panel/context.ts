import type { DevframeRpcClientFunctions } from 'devframe'
import type { DevframeRpcClient } from 'devframe/client'
import type { AgentSummary } from '../features/agents/types'
import type { RegistryInstance } from './types'

/** Events emitted by the panel's shared services. */
export type PanelEvent = 'ready' | 'selection' | 'registry' | 'visibility' | 'tab'

/** What decides whether a tab exists. */
export interface PanelHost {
  agents: readonly AgentSummary[]
  /** Whether people can choose their own agents. */
  agentSettings: boolean
}

/** Services available to a mounted tab. */
export interface PanelContext {
  /** Connected RPC client, available after ready. */
  readonly rpcClient: DevframeRpcClient | null
  /** Synced stores, available after ready. */
  readonly sharedState: DevframeRpcClient['sharedState'] | null
  /** Current connected component registry. */
  readonly registry: RegistryInstance[]
  /** Selection shared between tabs and the app. */
  selectedComponent: RegistryInstance | null
  /** Active contribution ID. */
  readonly activeTab: string | null
  /** Whether the panel is visible in its host. */
  readonly visible: boolean
  /** Configured Storybook manager URL. */
  readonly storybookUrl: string
  /** Framework documentation URL. */
  readonly storybookDocsUrl: string
  /** Agents the dev server offers, available after ready. */
  readonly agents: readonly AgentSummary[]
  /** Whether people can choose their own agents, available after ready. */
  readonly agentSettings: boolean
  /** Calls a server method. */
  rpcCall(method: string, ...args: unknown[]): Promise<unknown>
  /** Opens a registered tab. */
  openTab(id: string): Promise<void>
  /** Subscribes until the returned cleanup runs. */
  on(event: PanelEvent, handler: () => void): () => void
  /** Registers a panel-side broadcast handler. */
  onAction<K extends keyof DevframeRpcClientFunctions>(name: K, handler: DevframeRpcClientFunctions[K]): () => void
  /** Publishes a notification through the host. */
  notify(message: string, level: 'success' | 'error' | 'info' | 'warn'): Promise<unknown>
}

/** A browser entry contributed by a feature. */
export interface PanelTab {
  /** Stable dock and pane identifier. */
  id: string
  /** Label in the Storybook dock group. */
  title: string
  /** Standalone SVG markup, colored with `currentColor`. */
  icon: string
  /** Ascending position in the dock group. */
  order: number
  /** Leaves the tab out of the dock group; other views link to it. */
  hidden?: boolean
  /** Whether the host offers this tab. Always offered if omitted. */
  available?: (host: PanelHost) => boolean
  /** Loads the tab's DOM lifecycle. */
  load: () => Promise<{ mount(el: HTMLElement, panel: PanelContext): () => void }>
}

/** Browser contributions, separate from a module's server dependencies. */
export interface ModuleUi {
  /** Tabs bundled into the panel at build time. */
  panelTabs?: readonly PanelTab[]
  /** Installs feature services shared by its tabs and broadcasts. */
  setup?: (panel: PanelContext) => () => void
}
