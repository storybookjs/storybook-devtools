import * as path from 'pathe'
import { createRequire } from 'module'

/**
 * webpack5 treats any bare import specifier shaped like a URI
 * (`letter+alnum...:` before the first `/`/`?`/`#`) as having a "scheme",
 * and resolves it through `NormalModuleFactory.hooks.resolveForScheme`
 * instead of the normal enhanced-resolve resolver chain — bypassing the
 * `resolver.hooks.resolve` tap unplugin's webpack adapter installs for its
 * `resolveId` hook entirely. The portable core's virtual module ids all use
 * the Vite/Rollup `virtual:...` convention, so under webpack every one of
 * them (`virtual:component-highlighter/devtools-hook`,
 * `.../runtime`, `.../runtime-helpers`, `.../vue-runtime`) is misread as an
 * unhandled URI scheme and fails with `UnhandledSchemeError` before
 * `resolveId` ever runs.
 *
 * This registers a `resolveForScheme.for('virtual')` handler that relays the
 * request through the SAME `resolveId`/`load` hooks the Vite adapter uses
 * (obtained from the same unplugin instance's `.vite()` output — a plain,
 * bundler-agnostic pair of functions), then writes the result into a real,
 * scheme-less file path via `webpack-virtual-modules` so webpack's normal
 * (unhandled-scheme-free) read path takes over. Content is never
 * reimplemented here — only relayed.
 */
interface WebpackResourceData {
  resource: string
  path?: string
  query?: string
  fragment?: string
  context?: string
}

interface WebpackNormalModuleFactoryLike {
  hooks: {
    resolveForScheme: {
      for: (scheme: string) => {
        tapPromise: (
          name: string,
          fn: (resourceData: WebpackResourceData) => Promise<void>,
        ) => void
      }
    }
  }
}

interface WebpackCompilerLike {
  options: { context?: string }
  hooks: {
    compilation: {
      tap: (
        name: string,
        fn: (
          compilation: unknown,
          args: { normalModuleFactory: WebpackNormalModuleFactoryLike },
        ) => void,
      ) => void
    }
  }
}

export interface RawResolveLoadPlugin {
  resolveId?: (
    id: string,
    importer: string | undefined,
    opts: { isEntry: boolean },
  ) => unknown
  load?: (id: string) => unknown
}

const VIRTUAL_SCHEME = 'virtual'
const VIRTUAL_SCHEME_DIR = '_component_highlighter_virtual_'

export function createVirtualSchemeWebpackPlugin(rawPlugin: RawResolveLoadPlugin): {
  apply: (compiler: WebpackCompilerLike) => void
} {
  return {
    apply(compiler) {
      const require_ = createRequire(import.meta.url)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const VirtualModulesPluginCtor = require_('webpack-virtual-modules') as new () => {
        writeModule: (filePath: string, contents: string) => void
        apply: (compiler: unknown) => void
      }
      const vfs = new VirtualModulesPluginCtor()
      vfs.apply(compiler)

      compiler.hooks.compilation.tap(
        'component-highlighter-virtual-scheme',
        (_compilation, { normalModuleFactory }) => {
          normalModuleFactory.hooks.resolveForScheme
            .for(VIRTUAL_SCHEME)
            .tapPromise(
              'component-highlighter-virtual-scheme',
              async (resourceData) => {
                if (!rawPlugin.resolveId) return
                const resolved = await rawPlugin.resolveId(
                  resourceData.resource,
                  undefined,
                  { isEntry: false },
                )
                const resolvedId =
                  typeof resolved === 'string'
                    ? resolved
                    : ((resolved as { id?: string } | null)?.id ?? null)
                if (!resolvedId || !rawPlugin.load) return

                const loaded = await rawPlugin.load(resolvedId)
                const code =
                  typeof loaded === 'string'
                    ? loaded
                    : ((loaded as { code?: string } | null)?.code ?? '')

                const virtualPath = path.join(
                  compiler.options.context ?? process.cwd(),
                  VIRTUAL_SCHEME_DIR,
                  `${encodeURIComponent(resolvedId)}.js`,
                )
                vfs.writeModule(virtualPath, code)

                resourceData.path = virtualPath
                resourceData.query = ''
                resourceData.fragment = ''
                resourceData.resource = virtualPath
                resourceData.context = path.dirname(virtualPath)
              },
            )
        },
      )
    },
  }
}
