import type { AgentChat } from '../types'
import type { ChatController } from './chat-controller'
import { button, el } from './dom'

/** Says why a chat cannot take a message yet, and what to do about it. */
export function createBanner(controller: ChatController): { element: HTMLElement; update(chat: AgentChat): void } {
  const element = el('div', 'ag-banner')
  let rendered = ''

  return {
    element,
    update(chat) {
      const key = JSON.stringify([chat.id, chat.status, chat.error, chat.signIn])
      if (rendered === key) return
      rendered = key
      element.dataset['status'] = chat.status
      element.replaceChildren(...renderStatus(chat))
      element.hidden = !element.childElementCount
    },
  }

  function renderStatus(chat: AgentChat): HTMLElement[] {
    if (chat.status === 'connecting') {
      return [el('div', '', `Starting ${chat.agentName}… The first start may download it.`)]
    }
    if (chat.status === 'failed') {
      return [
        el('pre', 'ag-error', chat.error ?? `${chat.agentName} stopped.`),
        button('ag-btn', 'Start again', () => { void controller.start(chat.agentId) }),
      ]
    }
    if (chat.status !== 'auth-required') return []
    return [
      el('div', '', chat.signIn.length
        ? `Sign in to ${chat.agentName} to continue.`
        : `Sign in to ${chat.agentName} from a terminal, then start a new chat.`),
      ...chat.error ? [el('pre', 'ag-error', chat.error)] : [],
      ...chat.signIn.map(method => {
        const action = button('ag-btn', method.name, () => {
          void controller.call('agent-authenticate', { methodId: method.id })
        })
        if (method.description) action.title = method.description
        return action
      }),
    ]
  }
}
