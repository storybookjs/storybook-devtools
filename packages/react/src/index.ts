import * as path from 'pathe'
import { createRequire } from 'module'
import {
  defineFramework,
  findPackageRoot,
  type FrameworkConfig,
} from '@storybook/experimental-devtools/internal'
import { transform, detectReact, VIRTUAL_MODULE_ID } from './transform'
import { getDevToolsHookScript } from './devtools-hook'
import { resolveReactDedupe } from './dedupe'

export interface ReactFrameworkOptions {
  /**
   * React Server Components mode: only modules with a `"use client"`
   * directive are instrumented. Server components never mount a client
   * fiber, so tagging them is useless and would pull the client runtime
   * into the server module graph. Use this for RSC frameworks such as
   * TanStack Start.
   * @default false
   */
  rsc?: boolean
  /**
   * Whether to add `react`/`react-dom` to the bundler's dedupe list.
   *
   * The runtime's `react-element-to-jsx-string` resolves this package's
   * React. When its major differs from the app's, the library rejects the
   * app's elements and prop serialization degrades to a "Failed to
   * serialize" placeholder. Deduping forces a single React.
   *
   * - `'auto'`: dedupe only when a React major mismatch is detected.
   * - `true`: always dedupe.
   * - `false`: never; a detected mismatch logs a warning. Use this only if
   *   you intentionally run several React copies (module federation).
   *
   * @default 'auto'
   */
  dedupe?: boolean | 'auto'
}

const packageRoot = findPackageRoot(import.meta.url)

export function react(options: ReactFrameworkOptions = {}): FrameworkConfig {
  const { rsc = false, dedupe = 'auto' } = options
  return defineFramework({
    name: 'react',
    displayName: 'React',
    extensions: ['.tsx', '.jsx'],
    detect: detectReact,
    transform: (code, id, transformOptions) =>
      transform(code, id, { ...transformOptions, rsc }),
    runtime: {
      virtualModuleId: VIRTUAL_MODULE_ID,
      source: path.join(packageRoot, 'src', 'runtime-module.ts'),
      built: path.join(packageRoot, 'dist', 'runtime-module.mjs'),
    },
    storybookFramework: '@storybook/react-vite',
    storyFileExtension: 'tsx',
    loadStoryGenerator: async () => (await import('./story-generator')).generateStory,
    htmlHeadSnippet: getDevToolsHookScript,
    bundlerConfig: ({ appRoot, logDebug }) => {
      // react-element-to-jsx-string and react-is are CJS-only dependencies
      // of this package, not the app's: point the runtime's imports here.
      const require = createRequire(import.meta.url)
      const { shouldDedupe } = resolveReactDedupe({
        appRoot,
        dedupeReact: dedupe,
        logDebug,
      })
      return {
        alias: {
          'react-element-to-jsx-string/dist/esm/index.js': require.resolve(
            'react-element-to-jsx-string/dist/esm/index.js',
          ),
          'react-is': require.resolve('react-is'),
        },
        optimizeDeps: ['react-element-to-jsx-string/dist/esm/index.js', 'react-is'],
        dedupe: shouldDedupe ? ['react', 'react-dom'] : [],
      }
    },
  })
}

export { transform, detectReact, VIRTUAL_MODULE_ID } from './transform'
export type { ReactTransformOptions } from './transform'
export { getDevToolsHookScript } from './devtools-hook'
