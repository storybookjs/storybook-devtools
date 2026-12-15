import * as path from 'pathe'
import {
  defineFramework,
  findPackageRoot,
  type FrameworkConfig,
} from '@storybook/experimental-devtools/internal'
import { transform, detectVue, VIRTUAL_MODULE_ID } from './transform'
import { getDevToolsHookScript } from './devtools-hook'

const packageRoot = findPackageRoot(import.meta.url)

export function vue(): FrameworkConfig {
  return defineFramework({
    name: 'vue',
    displayName: 'Vue',
    extensions: ['.vue'],
    detect: detectVue,
    transform,
    runtime: {
      virtualModuleId: VIRTUAL_MODULE_ID,
      source: path.join(packageRoot, 'src', 'runtime-module.ts'),
      built: path.join(packageRoot, 'dist', 'runtime-module.mjs'),
    },
    storybookFramework: '@storybook/vue3-vite',
    storyFileExtension: 'ts',
    loadStoryGenerator: async () => (await import('./story-generator')).generateStory,
    htmlHeadSnippet: getDevToolsHookScript,
  })
}

export { transform, detectVue, VIRTUAL_MODULE_ID } from './transform'
export { getDevToolsHookScript } from './devtools-hook'
