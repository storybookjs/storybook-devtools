import { defineRpcFunction } from 'devframe'
import { getAgentService } from '../context'

export const agentCloseChat = defineRpcFunction({
  name: 'agent-close-chat',
  type: 'action',
  setup: ctx => ({
    handler: async ({ chatId }: { chatId: string }) => getAgentService(ctx).closeChat(chatId),
  }),
})
