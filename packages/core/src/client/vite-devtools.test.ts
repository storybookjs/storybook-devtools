import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DockClientScriptContext } from '@vitejs/devtools-kit/client'

vi.mock('../features/highlighter/client/overlay/index', () => ({
  overlayEvents: { on: vi.fn(() => () => {}) },
  showStoryCreationFeedback: vi.fn(),
  hideContextMenu: vi.fn(),
}))
vi.mock('./listeners', () => ({ autoInitRpc: vi.fn(), setRegistryRpcCall: vi.fn() }))

import clientScriptSetup from './vite-devtools'

afterEach(() => vi.unstubAllGlobals())

function createDock(isActive: boolean, type = 'action') {
  vi.stubGlobal('window', {})
  const handlers = new Map<string, Set<() => void>>()
  const ctx = {
    clientType: 'embedded',
    current: {
      isActive,
      entryMeta: { id: 'component-highlighter', type },
      events: {
        on: (name: string, handler: () => void) => {
          const set = handlers.get(name) ?? new Set()
          set.add(handler)
          handlers.set(name, set)
          return () => set.delete(handler)
        },
      },
    },
    rpc: { ensureTrusted: vi.fn(async () => true), call: vi.fn(async () => {}) },
    panel: { session: {} },
    docks: {
      selectedId: null as string | null,
      entries: [
        { id: 'component-highlighter', type: 'action', groupId: 'storybook' },
        { id: 'storybook-devtools', type: 'iframe', groupId: 'storybook' },
      ],
      entryToStateMap: new Map(),
      switchEntry: vi.fn(async () => true),
    },
  }
  return {
    ctx: ctx as unknown as DockClientScriptContext,
    call: ctx.rpc.call,
    docks: ctx.docks,
    emit: (name: string) => handlers.get(name)?.forEach(handler => handler()),
  }
}

describe('Storybook dock lifecycle', () => {
  it('activates on the first click when the host loads the action after selecting it', async () => {
    // The hub selects the entry, emits entry:activated, THEN imports its action.
    const { ctx, call } = createDock(true)
    clientScriptSetup(ctx)
    await vi.waitFor(() => expect(call).toHaveBeenCalledWith(
      'component-highlighter:set-highlight-mode', { enabled: true },
    ))
  })

  it('does not stack activation handlers when the host executes the action again', async () => {
    const { ctx, call, emit } = createDock(false)
    clientScriptSetup(ctx)
    clientScriptSetup(ctx)
    call.mockClear()
    emit('entry:activated')
    await vi.waitFor(() => expect(call).toHaveBeenCalledTimes(1))
  })

  it('ignores deactivations of an inspector that was not active', () => {
    const { ctx, call, emit } = createDock(false)
    clientScriptSetup(ctx)
    emit('entry:deactivated')
    expect(call).not.toHaveBeenCalled()
  })

  it('leaves the highlight mode alone when a panel view opens', () => {
    const { ctx, call, emit } = createDock(true, 'iframe')
    clientScriptSetup(ctx)
    emit('entry:activated')
    emit('entry:deactivated')
    expect(call).not.toHaveBeenCalled()
  })

  it.each([
    { name: 'closes the inspector dock', selectedId: 'component-highlighter', closed: [[null]], calls: [] },
    {
      name: 'stops an inspector started by the shortcut', selectedId: null, closed: [],
      calls: [['component-highlighter:set-highlight-mode', { enabled: false }]],
    },
  ])('double Escape $name', ({ selectedId, closed, calls }) => {
    const { ctx, call, docks } = createDock(false)
    clientScriptSetup(ctx)
    docks.selectedId = selectedId
    ;(window as unknown as { __componentHighlighterDeactivateDock: () => void }).__componentHighlighterDeactivateDock()
    expect(docks.switchEntry.mock.calls).toEqual(closed)
    expect(call.mock.calls).toEqual(calls)
  })

  it('registers navigation and save handlers once per RPC client, including reconnects', () => {
    for (let connection = 0; connection < 2; connection++) {
      const { ctx } = createDock(false)
      const register = vi.fn()
      Object.assign(ctx.rpc, { client: { register } })
      clientScriptSetup(ctx)
      clientScriptSetup(ctx)
      expect(register.mock.calls.map(([fn]) => fn.name)).toEqual([
        'component-highlighter:do-visit-story',
        'component-highlighter:story-created',
      ])
    }
  })
})
