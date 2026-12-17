import type { Plugin } from 'vite'
import * as fs from 'fs'
import * as path from 'pathe'
import { createDevframeMountPlugin } from './devframe-mount'
import { applyViteConfig } from './config'
import {
  createHostState,
  resolveStorybookFramework,
  type CreateStorybookDevframeDeps,
} from '../../kernel/context'
import { createHostHooks } from '../../kernel/hooks'
import {
  createDebugLogger,
  resolveHostOptions,
  type StorybookDevtoolsOptions,
} from '../../kernel/options'
import { resolveModules } from '../../features'
import {
  createStoryIndexService,
  type StoryIndexService,
} from '../../features/story-index/service'
import {
  createComponentHighlighterUnplugin,
  getComponentHighlighterRuntimePaths,
  type ChDiagnostics,
  type ComponentHighlighterUnpluginHost,
} from '../../instrumentation/unplugin'

/**
 * Storybook DevTools for Vite. Returns the transform plugin and the
 * devframe mount plugin; Vite flattens plugin arrays.
 *
 * @example
 * ```ts
 * import { DevTools } from '@vitejs/devtools'
 * import { storybookDevtools } from '@storybook/experimental-devtools/vite'
 * import react from '@vitejs/plugin-react'
 * import { react as reactFramework } from '@storybook/experimental-devtools-react'
 *
 * export default defineConfig({
 *   plugins: [react(), DevTools(), storybookDevtools({ framework: reactFramework() })],
 * })
 * ```
 */
export function storybookDevtools(options: StorybookDevtoolsOptions): Plugin[] {
  const { framework } = options
  const logDebug = createDebugLogger(options.debugMode ?? false)
  const { devtoolsDockId, storybookUrl, force, writeStoryFiles, storiesDir, hookInjection, agents, agentRegistry, agentPageTools } =
    resolveHostOptions(options)
  const runtimePaths = getComponentHighlighterRuntimePaths(framework)

  // The plugin factory runs before Vite resolves `root` (a monorepo with
  // `root` set, or a Nuxt-driven Vite context, means `process.cwd()` is not
  // the app root). Built in `configResolved` below, once `config.root` is
  // known, instead of here — `.storybook` lookup, the scan fallback, and
  // every importPath-relative path the service produces depend on it.
  let storyIndexService: StoryIndexService | undefined
  let storybookFrameworkPromise: Promise<string> | undefined

  let isServe = false
  let resolvedBase = '/'
  // Mirrors Vite's `html.cspNonce` onto the inline devtools-hook <script>
  // so it survives a strict Content-Security-Policy.
  let cspNonce: string | undefined
  let chDiagnostics: ChDiagnostics | null = null

  // Shared by the transform hooks, the RPC handlers and the hub setup.
  // Fields unknown until the hub mounts are filled in there.
  const state = createHostState()

  const host: ComponentHighlighterUnpluginHost = {
    isServe: () => isServe,
    loadDevSource: async (absPath) => {
      if (!state.server) return null
      const transformed = await state.server.transformRequest(absPath)
      return transformed?.code ?? null
    },
    transformedComponents: state.transformedComponents,
    getDiagnostics: () => chDiagnostics,
    getBase: () => resolvedBase,
    onStoryFileChange: (filePath, event) =>
      storyIndexService?.invalidate(filePath, {
        removed: event === 'delete',
      }),
  }

  // unplugin carries the portable hooks (transform with Vite's `{ ssr }`
  // gate, resolveId, load); the Vite-only hooks are layered on below.
  const unpluginVitePlugin = createComponentHighlighterUnplugin(
    framework,
    options,
    host,
  ).vite() as Plugin

  const transformPlugin: Plugin = {
    ...unpluginVitePlugin,
    configResolved(config) {
      isServe = config.command === 'serve'
      resolvedBase = config.base || '/'
      cspNonce = (config as { html?: { cspNonce?: string } }).html?.cspNonce
      storyIndexService = createStoryIndexService({
        cwd: path.resolve(config.root),
        logDebug,
      })
      storybookFrameworkPromise = resolveStorybookFramework(
        storyIndexService,
        framework,
      )
    },
    config: (viteConfig) => applyViteConfig(viteConfig, framework, logDebug),
    configureServer(srv) {
      state.server = srv
      for (const file of [
        runtimePaths.runtimeHelperSourcePath,
        runtimePaths.runtimeModuleSourcePath,
      ]) {
        if (fs.existsSync(file)) srv.watcher.add(file)
      }
    },
    async closeBundle() {
      if (isServe) await deps.hooks.callHook('host:close')
    },
    transformIndexHtml() {
      // The 'entry' strategy delivers the hook through a module import;
      // injecting it here too would run it twice.
      if (hookInjection === 'entry') return
      if (!isServe && !force) return
      const snippet = framework.htmlHeadSnippet?.()
      if (!snippet) return
      return [
        {
          tag: 'script',
          attrs: {
            type: 'text/javascript',
            ...(cspNonce ? { nonce: cspNonce } : {}),
          },
          children: snippet,
          injectTo: 'head-prepend',
        },
      ]
    },
    handleHotUpdate(ctx) {
      if (ctx.file === runtimePaths.runtimeHelperSourcePath) {
        const mod = ctx.server.moduleGraph.getModuleById(
          runtimePaths.resolvedRuntimeHelperVirtualId,
        )
        return mod ? [mod] : []
      }
      if (ctx.file === runtimePaths.runtimeModuleSourcePath) {
        const mod = ctx.server.moduleGraph.getModuleById(
          runtimePaths.resolvedFrameworkVirtualModuleId,
        )
        return mod ? [mod] : []
      }
      return
    },
  }

  const modules = resolveModules(options.modules)
  // Constructed before configResolved; these getters are first read during
  // devframe setup, after the resolved Vite root initializes both services.
  const deps: CreateStorybookDevframeDeps = {
    framework,
    storybookUrl,
    writeStoryFiles,
    storiesDir,
    logDebug,
    state,
    modules,
    hooks: createHostHooks(modules),
    agents,
    agentRegistry,
    agentPageTools,
    get storybookFramework() {
      return (
        storybookFrameworkPromise ??
        Promise.resolve(framework.storybookFramework)
      )
    },
    get storyIndexService() {
      if (!storyIndexService) {
        throw new Error(
          '[component-highlighter] storyIndexService accessed before configResolved ran',
        )
      }
      return storyIndexService
    },
  }

  return [
    transformPlugin,
    createDevframeMountPlugin(
      deps,
      devtoolsDockId,
      (diagnostics) => {
        chDiagnostics = diagnostics
      },
      options.mcp,
    ),
  ]
}
