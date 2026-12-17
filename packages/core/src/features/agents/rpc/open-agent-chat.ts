import { defineRpcFunction } from 'devframe'
import { openPanelTab } from '../../navigation/open-panel-tab'

// Page → server → panel: open a chat in the Agents tab.
export const openAgentChat = defineRpcFunction({
  name: 'open-agent-chat',
  type: 'action',
  setup: ctx => ({
    handler: async ({ chatId }: { chatId: string }) => {
      const store = await ctx.rpc.sharedState.get('component-highlighter:agent-chat-request')
      store.mutate((state: { chatId: string | null }) => { state.chatId = chatId })
      openPanelTab(ctx, 'agents')
    },
  }),
})
