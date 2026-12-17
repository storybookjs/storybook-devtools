import { expect, it } from 'vitest'
import type { DevframeHubContext, DevframeViewAction, DevframeViewIframe } from '@devframes/hub'
import { builtinModules } from '../features'
import type { ModuleUi, PanelHost } from '../panel/context'
import { PANEL_DOCK_ID } from '../shared/panel-docks'
import { PANEL_DOCK, registerStorybookDocks } from './dock-group'

type Dock = DevframeViewIframe & Partial<Pick<DevframeViewAction, 'action'>>

/** One line per registered dock, in menu order. */
function listDocks(host: PanelHost): string[] {
  // The hub registers the panel's own dock from the devframe definition.
  const home = { ...PANEL_DOCK, type: 'iframe', id: PANEL_DOCK_ID, icon: '', url: '/base/' } as Dock
  const views = new Map<string, Dock>([[PANEL_DOCK_ID, home]])
  const set = (dock: Dock) => views.set(dock.id, dock)

  registerStorybookDocks({ docks: { views, register: set, update: set } } as unknown as DevframeHubContext, {
    modules: builtinModules,
    inspectorDockId: 'my-inspector',
    clientScript: { importFrom: '/client.js' },
    ...host,
  })

  const docks = [...views.values()].sort((a, b) => (a.defaultOrder ?? 0) - (b.defaultOrder ?? 0))
  return docks.map(({ type, title, id, url, groupId, frameId, visibility, clientScript, action }) =>
    [type, title, id, url, groupId, frameId, visibility && 'hidden', (clientScript ?? action)?.importFrom].filter(Boolean).join(' | '),
  )
}

it('groups the inspector with the panel views, which share one iframe', () => {
  expect(listDocks({ agents: [], agentSettings: false })).toMatchInlineSnapshot(`
    [
      "group | Storybook | storybook",
      "iframe | Storybook UI | storybook-devtools | /base/ | storybook | storybook-devtools | /client.js",
      "action | Component Inspector | my-inspector | storybook | /client.js",
      "iframe | Component Details | storybook-devtools:highlighter | /base/#highlighter | storybook | storybook-devtools | hidden | /client.js",
      "iframe | Coverage | storybook-devtools:coverage | /base/#coverage | storybook | storybook-devtools | /client.js",
      "iframe | About | storybook-devtools:about | /base/#about | storybook | storybook-devtools | /client.js",
    ]
  `)
})

it.each<{ name: string; host: PanelHost; expected: string[] }>([
  { name: 'fixed agents', host: { agents: [{ id: 'claude', name: 'Claude' }], agentSettings: false }, expected: ['Agent Chats'] },
  { name: 'agents people choose', host: { agents: [], agentSettings: true }, expected: ['Agent Chats', 'Agent Settings'] },
])('adds the views for $name', ({ host, expected }) => {
  const withoutAgents = listDocks({ agents: [], agentSettings: false })
  const added = listDocks(host).filter(dock => !withoutAgents.includes(dock))
  expect(added.map(dock => dock.split(' | ')[1])).toEqual(expected)
})

it('uses icons that also render as images', () => {
  const tabs = builtinModules.flatMap(({ ui }: { ui?: ModuleUi }) => ui?.panelTabs ?? [])
  expect(tabs.filter(({ icon }) => !icon.includes('xmlns=')).map(({ title }) => title)).toEqual([])
})
