import type { DevframeNodeContext } from 'devframe'
import { defineCommand } from '@devframes/hub'
import { defineDevtoolsModule } from '../../kernel/module'
import { getStorybookDocsUrl } from './docs-url'
import { getConfig } from './rpc/get-config'

/** Opens a panel tab, whether or not the panel is already showing. */
export function openPanelTab(ctx: DevframeNodeContext, tab: string): void {
  // Shared state covers a panel that loads later; the broadcasts cover an
  // open dock (switch to the panel) and an open panel (switch tabs).
  ctx.rpc.sharedState
    .get('component-highlighter:pending-tab')
    .then((store) =>
      store.mutate((s: { value: string | null }) => {
        s.value = tab
      }),
    )
    .catch(() => {})
  ctx.rpc.broadcast({
    method: 'component-highlighter:do-open-panel-tab',
    args: [{ tab }],
  })
  ctx.rpc.broadcast({
    method: 'component-highlighter:do-switch-tab',
    args: [{ tab }],
  })
}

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
