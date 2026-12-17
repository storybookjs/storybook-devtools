import type { OnBeforeStartDevServerFn, RsbuildPluginAPI } from '@rsbuild/core'
import { initHub, DEVFRAMES_HUB_BASE } from '@devframes/hub/initiate'
import { createUi } from '@devframes/hub-ui'
import createMessagesDevframe from '@devframes/plugin-messages'
import { createTerminalsDevframe } from '@devframes/plugin-terminals'
import type { CreateStorybookDevframeDeps } from '../../kernel/context'
import { createStorybookDevframe } from '../../kernel/devframe'
import { registerStorybookHubSurfaces } from '../../kernel/hub'
import type { ChDiagnostics } from '../../instrumentation/diagnostics'
import { runtimeMcpMiddleware } from '../../features/mcp/node/middleware'
import { createRuntimeMcp } from '../../features/mcp/node/server'
import type { RuntimeMcpOptions } from '../../features/mcp/types'
import { CLIENT_BUNDLE_PUBLIC_PATH } from '../shared/client-bundle'
import { resolveDualStackSidecarPort } from '../shared/sidecar-port'
import { createClientBundleMiddleware } from './client-bundle-middleware'

type DevServer = Parameters<OnBeforeStartDevServerFn>[0]['server']

interface MountHubOptions {
  api: RsbuildPluginAPI
  server: DevServer
  deps: CreateStorybookDevframeDeps
  devtoolsDockId: string
  clientAuth: boolean
  mcp: RuntimeMcpOptions | false
  onDiagnostics: (diagnostics: ChDiagnostics | null) => void
}

/** Mounts the devframes hub on the Rsbuild dev server, riding a sidecar WebSocket. */
export async function mountRsbuildHub(options: MountHubOptions): Promise<void> {
  const { api, server, deps, devtoolsDockId, clientAuth, onDiagnostics } = options
  const mcpOptions = options.mcp

  // A pinned port only binds the family named by `host` below
  // (127.0.0.1); an unrelated devframe hub can still be listening on the
  // SAME port number on the other loopback family (::1) — a page opened at
  // an ambiguous hostname like `localhost` then reaches that foreign hub
  // instead of this one. Probing both families first means no other hub
  // owns this port number on either.
  const sidecarPort = await resolveDualStackSidecarPort()

  const hub = initHub({
    base: DEVFRAMES_HUB_BASE,
    // Same Terminals dock `@vitejs/devtools` mounts on the Vite host, so
    // "Open Terminal" reaches the Storybook session here as well.
    devframes: [
      createStorybookDevframe(deps),
      createTerminalsDevframe(),
      createMessagesDevframe(),
    ],
    // The hub's aggregate MCP would expose terminals and shared state; the
    // runtime MCP below serves the read-only tools on their own.
    mcp: false,
    ui: createUi(),
    ws: { port: sidecarPort },
    // Node's 'localhost' can bind IPv6-only ([::1]) while browsers on a
    // 127.0.0.1 page dial the sidecar over IPv4 — pin the v4 loopback.
    host: '127.0.0.1',
    cwd: api.context.rootPath,
    auth: clientAuth,
    configure(ctx) {
      const { diagnostics } = registerStorybookHubSurfaces(ctx, {
        devtoolsDockId,
        dockClientScript: {
          importFrom: CLIENT_BUNDLE_PUBLIC_PATH,
          importName: 'default',
        },
      })
      onDiagnostics(diagnostics)
    },
  })

  if (mcpOptions) {
    const mcp = await createRuntimeMcp(await hub.context, mcpOptions)
    server.middlewares.use(runtimeMcpMiddleware(async () => mcp))
    api.onCloseDevServer(() => mcp.dispose())
  }
  server.middlewares.use(hub.nodeMiddleware)
  server.middlewares.use(createClientBundleMiddleware())

  // The sidecar WebSocket binds asynchronously — surface bind failures
  // here instead of serving connection meta for a port nothing owns.
  await hub.ready

  // A function returned from onBeforeStartDevServer is a post-setup
  // callback, not a disposer; shutdown belongs to onCloseDevServer.
  api.onCloseDevServer(async () => {
    await deps.hooks.callHook('host:close')
    await hub.close()
  })
}

export { DEVFRAMES_HUB_BASE }
