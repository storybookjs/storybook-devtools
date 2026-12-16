import type { DevframeRpcClientFunctions } from 'devframe'
import type { DevframeRpcClient } from 'devframe/client'
import type { RegistryInstance } from './types'

/** Events emitted by the panel's shared services. */
export type PanelEvent = 'ready' | 'selection' | 'registry' | 'visibility' | 'tab'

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
  /** Stable rail and pane identifier. */
  id: string
  /** Accessible rail label. */
  title: string
  /** Inline SVG markup. */
  icon: string
  /** Ascending rail position. */
  order: number
  /** Optional legacy button ID. */
  buttonId?: string
  /** Places a spacer before this rail entry. */
  end?: boolean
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
