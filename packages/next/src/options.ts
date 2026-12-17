import { normalizeHubBase } from '@devframes/hub/constants'
import {
  resolveAgentRegistry,
  resolveAgents,
  type AgentDefinition,
  type AgentSettingsOption,
  type AgentsOption,
} from '@storybook/experimental-devtools/internal'

export const DEFAULT_BASE = '/__devframes/'
const DEFAULT_STORYBOOK_URL = 'http://localhost:6006'
const DEFAULT_DEVTOOLS_DOCK_ID = 'component-highlighter'

/**
 * Next's App Router client bootstrap in dev (webpack, non-Turbopack). These
 * modules run before any app code, so injecting the devtools hook into any
 * one of them installs it before react-dom registers its renderer.
 * Determined empirically against Next 15's compiled `.next/static` output;
 * matching more than one is harmless — the hook module is only ever
 * evaluated once regardless of how many importers request it.
 */
const DEFAULT_NEXT_CLIENT_ENTRY = [
  // The client chunk's actual first-executed module (per webpack's own
  // `__webpack_exec__` entry list) — Next's Fast Refresh runtime installs
  // its own minimal `__REACT_DEVTOOLS_GLOBAL_HOOK__` here (a `renderers`-less
  // stub, just enough for HMR) before `app-next-dev.js` below ever runs. Our
  // hook must win that race — installing after Fast Refresh's stub means
  // react-dom's `inject()` call never reaches ours, so
  // `hook.renderers` (and therefore live prop editing) stays empty even
  // though fiber commits still come through fine via the wrapped
  // `onCommitFiberRoot`.
  '**/@next/react-refresh-utils/dist/runtime.js',
  '**/next/dist/client/app-next-dev.js',
  '**/next/dist/client/app-index.js',
  '**/next/dist/client/next-dev.js',
]

export interface NextComponentHighlighterOptions {
  /** URL of the Storybook instance. */
  storybookUrl?: string
  /** Glob patterns to include for component instrumentation. */
  include?: string[]
  /** Glob patterns to exclude from component instrumentation. */
  exclude?: string[]
  /** Force instrumentation even outside dev. @default false */
  force?: boolean
  /** Enable verbose debug logging (browser + server console). @default false */
  debugMode?: boolean
  /** Automatically write story files when "Create Story" is clicked. @default true */
  writeStoryFiles?: boolean
  /** Custom directory for story files, relative to the component. */
  storiesDir?: string
  /** Dock ID of the component inspector. @default 'component-highlighter' */
  devtoolsDockId?: string
  /**
   * Coding agents to chat with from the panel. They run on this machine and
   * can edit the project.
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
   * React Server Components mode. The App Router ships Server Components by
   * default, so only modules with a `"use client"` directive are
   * instrumented; server components are left untouched.
   * @default true
   */
  rsc?: boolean
  /**
   * Picomatch pattern(s) matching Next's client bootstrap module id(s) —
   * where the devtools hook import is injected. Next has no HTML-transform
   * hook to lean on (unlike Vite), so hook delivery always goes through
   * entry injection.
   * @default DEFAULT_NEXT_CLIENT_ENTRY
   */
  entry?: string | string[]
  /**
   * Mount the hub-ui embedded floating dock by appending a
   * `<script type="module">` pointing at `<base>embedded.js` alongside the
   * devtools hook.
   * @default true
   */
  mountEmbeddedDock?: boolean
  /**
   * Hub mount base. Must match the `base` the catch-all route is mounted at
   * (`createStorybookDevtoolsRoute`'s `base` option) so the embedded-dock
   * script URL resolves.
   * @default '/__devframes/'
   */
  base?: string
}

export interface ResolvedNextComponentHighlighterOptions {
  storybookUrl: string
  include: string[] | undefined
  exclude: string[] | undefined
  force: boolean
  debugMode: boolean
  writeStoryFiles: boolean
  storiesDir: string | undefined
  devtoolsDockId: string
  agents: AgentDefinition[]
  agentRegistry: string | null
  agentPageTools: boolean
  rsc: boolean
  entry: string | string[]
  mountEmbeddedDock: boolean
  base: string
}

/** Applies `NextComponentHighlighterOptions` defaults. Exported for tests. */
export function resolveNextOptions(
  options: NextComponentHighlighterOptions,
): ResolvedNextComponentHighlighterOptions {
  return {
    storybookUrl: options.storybookUrl ?? DEFAULT_STORYBOOK_URL,
    include: options.include,
    exclude: options.exclude,
    force: options.force ?? false,
    debugMode: options.debugMode ?? false,
    writeStoryFiles: options.writeStoryFiles ?? true,
    storiesDir: options.storiesDir,
    devtoolsDockId: options.devtoolsDockId ?? DEFAULT_DEVTOOLS_DOCK_ID,
    agents: resolveAgents(options.agents),
    agentRegistry: resolveAgentRegistry(options.agents, options.agentSettings),
    agentPageTools: options.agentPageTools ?? false,
    rsc: options.rsc ?? true,
    entry: options.entry ?? DEFAULT_NEXT_CLIENT_ENTRY,
    mountEmbeddedDock: options.mountEmbeddedDock ?? true,
    base: normalizeHubBase(options.base ?? DEFAULT_BASE),
  }
}
