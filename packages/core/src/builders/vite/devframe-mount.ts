import type { Plugin } from 'vite'
import { createPluginFromDevframe } from '@vitejs/devtools-kit/node'
import type { KitNodeContext } from '@vitejs/devtools-kit'
import type { CreateStorybookDevframeDeps } from '../../kernel/context'
import { createStorybookDevframe } from '../../kernel/devframe'
import { registerStorybookHubSurfaces } from '../../kernel/hub'
import type { ChDiagnostics } from '../../instrumentation/diagnostics'
import { runtimeMcpMiddleware } from '../../features/mcp/node/middleware'
import { createRuntimeMcp } from '../../features/mcp/node/server'
import type { RuntimeMcpOptions } from '../../features/mcp/types'

/** Mounts the devframe into Vite DevTools and registers its hub surfaces. */
export function createDevframeMountPlugin(
  deps: CreateStorybookDevframeDeps,
  devtoolsDockId: string,
  onDiagnostics: (diagnostics: ChDiagnostics | null) => void,
  mcpOptions: RuntimeMcpOptions | false = {},
): Plugin {
  const definition = createStorybookDevframe(deps)

  // Kit-only setup runs against the kit-augmented `KitNodeContext`, after
  // the devframe-level setup.
  const kitSetup = async (ctx: KitNodeContext) => {
    if (mcpOptions && ctx.viteServer) {
      const mcp = await createRuntimeMcp(ctx, mcpOptions)
      ctx.viteServer.middlewares.use(runtimeMcpMiddleware(async () => mcp))
      ctx.viteServer.httpServer?.once('close', () => {
        void mcp.dispose()
      })
    }
    // The kit advertises Vite's `/@id/{specifier}` client-module-resolution
    // template only when it creates the devtools hub, after every plugin's
    // devtools setup — too late for the registration-time check on a
    // bare-specifier action dock (DF8111). Pre-seed the same value; the hub
    // later overwrite-assigns it identically.
    if (ctx.viteServer) {
      ctx.staticConfig.dock ??= { clientModuleResolution: '/@id/{specifier}' }
    }
    const { diagnostics } = registerStorybookHubSurfaces(ctx, {
      devtoolsDockId,
      dockClientScript: {
        importFrom: '@storybook/experimental-devtools/client/vite-devtools',
        importName: 'default',
      },
    })
    onDiagnostics(diagnostics)
  }

  // Vite's Messages plugin already provides the open service. In devframe
  // 1.1.0, sequential ctx.install() calls after services.ready() can race
  // their asynchronous service imports and register the same RPC twice
  // (DF0021). Reuse the host service; without Vite's built-ins, clients
  // already fall back to Vite's /__open-in-editor endpoint. Other hosts
  // collect the definition's service before their shared ready barrier.
  return createPluginFromDevframe(
    { ...definition, services: [] },
    { setup: kitSetup },
  ) as Plugin
}
