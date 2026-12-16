import { defineDevtoolsModule } from '../../kernel/module'
import { storybookIndex } from './rpc/storybook-index'

export const storyIndexModule = defineDevtoolsModule({
  name: 'story-index',
  rpc: [storybookIndex],
  hooks: {
    // Covers hosts without watch-based invalidation, or a slower watcher.
    'story:written': ({ filePath }, host) => {
      host.storyIndexService.invalidate(filePath)
    },
  },
})
