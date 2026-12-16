import { normalizeHubBase } from '@devframes/hub/constants'
import type { DevframeHubContext } from '@devframes/hub'
import { nextDevframeHub } from '@devframes/next/hub'
import createMessagesDevframe from '@devframes/plugin-messages'
import { createTerminalsDevframe } from '@devframes/plugin-terminals'
import {
  CLIENT_BUNDLE_PUBLIC_PATH,
  createHostHooks,
  createStorybookDevframe,
  registerStorybookHubSurfaces,
  resolveDualStackSidecarPort,
  resolveModules,
  resolveStorybookFramework,
  type CreateStorybookDevframeDeps,
} from '@storybook/experimental-devtools/internal'
import { nextFramework } from './framework'
import { getGlobalState, getStoryIndexService } from './global-state'
import { resolveNextOptions } from './options'

export interface CreateStorybookDevtoolsRouteOptions {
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
      // The aggregate MCP endpoint needs the optional `@devframes/agentic`
      // peer this package doesn't declare; out of scope for the DevTools panel.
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

  return {
    GET: async (req: Request) => (await hubReady).handler(req),
    POST: async (req: Request) => (await hubReady).handler(req),
    DELETE: async (req: Request) => (await hubReady).handler(req),
  }
}
