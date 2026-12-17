import {
  client,
  methods,
  PROTOCOL_VERSION,
  type ClientConnection,
  type ContentBlock,
  type McpServer,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
  type StopReason,
} from '@agentclientprotocol/sdk'
import { spawnAgent, type AgentProcess } from './agent-process'
import { applySessionUpdate, endTurn, toChatOptions, upsertTool } from './transcript'
import type { AgentChat, AgentDefinition } from './types'

const AUTH_REQUIRED = -32000

const NO_IMAGES = 'This agent cannot see images, so the screenshots were left out.'
const NO_HTTP_TOOLS = 'This agent cannot connect to the page tools, so it cannot look at the page.'

const STOP_NOTICES: Partial<Record<StopReason, string>> = {
  cancelled: 'Stopped.',
  max_tokens: 'Stopped: the reply reached the token limit.',
  max_turn_requests: 'Stopped: the agent reached its request limit for one turn.',
  refusal: 'The agent declined to continue.',
}

export interface AgentSessionOptions {
  definition: AgentDefinition
  cwd: string
  /** Kept in step with the agent. */
  chat: AgentChat
  getMcpServers: () => Promise<McpServer[]>
  onChange: () => void
}

export interface AgentSession {
  /** Starts a turn, once the session is open. Its outcome is written to the chat. */
  prompt(blocks: ContentBlock[], images: ContentBlock[]): void
  cancel(): Promise<void>
  respond(permissionId: string, optionId: string): void
  /** Starts signing in, which may wait on the user's browser. */
  authenticate(methodId: string): void
  setOption(optionId: string, value: string): Promise<void>
  dispose(): void
}

/** Launches an agent process for one chat. */
export function startAgentSession(
  { definition, cwd, chat, getMcpServers, onChange }: AgentSessionOptions,
): AgentSession {
  const permissions = new Map<string, (response: RequestPermissionResponse) => void>()
  let permissionCount = 0
  let sessionId: string | undefined
  let acceptsHttpTools = false
  let queued: { blocks: ContentBlock[]; images: ContentBlock[] } | undefined
  let disposed = false

  const agentProcess: AgentProcess = spawnAgent(definition, cwd)
  // No `fs` or `terminal` capability: agents act through their own tools,
  // and ask here when they need permission.
  const connection: ClientConnection = client({ name: 'storybook-devtools' })
    .onNotification(methods.client.session.update, ({ params }) => {
      applySessionUpdate(chat, params.update)
      onChange()
    })
    .onRequest(methods.client.session.requestPermission, ({ params }) => askPermission(params))
    .connect(agentProcess.stream)

  void agentProcess.ended.then(reason => {
    cancelPermissions()
    if (disposed) return
    endTurn(chat)
    chat.status = 'failed'
    chat.error = reason
    onChange()
  })
  void run(initialize)

  return {
    prompt(blocks, images) {
      if (sessionId && chat.status === 'ready') startTurn(sessionId, blocks, images)
      else queued = { blocks, images }
    },
    async cancel() {
      if (!sessionId || chat.status !== 'working') return
      cancelPermissions()
      chat.permissions = []
      onChange()
      await connection.agent.notify(methods.agent.session.cancel, { sessionId })
    },
    respond(permissionId, optionId) {
      const prompt = chat.permissions.find(({ id }) => id === permissionId)
      const resolve = permissions.get(permissionId)
      if (!resolve || !prompt?.options.some(({ id }) => id === optionId)) {
        throw new Error('This permission request is no longer open.')
      }
      permissions.delete(permissionId)
      chat.permissions = chat.permissions.filter(({ id }) => id !== permissionId)
      onChange()
      resolve({ outcome: { outcome: 'selected', optionId } })
    },
    authenticate(methodId) {
      if (chat.status !== 'auth-required') return
      chat.status = 'connecting'
      chat.error = null
      onChange()
      void run(async () => {
        await connection.agent.request(methods.agent.authenticate, { methodId })
        await openSession()
      }, 'auth-required')
    },
    async setOption(optionId, value) {
      if (!sessionId) return
      const { configOptions } = await connection.agent.request(
        methods.agent.session.setConfigOption,
        { sessionId, configId: optionId, value },
      )
      chat.options = toChatOptions(configOptions)
      onChange()
    },
    dispose() {
      disposed = true
      cancelPermissions()
      connection.close()
      agentProcess.kill()
    },
  }

  async function initialize(): Promise<void> {
    const { protocolVersion, agentCapabilities, authMethods } = await connection.agent.request(
      methods.agent.initialize,
      { protocolVersion: PROTOCOL_VERSION, clientCapabilities: {} },
    )
    if (protocolVersion !== PROTOCOL_VERSION) {
      throw new Error(`${definition.name} speaks ACP v${protocolVersion}; v${PROTOCOL_VERSION} is required.`)
    }
    chat.acceptsImages = agentCapabilities?.promptCapabilities?.image ?? false
    acceptsHttpTools = agentCapabilities?.mcpCapabilities?.http ?? false
    // Terminal sign-in needs a terminal this client does not provide.
    chat.signIn = (authMethods ?? [])
      .filter(method => !('type' in method && method.type === 'terminal'))
      .map(({ id, name, description }) => ({ id, name, description: description ?? null }))
    await openSession()
  }

  async function openSession(): Promise<void> {
    const tools = await getMcpServers()
    const mcpServers = tools.filter(server => acceptsHttpTools || !('type' in server))
    const session = await connection.agent.request(methods.agent.session.new, { cwd, mcpServers })
    if (mcpServers.length < tools.length) chat.entries.push({ type: 'notice', text: NO_HTTP_TOOLS })
    sessionId = session.sessionId
    chat.options = toChatOptions(session.configOptions)
    chat.status = 'ready'
    if (queued) startTurn(sessionId, queued.blocks, queued.images)
    queued = undefined
  }

  function startTurn(id: string, blocks: ContentBlock[], images: ContentBlock[]): void {
    // The first message may have been written before the agent said what it accepts.
    const prompt = chat.acceptsImages ? [...blocks, ...images] : blocks
    if (images.length && !chat.acceptsImages) chat.entries.push({ type: 'notice', text: NO_IMAGES })
    chat.status = 'working'
    onChange()
    void run(async () => {
      const { stopReason } = await connection.agent.request(methods.agent.session.prompt, {
        sessionId: id,
        prompt,
      })
      const notice = STOP_NOTICES[stopReason]
      if (notice) chat.entries.push({ type: 'notice', text: notice })
      chat.status = 'ready'
    }).then(() => {
      endTurn(chat)
      onChange()
    })
  }

  /** Runs a protocol step and reflects its failure in the chat. */
  async function run(
    step: () => Promise<void>,
    failedStatus: 'auth-required' | 'failed' = 'failed',
  ): Promise<void> {
    try {
      await step()
    } catch (error) {
      // A closed connection means the process ended, which reports itself.
      if (disposed || connection.signal.aborted) return
      const message = error instanceof Error ? error.message : String(error)
      if ((error as { code?: unknown }).code === AUTH_REQUIRED) {
        chat.status = 'auth-required'
        chat.error = null
      } else if (sessionId) {
        chat.entries.push({ type: 'notice', text: message })
        chat.status = 'ready'
      } else {
        chat.status = failedStatus
        chat.error = message
        if (failedStatus === 'failed') agentProcess.kill()
      }
    }
    onChange()
  }

  function askPermission(request: RequestPermissionRequest): Promise<RequestPermissionResponse> {
    const id = String(++permissionCount)
    upsertTool(chat, request.toolCall)
    chat.permissions.push({
      id,
      toolId: request.toolCall.toolCallId,
      options: request.options.map(({ optionId, name, kind }) => ({ id: optionId, name, kind })),
    })
    onChange()
    return new Promise(resolve => permissions.set(id, resolve))
  }

  function cancelPermissions(): void {
    for (const resolve of permissions.values()) resolve({ outcome: { outcome: 'cancelled' } })
    permissions.clear()
  }
}
