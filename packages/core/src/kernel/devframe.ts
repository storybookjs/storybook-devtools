/**
 * Storybook devframe definition. Registers each module's RPC surface and
 * shared state on the devframe-level `DevframeNodeContext`. Hub-only
 * surfaces (docks, terminals, messages, commands) are registered by
 * `registerStorybookHubSurfaces` in `./hub`.
 */
import * as fs from 'fs'
import * as path from 'pathe'
import { defineDevframe } from 'devframe'
import {
  setStorybookDevframeContext,
  type CreateStorybookDevframeDeps,
} from './context'
import { resolveProjectRootSync } from '../features/story-index/storybook-project'
import { PANEL_DOCK, STORYBOOK_ICON } from './dock-group'
import { findPackageRoot } from './package-root'

// Downstream hosts and the public `./devframe` entry import these from here.
export type {
  StorybookDevframeState,
  CreateStorybookDevframeDeps,
} from './context'

/**
 * Build the `storybook-devtools` devframe: the plugin's RPC surface, shared
 * state, and the panel's client assets. Mounted into Vite DevTools by
 * `createPluginFromDevframe` in `builders/vite/devframe-mount.ts`, and by the
 * Rsbuild and Next hubs.
 */
export function createStorybookDevframe(deps: CreateStorybookDevframeDeps) {
  const packageRoot = findPackageRoot(import.meta.url)
  const repositoryRoot = resolveProjectRootSync()
  const pkg = JSON.parse(
    fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf-8'),
  ) as {
    version: string
    name: string
    homepage: string
    description: string
  }

  // A stale dist/panel (built before the devframe mount, or missing) makes
  // the panel dock render an empty transparent page with no error anywhere —
  // fail loudly here instead.
  const clientAssetsDir = path.join(packageRoot, 'dist', 'panel')
  try {
    const indexHtml = fs.readFileSync(
      path.join(clientAssetsDir, 'index.html'),
      'utf-8',
    )
    if (!/(?:src|href)="\.\//.test(indexHtml)) {
      console.warn(
        '[storybook-devtools] dist/panel is stale: its asset URLs are not ' +
          'relative to the panel mount base, so the panel will render ' +
          'empty. Rebuild the package (pnpm build).',
      )
    }
  } catch {
    console.warn(
      '[storybook-devtools] dist/panel/index.html not found — build the ' +
        'package (pnpm build) or the panel dock will render empty.',
    )
  }

  return defineDevframe({
    id: 'storybook-devtools',
    name: 'Storybook',
    version: pkg.version,
    packageName: pkg.name,
    homepage: pkg.homepage,
    description: pkg.description,
    importMetaUrl: import.meta.url,
    icon: STORYBOOK_ICON,
    clientAssets: clientAssetsDir,
    dock: PANEL_DOCK,
    // Host-level open-in-editor / reveal-in-finder wire service, shipped as
    // a dependency so it resolves on every host. Clients feature-detect via
    // `rpc.services.has('@devframes/service-open')` — the panel and overlay
    // prefer it over Vite's `/__open-in-editor`, which non-Vite hosts lack.
    // The service only opens paths under the host's workspace root, but
    // registered component paths are fully resolved: with symlinked source
    // trees or sibling workspace packages they land outside the app's own
    // directory, so allow the whole repository as an extra root.
    services: [
      {
        package: '@devframes/service-open',
        options: { roots: repositoryRoot ? [repositoryRoot] : [] },
      },
    ],
    setup(ctx) {
      setStorybookDevframeContext(ctx, deps)
      const scope = ctx.scope('component-highlighter')
      // devframe shared state is immer-backed and object-only: scalar or
      // nullable states carry their payload in a `{ value }` envelope.
      for (const module of deps.modules) {
        for (const [name, initialValue] of Object.entries(module.sharedState ?? {})) {
          // Each context owns its state; the module's value is only a template.
          scope.rpc.sharedState(name, { initialValue: structuredClone(initialValue) })
        }
        for (const fn of module.rpc ?? []) {
          scope.rpc.register(fn)
        }
      }
      for (const module of deps.modules) {
        module.setup?.(ctx, deps)
      }
    },
  })
}
