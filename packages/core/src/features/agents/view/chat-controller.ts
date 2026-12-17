import type { DevframeRpcClient } from 'devframe/client'
import type { AgentMessage } from '../service'
import type { AgentChat } from '../types'
import { readChoices } from './choices'

export interface ChatHost {
  /** Shows the latest chat until one is selected. */
  followsLatest?: boolean
  rpcCall(method: string, args: object): Promise<unknown>
  reportError(message: string): void
  /** The chats, or the active one, changed. */
  onChange(): void
}

export interface ChatController {
  readonly chats: readonly AgentChat[]
  readonly active: AgentChat | undefined
  /** `null` shows no chat; `undefined` lets the host choose. */
  select(chatId: string | null | undefined): void
  /** Launches an agent in a new chat, which becomes active. */
  start(agentId: string): Promise<string | undefined>
  /** Sends to the active chat, or starts one with `agentId`. Resolves to success. */
  send(message: AgentMessage & { agentId: string }): Promise<boolean>
  /** Calls a server method for the active chat and reports a failure. */
  call(method: string, args?: object): Promise<{ ok: boolean; result?: unknown }>
  /** Follows the server's chats until the returned cleanup runs. */
  connect(sharedState: DevframeRpcClient['sharedState']): () => void
}

/** Outlives the view, so reopening it shows the same chat. */
let activeId: string | null | undefined

/** The browser's side of the chats, which the server owns. */
export function createChatController(host: ChatHost): ChatController {
  let chats: AgentChat[] = []

  const controller: ChatController = {
    get chats() { return chats },
    get active() {
      const chat = chats.find(({ id }) => id === activeId)
      return chat ?? (host.followsLatest && activeId !== null ? chats.at(-1) : undefined)
    },
    select(chatId) {
      activeId = chatId
      host.onChange()
    },
    async start(agentId) {
      const { result } = await controller.call('agent-create-chat', {
        agentId,
        version: readChoices().added.find(({ id }) => id === agentId)?.version,
      })
      const chatId = (result as { chatId: string } | undefined)?.chatId
      if (chatId) controller.select(chatId)
      return chatId
    },
    async send({ agentId, ...message }) {
      const chatId = controller.active?.id ?? await controller.start(agentId)
      if (!chatId) return false
      return (await controller.call('agent-send-message', { chatId, ...message })).ok
    },
    async call(method, args = {}) {
      try {
        const chatId = controller.active?.id
        return { ok: true, result: await host.rpcCall(`component-highlighter:${method}`, { chatId, ...args }) }
      } catch (error) {
        host.reportError(error instanceof Error ? error.message : String(error))
        return { ok: false }
      }
    },
    connect(sharedState) {
      let disposed = false
      let stop: (() => void) | undefined
      void sharedState.get('component-highlighter:agent-chats').then(store => {
        if (disposed) return
        const refresh = (value: { chats: readonly unknown[] }): void => {
          chats = value.chats as AgentChat[]
          host.onChange()
        }
        stop = store.on('updated', refresh)
        refresh(store.value())
      })
      return () => {
        disposed = true
        stop?.()
      }
    },
  }
  return controller
}
