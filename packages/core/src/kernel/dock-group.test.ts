import { expect, it } from 'vitest'
import type { DevframeHubContext, DevframeViewAction, DevframeViewIframe } from '@devframes/hub'
import { builtinModules } from '../features'
import { PANEL_DOCK_ID } from '../shared/panel-docks'
import { PANEL_DOCK, registerStorybookDocks } from './dock-group'

type Dock = DevframeViewIframe & Partial<Pick<DevframeViewAction, 'action'>>

it('groups the inspector with the panel views, which share one iframe', () => {
  // The hub registers the panel's own dock from the devframe definition.
  const home = { ...PANEL_DOCK, type: 'iframe', id: PANEL_DOCK_ID, icon: '', url: '/base/' } as Dock
  const views = new Map<string, Dock>([[PANEL_DOCK_ID, home]])
  const set = (dock: Dock) => views.set(dock.id, dock)

  registerStorybookDocks({ docks: { views, register: set, update: set } } as unknown as DevframeHubContext, {
    modules: builtinModules,
    inspectorDockId: 'my-inspector',
    clientScript: { importFrom: '/client.js' },
  })

  const docks = [...views.values()].sort((a, b) => (a.defaultOrder ?? 0) - (b.defaultOrder ?? 0))
  expect(docks.map(({ type, title, id, url, groupId, frameId, visibility, clientScript, action }) =>
    [type, title, id, url, groupId, frameId, visibility && 'hidden', (clientScript ?? action)?.importFrom].filter(Boolean).join(' | '),
  )).toMatchInlineSnapshot(`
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
