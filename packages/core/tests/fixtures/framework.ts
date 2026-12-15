import * as path from 'pathe'
import { fileURLToPath } from 'url'
import { defineFramework } from '../../src/kernel/framework'

const runtime = fileURLToPath(new URL('./runtime-module.js', import.meta.url))

/** Instruments any exported function that renders a tag. */
export const fixtureFramework = defineFramework({
  name: 'fixture',
  displayName: 'Fixture',
  extensions: ['.tsx'],
  detect: (code) => code.includes('export function'),
  transform: (code, id) =>
    /<\w/.test(code) ? `${code}\n/* instrumented ${path.basename(id)} */\n` : undefined,
  runtime: {
    virtualModuleId: 'virtual:component-highlighter/runtime',
    source: runtime,
    built: runtime,
  },
  storybookFramework: '@storybook/react-vite',
  storyFileExtension: 'tsx',
  loadStoryGenerator: async () => {
    throw new Error('the fixture framework generates no stories')
  },
  htmlHeadSnippet: () => 'window.__fixtureHook = true',
})
