import { afterEach, expect, it, vi } from 'vitest'
import { postPanelMessage, type PanelMessage } from '../shared/panel-docks'
import { connectPanelDocks } from './panel-docks'

type Handler = (value?: unknown) => void

const ENTRIES = [
  { id: 'storybook-devtools', frameId: 'storybook-devtools', url: '/base/' },
  { id: 'details', frameId: 'storybook-devtools', url: '/base/#highlighter' },
  { id: 'storybook-devtools:coverage', frameId: 'storybook-devtools', url: '/base/#coverage' },
  { id: 'terminals', url: '/terminals/' },
]

afterEach(() => document.body.replaceChildren())

/** Docks around one real iframe, whose messages are recorded. */
function setup(selectedId: string | null) {
  const iframe = document.createElement('iframe')
  document.body.append(iframe)
  const received: PanelMessage[] = []
  iframe.contentWindow!.addEventListener('message', ({ data }) => received.push({ type: data.type, tab: data.tab }))

  const handlers = new Map<string, Handler[]>()
  const emit = (key: string, value?: unknown) => handlers.get(key)?.forEach(handler => handler(value))
  const inspecting = { value: false }
  const state = { mutate: (change: (value: typeof inspecting) => void) => change(inspecting) }
  const lastOpened: Record<string, string> = { storybook: 'storybook-devtools:coverage', nuxt: 'pages' }
  const docks = {
    selectedId,
    entries: ENTRIES,
    entryToStateMap: new Map(ENTRIES.map(entryMeta => [entryMeta.id, {
      entryMeta,
      domElements: {},
      events: { on: (event: string, handler: Handler) => {
        const key = `${entryMeta.id} ${event}`
        handlers.set(key, [...handlers.get(key) ?? [], handler])
      } },
    }])),
    switchEntry: vi.fn(async () => true),
  }
  connectPanelDocks({ docks, panel: { session: { groupLastChildIds: lastOpened } }, rpc: { sharedState: { get: async () => state } } } as unknown as Parameters<typeof connectPanelDocks>[0])
  emit('storybook-devtools dom:iframe:mounted', iframe)
  return {
    docks,
    inspecting,
    lastOpened,
    received,
    select(id: string) {
      docks.selectedId = id
      emit(`${id} entry:activated`)
    },
    close() {
      const id = docks.selectedId
      docks.selectedId = null
      emit(`${id} entry:deactivated`)
    },
    /** Posts from inside the iframe, as the panel does. */
    send(message: PanelMessage) {
      const script = iframe.contentDocument!.createElement('script')
      script.textContent = `parent.postMessage(${JSON.stringify({ channel: 'storybook-devtools:panel', ...message })}, '*')`
      iframe.contentDocument!.body.append(script)
    },
  }
}

it('shows the view of the selected dock, also to a panel that loads later', async () => {
  const { received, select, send } = setup('storybook-devtools:coverage')
  await vi.waitFor(() => expect(received).toEqual([{ type: 'open', tab: 'coverage' }]))
  select('storybook-devtools')
  await vi.waitFor(() => expect(received.at(-1)).toEqual({ type: 'open', tab: 'storybook' }))
  send({ type: 'ready' })
  await vi.waitFor(() => expect(received).toHaveLength(3))
  expect(received.at(-1)).toEqual({ type: 'open', tab: 'storybook' })
})

it('turns the app overlay off once the last view closes', async () => {
  const { inspecting, select, close } = setup('details')
  inspecting.value = true
  select('storybook-devtools:coverage')
  await new Promise(resolve => setTimeout(resolve, 20))
  expect(inspecting.value).toBe(true)
  close()
  await vi.waitFor(() => expect(inspecting.value).toBe(false))
})

it('forgets the last view once closed, so the group shows its menu', async () => {
  const { lastOpened, select, close } = setup('storybook-devtools:coverage')
  select('details')
  expect(lastOpened).toHaveProperty('storybook')
  close()
  await vi.waitFor(() => expect(lastOpened).toEqual({ nuxt: 'pages' }))
})

it.each([
  { name: 'follows a link inside the panel', selectedId: 'storybook-devtools:coverage', expected: [['details']] },
  { name: 'stays closed when a hidden panel changes view', selectedId: null, expected: [] },
  { name: 'stays on a dock outside the panel', selectedId: 'terminals', expected: [] },
])('$name', async ({ selectedId, expected }) => {
  const { docks, send } = setup(selectedId)
  send({ type: 'open', tab: 'highlighter' })
  await new Promise(resolve => setTimeout(resolve, 50))
  expect(docks.switchEntry.mock.calls).toEqual(expected)
})

it('ignores messages that do not come from the panel', async () => {
  const { docks } = setup('storybook-devtools')
  postPanelMessage(window, { type: 'open', tab: 'coverage' })
  await new Promise(resolve => setTimeout(resolve, 50))
  expect(docks.switchEntry).not.toHaveBeenCalled()
})
