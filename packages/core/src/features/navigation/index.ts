import { defineCommand } from '@devframes/hub'
import { defineDevtoolsModule } from '../../kernel/module'
import { getStorybookDocsUrl } from './docs-url'
import { getConfig } from './rpc/get-config'

export const navigationModule = defineDevtoolsModule({
  name: 'navigation',
  rpc: [getConfig],
  sharedState: {
    'pending-tab': { value: null },
  },
  setupHub({ ctx, host }) {
    ctx.commands.register(
      defineCommand({
        id: 'storybook:open-docs',
        title: 'Open Storybook Docs',
        description: 'Open the Storybook documentation website',
        icon: 'ph:book-open-duotone',
        category: 'Storybook',
        handler: async () => {
          // Server-side commands can't open browser tabs; the client does.
          ctx.rpc.broadcast({
            method: 'component-highlighter:do-open-url',
            args: [{ url: getStorybookDocsUrl(await host.storybookFramework) }],
          })
        },
      }),
    )
  },
})

declare module 'devframe' {
  interface DevframeRpcClientFunctions {
    'component-highlighter:do-open-url': (data: { url: string }) => void
    'component-highlighter:do-open-panel-tab': (data: { tab: string }) => void
    'component-highlighter:do-switch-tab': (data: { tab: string }) => void
  }

  interface DevframeRpcSharedStates {
    'component-highlighter:pending-tab': { value: string | null }
  }
}
