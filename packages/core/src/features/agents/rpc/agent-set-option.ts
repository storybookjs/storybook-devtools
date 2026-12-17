import { defineRpcFunction } from 'devframe'
import { getAgentService } from '../context'

export const agentSetOption = defineRpcFunction({
  name: 'agent-set-option',
  type: 'action',
  setup: ctx => ({
    handler: async ({ chatId, optionId, value }: { chatId: string; optionId: string; value: string }) => getAgentService(ctx).setOption(chatId, optionId, value),
  }),
})
