import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { componentRegistry } from '../../../client/registry-sync'
import type { ComponentInstance } from '../../../kernel/framework'
import { getHighlightActor } from '../../highlighter/client/highlight-machine'
import type { AgentChat, Screenshot } from '../types'
import { createChatController } from '../view/chat-controller'
import { openAgentBox } from './agent-box'
import { cancelPick, takePickedComponent } from './pick'
import { shareApp } from './screenshot'

vi.mock('./screenshot', () => ({ shareApp: vi.fn() }))

const SHOTS: Screenshot[] = [
  { view: 'page', mimeType: 'image/png', data: 'AAAA' },
  { view: 'component', mimeType: 'image/png', data: 'BBBB' },
]
const CHAT: AgentChat = {
  id: 'chat', agentId: 'claude', agentName: 'Claude', title: 'Old chat', status: 'ready', acceptsImages: true, error: null,
  signIn: [], options: [], entries: [{ type: 'user', text: 'Old', component: null, screenshots: 0 }, { type: 'agent', text: 'Old reply' }],
  permissions: [],
}

const share = { active: true, capture: vi.fn(async () => SHOTS), stop: vi.fn() }
let call: ReturnType<typeof vi.fn>
let publish: (chats: AgentChat[]) => void

beforeEach(() => {
  let chats: AgentChat[] = []
  let notify: ((value: { chats: AgentChat[] }) => void) | undefined
  publish = next => {
    chats = next
    notify?.({ chats })
  }
  call = vi.fn(async (method: string) => {
    if (method.endsWith('get-config')) return { agents: [{ id: 'claude', name: 'Claude' }] }
    if (method.endsWith('create-chat')) return { chatId: 'chat' }
    return undefined
  })
  ;(window as any).__DEVFRAME_HUB_CLIENT_CONTEXT__ = {
    rpc: {
      call,
      sharedState: {
        get: async () => ({
          value: () => ({ chats }),
          on: (_: string, handler: typeof notify) => { notify = handler; return () => { notify = undefined } },
        }),
      },
    },
  }
  share.active = true
  vi.mocked(shareApp).mockReset().mockResolvedValue(share)
  share.capture.mockClear()
  share.stop.mockClear()
})

afterEach(() => {
  cancelPick()
  if (box()) click('Close')
  createChatController({ rpcCall: async () => {}, reportError() {}, onChange() {} }).select(undefined)
  componentRegistry.clear()
  document.body.replaceChildren()
  sessionStorage.clear()
})

function render(name: string, style = 'position: fixed; left: 40px; top: 40px; width: 100px; height: 20px'): ComponentInstance {
  const element = document.createElement('button')
  element.style.cssText = style
  document.body.append(element)
  const instance: ComponentInstance = {
    id: name, props: {}, element,
    meta: { componentName: name, filePath: `/app/${name}.tsx`, relativeFilePath: `${name}.tsx`, sourceId: name, isDefaultExport: true },
  }
  componentRegistry.set(name, instance)
  return instance
}

function box(): HTMLElement | null {
  const hosts = Array.from(document.querySelectorAll('[data-component-highlighter-ui]'))
  return hosts.map(host => host.shadowRoot?.querySelector<HTMLElement>('[role="dialog"]')).find(Boolean) ?? null
}

function click(label: string): void {
  const match = Array.from(box()!.querySelectorAll('button')).find(node =>
    node.textContent === label || node.getAttribute('aria-label') === label)
  if (!match) throw new Error(`No "${label}" button`)
  match.click()
}

const chips = () => Array.from(box()!.querySelectorAll('.ag-chip'), node => node.textContent)

function send(text: string): void {
  box()!.querySelector('textarea')!.value = text
  click('Send')
}

it('opens on the component with two screenshots, and sends them', async () => {
  await openAgentBox(render('Button'))
  await vi.waitFor(() => expect(chips()).toEqual(['Button', 'Page', 'Close-up']))
  send('Make it pink')
  await vi.waitFor(() => expect(call.mock.calls.slice(1)).toEqual([
    ['component-highlighter:agent-create-chat', { chatId: undefined, agentId: 'claude' }],
    ['component-highlighter:agent-send-message', {
      chatId: 'chat', text: 'Make it pink', screenshots: SHOTS,
      component: { id: 'Button', name: 'Button', filePath: '/app/Button.tsx' },
    }],
  ]))
})

it('moves to the next picked component, until Escape cancels', async () => {
  await openAgentBox(render('Button'))
  const card = render('Card')
  const mode = () => getHighlightActor().getSnapshot().context.mode
  click('Pick a component in the app')
  expect(mode()).toBe('panel')
  takePickedComponent(card)
  await vi.waitFor(() => expect(chips()[0]).toBe('Card'))
  expect(mode()).toBe('inactive')

  click('Pick a component in the app')
  const reachedApp = vi.fn()
  document.addEventListener('keydown', reachedApp, { once: true })
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  document.removeEventListener('keydown', reachedApp)
  expect(mode()).toBe('inactive')
  expect(reachedApp).not.toHaveBeenCalled()
  await vi.waitFor(() => expect(chips()[0]).toBe('Card'))
})

it('starts the chosen agent without a detached component', async () => {
  share.active = false
  await openAgentBox(render('Button'))
  await vi.waitFor(() => expect(chips()).toHaveLength(3))
  for (const label of ['Detach Page', 'Detach Close-up', 'Detach Button']) click(label)
  send('Hi')
  await vi.waitFor(() => expect(call).toHaveBeenLastCalledWith(
    'component-highlighter:agent-send-message', { chatId: 'chat', text: 'Hi' },
  ))
})

it('restores the message and screenshots when sending fails', async () => {
  publish([CHAT])
  await openAgentBox(render('Button'))
  await vi.waitFor(() => expect(chips()).toHaveLength(3))
  call.mockRejectedValueOnce(new Error('offline'))
  send('Look')
  expect(chips()).toEqual(['Button'])
  await vi.waitFor(() => expect(chips()).toEqual(['Button', 'Page', 'Close-up']))
  expect(box()!.querySelector('textarea')!.value).toBe('Look')
})

it('offers no screenshot to an agent that cannot see one', async () => {
  publish([{ ...CHAT, acceptsImages: false }])
  await openAgentBox(render('Button'))
  await vi.waitFor(() => expect(box()!.textContent).toContain('Claude: Old chat'))
  expect(box()!.querySelector('[aria-label^="Attach a screenshot"]')).toBeNull()
})

it('shares the tab once for several components, until it closes', async () => {
  await openAgentBox(render('Button'))
  await vi.waitFor(() => expect(chips()).toHaveLength(3))
  await openAgentBox(render('Card'))
  await vi.waitFor(() => expect(chips()).toEqual(['Card', 'Page', 'Close-up']))
  expect(shareApp).toHaveBeenCalledTimes(1)
  expect(share.capture.mock.calls).toEqual([['Button'], ['Card']])
  click('Close')
  expect(share.stop).toHaveBeenCalledTimes(1)
})

it('does not ask again after the user declines, until the camera is used', async () => {
  vi.mocked(shareApp).mockRejectedValueOnce(new DOMException('', 'NotAllowedError'))
  await openAgentBox(render('Button'))
  await vi.waitFor(() => expect(box()!.textContent).toContain('The screenshot was not allowed.'))
  await openAgentBox(render('Card'))
  expect(shareApp).toHaveBeenCalledTimes(1)
  click('Attach a screenshot of Card')
  await vi.waitFor(() => expect(chips()).toEqual(['Card', 'Page', 'Close-up']))
  expect(shareApp).toHaveBeenCalledTimes(2)
})

it('does not ask again after the user stops sharing', async () => {
  await openAgentBox(render('Button'))
  await vi.waitFor(() => expect(chips()).toHaveLength(3))
  share.active = false
  await openAgentBox(render('Card'))
  expect(chips()).toEqual(['Card'])
  expect(shareApp).toHaveBeenCalledTimes(1)
})

it('waits for screenshots that are still being taken', async () => {
  let finish!: (shots: Screenshot[]) => void
  share.capture.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  await openAgentBox(render('Button'))
  send('Make it pink')
  await vi.waitFor(() => expect(share.capture).toHaveBeenCalled())
  expect(call).toHaveBeenCalledTimes(1)
  finish(SHOTS)
  await vi.waitFor(() => expect(call).toHaveBeenLastCalledWith(
    'component-highlighter:agent-send-message', expect.objectContaining({ text: 'Make it pink', screenshots: SHOTS }),
  ))
})

it('shows only the turns sent from here', async () => {
  publish([CHAT])
  await openAgentBox(render('Button'))
  const transcript = box()!.querySelector<HTMLElement>('[role="log"]')!
  await vi.waitFor(() => expect(box()!.textContent).toContain('Claude: Old chat'))
  expect(transcript.hidden).toBe(true)
  await vi.waitFor(() => expect(chips()).toHaveLength(3))
  send('New')
  await vi.waitFor(() => expect(transcript.hidden).toBe(false))
  publish([{ ...CHAT, entries: [...CHAT.entries, { type: 'user', text: 'New', component: 'Button', screenshots: 2 }] }])
  expect(transcript.textContent).toBe('ButtonNew2 screenshots')
})

it('moves to the Agents tab with the same chat', async () => {
  publish([CHAT])
  await openAgentBox(render('Button'))
  await vi.waitFor(() => expect(box()!.textContent).toContain('Claude: Old chat'))
  click('Open full chat')
  expect(call).toHaveBeenLastCalledWith('component-highlighter:open-agent-chat', { chatId: 'chat' })
  expect(box()).toBeNull()
})

it.each([
  { name: 'top', style: 'position: fixed; left: 40px; top: 10px; width: 100px; height: 20px' },
  { name: 'bottom right', style: 'position: fixed; right: 0; bottom: 0; width: 100px; height: 20px' },
  { name: 'whole page', style: 'position: fixed; inset: 0' },
])('stays inside the viewport for a component at the $name', async ({ style }) => {
  await openAgentBox(render('Button', style))
  const { left, top, right, bottom } = box()!.getBoundingClientRect()
  expect({ left: left >= 0, top: top >= 0, right: right <= innerWidth, bottom: bottom <= innerHeight })
    .toEqual({ left: true, top: true, right: true, bottom: true })
})

it('keeps typing and clicks away from the app', async () => {
  await openAgentBox(render('Button'))
  const reachedApp = vi.fn()
  for (const type of ['keydown', 'click', 'pointerdown']) document.addEventListener(type, reachedApp)
  for (const type of ['keydown', 'click', 'pointerdown']) {
    box()!.querySelector('textarea')!.dispatchEvent(new Event(type, { bubbles: true, composed: true }))
  }
  expect(reachedApp).not.toHaveBeenCalled()
})
