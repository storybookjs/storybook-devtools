import { resolveAgents } from '../features/agents/definitions'
import { resolveAgentRegistry } from '../features/agents/registry'
import type { AgentsOption, AgentSettingsOption } from '../features/agents/types'
import type { FrameworkConfig } from './framework'
import type { DevtoolsModule } from './module'
import type { RuntimeMcpOptions } from '../features/mcp/types'

/** Options shared by every builder. */
export interface ComponentHighlighterOptions {
  /** URL of the Storybook instance */
  storybookUrl?: string
  /**
   * Glob patterns to include for component instrumentation
   * @default the framework's extensions, e.g. ["**\/*.{tsx,jsx}"] for React
   */
  include?: string[]
  /**
   * Glob patterns to exclude from component instrumentation
   * @default ["**\/node_modules/**", "**\/dist/**", "**\/*.d.ts"]
   */
  exclude?: string[]
  /**
   * Dock ID of the component inspector
   * @default 'component-highlighter'
   */
  devtoolsDockId?: string
  /**
   * Force instrumentation even in production builds
   * @default false
   */
  force?: boolean
  /**
   * Enable verbose debug logging (browser console)
   * @default false
   */
  debugMode?: boolean
  /**
   * Automatically write story files when "Create Story" is clicked
   * @default true
   */
  writeStoryFiles?: boolean
  /**
   * Custom directory for story files (relative to component)
   * If not set, stories are created next to the component
   */
  storiesDir?: string
  /**
   * How the runtime devtools-hook script is delivered to the browser.
   *
   * - `'html'` (default): prepend an inline `<script>` to the served HTML.
   * - `'entry'`: inject a side-effect import of the hook into the app's
   *   entry module(s) (matched by the `entry` option) instead, so it runs
   *   before the app bundle without an HTML transform.
   *
   * @default 'html'
   */
  hookInjection?: 'html' | 'entry'
  /**
   * Picomatch pattern(s) identifying the app's entry module id(s). Required
   * when `hookInjection` is `'entry'`.
   */
  entry?: string | string[]
  /**
   * Read-only runtime MCP endpoint for local agents. Pass `false` to turn it
   * off, or a token that callers must send as a bearer credential.
   * @default {}
   */
  mcp?: RuntimeMcpOptions | false
  /**
   * Coding agents to chat with from the panel, over the Agent Client Protocol.
   * They run on this machine and can edit the project.
   *
   * @example
   * ```ts
   * agents: true // every built-in agent
   * agents: ['claude', { id: 'mine', name: 'My agent', command: 'my-agent', args: ['acp'] }]
   * ```
   * @default false
   */
  agents?: AgentsOption
  /**
   * Lets each person choose their own agents in the panel: turn yours off, or
   * add others from the ACP registry. Added agents run on their machine.
   * @default `true` when `agents` is `true`, otherwise `false`
   */
  agentSettings?: AgentSettingsOption
  /**
   * Lets agents read the page you have open: rendered components, their HTML,
   * styles and props, and console errors. What they read goes to the agent's
   * model provider.
   * @default false
   */
  agentPageTools?: boolean
  /**
   * Extra modules, registered after the built-in features.
   * @internal The module API is not stable yet.
   */
  modules?: DevtoolsModule[]
}

export interface StorybookDevtoolsOptions extends ComponentHighlighterOptions {
  /** Framework integration, e.g. `react()` from `@storybook/experimental-devtools-react`. */
  framework: FrameworkConfig
}

export function resolveHostOptions(options: ComponentHighlighterOptions) {
  return {
    devtoolsDockId: options.devtoolsDockId ?? 'component-highlighter',
    storybookUrl: options.storybookUrl ?? 'http://localhost:6006',
    force: options.force ?? false,
    writeStoryFiles: options.writeStoryFiles ?? true,
    storiesDir: options.storiesDir,
    hookInjection: options.hookInjection ?? 'html',
    agents: resolveAgents(options.agents),
    agentRegistry: resolveAgentRegistry(options.agents, options.agentSettings),
    agentPageTools: options.agentPageTools ?? false,
  }
}

export function createDebugLogger(enabled: boolean): (...args: unknown[]) => void {
  return (...args) => {
    if (enabled) console.log('[component-highlighter]', ...args)
  }
}
