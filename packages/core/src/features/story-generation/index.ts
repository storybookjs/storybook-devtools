import { defineDevtoolsModule } from '../../kernel/module'
import { checkStory } from './rpc/check-story'
import { createStories } from './rpc/create-stories'
import { createStory } from './rpc/create-story'
import { visitStory } from './rpc/visit-story'

export const storyGenerationModule = defineDevtoolsModule({
  name: 'story-generation',
  rpc: [createStory, createStories, visitStory, checkStory],
  sharedState: {
    'pending-visit': { value: null },
  },
})

declare module 'devframe' {
  interface DevframeRpcClientFunctions {
    'component-highlighter:do-visit-story': (data: {
      relativeFilePath: string
      preferredStoryName?: string
    }) => void
    /** Server→client broadcast announcing a story file write finished (success or failure). */
    'component-highlighter:story-created': (data: {
      filePath: string
      componentName: string
      componentPath: string
      relativeFilePath?: string
      storyName: string
      isAppend: boolean
      skipNavigation?: boolean
    }) => void
  }

  interface DevframeRpcSharedStates {
    'component-highlighter:pending-visit': {
      value: {
        relativeFilePath: string
        preferredStoryName?: string
      } | null
    }
  }
}
