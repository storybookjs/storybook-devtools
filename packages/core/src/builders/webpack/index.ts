import type { FrameworkConfig } from '../../kernel/framework'
import type { ComponentHighlighterOptions } from '../../kernel/options'
import {
  createComponentHighlighterUnplugin,
  type ComponentHighlighterUnpluginHost,
} from '../../instrumentation/unplugin'
import {
  createVirtualSchemeWebpackPlugin,
  type RawResolveLoadPlugin,
} from './virtual-scheme-plugin'

/**
 * webpack plugins for component instrumentation: the unplugin transform and
 * the `virtual:` scheme relay webpack needs to load its virtual modules.
 */
export function createWebpackInstrumentation(
  framework: FrameworkConfig,
  options: ComponentHighlighterOptions,
  host: ComponentHighlighterUnpluginHost,
): unknown[] {
  const unplugin = createComponentHighlighterUnplugin(framework, options, host)
  return [
    unplugin.webpack(),
    // The same resolveId/load hooks the Vite builder drives, called
    // directly to relay "virtual:" scheme requests.
    createVirtualSchemeWebpackPlugin(unplugin.vite() as RawResolveLoadPlugin),
  ]
}
