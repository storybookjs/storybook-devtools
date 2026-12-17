import { defineRpcFunction } from 'devframe'
import { getAgentService } from '../context'

export const agentCreateChat = defineRpcFunction({
  name: 'agent-create-chat',
  type: 'action',
  setup: ctx => ({
    handler: async ({ agentId, version }: { agentId: string; version?: string }) =>
      ({ chatId: await getAgentService(ctx).createChat(agentId, version) }),
  }),
})
