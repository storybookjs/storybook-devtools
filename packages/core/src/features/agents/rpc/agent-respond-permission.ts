import { defineRpcFunction } from 'devframe'
import { getAgentService } from '../context'

export const agentRespondPermission = defineRpcFunction({
  name: 'agent-respond-permission',
  type: 'action',
  setup: ctx => ({
    handler: async ({ chatId, permissionId, optionId }: { chatId: string; permissionId: string; optionId: string }) => getAgentService(ctx).respond(chatId, permissionId, optionId),
  }),
})
