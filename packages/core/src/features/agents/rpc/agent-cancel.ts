import { defineRpcFunction } from 'devframe'
import { getAgentService } from '../context'

export const agentCancel = defineRpcFunction({
  name: 'agent-cancel',
  type: 'action',
  setup: ctx => ({
    handler: async ({ chatId }: { chatId: string }) => getAgentService(ctx).cancel(chatId),
  }),
})
