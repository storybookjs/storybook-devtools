import type { RpcDefinitionsToFunctionsWithNamespace } from 'devframe/rpc'
import type { DevtoolsModule } from '../kernel/module'
import { agentsModule } from './agents'
import { builtinModuleEntries } from './builtin-modules'
import { coverageModule } from './coverage'
import { highlighterModule } from './highlighter'
import { mcpModule } from './mcp'
import { navigationModule } from './navigation'
import { notificationsModule } from './notifications'
import { storyGenerationModule } from './story-generation'
import { storyIndexModule } from './story-index'
import { storybookProcessModule } from './storybook-process'

const SERVER_MODULES = {
  notifications: notificationsModule,
  highlighter: highlighterModule,
  coverage: coverageModule,
  'story-generation': storyGenerationModule,
  'story-index': storyIndexModule,
  'storybook-process': storybookProcessModule,
  agents: agentsModule,
  navigation: navigationModule,
  mcp: mcpModule,
} satisfies Record<(typeof builtinModuleEntries)[number]['name'], DevtoolsModule>

/** Built-ins use the same order and UI contributions as the browser registry. */
export const builtinModules: readonly DevtoolsModule[] = builtinModuleEntries.map(entry => ({
  ...SERVER_MODULES[entry.name],
  ...entry,
}))

export function resolveModules(
  extra: readonly DevtoolsModule[] = [],
): readonly DevtoolsModule[] {
  return [...builtinModules, ...extra]
}

type BuiltinRpc = [
  ...typeof notificationsModule.rpc,
  ...typeof highlighterModule.rpc,
  ...typeof coverageModule.rpc,
  ...typeof storyGenerationModule.rpc,
  ...typeof storyIndexModule.rpc,
  ...typeof storybookProcessModule.rpc,
  ...typeof agentsModule.rpc,
  ...typeof navigationModule.rpc,
]

type BuiltinServerFunctions = RpcDefinitionsToFunctionsWithNamespace<
  'component-highlighter',
  BuiltinRpc
>

// `devframe` owns these registries; `@vitejs/devtools-kit` re-exports them.
declare module 'devframe' {
  interface DevframeRpcServerFunctions extends BuiltinServerFunctions {}
}
