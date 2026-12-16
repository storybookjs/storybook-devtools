/**
 * Devframe Entry Point
 *
 * Exports the `storybook-devtools` devframe definition for mounting into a
 * custom Vite DevTools host:
 * ```ts
 * import { createStorybookDevframe } from '@storybook/experimental-devtools/devframe'
 * ```
 */

export {
  createStorybookDevframe,
  type StorybookDevframeState,
  type CreateStorybookDevframeDeps,
} from './kernel/devframe'
// A custom host needs the modules and hooks the deps carry.
export { resolveModules } from './features'
export { createHostHooks } from './kernel/hooks'
