import { expect, it } from 'vitest'
import { describeStorybookWorkflow } from './storybook-skills'

const cwd = process.cwd()
const logDebug = (): void => {}

it('points at the skills through the project package manager', async () => {
  const workflow = await describeStorybookWorkflow({
    cwd, logDebug, version: '11.0.6', project: { addons: ['@storybook/addon-vitest'] },
  })
  expect(workflow?.replace(cwd, '<cwd>')).toMatchInlineSnapshot(`
    "This project uses Storybook. For every UI change (a component, story, style, theme or design token), follow its skills:
    1. Before editing any file, run \`pnpm exec storybook skills component-docs\` and \`pnpm exec storybook skills write-stories\`, each in its own command, and follow each one at its step.
    2. Reuse documented components, and give every component you create or change its stories.
    3. Run \`pnpm exec storybook skills test-stories\` and follow it to test the affected stories. Fix failures.
    4. After a user-visible change, offer a review of the changed components. Only if the user wants it, follow \`pnpm exec storybook skills ui-review\`.
    Run these from <cwd>. If they mention \`npx storybook\`, use \`pnpm exec storybook\` instead."
  `)
})

it('leaves out the test step without the Vitest addon', async () => {
  const workflow = await describeStorybookWorkflow({ cwd, logDebug, version: '11.0.6', project: { addons: [] } })
  expect(workflow).not.toContain('test-stories')
})

it.each([
  { name: 'no Storybook config', version: '11.0.6', project: null },
  { name: 'Storybook 10', version: '10.6.0', project: { addons: [] } },
  { name: 'a prerelease with other skill names', version: '11.0.0-alpha.1', project: { addons: [] } },
])('is empty with $name', async ({ version, project }) => {
  expect(await describeStorybookWorkflow({ cwd, logDebug, version, project })).toBeNull()
})
