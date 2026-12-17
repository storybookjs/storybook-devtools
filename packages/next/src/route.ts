import { normalizeHubBase } from '@devframes/hub/constants'
import type { DevframeHubContext } from '@devframes/hub'
import { nextDevframeHub } from '@devframes/next/hub'
import createMessagesDevframe from '@devframes/plugin-messages'
import { createTerminalsDevframe } from '@devframes/plugin-terminals'
import {
  CLIENT_BUNDLE_PUBLIC_PATH,
  createHostHooks,
  createRuntimeMcp,
  createStorybookDevframe,
  resolveAgentRegistry,
  resolveAgents,
  registerStorybookHubSurfaces,
  resolveDualStackSidecarPort,
  resolveModules,
  resolveStorybookFramework,
  type AgentSettingsOption,
  type AgentsOption,
  type CreateStorybookDevframeDeps,
  type RuntimeMcp,
  type RuntimeMcpOptions,
} from '@storybook/experimental-devtools/internal'
import { nextFramework } from './framework'
import { getGlobalState, getStoryIndexService } from './global-state'
import { resolveNextOptions } from './options'

export interface CreateStorybookDevtoolsRouteOptions {
  /**
   * Serves the read-only runtime MCP at `<base>storybook-devtools/mcp`. A
   * route handler cannot tell a local caller from a remote one, so the
   * endpoint only exists when a token is set.
   */
  mcp?: RuntimeMcpOptions | false
  /** Gate the hub behind interactive auth. @default true */
  auth?: boolean
  /** Pin the side-car RPC/WS port (Next routes can't accept WS upgrades). */
  port?: number
  /**
   * Bind host for the side-car server. `'localhost'` (the library default)
   * resolves to whichever of `127.0.0.1`/`::1` the OS prefers, which can
   * mismatch the browser's explicit WebSocket target when the Next dev
   * server itself is bound to a specific address (e.g. `next dev -H
   * 127.0.0.1`) — pin the same address here to avoid a connection refused.
   */
  host?: string
  /** Hub mount base — must match `withStorybookDevtools`'s `base`. */
  base?: string
  /** Public origin the Next app is reachable at. */
  origin?: string
  storybookUrl?: string
  writeStoryFiles?: boolean
  storiesDir?: string
  devtoolsDockId?: string
  agents?: AgentsOption
  agentSettings?: AgentSettingsOption
  agentPageTools?: boolean
}

/**
 * Builds the `app/__devframes/[[...path]]/route.ts` handler: a devframes hub
 * mounting the `storybook-devtools` devframe, with RPC/docks/commands/
 * diagnostics wired by the same host-neutral `registerStorybookHubSurfaces`
 * the Vite adapter uses. Reads defaults set by `withStorybookDevtools` (a
 * different module instance) off the `globalThis` singleton; explicit
 * `options` here override them.
 *
 * The dock's `importFrom` points at `CLIENT_BUNDLE_PUBLIC_PATH`, served by
 * `createStorybookDevtoolsClientBundleRoute` at a separate catch-all route —
 * Next's file-system routing can't answer two different top-level path
 * prefixes from one route module.
 */
export function createStorybookDevtoolsRoute(
  options: CreateStorybookDevtoolsRouteOptions = {},
) {
  // A production build has no dev server to inspect; start nothing.
  if (process.env['NODE_ENV'] === 'production') {
    const notFound = async (_req: Request) => new Response('Not found', { status: 404 })
    return { GET: notFound, POST: notFound, DELETE: notFound }
  }
  const globalState = getGlobalState()
  const configured = globalState.resolvedOptions ?? resolveNextOptions({})

  const base = normalizeHubBase(options.base ?? configured.base)
  const storybookUrl = options.storybookUrl ?? configured.storybookUrl
  const writeStoryFiles = options.writeStoryFiles ?? configured.writeStoryFiles
  const storiesDir = options.storiesDir ?? configured.storiesDir
  const devtoolsDockId = options.devtoolsDockId ?? configured.devtoolsDockId
  const debugMode = configured.debugMode

  // Kicked off now, awaited later by the handlers that need it (story
  // generation, the docs URL) — not on this synchronous route-setup path.
  const storyIndexService = getStoryIndexService(globalState)

  const framework = nextFramework()
  const modules = resolveModules()
  const deps: CreateStorybookDevframeDeps = {
    framework,
    storybookUrl,
    writeStoryFiles,
    storiesDir,
    logDebug: (...args) => {
      if (debugMode) console.log('[component-highlighter]', ...args)
    },
    state: globalState.state,
    storybookFramework: resolveStorybookFramework(
      storyIndexService,
      framework,
    ),
    storyIndexService,
    modules,
    hooks: createHostHooks(modules),
    agents: options.agents === undefined ? configured.agents : resolveAgents(options.agents),
    agentRegistry: options.agents === undefined && options.agentSettings === undefined
      ? configured.agentRegistry
      : resolveAgentRegistry(options.agents ?? configured.agents, options.agentSettings),
    agentPageTools: options.agentPageTools ?? configured.agentPageTools,
  }

  // A pinned port only binds the family `host` below names; an unrelated
  // devframe hub (another Next/Vite/Rsbuild dev server) can still be
  // listening on the SAME port number on the other loopback family — a page
  // opened at an ambiguous hostname like `localhost` then reaches that
  // foreign hub instead of this one. Probing both families first (unless
  // the caller pinned a port explicitly) means no other hub owns this port
  // number on either. Memoised per `base` so repeated route-module
  // re-evaluation in dev doesn't reprobe on every request.
  let sidecarPortPromise = globalState.sidecarPortByBase.get(base)
  if (!sidecarPortPromise) {
    sidecarPortPromise =
      options.port != null
        ? Promise.resolve(options.port)
        : resolveDualStackSidecarPort()
    globalState.sidecarPortByBase.set(base, sidecarPortPromise)
  }

  const hubReady = sidecarPortPromise.then((port) =>
    nextDevframeHub({
      base,
      port,
      ...(options.host != null ? { host: options.host } : {}),
      ...(options.origin != null ? { origin: options.origin } : {}),
      auth: options.auth ?? true,
      // The hub's aggregate MCP would expose terminals and shared state; the
      // runtime MCP below serves the read-only tools on their own.
      mcp: false,
      // The Terminals dock is a separate devframe; `@vitejs/devtools` mounts
      // it on the Vite host, so the Next hub mounts it too for the same
      // "Open Terminal" → Storybook session experience.
      devframes: [createStorybookDevframe(deps), createTerminalsDevframe(), createMessagesDevframe()],
      configure: (ctx: DevframeHubContext) => {
        const { diagnostics } = registerStorybookHubSurfaces(ctx, {
          devtoolsDockId,
          dockClientScript: {
            importFrom: CLIENT_BUNDLE_PUBLIC_PATH,
            importName: 'default',
          },
        })
        globalState.diagnostics = diagnostics
      },
    }),
  )

  const mcpPath = `${base}storybook-devtools/mcp`
  const mcpToken = options.mcp ? options.mcp.token?.trim() : undefined
  let mcp: Promise<RuntimeMcp> | undefined
  const handler = async (req: Request) => {
    if (new URL(req.url).pathname !== mcpPath) return (await hubReady).handler(req)
    if (!mcpToken) return new Response('Not found', { status: 404 })
    mcp ??= hubReady
      .then((hub) => hub.ready())
      .then(async (instance) => createRuntimeMcp(await instance.context, { token: mcpToken }))
    return (await mcp).fetch(req)
  }
  return { GET: handler, POST: handler, DELETE: handler }
}
