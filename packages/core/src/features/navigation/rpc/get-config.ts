import { defineRpcFunction } from 'devframe'
import { getStorybookDevframeContext } from '../../../kernel/context'
import { getStorybookDocsUrl } from '../docs-url'

// Panel bootstrap: the auto-derived panel dock URL can't carry query
// params, so the panel fetches its config here.
export const getConfig = defineRpcFunction({
  name: 'get-config',
  type: 'query',
  setup: (ctx) => {
    const { storybookUrl, storybookFramework, agents, agentRegistry, agentPageTools } =
      getStorybookDevframeContext(ctx)
    return {
      handler: async () => ({
        storybookUrl,
        cwd: ctx.cwd,
        storybookDocsUrl: getStorybookDocsUrl(await storybookFramework),
        // Commands and environment stay on the server.
        agents: agents.map(({ id, name }) => ({ id, name })),
        agentSettings: !!agentRegistry,
        agentPageTools: agentPageTools && (agents.length > 0 || !!agentRegistry),
      }),
    }
  },
})
