import { defineRpcFunction } from 'devframe'
import { getAgentRegistry } from '../context'

export const agentRegistry = defineRpcFunction({
  name: 'agent-registry',
  type: 'query',
  setup: ctx => ({
    handler: async () => ({ agents: await getAgentRegistry(ctx).list() }),
  }),
})
