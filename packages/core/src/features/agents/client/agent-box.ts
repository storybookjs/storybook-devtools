import { CLOSE_ICON, PLUS_ICON } from '@storybook/experimental-devtools-ui'
import { getHostClientContext } from '../../../client/host-context'
import { componentRegistry } from '../../../client/registry-sync'
import type { ComponentInstance } from '../../../kernel/framework'
import { openInEditor } from '../../highlighter/client/overlay/editor'
import { UI_MARKER } from '../../story-generation/client/interaction-recorder'
import type { AgentChat, AgentSummary, ChatEntry, ComponentRef, Screenshot } from '../types'
import { createBanner } from '../view/banner'
import { chosenAgents } from '../view/choices'
import { createChatController } from '../view/chat-controller'
import { createComposer } from '../view/composer'
import { button, el, iconButton } from '../view/dom'
import { createTranscript } from '../view/transcript'
import { AGENT_BOX_STYLES } from './agent-box-styles'
import { describeError } from './describe-error'
import { cancelPick, pickComponent } from './pick'
import { shareApp, type AppShare } from './screenshot'

const GAP = 8
const MARGIN = 10
const MIN_HEIGHT = 300
const MAX_HEIGHT = 480
/** Set once the user declines sharing, so picking does not ask again. */
const DECLINED_KEY = 'storybook-devtools:no-screenshots'
/** Apps close menus and run shortcuts on events that reach the document. */
const CONTAINED_EVENTS = ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'click', 'focusin']

interface AgentBox {
  attach(instance: ComponentInstance): void
  close(): void
}

let box: AgentBox | undefined

/** Opens the chat next to a component, or moves the open one there. */
export async function openAgentBox(instance: ComponentInstance): Promise<void> {
  if (!box) {
    const rpc = getHostClientContext()?.rpc
    const config = await rpc?.call('component-highlighter:get-config').catch(() => undefined)
    const agents = config ? chosenAgents(config) : []
    if (!rpc || !agents.length) return
    box ??= createAgentBox(agents, rpc)
  }
  box.attach(instance)
}

function createAgentBox(
  agents: readonly AgentSummary[],
  rpc: NonNullable<ReturnType<typeof getHostClientContext>>['rpc'],
): AgentBox {
  let target: { ref: ComponentRef; element: Element | undefined } | undefined
  let share: AppShare | undefined
  let picking = false
  let closed = false
  let loaded = false
  /** The chat this box wrote to; older turns stay in the Agents tab. */
  let usedChatId: string | undefined

  const host = el('div')
  host.setAttribute(UI_MARKER, 'true')
  host.style.cssText = 'position: fixed; inset: 0 auto auto 0; width: 0; height: 0; z-index: 2147483647;'
  const root = host.attachShadow({ mode: 'open' })
  const style = el('style')
  style.textContent = AGENT_BOX_STYLES
  const outline = el('div', 'ab-outline')
  const panel = el('div', 'ab-box')
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', 'Ask an agent')
  const header = el('div', 'ab-header')
  const title = el('div', 'ab-title')
  const failure = el('div', 'ab-failure')
  failure.setAttribute('role', 'alert')

  const controller = createChatController({
    followsLatest: true,
    rpcCall: (method, args) => (rpc.call as (name: string, args: object) => Promise<unknown>)(method, args),
    reportError,
    onChange() {
      // A chat that failed earlier should not greet the next component.
      if (!loaded && controller.active) {
        loaded = true
        if (controller.active.status === 'failed') return controller.select(null)
      }
      render()
    },
  })
  const banner = createBanner(controller)
  const transcript = createTranscript(path => { void openInEditor(path) }, (permissionId, optionId) => {
    void controller.call('agent-respond-permission', { permissionId, optionId })
  })
  const composer = createComposer(() => agents, {
    async send(message) {
      reportError('')
      const sent = await controller.send(message)
      if (sent) usedChatId = controller.active?.id
      render()
      return sent
    },
    attachments: { capture, setPicking },
    stop: () => { void controller.call('agent-cancel') },
    setOption: (optionId, value) => { void controller.call('agent-set-option', { optionId, value }) },
  })

  const newChat = iconButton(PLUS_ICON, 'New chat', () => controller.select(null))
  const openFull = button('ab-link', 'Open full chat', () => {
    void controller.call('open-agent-chat')
    close()
  })
  header.append(
    title,
    openFull,
    newChat,
    iconButton(CLOSE_ICON, 'Close', close),
  )
  panel.append(header, banner.element, transcript.element, failure, composer.element)
  root.append(style, outline, panel)
  root.addEventListener('keydown', event => {
    if ((event as KeyboardEvent).key === 'Escape' && !picking) close()
  })
  for (const type of CONTAINED_EVENTS) host.addEventListener(type, event => event.stopPropagation())
  document.body.append(host)

  const disconnect = controller.connect(rpc.sharedState)
  window.addEventListener('scroll', place, { capture: true, passive: true })
  window.addEventListener('resize', place)
  const resize = new ResizeObserver(place)
  render()

  return {
    attach(instance) {
      const { id, element, meta } = instance
      if (target?.element) resize.unobserve(target.element)
      target = { ref: { id, name: meta.componentName, filePath: meta.filePath }, element }
      if (element) resize.observe(element)
      reportError('')
      composer.attach(target.ref)
      place()
      if (share && !share.active) sessionStorage.setItem(DECLINED_KEY, 'true')
      if (canShare() && !sessionStorage.getItem(DECLINED_KEY)) void composer.capture()
    },
    close,
  }

  function close(): void {
    if (closed) return
    closed = true
    box = undefined
    composer.dispose()
    disconnect()
    share?.stop()
    resize.disconnect()
    window.removeEventListener('scroll', place, { capture: true })
    window.removeEventListener('resize', place)
    host.remove()
  }

  function setPicking(next: boolean): void {
    if (next === picking) return
    picking = next
    if (!next) return cancelPick()
    void pickComponent().then(instance => {
      picking = false
      if (closed) return
      if (instance) box?.attach(instance)
      else composer.stopPicking()
    })
  }

  function canShare(): boolean {
    return controller.active?.acceptsImages !== false && !!navigator.mediaDevices?.getDisplayMedia
  }

  /** Keeps sharing between messages, so the browser asks only once. */
  async function capture(component: ComponentRef | null): Promise<Screenshot[] | undefined> {
    reportError('')
    try {
      if (!share?.active) share = await shareApp()
      if (closed) {
        share.stop()
        return undefined
      }
      sessionStorage.removeItem(DECLINED_KEY)
      return await share.capture(component?.id ?? null)
    } catch (error) {
      if (!share?.active) sessionStorage.setItem(DECLINED_KEY, 'true')
      reportError(describeError(error))
      return undefined
    }
  }

  function reportError(message: string): void {
    failure.textContent = message
    failure.hidden = !message
  }

  function render(): void {
    const chat = controller.active
    title.textContent = chat ? `${chat.agentName}: ${chat.title}` : 'Ask an agent'
    newChat.hidden = !chat
    openFull.hidden = !chat
    composer.update(chat)
    composer.element.hidden = chat?.status === 'failed'
    banner.element.hidden = !chat
    transcript.element.hidden = !chat || !showsTurn(chat)
    if (!chat) return
    banner.update(chat)
    if (!transcript.element.hidden) transcript.update({ ...chat, entries: lastTurn(chat.entries) })
  }

  function showsTurn(chat: AgentChat): boolean {
    return chat.entries.length > 0 && (chat.id === usedChatId || chat.status === 'working')
  }

  /** Keeps the box beside its component, on the side with room for it to grow. */
  function place(): void {
    const element = target && (componentRegistry.get(target.ref.id)?.element ?? target.element)
    outline.hidden = !element?.isConnected
    // After a hot reload replaces the component, the box stays where it was.
    if (!element?.isConnected) return
    const rect = element.getBoundingClientRect()
    outline.style.cssText = `left: ${rect.left}px; top: ${rect.top}px; width: ${rect.width}px; height: ${rect.height}px;`

    const below = innerHeight - rect.bottom - GAP - MARGIN
    const above = rect.top - GAP - MARGIN
    const isBelow = below >= MIN_HEIGHT || below >= above
    const height = Math.min(Math.max(isBelow ? below : above, MIN_HEIGHT), MAX_HEIGHT, innerHeight - MARGIN * 2)
    const offset = isBelow ? rect.bottom + GAP : innerHeight - rect.top + GAP
    const edge = `${clamp(offset, MARGIN, innerHeight - MARGIN - height)}px`
    panel.style.maxHeight = `${height}px`
    panel.style.top = isBelow ? edge : 'auto'
    panel.style.bottom = isBelow ? 'auto' : edge
    panel.style.left = `${clamp(rect.left, MARGIN, innerWidth - MARGIN - panel.offsetWidth)}px`
  }
}

/** @example lastTurn([user, agent, user, tool]) // [user, tool] */
function lastTurn(entries: ChatEntry[]): ChatEntry[] {
  return entries.slice(Math.max(0, entries.findLastIndex(({ type }) => type === 'user')))
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max))
}
