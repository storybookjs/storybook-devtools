/**
 * Next.js integration (`next dev` with webpack, App Router). Turbopack has
 * no unplugin adapter, so instrumentation is skipped there with a warning.
 */
export { withStorybookDevtools, type NextConfigWebpackShape } from './config'
export {
  createStorybookDevtoolsRoute,
  type CreateStorybookDevtoolsRouteOptions,
} from './route'
export { createStorybookDevtoolsClientBundleRoute } from './client-bundle-route'
export { composeNextHookScript, getNextDevToolsHookScript } from './hook-script'
export { nextFramework } from './framework'
export {
  resolveNextOptions,
  type NextComponentHighlighterOptions,
} from './options'
export { PersistedComponentMap } from './persisted-component-map'
