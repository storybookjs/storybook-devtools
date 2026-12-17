import { defineCommand } from '@devframes/hub'
import { defineDevtoolsModule } from '../../kernel/module'
import type { SerializedRegistryInstance } from '../../shared/registry'
import { openPanelTab } from '../navigation/open-panel-tab'
import type { ComponentStoryData } from '../story-generation/rpc/create-story'
import { collectCoverage } from './dashboard'
import { getCoverage } from './rpc/get-coverage'
import { highlightCoverageBatch } from './rpc/highlight-coverage-batch'
import { highlightCoverageInstances } from './rpc/highlight-coverage-instances'

export const coverageModule = defineDevtoolsModule({
  name: 'coverage',
  rpc: [getCoverage, highlightCoverageInstances, highlightCoverageBatch],
  setupHub({ ctx, host }) {
    const { storyIndexService, state } = host

    ctx.commands.register(
      defineCommand({
        id: 'storybook:create-missing-stories',
        title: 'Write Stories for Missing Components',
        description:
          'Generate story files for all visible components without stories',
        icon: 'ph:file-plus-duotone',
        category: 'Storybook',
        handler: async () => {
          const coverage = await collectCoverage(
            storyIndexService,
            state.transformedComponents,
          )
          const uncovered = coverage.entries.filter((e) => !e.hasStory)
          if (uncovered.length === 0) {
            state.notifications.notify({
              message: 'All components already have stories',
              level: 'success',
              toast: true,
              autoDismissMs: 3000,
              category: 'story-creation',
            })
            return
          }

          const registryStore = await ctx.rpc.sharedState.get(
            'component-highlighter:registry',
          )
          const stories: ComponentStoryData[] = []
          for (const entry of uncovered) {
            const allInstances = registryStore.value()
            const instances = (
              allInstances as SerializedRegistryInstance[]
            ).filter(
              (inst) => inst.meta.filePath === entry.filePath && inst.isConnected,
            )
            if (instances.length === 0) continue

            // One story per distinct set of props.
            const seen = new Set<string>()
            for (const inst of instances) {
              const fp = inst.serializedProps
                ? JSON.stringify(inst.serializedProps)
                : '{}'
              if (seen.has(fp)) continue
              seen.add(fp)

              stories.push({
                meta: inst.meta,
                ...(inst.serializedProps !== undefined ? { serializedProps: inst.serializedProps } : {}),
              })
            }
          }

          await ctx.rpc.invokeLocal('component-highlighter:create-stories', stories)
          openPanelTab(ctx, 'coverage')
        },
      }),
    )

    ctx.commands.register(
      defineCommand({
        id: 'storybook:see-coverage',
        title: 'See Component Coverage',
        description:
          'Open the coverage dashboard showing story status for all components',
        icon: 'ph:chart-bar-duotone',
        category: 'Storybook',
        handler: () => {
          openPanelTab(ctx, 'coverage')
        },
      }),
    )
  },
})

declare module 'devframe' {
  interface DevframeRpcClientFunctions {
    'component-highlighter:do-highlight-coverage': (
      data: { componentName: string; hasStory: boolean } | null,
    ) => void
    'component-highlighter:do-highlight-coverage-batch': (
      data: Array<{ componentName: string; hasStory: boolean }>,
    ) => void
  }
}
