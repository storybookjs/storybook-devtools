import { defineRpcFunction } from 'devframe'
import { getAgentService } from '../context'
import type { AgentMessage } from '../service'

export const agentSendMessage = defineRpcFunction({
  name: 'agent-send-message',
  type: 'action',
  setup: ctx => ({
    handler: async ({ chatId, ...message }: AgentMessage & { chatId: string }) =>
      getAgentService(ctx).sendMessage(chatId, message),
  }),
})
