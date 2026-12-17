import { afterEach, expect, it, vi } from 'vitest'
import type { PanelContext } from '../../../panel/context'
import type { AgentChat } from '../types'
import { createChatController } from '../view/chat-controller'
import { mount } from './agents-tab'
import { renderMarkdown } from '../view/markdown'

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  document.body.replaceChildren()
  localStorage.clear()
  createChatController({ rpcCall: async () => {}, reportError() {}, onChange() {} }).select(undefined)
})

const CHAT: AgentChat = {
  id: 'chat', agentId: 'claude', agentName: 'Claude', title: 'New chat', status: 'ready', acceptsImages: true, error: null,
  signIn: [], options: [], entries: [], permissions: [],
}

/** Mounts the tab; with one chat, also opens it. */
async function open(chats: AgentChat[]) {
  const pane = document.createElement('div')
  document.body.append(pane)
  const handlers = new Map<string, (value: never) => void>()
  const states: Record<string, object> = {
    'component-highlighter:agent-chats': { chats },
    'component-highlighter:agent-chat-request': { chatId: null },
  }
  const rpcCall = vi.fn(async (_method: string, _args?: unknown) => undefined)
  const panel = {
    agents: [{ id: 'claude', name: 'Claude' }],
    sharedState: {
      get: async (key: string) => ({
        value: () => states[key],
        mutate: (change: (state: never) => void) => change(states[key] as never),
        on: (_event: string, handler: (value: never) => void) => {
          handlers.set(key, handler)
          return () => {}
        },
      }),
    },
    on: () => () => {},
    notify: vi.fn(),
    rpcCall,
  } as unknown as PanelContext
  const send = (key: string, value: object): void => handlers.get(key)!(value as never)
  cleanup = mount(pane, panel)
  await vi.waitFor(() => expect(handlers.size).toBe(2))
  if (chats.length === 1) pane.querySelector<HTMLElement>('.ag-row')!.click()
  return {
    pane,
    rpcCall,
    update: (next: AgentChat[]) => send('component-highlighter:agent-chats', { chats: next }),
    request: (chatId: string) => send('component-highlighter:agent-chat-request', { chatId }),
  }
}

function click(pane: HTMLElement, label: string): void {
  const match = Array.from(pane.querySelectorAll('button')).find(node =>
    node.textContent === label || node.getAttribute('aria-label') === label)
  if (!match) throw new Error(`No "${label}" button`)
  match.click()
}

/** What the list shows, or the title of the open chat. */
function shown(pane: HTMLElement): string | string[] {
  return pane.querySelector('.ag-hdr-title')?.textContent
    ?? Array.from(pane.querySelectorAll('.ag-row'), row =>
      Array.from(row.children, node => node.textContent).filter(Boolean).join(' | '))
}

function type(pane: HTMLElement, text: string): void {
  pane.querySelector('textarea')!.value = text
  click(pane, 'Send')
}

it('lists the chats, latest first, with what needs attention', async () => {
  const { pane } = await open([
    { ...CHAT, id: 'a', title: 'Done' },
    { ...CHAT, id: 'b', title: 'Busy', status: 'working' },
    { ...CHAT, id: 'c', title: 'Waiting', status: 'working', permissions: [{ id: '1', toolId: 't', options: [] }] },
    { ...CHAT, id: 'd', title: 'Broken', status: 'failed', agentName: 'Codex' },
  ])
  expect(shown(pane)).toMatchInlineSnapshot(`
    [
      "Broken | Stopped | Codex",
      "Waiting | Needs approval | Claude",
      "Busy | Working | Claude",
      "Done | Claude",
    ]
  `)
})

it('says where to start when there are no chats', async () => {
  const { pane } = await open([])
  expect(pane.querySelector<HTMLElement>('.hl-empty')?.innerText).toMatchInlineSnapshot(`
    "No chats yet
    Turn on Component Inspector, click a component in your app, then choose Ask an agent."
  `)
  expect(pane.querySelector('textarea')).toBeNull()
})

it('opens a chat, goes back, and returns to the list when the chat is gone', async () => {
  const chats = [{ ...CHAT, id: 'a', title: 'First' }, { ...CHAT, id: 'b', title: 'Second' }]
  const { pane, rpcCall, update } = await open(chats)
  click(pane, 'FirstClaude')
  expect(shown(pane)).toBe('Claude: First')
  click(pane, 'All chats')
  expect(shown(pane)).toEqual(['Second | Claude', 'First | Claude'])
  click(pane, 'FirstClaude')
  click(pane, 'Close chat')
  expect(rpcCall).toHaveBeenLastCalledWith('component-highlighter:agent-close-chat', { chatId: 'a' })
  click(pane, 'SecondClaude')
  update([chats[0]!])
  expect(shown(pane)).toEqual(['First | Claude'])
})

it('opens the chat the page asked for', async () => {
  const { pane, request } = await open([{ ...CHAT, id: 'a', title: 'First' }, { ...CHAT, id: 'b', title: 'Second' }])
  request('a')
  expect(shown(pane)).toBe('Claude: First')
})

it('replies with text only', async () => {
  const { pane, rpcCall } = await open([CHAT])
  expect(pane.querySelector('.ag-context')).toBeNull()
  type(pane, 'Hi')
  expect(rpcCall).toHaveBeenCalledWith('component-highlighter:agent-send-message', { chatId: 'chat', text: 'Hi' })
})

it('restores the message when sending fails', async () => {
  const { pane, rpcCall } = await open([CHAT])
  rpcCall.mockRejectedValueOnce(new Error('offline'))
  type(pane, 'Hi')
  await vi.waitFor(() => expect(pane.querySelector('textarea')?.value).toBe('Hi'))
})

it('shows what an approval covers and forwards the choice', async () => {
  const { pane, rpcCall } = await open([{
    ...CHAT,
    status: 'working',
    entries: [{
      type: 'tool', id: 't', title: 'Run', kind: 'execute', status: 'pending', command: 'rm -rf dist',
      locations: [], diffs: [], output: '',
    }],
    permissions: [{ id: '1', toolId: 't', options: [{ id: 'yes', name: 'Allow once', kind: 'allow_once' }] }],
  }])
  expect(pane.querySelector('details')?.open).toBe(true)
  expect(pane.querySelector('.ag-code')?.textContent).toBe('rm -rf dist')
  click(pane, 'Allow once')
  expect(rpcCall).toHaveBeenCalledWith('component-highlighter:agent-respond-permission', {
    chatId: 'chat', permissionId: '1', optionId: 'yes',
  })
})

it('offers only the action the chat can take', async () => {
  const { pane, update } = await open([CHAT])
  const actions = () => Array.from(pane.querySelectorAll('.ag-composer-footer button')).map(node => node.textContent)
  expect(actions()).toEqual(['Send'])
  update([{ ...CHAT, status: 'working' }])
  expect(actions()).toEqual(['Stop'])
  update([{ ...CHAT, status: 'connecting' }])
  expect(actions()).toEqual(['Send'])
  update([{ ...CHAT, status: 'connecting', entries: [{ type: 'user', text: 'Hi', component: null, screenshots: 0 }] }])
  expect(actions()).toEqual([])
})

it('keeps unchanged entries in place while a reply streams', async () => {
  const { pane, update } = await open([{ ...CHAT, entries: [{ type: 'agent', text: 'One' }, { type: 'notice', text: 'a' }] }])
  const first = pane.querySelector('.ag-agent')
  update([{ ...CHAT, entries: [{ type: 'agent', text: 'One' }, { type: 'notice', text: 'ab' }] }])
  expect(pane.querySelector('.ag-agent')).toBe(first)
  expect(pane.querySelector('.ag-notice')?.textContent).toBe('ab')
})

it.each([
  { name: 'inline code and bold', input: 'Use `Button` in **pink**', expected: '<p>Use <code>Button</code> in <strong>pink</strong></p>' },
  { name: 'fenced code', input: 'Done:\n```tsx\n<Button />\n```', expected: '<p>Done:</p><pre class="ag-code"><code>&lt;Button /&gt;</code></pre>' },
  { name: 'an unfinished fence', input: '```\nconst a', expected: '<pre class="ag-code"><code>const a</code></pre>' },
  { name: 'HTML as text', input: '<img src=x onerror=alert(1)>', expected: '<p>&lt;img src=x onerror=alert(1)&gt;</p>' },
])('renders $name', ({ input, expected }) => {
  const root = document.createElement('div')
  root.append(renderMarkdown(input))
  expect(root.innerHTML).toBe(expected)
})
