import { CHEVRON_LEFT_ICON, CLOSE_ICON } from '@storybook/experimental-devtools-ui'
import type { PanelContext } from '../../../panel/context'
import { openInEditor } from '../../../panel/helpers'
import type { AgentChat, AgentChatStatus } from '../types'
import { createBanner } from '../view/banner'
import { createChatController } from '../view/chat-controller'
import { createComposer } from '../view/composer'
import { button, el, iconButton } from '../view/dom'
import { createTranscript } from '../view/transcript'

const STATUS_LABELS: Record<AgentChatStatus, string> = {
  connecting: 'Starting',
  'auth-required': 'Sign-in needed',
  ready: '',
  working: 'Working',
  failed: 'Stopped',
}

/** Mounts the list of chats, or the one opened from it. New chats start in the app. */
export function mount(pane: HTMLElement, panel: PanelContext): () => void {
  let disposed = false
  const stops: Array<() => void> = []
  let subscribed = false
  let isChatShown: boolean | undefined

  const controller = createChatController({
    rpcCall: (method, args) => panel.rpcCall(method, args),
    reportError: message => { void panel.notify(message, 'error') },
    onChange: render,
  })
  const transcript = createTranscript(path => openInEditor(path, panel), (permissionId, optionId) => {
    void controller.call('agent-respond-permission', { permissionId, optionId })
  })
  const composer = createComposer(() => panel.agents, {
    send: controller.send,
    stop: () => { void controller.call('agent-cancel') },
    setOption: (optionId, value) => { void controller.call('agent-set-option', { optionId, value }) },
  })
  const banner = createBanner(controller)
  const header = el('div', 'ag-hdr')
  const title = el('div', 'ag-hdr-title')
  const back = iconButton(CHEVRON_LEFT_ICON, 'All chats', () => controller.select(null))
  header.append(back, title, iconButton(CLOSE_ICON, 'Close chat', () => {
    void controller.call('agent-close-chat')
    controller.select(null)
  }))
  const list = el('ul', 'ag-list')
  const empty = el('div', 'hl-empty')
  empty.append(
    el('div', 'hl-empty-title', 'No chats yet'),
    el('div', 'hl-empty-sub', 'Turn on Component Inspector, click a component in your app, then choose Ask an agent.'),
  )

  stops.push(panel.on('ready', subscribe))
  subscribe()
  render()

  return () => {
    disposed = true
    stops.forEach(stop => stop())
    composer.dispose()
    pane.replaceChildren()
  }

  function subscribe(): void {
    const { sharedState } = panel
    if (!sharedState || subscribed) return
    subscribed = true
    stops.push(controller.connect(sharedState))
    void sharedState.get('component-highlighter:agent-chat-request').then(store => {
      if (disposed) return
      const consume = ({ chatId }: { chatId: string | null }): void => {
        if (!chatId) return
        store.mutate(state => { state.chatId = null })
        controller.select(chatId)
      }
      stops.push(store.on('updated', consume))
      consume(store.value())
    })
  }

  function render(): void {
    const chat = controller.active
    if (isChatShown !== !!chat) {
      isChatShown = !!chat
      pane.replaceChildren(...chat ? [header, banner.element, transcript.element, composer.element] : [list, empty])
    }
    if (!chat) return renderList()
    title.textContent = `${chat.agentName}: ${chat.title}`
    composer.update(chat)
    composer.element.hidden = chat.status === 'failed'
    banner.update(chat)
    transcript.update(chat)
  }

  function renderList(): void {
    const { chats } = controller
    list.hidden = !chats.length
    empty.hidden = !!chats.length
    // Rows stay in place while agents stream, so they keep focus.
    const key = JSON.stringify(chats.map(chat => [chat.id, chat.title, describeStatus(chat)]))
    if (list.dataset['key'] === key) return
    list.dataset['key'] = key
    list.replaceChildren(...[...chats].reverse().map(renderRow))
  }

  function renderRow(chat: AgentChat): HTMLElement {
    const row = el('li')
    const open = button('ag-row', '', () => {
      controller.select(chat.id)
      back.focus()
    })
    open.append(
      el('span', 'ag-row-title', chat.title),
      el('span', 'ag-row-status', describeStatus(chat)),
      el('span', 'ag-row-agent', chat.agentName),
    )
    row.append(open)
    return row
  }
}

function describeStatus({ status, permissions }: AgentChat): string {
  return permissions.length ? 'Needs approval' : STATUS_LABELS[status]
}
