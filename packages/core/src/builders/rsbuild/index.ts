/**
 * Rsbuild builder: rspack instrumentation through the unplugin core, plus
 * the devframes hub mounted on the dev server. The devtools hook and the
 * hub's embedded-dock bootstrap are delivered as HTML head tags.
 */
import type { RsbuildPlugin, RsbuildPluginAPI } from '@rsbuild/core'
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
import { createStoryIndexService } from '../../features/story-index/service'
import {
  createComponentHighlighterUnplugin,
  type ChDiagnostics,
  type ComponentHighlighterUnpluginHost,
} from '../../instrumentation/unplugin'
import { resolveFrameworkBundlerConfig } from '../shared/framework-bundler'
import { DEVFRAMES_HUB_BASE, mountRsbuildHub } from './hub'

export interface StorybookDevtoolsRsbuildOptions extends StorybookDevtoolsOptions {
  /**
   * Gate browser clients behind devframe's interactive OTP auth. `false`
   * trusts every localhost connection (single-user dev / E2E).
   * @default true
   */
  clientAuth?: boolean
}

/**
 * @example
 * ```ts
 * import { storybookDevtoolsRsbuild } from '@storybook/experimental-devtools/rsbuild'
 * import { react } from '@storybook/experimental-devtools-react'
 *
 * export default defineConfig({
 *   plugins: [pluginReact(), storybookDevtoolsRsbuild({ framework: react() })],
 * })
 * ```
 */
export function storybookDevtoolsRsbuild(
  options: StorybookDevtoolsRsbuildOptions,
): RsbuildPlugin {
  const { framework, clientAuth = true, ...pluginOptions } = options
  const logDebug = createDebugLogger(pluginOptions.debugMode ?? false)
  const { devtoolsDockId, storybookUrl, force, writeStoryFiles, storiesDir, hookInjection, agents, agentRegistry, agentPageTools } =
    resolveHostOptions(pluginOptions)

  let isServe = false
  let chDiagnostics: ChDiagnostics | null = null
  const state = createHostState()

  return {
    name: 'rsbuild-plugin-storybook-devtools',
    setup(api: RsbuildPluginAPI) {
      const storyIndexService = createStoryIndexService({
        cwd: api.context.rootPath,
        logDebug,
      })

      // No `loadDevSource`: rspack has no equivalent of Vite's
      // `server.transformRequest`, so the built runtime files are served.
      const host: ComponentHighlighterUnpluginHost = {
        isServe: () => isServe,
        transformedComponents: state.transformedComponents,
        getDiagnostics: () => chDiagnostics,
        onStoryFileChange: (filePath, event) =>
          storyIndexService.invalidate(filePath, {
            removed: event === 'delete',
          }),
      }

      const unplugin = createComponentHighlighterUnplugin(
        framework,
        pluginOptions,
        host,
      )

      const modules = resolveModules(pluginOptions.modules)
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
        // Kicked off now, awaited by the handlers that need it.
        storybookFramework: resolveStorybookFramework(
          storyIndexService,
          framework,
        ),
        storyIndexService,
      }

      api.modifyRspackConfig((config, utils) => {
        isServe = utils.isDev
        config.plugins ??= []
        config.plugins.push(unplugin.rspack())
      })

      api.modifyHTMLTags(({ headTags, bodyTags }) => {
        // The 'entry' strategy delivers the hook through a module import.
        if (hookInjection === 'html' && (isServe || force)) {
          const snippet = framework.htmlHeadSnippet?.()
          if (snippet) {
            // Entry scripts are deferred; an inline head script is not, so
            // this runs before the renderer registers wherever it lands.
            headTags.unshift({
              tag: 'script',
              attrs: { type: 'text/javascript' },
              children: snippet,
            })
          }
        }
        if (isServe) {
          headTags.push({
            tag: 'script',
            attrs: { type: 'module', src: `${DEVFRAMES_HUB_BASE}embedded.js` },
          })
        }
        return { headTags, bodyTags }
      })

      api.onBeforeStartDevServer(async ({ server }) => {
        await mountRsbuildHub({
          api,
          server,
          deps,
          devtoolsDockId,
          clientAuth,
          mcp: pluginOptions.mcp ?? {},
          onDiagnostics: (diagnostics) => {
            chDiagnostics = diagnostics
          },
        })
      })

      const { alias, dedupe } = resolveFrameworkBundlerConfig(
        framework,
        api.context.rootPath,
        logDebug,
      )
      if (Object.keys(alias).length || dedupe.length) {
        api.modifyRsbuildConfig((config) => {
          config.resolve ??= {}
          // rspack consumes CJS natively, so aliases need no pre-bundling.
          // A function or array alias is the consumer's own resolution
          // chain; augmenting it safely isn't possible, so leave it alone.
          const currentAlias = config.resolve.alias
          if (
            Object.keys(alias).length &&
            typeof currentAlias !== 'function' &&
            !Array.isArray(currentAlias)
          ) {
            config.resolve.alias = { ...currentAlias, ...alias }
          }
          if (dedupe.length) {
            config.resolve.dedupe = Array.from(
              new Set([...(config.resolve.dedupe ?? []), ...dedupe]),
            )
          }
        })
      }
    },
  }
}

export default storybookDevtoolsRsbuild
