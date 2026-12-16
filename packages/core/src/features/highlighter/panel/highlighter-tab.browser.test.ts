import { afterEach, expect, it, vi } from 'vitest'
import type { PanelContext, PanelEvent } from '../../../panel/context'
import { getStorybookIndex } from '../../storybook-process/panel/navigation'
import { mount } from './highlighter-tab'
import { highlighterState, requestDetailTab } from './state'

vi.mock('../../storybook-process/panel/navigation', () => ({
  getStorybookIndex: vi.fn(),
  invalidateStorybookIndex: vi.fn(),
  visitStory: vi.fn(),
}))
vi.mock('../../storybook-process/panel/storybook-tab', () => ({
  checkStorybook: vi.fn(async () => true),
  getStorybookStatus: vi.fn(async () => ({ running: true })),
  renderStorybookState: vi.fn(),
}))
vi.mock('../../coverage/panel/coverage-tab', () => ({
  fetchCoverage: vi.fn(async () => null),
  invalidateCoverage: vi.fn(),
  refreshCoverage: vi.fn(),
}))

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  highlighterState.requestedDetailTab = null
  vi.resetAllMocks()
  document.body.replaceChildren()
})

function setup() {
  const pane = document.createElement('div')
  pane.id = 'pane-highlighter'
  document.body.append(pane)
  const listeners = new Map<PanelEvent, () => void>()
  const panel = {
    selectedComponent: {
      id: 'button', isConnected: true,
      meta: { componentName: 'Button', filePath: '/Button.tsx', sourceId: 'button' },
    },
    registry: [],
    storybookUrl: 'http://localhost:6006',
    on: (event: PanelEvent, handler: () => void) => {
      listeners.set(event, handler)
      return () => { listeners.delete(event) }
    },
  } as unknown as PanelContext
  return { pane, panel, listeners }
}

it('retains the requested detail tab when a ready refresh supersedes a pending build', async () => {
  let resolve!: (entries: {}) => void
  const first = new Promise<{}>(done => { resolve = done })
  vi.mocked(getStorybookIndex).mockImplementationOnce(() => first).mockResolvedValue({})
  const { pane, panel, listeners } = setup()
  requestDetailTab('stories')
  cleanup = mount(pane, panel)
  listeners.get('ready')?.()
  await expect.poll(() => pane.querySelector('#hl-stories-tab-stories')?.getAttribute('aria-selected')).toBe('true')
  resolve({})
  await new Promise(done => setTimeout(done, 0))
  expect(pane.querySelector('#hl-stories-tab-stories')?.getAttribute('aria-selected')).toBe('true')
})

it('ignores a pending inspector render after unmount and releases subscriptions', async () => {
  let resolve!: (entries: {}) => void
  vi.mocked(getStorybookIndex).mockImplementationOnce(() => new Promise<{}>(done => { resolve = done })).mockResolvedValue({})
  const { pane, panel, listeners } = setup()
  cleanup = mount(pane, panel)
  cleanup()
  cleanup = undefined
  resolve({})
  await new Promise(done => setTimeout(done, 0))
  expect(listeners.size).toBe(0)
  expect(pane.childElementCount).toBe(0)
})
