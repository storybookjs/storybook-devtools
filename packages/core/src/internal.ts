/**
 * APIs for the framework packages and custom hosts in this repository.
 * Not a stable public surface yet.
 */

// Framework contract
export {
  defineFramework,
  type FrameworkConfig,
  type FrameworkBundlerConfig,
  type FrameworkRuntimeModule,
  type GenerateStory,
  type SerializedProps,
  type TransformFunction,
  type TransformIssue,
  type TransformOptions,
} from './kernel/framework'
export { findPackageRoot } from './kernel/package-root'
export { loadStorybookInternal } from './instrumentation/storybook-peer'

// Story generation helpers
export * from './features/story-generation/story-generator'
export {
  writeStoryIntoCsf,
  type CsfImportRequest,
} from './features/story-generation/csf-writer'

// Modules
export {
  defineDevtoolsModule,
  type DevtoolsModule,
  type HubSetupContext,
} from './kernel/module'
export {
  createHostHooks,
  type DevtoolsHookable,
  type DevtoolsHooks,
} from './kernel/hooks'
export { builtinModules, resolveModules } from './features'
export type { ModuleUi, PanelContext, PanelEvent, PanelTab } from './panel/context'

// Agents
export { resolveAgents } from './features/agents/definitions'
export { resolveAgentRegistry } from './features/agents/registry'
export type { AgentDefinition, AgentsOption, AgentSettingsOption } from './features/agents/types'

// Building a host
export {
  createHostState,
  resolveStorybookFramework,
  type CreateStorybookDevframeDeps,
  type StorybookDevframeState,
} from './kernel/context'
export {
  createDebugLogger,
  resolveHostOptions,
  type ComponentHighlighterOptions,
  type StorybookDevtoolsOptions,
} from './kernel/options'
export { createStorybookDevframe } from './kernel/devframe'
export type { DockClientScript } from './kernel/dock-group'
export { registerStorybookHubSurfaces } from './kernel/hub'
export type {
  ChDiagnostics,
  ComponentHighlighterUnpluginHost,
} from './instrumentation/unplugin'
export {
  createStoryIndexService,
  type StoryIndexService,
} from './features/story-index/service'
export { createWebpackInstrumentation } from './builders/webpack'
export { resolveDualStackSidecarPort } from './builders/shared/sidecar-port'
export {
  CLIENT_BUNDLE_HEADERS,
  CLIENT_BUNDLE_PUBLIC_PATH,
  readClientBundleFile,
} from './builders/shared/client-bundle'
export { ConsoleNotificationService } from './features/notifications/service'

// Runtime MCP
export { createRuntimeMcp, type RuntimeMcp } from './features/mcp/node/server'
export type {
  ComponentTreeNode,
  RenderedComponentTree,
  RuntimeMcpOptions,
} from './features/mcp/types'
