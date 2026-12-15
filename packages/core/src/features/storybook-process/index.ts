import { defineDevtoolsModule } from '../../kernel/module'
import { startStorybook } from './rpc/start-storybook'
import { storybookStatus } from './rpc/storybook-status'

export const storybookProcessModule = defineDevtoolsModule({
  name: 'storybook-process',
  rpc: [storybookStatus, startStorybook],
  setupHub({ ctx, host }) {
    // The start handler spawns Storybook in a hub terminal and reports
    // failures through messages; docks tell it whether a Terminals dock exists.
    host.state.devtoolsTerminals = ctx.terminals
    host.state.devtoolsMessages = ctx.messages
    host.state.devtoolsDocks = ctx.docks
  },
})
