import type { ComponentInstance } from '../../../../kernel/framework'
import { getHostClientContext } from '../../../../client/host-context'
import { warn } from '../../../../client/logger'
import { overlayState } from './state'

// Cache for story file existence checks
export const storyFileCache: Map<
  string,
  { hasStory: boolean; storyPath: string | null }
> = new Map()

export function setComponentRegistry(
  registry: Map<string, ComponentInstance>,
) {
  overlayState.componentRegistry = registry
}

// Check if a component has a story file
export async function checkStoryFile(
  componentPath: string,
): Promise<{ hasStory: boolean; storyPath: string | null }> {
  if (storyFileCache.has(componentPath)) {
    return storyFileCache.get(componentPath)!
  }

  try {
    const ctx = getHostClientContext()
    if (ctx?.rpc?.call) {
      const result = await ctx.rpc.call('component-highlighter:check-story', {
        componentPath,
      })
      storyFileCache.set(componentPath, result)
      return result
    }
  } catch (e) {
    warn('Failed to check story file:', e)
  }

  const defaultResult = { hasStory: false, storyPath: null }
  storyFileCache.set(componentPath, defaultResult)
  return defaultResult
}

// Invalidate story cache
export function invalidateStoryCache(componentPath: string) {
  storyFileCache.delete(componentPath)
}
