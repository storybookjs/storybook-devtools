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
  const controller = createPanelTabs(app, [defineDevtoolsModule({ name: 'test', ui: { panelTabs: tabs } })], {} as PanelContext)
  cleanups.push(controller.dispose)
  return { controller, visible: () => Array.from(app.querySelectorAll('.tab-pane.active'), pane => pane.id) }
}

function tab(id: string, order: number, mount = vi.fn(() => vi.fn())): PanelTab {
  return { id, title: id, icon: '<svg></svg>', order, load: async () => ({ mount }) }
}

describe('module panel tabs', () => {
  it('shows one pane, and ignores tabs it does not know', async () => {
    const { controller, visible } = setup([tab('one', 1), tab('two', 2)])
    expect(visible()).toEqual([])
    expect(await controller.openTab('two')).toBe(true)
    expect(visible()).toEqual(['pane-two'])
    expect(await controller.openTab('other')).toBe(false)
    expect(visible()).toEqual(['pane-two'])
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

  it('accepts a module without UI contributions', async () => {
    const controller = createPanelTabs(document.createElement('div'), [defineDevtoolsModule({ name: 'server-only' })], {} as PanelContext)
    expect(await controller.openTab('server-only')).toBe(false)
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
