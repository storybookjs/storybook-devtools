import { installedStorybookVersion } from '../../instrumentation/storybook-peer'
import { defineDevtoolsModule } from '../../kernel/module'
import type { SerializedRegistryInstance } from '../../shared/registry'
import { findStoryPath } from '../story-index/find-story-path'
import { setAgentRegistry, setAgentService } from './context'
import { startPageToolsServer, type PageToolsServer } from './page/mcp-server'
import { getPageQueries } from './page/query'
import type { PageQuery } from './page/tools'
import { agentAuthenticate } from './rpc/agent-authenticate'
import { agentCancel } from './rpc/agent-cancel'
import { agentCloseChat } from './rpc/agent-close-chat'
import { agentCreateChat } from './rpc/agent-create-chat'
import { agentRegistry } from './rpc/agent-registry'
import { agentRespondPermission } from './rpc/agent-respond-permission'
import { agentSendMessage } from './rpc/agent-send-message'
import { agentSetOption } from './rpc/agent-set-option'
import { openAgentChat } from './rpc/open-agent-chat'
import { pageReply } from './rpc/page-reply'
import { createAgentRegistry } from './registry'
import { createAgentService } from './service'
import { describeStorybookWorkflow } from './storybook-skills'
import type { AgentChat } from './types'

export const agentsModule = defineDevtoolsModule({
  name: 'agents',
  rpc: [
    agentCreateChat,
    agentCloseChat,
    agentSendMessage,
    agentCancel,
    agentRespondPermission,
    agentAuthenticate,
    agentSetOption,
    openAgentChat,
    agentRegistry,
    pageReply,
  ],
  sharedState: {
    'agent-chats': { chats: [] },
    // Survives until the panel loads, when the page asks before opening it.
    'agent-chat-request': { chatId: null },
  },
  setup(ctx, host) {
    if (!host.agents.length && !host.agentRegistry) return
    const registry = host.agentRegistry ? createAgentRegistry(host.agentRegistry) : undefined
    if (registry) setAgentRegistry(ctx, registry)
    let pageTools: Promise<PageToolsServer> | undefined
    const service = createAgentService({
      findAgent: async (agentId, version) =>
        host.agents.find(({ id }) => id === agentId) ?? await registry?.find(agentId, version),
      cwd: ctx.cwd,
      publish: chats => {
        void ctx.rpc.sharedState.get('component-highlighter:agent-chats').then(store => {
          store.mutate(draft => { draft.chats = chats })
        })
      },
      getMcpServers: async () => {
        if (!host.agentPageTools) return []
        pageTools ??= startPageToolsServer(getPageQueries(ctx).ask)
        return [(await pageTools).connection]
      },
      describeWorkflow: async () => describeStorybookWorkflow({
        cwd: ctx.cwd,
        project: await host.storyIndexService.project,
        version: installedStorybookVersion(),
        logDebug: host.logDebug,
      }),
      describeComponent: async ({ id, name, filePath }) => {
        const [registry, selected] = await Promise.all([
          ctx.rpc.sharedState.get('component-highlighter:registry'),
          ctx.rpc.sharedState.get('component-highlighter:selected-component'),
        ])
        // A selection can arrive before the registry sync that contains it.
        const instance = [...registry.value(), selected.value().value]
          .find((item: SerializedRegistryInstance | null) => item?.id === id)
        // A remount after an edit changes the ID; the source still identifies it.
        return {
          ...(host.agentPageTools ? { id } : {}),
          name,
          filePath,
          storyPath: await findStoryPath(host.storyIndexService, filePath),
          props: instance?.serializedProps,
        }
      },
    })
    setAgentService(ctx, service)
    host.hooks.hook('host:close', () => {
      service.dispose()
      void pageTools?.then(server => server.close(), () => {})
    })
  },
})

declare module 'devframe' {
  interface DevframeRpcClientFunctions {
    'component-highlighter:do-query-page': (query: PageQuery) => void
  }

  interface DevframeRpcSharedStates {
    'component-highlighter:agent-chats': { chats: AgentChat[] }
    'component-highlighter:agent-chat-request': { chatId: string | null }
  }
}
