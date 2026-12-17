import { getHostClientContext } from '../../../../client/host-context'
import { findStoryCandidates } from '../../../../shared/story-matching'
import type { ComponentInstance } from '../../../../kernel/framework'
import type { StoryPreviews } from '../context-menu/stories-section'

/** The component's stories in the running Storybook. */
export async function loadStoryPreviews({ meta }: ComponentInstance): Promise<StoryPreviews> {
  const rpc = getHostClientContext()?.rpc
  if (!rpc?.call) return { status: 'stopped' }
  const { running, startFailure } = await rpc.call('component-highlighter:storybook-status')
  if (!running) return { status: startFailure ? 'failed' : 'stopped' }
  const [{ storybookUrl }, index] = await Promise.all([
    rpc.call('component-highlighter:get-config'),
    rpc.call('component-highlighter:storybook-index'),
  ])
  const stories = findStoryCandidates(
    index.entries ?? {},
    meta.relativeFilePath || meta.filePath,
    meta.componentName,
  )
  return {
    status: 'running',
    stories: stories.map(({ id, name }) => ({
      name: name ?? id,
      url: `${storybookUrl}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&shortcuts=false&singleStory=true`,
    })),
  }
}

export async function startStorybook(): Promise<void> {
  await getHostClientContext()?.rpc?.call('component-highlighter:start-storybook')
}
