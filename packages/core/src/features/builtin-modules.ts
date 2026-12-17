import type { ModuleUi } from '../panel/context'
import { agentsUi } from './agents/ui'
import { coverageUi } from './coverage/ui'
import { highlighterUi } from './highlighter/ui'
import { navigationUi } from './navigation/ui'
import { storybookProcessUi } from './storybook-process/ui'

/** Module order and contributions shared by the server and panel builds. */
export const builtinModuleEntries = [
  { name: 'notifications' },
  { name: 'highlighter', ui: highlighterUi },
  { name: 'coverage', ui: coverageUi },
  { name: 'story-generation' },
  { name: 'story-index' },
  { name: 'storybook-process', ui: storybookProcessUi },
  { name: 'agents', ui: agentsUi },
  { name: 'navigation', ui: navigationUi },
  { name: 'mcp' },
] as const satisfies readonly { name: string; ui?: ModuleUi }[]

/** Browser contributions from the same entries used to assemble builtinModules. */
export const builtinPanelModules: readonly { name: string; ui?: ModuleUi }[] = builtinModuleEntries
