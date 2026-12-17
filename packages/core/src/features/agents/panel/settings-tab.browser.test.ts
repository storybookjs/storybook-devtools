import { afterEach, expect, it, vi } from 'vitest'
import type { PanelContext } from '../../../panel/context'
import { chosenAgents } from '../view/choices'
import { mount } from './settings-tab'

const OFFER = { agents: [{ id: 'claude', name: 'Claude' }, { id: 'mine', name: 'My agent' }], agentSettings: true }
const REGISTRY = [
  { id: 'claude-acp', name: 'Claude Agent', description: 'Already built in', version: '1.0.0' },
  { id: 'cline', name: 'Cline', description: 'Coding agent', version: '3.0.0' },
  { id: 'qwen', name: 'Qwen Code', description: 'Another one', version: '2.0.0' },
]

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  document.body.replaceChildren()
  localStorage.clear()
})

async function open(answer: () => Promise<unknown> = async () => ({ agents: REGISTRY })) {
  const pane = document.createElement('div')
  document.body.append(pane)
  const rpcCall = vi.fn(answer)
  cleanup = mount(pane, { ...OFFER, rpcClient: {}, rpcCall, on: () => () => {} } as unknown as PanelContext)
  await vi.waitFor(() => expect(pane.textContent).not.toContain('Loading'))
  return { pane, rpcCall }
}

function click(pane: HTMLElement, label: string): void {
  const match = Array.from(pane.querySelectorAll('button')).find(node =>
    node.textContent === label || node.getAttribute('aria-label') === label)
  if (!match) throw new Error(`No "${label}" button`)
  match.click()
}

const rows = (root: ParentNode, selector: string) =>
  Array.from(root.querySelectorAll(`${selector} .as-row`), row =>
    Array.from(row.querySelectorAll('.as-name, .as-note, button'), node => node.textContent).join(' | '))
const offered = () => chosenAgents(OFFER).map(({ name }) => name)

it('lists your agents, and what the registry adds to them', async () => {
  const { pane } = await open()
  expect(rows(pane, '.as-root > .as-list')).toEqual(['Claude | From this project', 'My agent | From this project'])
  expect(rows(pane, '.as-registry')).toEqual(['Cline | 3.0.0 | Add', 'Qwen Code | 2.0.0 | Add'])
})

it('adds, updates and removes an agent', async () => {
  const { pane } = await open()
  click(pane, 'Add Cline')
  expect(offered()).toEqual(['Claude', 'My agent', 'Cline'])
  expect(rows(pane, '.as-registry')).toEqual(['Qwen Code | 2.0.0 | Add'])

  cleanup!()
  const newer = REGISTRY.map(agent => ({ ...agent, version: '3.1.0' }))
  const { pane: later } = await open(async () => ({ agents: newer }))
  expect(rows(later, '.as-root > .as-list').at(-1)).toBe('Cline | 3.0.0 | Update to 3.1.0 | Remove')
  click(later, 'Update to 3.1.0')
  expect(rows(later, '.as-root > .as-list').at(-1)).toBe('Cline | 3.1.0 | Remove')
  click(later, 'Remove Cline')
  expect(offered()).toEqual(['Claude', 'My agent'])
})

it('turns an agent of the project off and on', async () => {
  const { pane } = await open()
  const toggle = pane.querySelector('input[type="checkbox"]') as HTMLInputElement
  toggle.click()
  expect(offered()).toEqual(['My agent'])
  toggle.click()
  expect(offered()).toEqual(['Claude', 'My agent'])
})

it('filters the registry', async () => {
  const { pane } = await open()
  const search = pane.querySelector('input[type="search"]') as HTMLInputElement
  const find = (text: string) => {
    search.value = text
    search.dispatchEvent(new Event('input'))
    return rows(pane, '.as-registry')
  }
  expect(find('another')).toEqual(['Qwen Code | 2.0.0 | Add'])
  expect(find('nothing')).toEqual([])
})

it('can retry when the registry does not answer', async () => {
  const { pane, rpcCall } = await open(async () => { throw new Error('Could not load the agent registry.') })
  expect(pane.querySelector('[role="alert"]')?.textContent).toBe('Could not load the agent registry.')
  rpcCall.mockResolvedValueOnce({ agents: REGISTRY })
  click(pane, 'Try again')
  await vi.waitFor(() => expect(rows(pane, '.as-registry')).toHaveLength(2))
})

it.each([
  { name: 'ignores choices when the project fixes its agents', stored: '{"disabled":["claude"]}', agentSettings: false, expected: ['Claude', 'My agent'] },
  { name: 'survives unreadable choices', stored: '{oops', agentSettings: true, expected: ['Claude', 'My agent'] },
])('$name', ({ stored, agentSettings, expected }) => {
  localStorage.setItem('storybook-devtools:agents', stored)
  expect(chosenAgents({ ...OFFER, agentSettings }).map(({ name }) => name)).toEqual(expected)
})
