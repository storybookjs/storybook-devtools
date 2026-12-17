import type { DevframeNodeContext } from 'devframe'
import type { RpcFunctionDefinitionAny } from 'devframe/rpc'
import type { DevframeHubContext } from '@devframes/hub'
import type { CreateStorybookDevframeDeps } from './context'
import type { DevtoolsHooks } from './hooks'
import type { ModuleUi } from '../panel/context'

export interface HubSetupContext {
  ctx: DevframeHubContext
  host: CreateStorybookDevframeDeps
}

/**
 * A unit of devtools functionality. Built-in features are modules too; hosts
 * register them in order, followed by any passed through the `modules` option.
 */
export interface DevtoolsModule {
  name: string
  /** Optional contributions to the bundled panel. */
  ui?: ModuleUi
  /** Server functions, registered under the `component-highlighter` scope. */
  rpc?: readonly RpcFunctionDefinitionAny[]
  /** Shared states under the same scope, keyed by name, with initial values. */
  sharedState?: Readonly<Record<string, object>>
  /** Registered once per host. */
  hooks?: Partial<DevtoolsHooks>
  /** Runs in every devframe context, after `rpc` and `sharedState`. */
  setup?: (ctx: DevframeNodeContext, host: CreateStorybookDevframeDeps) => void
  /** Runs once per hub: commands, terminals and messages live here. */
  setupHub?: (context: HubSetupContext) => void
}

export function defineDevtoolsModule<const T extends DevtoolsModule>(module: T): T {
  return module
}
