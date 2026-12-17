import { randomUUID } from 'node:crypto'
import type { McpServer } from '@agentclientprotocol/sdk'
import { buildImages, buildPrompt, type PromptComponent } from './prompt'
import { canSend } from './transcript'
import { startAgentSession, type AgentSession } from './session'
import type { AgentChat, AgentDefinition, ComponentRef, Screenshot } from './types'

/** Streaming tokens arrive faster than the panel needs to repaint. */
const PUBLISH_INTERVAL_MS = 60
const MAX_TITLE_LENGTH = 48
/** The page and a close-up. */
const MAX_SCREENSHOTS = 2
const MAX_SCREENSHOT_LENGTH = 10_000_000

export interface AgentMessage {
  text: string
  component?: ComponentRef
  screenshots?: Screenshot[]
}

export interface AgentServiceOptions {
  /** Resolves an agent the browser named; `version` is for registry agents. */
  findAgent: (agentId: string, version?: string) => Promise<AgentDefinition | undefined>
  cwd: string
  /** Receives every chat, throttled while agents stream. */
  publish: (chats: AgentChat[]) => void
  /** Adds the live props and story file to a component. */
  describeComponent: (component: ComponentRef) => Promise<PromptComponent>
  /** Project instructions sent along with a chat's first message. */
  describeWorkflow: () => Promise<string | null>
  /** Extra tools for every chat, as MCP servers. */
  getMcpServers?: () => Promise<McpServer[]>
}

export interface AgentService {
  /** Launches an agent and returns the new chat's ID. */
  createChat(agentId: string, version?: string): Promise<string>
  closeChat(chatId: string): void
  /**
   * Resolves once the message is accepted, not when the agent replies. The
   * first message may be sent while the agent is still starting.
   */
  sendMessage(chatId: string, message: AgentMessage): Promise<void>
  cancel(chatId: string): Promise<void>
  respond(chatId: string, permissionId: string, optionId: string): void
  authenticate(chatId: string, methodId: string): void
  setOption(chatId: string, optionId: string, value: string): Promise<void>
  /** Stops every agent process. */
  dispose(): void
}

/**
 * Owns the chats and their agent processes. The browser only ever names an
 * agent by ID; what gets executed comes from the dev server's config, or from
 * the registry when the config allows it.
 */
export function createAgentService(options: AgentServiceOptions): AgentService {
  const chats = new Map<string, { chat: AgentChat; session: AgentSession }>()
  let timer: ReturnType<typeof setTimeout> | undefined

  return {
    async createChat(agentId, version) {
      const definition = await options.findAgent(agentId, version)
      if (!definition) throw new Error(`Unknown agent "${agentId}".`)
      const chat: AgentChat = {
        id: randomUUID(),
        agentId,
        agentName: definition.name,
        title: 'New chat',
        status: 'connecting',
        acceptsImages: null,
        error: null,
        signIn: [],
        options: [],
        entries: [],
        permissions: [],
      }
      chats.set(chat.id, {
        chat,
        session: startAgentSession({
          definition,
          cwd: options.cwd,
          chat,
          getMcpServers: options.getMcpServers ?? (async () => []),
          onChange: schedulePublish,
        }),
      })
      publish()
      return chat.id
    },
    closeChat(chatId) {
      get(chatId).session.dispose()
      chats.delete(chatId)
      publish()
    },
    async sendMessage(chatId, { text, component: ref, screenshots = [] }) {
      const { chat, session } = get(chatId)
      const message = text.trim()
      if (!message) return
      if (screenshots.length > MAX_SCREENSHOTS) throw new Error('Too many screenshots.')
      if (screenshots.some(({ data }) => data.length > MAX_SCREENSHOT_LENGTH)) {
        throw new Error('The screenshot is too large.')
      }
      const isFirst = !chat.entries.some(({ type }) => type === 'user')
      const [component, workflow] = await Promise.all([
        ref ? options.describeComponent(ref) : null,
        isFirst ? options.describeWorkflow() : null,
      ])
      if (!canSend(chat)) throw new Error('The agent is not ready for a message.')
      if (isFirst) {
        chat.title = message.length > MAX_TITLE_LENGTH
          ? `${message.slice(0, MAX_TITLE_LENGTH)}…`
          : message
      }
      chat.entries.push({ type: 'user', text: message, component: component?.name ?? null, screenshots: screenshots.length })
      session.prompt(buildPrompt(message, component, workflow), buildImages(screenshots, !!component))
      publish()
    },
    cancel: chatId => get(chatId).session.cancel(),
    respond: (chatId, permissionId, optionId) =>
      get(chatId).session.respond(permissionId, optionId),
    authenticate: (chatId, methodId) => get(chatId).session.authenticate(methodId),
    setOption: (chatId, optionId, value) => get(chatId).session.setOption(optionId, value),
    dispose() {
      clearTimeout(timer)
      for (const { session } of chats.values()) session.dispose()
      chats.clear()
    },
  }

  function get(chatId: string): { chat: AgentChat; session: AgentSession } {
    const entry = chats.get(chatId)
    if (!entry) throw new Error('This chat is closed.')
    return entry
  }

  function schedulePublish(): void {
    timer ??= setTimeout(publish, PUBLISH_INTERVAL_MS)
  }

  function publish(): void {
    clearTimeout(timer)
    timer = undefined
    options.publish(structuredClone([...chats.values()].map(({ chat }) => chat)))
  }
}
