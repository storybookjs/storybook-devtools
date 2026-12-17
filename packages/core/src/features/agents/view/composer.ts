import { CAMERA_ICON, CLOSE_ICON, CROSSHAIR_ICON } from '@storybook/experimental-devtools-ui'
import { canSend } from '../transcript'
import type { AgentMessage } from '../service'
import type { AgentChat, AgentSummary, ComponentRef, Screenshot } from '../types'
import { button, el } from './dom'

export interface ComposerActions {
  /** Sends to the active chat, or starts one with `agentId`. Resolves to success. */
  send(message: AgentMessage & { agentId: string }): Promise<boolean>
  stop(): void
  setOption(optionId: string, value: string): void
  /** Only text can be sent if omitted. */
  attachments?: AttachmentActions
}

export interface AttachmentActions {
  /** Asks the user to share this tab. Resolves to nothing when they decline. */
  capture(component: ComponentRef | null): Promise<Screenshot[] | undefined>
  /** Whether the next click in the app should attach a component. */
  setPicking(picking: boolean): void
}

export interface Composer {
  element: HTMLElement
  /** `undefined` composes the first message of a new chat. */
  update(chat: AgentChat | undefined): void
  attach(component: ComponentRef): void
  /** Pictures the attached component and the page for the next message. */
  capture(): Promise<void>
  /** Ends a pick that the app cancelled. */
  stopPicking(): void
  dispose(): void
}

const AGENT_KEY = 'storybook-devtools:agent'
const NEW_CHAT = 'new'
const VIEW_LABELS: Record<Screenshot['view'], string> = { page: 'Page', component: 'Close-up' }

/** Drafts and attachments outlive the tab, so inspecting elsewhere keeps them. */
const drafts = new Map<string, string>()
let attached: ComponentRef | null = null
let screenshots: Screenshot[] = []

/** Message box, with the picked component attached where that is possible. */
export function createComposer(getAgents: () => readonly AgentSummary[], actions: ComposerActions): Composer {
  const { attachments } = actions
  let chat: AgentChat | undefined
  let chatKey = ''
  let optionsKey = ''
  let picking = false
  let capturing = false
  let sendAfterCapture = false

  const element = el('form', 'ag-composer')
  const context = el('div', 'ag-context')
  const input = el('textarea', 'ag-input')
  input.rows = 3
  input.placeholder = 'Ask for a change…'
  input.setAttribute('aria-label', 'Message')
  const footer = el('div', 'ag-composer-footer')
  const options = el('div', 'ag-options')
  const send = el('button', 'ag-btn ag-btn-primary', 'Send')
  send.type = 'submit'
  const stop = button('ag-btn', 'Stop', actions.stop)
  const pick = button('act-btn ag-pick', '', () => {
    picking = !picking
    renderContext()
  })
  pick.innerHTML = CROSSHAIR_ICON
  pick.title = 'Pick a component in the app'
  pick.setAttribute('aria-label', pick.title)
  const camera = button('act-btn', '', () => { void capture() })
  camera.innerHTML = CAMERA_ICON
  const agentSelect = el('select', 'ag-select')
  agentSelect.setAttribute('aria-label', 'Agent')
  agentSelect.addEventListener('change', () => localStorage.setItem(AGENT_KEY, agentSelect.value))
  footer.append(options)
  element.append(...attachments ? [context] : [], input, footer)

  input.addEventListener('input', () => drafts.set(chatKey, input.value))
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
    event.preventDefault()
    element.requestSubmit()
  })
  element.addEventListener('submit', event => {
    event.preventDefault()
    const text = input.value.trim()
    if (!text || (chat && !canSend(chat))) return
    if (capturing) {
      sendAfterCapture = true
      return renderContext()
    }
    const key = chatKey
    input.value = ''
    drafts.delete(key)
    const images = screenshots
    screenshots = []
    renderContext()
    void actions.send({
      agentId: agentSelect.value,
      text,
      ...(attached ? { component: attached } : {}),
      ...(images.length && canCapture() ? { screenshots: images } : {}),
    }).then(sent => {
      if (sent) return
      if (!screenshots.length) screenshots = images
      renderContext()
      if (drafts.get(key)) return
      drafts.set(key, text)
      if (chatKey === key) input.value = text
    })
  })

  return {
    element,
    update(next) {
      const couldCapture = canCapture()
      chat = next
      if (canCapture() !== couldCapture) renderContext()
      const key = next?.id ?? NEW_CHAT
      if (key !== chatKey) {
        chatKey = key
        input.value = drafts.get(key) ?? ''
      }
      const action = next?.status === 'working' ? stop : !next || canSend(next) ? send : null
      for (const node of [stop, send]) if (node !== action) node.remove()
      if (action && !action.isConnected) footer.append(action)
      renderOptions()
    },
    attach(component) {
      const isNew = component.id !== attached?.id
      if (isNew) screenshots = []
      attached = component
      picking = false
      renderContext()
      if (isNew) {
        window.focus()
        input.focus()
      }
    },
    capture,
    stopPicking() {
      picking = false
      renderContext()
    },
    dispose() {
      attachments?.setPicking(false)
    },
  }

  function renderContext(): void {
    if (!attachments) return
    attachments.setPicking(picking)
    pick.setAttribute('aria-pressed', String(picking))
    context.replaceChildren(pick)
    if (picking) context.append(el('span', 'ag-hint', 'Click a component in your app'))
    else if (attached) {
      context.append(renderChip(attached.name, attached.filePath, () => { attached = null }))
    }
    if (sendAfterCapture) context.append(el('span', 'ag-hint', 'Sending after the screenshots…'))
    if (!canCapture()) return
    camera.title = `Attach a screenshot of ${attached?.name ?? 'the app'}`
    camera.setAttribute('aria-label', camera.title)
    camera.setAttribute('aria-busy', String(capturing))
    context.append(camera)
    context.append(...screenshots.map(renderScreenshot))
  }

  function renderChip(name: string, title: string, detach: () => void): HTMLElement {
    const chip = el('span', 'ag-chip', name)
    chip.title = title
    const remove = button('ag-chip-remove', '', () => {
      detach()
      renderContext()
      input.focus()
    })
    remove.innerHTML = CLOSE_ICON
    remove.setAttribute('aria-label', `Detach ${name}`)
    chip.append(remove)
    return chip
  }

  function renderScreenshot(screenshot: Screenshot): HTMLElement {
    const { view, mimeType, data } = screenshot
    const chip = renderChip(VIEW_LABELS[view], 'Screenshot sent with your next message', () => {
      screenshots = screenshots.filter(item => item !== screenshot)
    })
    const image = el('img', 'ag-thumbnail')
    image.src = `data:${mimeType};base64,${data}`
    image.alt = ''
    chip.prepend(image)
    return chip
  }

  /** Until an agent has started, whether it accepts images is unknown. */
  function canCapture(): boolean {
    return chat?.acceptsImages !== false && !!navigator.mediaDevices?.getDisplayMedia
  }

  async function capture(): Promise<void> {
    if (!attachments || capturing) return
    capturing = true
    renderContext()
    let target: ComponentRef | null
    let result: Screenshot[] | undefined
    do {
      target = attached
      result = await attachments.capture(target)
      // Another component may have been picked meanwhile.
    } while (result && target?.id !== attached?.id)
    capturing = false
    if (result) screenshots = result
    const send = sendAfterCapture
    sendAfterCapture = false
    renderContext()
    if (result) input.focus()
    if (send) element.requestSubmit()
  }

  function renderOptions(): void {
    const key = JSON.stringify(chat ? [chat.id, chat.options] : getAgents())
    if (key === optionsKey) return
    optionsKey = key
    if (chat) {
      options.replaceChildren(...chat.options.map(renderOption))
      return
    }
    const saved = localStorage.getItem(AGENT_KEY)
    agentSelect.replaceChildren(...getAgents().map(({ id, name }) => new Option(name, id)))
    if (getAgents().some(({ id }) => id === saved)) agentSelect.value = saved!
    options.replaceChildren(agentSelect)
  }

  function renderOption(option: AgentChat['options'][number]): HTMLSelectElement {
    const select = el('select', 'ag-select')
    select.title = option.name
    select.setAttribute('aria-label', option.name)
    for (const { value, name } of option.choices) select.append(new Option(name, value))
    select.value = option.value
    select.addEventListener('change', () => actions.setOption(option.id, select.value))
    return select
  }
}
