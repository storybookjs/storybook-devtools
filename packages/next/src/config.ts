import {
  createWebpackInstrumentation,
  type ComponentHighlighterUnpluginHost,
  type FrameworkConfig,
} from '@storybook/experimental-devtools/internal'
import { nextFramework } from './framework'
import { getGlobalState, getStoryIndexService } from './global-state'
import { composeNextHookScript } from './hook-script'
import { resolveNextOptions, type NextComponentHighlighterOptions } from './options'

const SERVER_EXTERNAL_PACKAGES = [
  '@storybook/experimental-devtools',
  '@storybook/experimental-devtools-react',
  '@storybook/experimental-devtools-next',
  'devframe',
  '@devframes/next',
  '@devframes/hub',
  '@devframes/hub-ui',
  '@devframes/plugin-terminals',
  // unplugin's own top-level code resolves its webpack loader paths via
  // `import.meta.dirname` — a Node-native ESM field webpack's module
  // wrapper doesn't populate when it bundles (rather than externalizes) the
  // module, which throws before any of this package's own code runs.
  'unplugin',
  'unplugin-utils',
  'webpack-virtual-modules',
]

interface NextWebpackConfig {
  plugins?: unknown[]
}

interface NextWebpackContext {
  dev: boolean
  isServer: boolean
  nextRuntime?: string
}

type NextWebpackFn = (
  config: NextWebpackConfig,
  context: NextWebpackContext,
) => NextWebpackConfig

export interface NextConfigWebpackShape {
  skipTrailingSlashRedirect?: boolean
  webpack?: NextWebpackFn
  serverExternalPackages?: string[]
}

/**
 * `next.config.ts` composer. Dev-only instrumentation: pushes the
 * component-highlighter webpack plugin onto the client compilation only
 * (`context.dev && !context.isServer`) — the runtime module uses
 * browser-only APIs and would crash under Node or the edge runtime.
 *
 * Turbopack has no unplugin adapter; when `next dev` runs under Turbopack
 * (`process.env.TURBOPACK`) this prints one warning and otherwise no-ops —
 * it never crashes the build.
 */
export function withStorybookDevtools(
  options: NextComponentHighlighterOptions = {},
) {
  if (process.env['TURBOPACK']) {
    console.warn(
      '[component-highlighter] Turbopack is not supported — there is no unplugin ' +
        'adapter for it. Run `next dev` without `--turbopack` (Next 15), or pass ' +
        '`--webpack` explicitly on majors where Turbopack is the default (Next 16+). ' +
        'The app runs normally; component instrumentation is just skipped.',
    )
  }

  const resolved = resolveNextOptions(options)
  const globalState = getGlobalState()
  globalState.resolvedOptions = resolved

  const framework: FrameworkConfig = {
    ...nextFramework({ rsc: resolved.rsc }),
    htmlHeadSnippet: () =>
      composeNextHookScript({
        base: resolved.base,
        mountEmbeddedDock: resolved.mountEmbeddedDock,
      }),
  }

  const storyIndexService = getStoryIndexService(globalState)

  const host: ComponentHighlighterUnpluginHost = {
    isServe: () => true,
    transformedComponents: globalState.state.transformedComponents,
    getDiagnostics: () => globalState.diagnostics,
    onStoryFileChange: (filePath, event) =>
      storyIndexService.invalidate(filePath, { removed: event === 'delete' }),
  }

  // Next serves no HTML to transform, so the hook always rides an entry.
  const plugins = createWebpackInstrumentation(
    framework,
    {
      storybookUrl: resolved.storybookUrl,
      ...(resolved.include ? { include: resolved.include } : {}),
      ...(resolved.exclude ? { exclude: resolved.exclude } : {}),
      force: resolved.force,
      debugMode: resolved.debugMode,
      hookInjection: 'entry',
      entry: resolved.entry,
    },
    host,
  )

  return function configureNextConfig<T extends NextConfigWebpackShape>(
    nextConfig: T = {} as T,
  ): T {
    const userWebpack = nextConfig.webpack

    const composedWebpack: NextWebpackFn = (config, context) => {
      let cfg = userWebpack ? (userWebpack(config, context) ?? config) : config
      if (context.dev && !context.isServer && context.nextRuntime !== 'edge') {
        cfg = {
          ...cfg,
          plugins: [...(cfg.plugins ?? []), ...plugins],
        }
      }
      return cfg
    }

    const existingExternals = nextConfig.serverExternalPackages ?? []
    const serverExternalPackages = Array.from(
      new Set([...existingExternals, ...SERVER_EXTERNAL_PACKAGES]),
    )

    return {
      ...nextConfig,
      webpack: composedWebpack,
      serverExternalPackages,
      // Next's trailing-slash normalization 308s `<base><id>/` to the
      // slashless URL before the hub route handler runs, breaking the panel
      // SPA's base-relative asset resolution. Skip it unless the app pinned
      // a value; route handlers here accept both forms.
      skipTrailingSlashRedirect: nextConfig.skipTrailingSlashRedirect ?? true,
    } as T
  }
}
