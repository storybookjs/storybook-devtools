import { defineRpcFunction } from 'devframe'
import { getAgentService } from '../context'

export const agentAuthenticate = defineRpcFunction({
  name: 'agent-authenticate',
  type: 'action',
  setup: ctx => ({
    handler: async ({ chatId, methodId }: { chatId: string; methodId: string }) => getAgentService(ctx).authenticate(chatId, methodId),
  }),
})
