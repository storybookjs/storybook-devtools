import * as path from 'pathe'
import type { UserConfig } from 'vite'
import type { FrameworkConfig } from '../../kernel/framework'
import { resolveFrameworkBundlerConfig } from '../shared/framework-bundler'

const PACKAGE = '@storybook/experimental-devtools'

/** Vite config the client runtime and the framework runtime need. */
export function applyViteConfig(
  viteConfig: UserConfig,
  framework: FrameworkConfig,
  logDebug: (...args: unknown[]) => void,
): void {
  viteConfig.optimizeDeps ??= {}
  // Exclude our client modules from dep optimization – they are ESM and
  // don't need pre-bundling. Including them causes unnecessary dep
  // re-optimization on first load.
  viteConfig.optimizeDeps.exclude ??= []
  viteConfig.optimizeDeps.exclude.push(
    `${PACKAGE}/client/vite-devtools`,
    `${PACKAGE}/client/listeners`,
    `${PACKAGE}/client/overlay`,
  )

  // @testing-library/dom and aria-query are CJS-only packages. Pre-bundle
  // them so Vite handles the CJS→ESM conversion and named imports work.
  // The `<pkg> > <dep>` form resolves them from this package's
  // node_modules: with pnpm's isolated store they are not hoisted into the
  // consumer's, so a bare specifier fails to resolve.
  viteConfig.optimizeDeps.include ??= []
  viteConfig.optimizeDeps.include.push(
    `${PACKAGE} > @testing-library/dom`,
    `${PACKAGE} > @testing-library/dom > aria-query`,
  )

  // The client modules above are excluded from optimization, so Vite never
  // crawls them at startup and never discovers their third-party imports.
  // Without this, those deps are found lazily when DevTools connects,
  // triggering a mid-session re-optimization + full page reload in every
  // consuming app. Pre-declare them so they are bundled at server startup.
  viteConfig.optimizeDeps.include.push(
    `${PACKAGE} > xstate`,
    `${PACKAGE} > nanoevents`,
    `${PACKAGE} > @medv/finder`,
    `${PACKAGE} > dom-accessibility-api`,
    // Imported by the client through `shared/story-matching`. `storybook`
    // is the consumer's own peer dependency, so the bare specifier
    // resolves from the app root.
    'storybook/internal/csf/csf-utils',
  )

  const appRoot = (viteConfig.root && path.resolve(viteConfig.root)) || process.cwd()
  const { alias, optimizeDeps, dedupe } = resolveFrameworkBundlerConfig(
    framework,
    appRoot,
    logDebug,
  )

  // Aliases rather than a resolveId hook: aliases apply before the dep
  // optimizer's lookup, so Vite pre-bundles the target. A resolveId hook
  // returning an absolute path bypasses that and serves raw CJS.
  if (Object.keys(alias).length) {
    viteConfig.resolve ??= {}
    type AliasEntry = { find: string | RegExp; replacement: string }
    const existing: AliasEntry[] = Array.isArray(viteConfig.resolve.alias)
      ? [...viteConfig.resolve.alias]
      : Object.entries(viteConfig.resolve.alias ?? {}).map(
          ([find, replacement]) => ({ find, replacement }),
        )
    viteConfig.resolve.alias = [
      ...existing,
      ...Object.entries(alias).map(([find, replacement]) => ({ find, replacement })),
    ]
  }
  viteConfig.optimizeDeps.include.push(...optimizeDeps)

  if (dedupe.length) {
    viteConfig.resolve ??= {}
    viteConfig.resolve.dedupe ??= []
    for (const dep of dedupe) {
      if (!viteConfig.resolve.dedupe.includes(dep)) {
        viteConfig.resolve.dedupe.push(dep)
      }
    }
  }
}
