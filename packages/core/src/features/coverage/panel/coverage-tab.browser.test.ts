import { afterEach, expect, it, vi } from 'vitest'
import type { PanelContext, PanelEvent } from '../../../panel/context'
import { getActionPopover } from './action-popover'
import { mount } from './coverage-tab'

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  cleanup = undefined
  vi.useRealTimers()
  document.body.replaceChildren()
})

it('releases polling, listeners and popovers and ignores pending coverage after unmount', async () => {
  vi.useFakeTimers()
  let resolve!: (value: unknown) => void
  const coverage = new Promise(done => { resolve = done })
  const rpcCall = vi.fn((method: string) => method.endsWith('get-coverage') ? coverage : Promise.resolve())
  const listeners = new Map<PanelEvent, () => void>()
  const panel = {
    registry: [], rpcCall,
    on: (event: PanelEvent, handler: () => void) => {
      listeners.set(event, handler)
      return () => { listeners.delete(event) }
    },
  } as unknown as PanelContext
  const pane = document.createElement('div')
  document.body.append(pane)
  cleanup = mount(pane, panel)
  getActionPopover()
  cleanup()
  cleanup = undefined
  resolve({ entries: [], totalComponents: 0, coveredComponents: 0, coveragePercent: 0 })
  await vi.advanceTimersByTimeAsync(10_000)
  expect(rpcCall.mock.calls.filter(([method]) => method.endsWith('get-coverage'))).toHaveLength(1)
  expect(listeners.size).toBe(0)
  expect(document.querySelector('.act-popover')).toBeNull()
  expect(pane.textContent).toBe('Loading coverage data…')
})
