import { compareVersions } from '../../instrumentation/storybook-peer'
import { resolveStorybookCommand } from '../storybook-process/launch'
import type { StorybookProjectInfo } from '../story-index/storybook-project'

/** First release serving the skills named below. */
const SKILLS_VERSION = '11.0.0'

/**
 * The workflow Storybook prescribes for agents, pointing at the skills its CLI
 * serves. Each skill is read from the installed Storybook, so it matches the
 * project's version and framework. `null` when the project has none to serve.
 */
export async function describeStorybookWorkflow({ cwd, project, version, logDebug }: {
  cwd: string
  project: Pick<StorybookProjectInfo, 'addons'> | null
  version: string | undefined
  logDebug: (...args: unknown[]) => void
}): Promise<string | null> {
  if (!project || !version || compareVersions(version, SKILLS_VERSION) < 0) return null

  const { command, args } = await resolveStorybookCommand({ cwd, args: [], logDebug })
  const storybook = [command, ...args].join(' ')
  const hasTests = project.addons.some(addon => addon.includes('@storybook/addon-vitest'))
  const steps = [
    `Before editing any file, run \`${storybook} skills component-docs\` and \`${storybook} skills write-stories\`, each in its own command, and follow each one at its step.`,
    'Reuse documented components, and give every component you create or change its stories.',
    ...(hasTests
      ? [`Run \`${storybook} skills test-stories\` and follow it to test the affected stories. Fix failures.`]
      : []),
    `After a user-visible change, offer a review of the changed components. Only if the user wants it, follow \`${storybook} skills ui-review\`.`,
  ]
  return [
    'This project uses Storybook. For every UI change (a component, story, style, theme or design token), follow its skills:',
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    `Run these from ${cwd}. If they mention \`npx storybook\`, use \`${storybook}\` instead.`,
  ].join('\n')
}
