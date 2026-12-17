import { defineRpcFunction } from 'devframe'
import { getStorybookDevframeContext } from '../../../kernel/context'
import { findStoryPath } from '../../story-index/find-story-path'

export const checkStory = defineRpcFunction({
  name: 'check-story',
  type: 'query',
  setup: (ctx) => {
    const { storyIndexService } = getStorybookDevframeContext(ctx)
    return {
      handler: async (arg: { componentPath: string }) => {
        const componentPath = arg?.componentPath
        if (!componentPath) {
          return { hasStory: false, storyPath: null }
        }

        const storyPath = await findStoryPath(storyIndexService, componentPath)
        return { hasStory: !!storyPath, storyPath }
      },
    }
  },
})
