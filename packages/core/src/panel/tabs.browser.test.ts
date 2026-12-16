import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineDevtoolsModule } from '../kernel/module'
import { createPanelTabs } from './tabs'
import type { PanelContext, PanelTab } from './context'

const cleanups: Array<() => void> = []
afterEach(() => {
  cleanups.splice(0).forEach(cleanup => cleanup())
  document.body.replaceChildren()
})

function setup(tabs: PanelTab[]) {
  const app = document.createElement('div')
  document.body.append(app)
  const panel = { openTab: vi.fn() } as unknown as PanelContext
  const controller = createPanelTabs(app, [defineDevtoolsModule({ name: 'test', ui: { panelTabs: tabs } })], panel)
  cleanups.push(controller.dispose)
  return { app, controller }
}

function tab(id: string, order: number, mount = vi.fn(() => vi.fn())): PanelTab {
  return { id, title: id, icon: '<svg></svg>', order, load: async () => ({ mount }) }
}

describe('module panel tabs', () => {
  it('renders the registered rail and panes in order', async () => {
    const { app, controller } = setup([tab('second', 20), tab('first', 10)])
    expect(Array.from(app.querySelectorAll('.rail-btn'), button => button.getAttribute('data-tab'))).toEqual(['first', 'second'])
    expect(Array.from(app.querySelectorAll('.tab-pane'), pane => pane.id)).toEqual(['pane-first', 'pane-second'])
    await controller.openTab('first')
    expect(app.querySelector('.rail-btn.active')?.getAttribute('data-tab')).toBe('first')
  })

  it('cleans up the previous mount before switching tabs', async () => {
    const cleanup = vi.fn()
    const mount = vi.fn(() => cleanup)
    const nextMount = vi.fn(() => vi.fn())
    const { controller } = setup([tab('one', 1, mount), tab('two', 2, nextMount)])
    await controller.openTab('one')
    await controller.openTab('two')
    expect(mount).toHaveBeenCalledOnce()
    expect(cleanup).toHaveBeenCalledExactlyOnceWith()
    expect(cleanup).toHaveBeenCalledBefore(nextMount)
  })

  it('accepts a module without UI contributions', () => {
    const app = document.createElement('div')
    const controller = createPanelTabs(app, [defineDevtoolsModule({ name: 'server-only' })], {} as PanelContext)
    expect(app.querySelectorAll('.rail-btn')).toHaveLength(0)
    controller.dispose()
  })

  it('does not mount an obsolete lazy tab after a faster switch', async () => {
    const mount = vi.fn(() => vi.fn())
    let resolve!: (value: { mount: typeof mount }) => void
    const promise = new Promise<{ mount: typeof mount }>(done => { resolve = done })
    const slow = { ...tab('slow', 1), load: () => promise }
    const { controller } = setup([slow, tab('fast', 2)])
    const pending = controller.openTab('slow')
    await controller.openTab('fast')
    resolve({ mount })
    await pending
    expect(mount).not.toHaveBeenCalled()
  })
})
