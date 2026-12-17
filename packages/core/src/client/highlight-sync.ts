import type { ComponentInstance } from '../kernel/framework'
import { getHostClientContext } from './host-context'
import { getHighlightActor } from '../features/highlighter/client/highlight-machine'
import { takePickedComponent } from '../features/agents/client/pick'
import { rpcCallFn } from './registry-sync'
import { highlightsVisibleState } from './rpc-handlers'

// ─── RPC sync helpers ────────────────────────────────────────────────

export function syncHighlightState(active: boolean) {
  if (!rpcCallFn) return
  const ctx = getHostClientContext()
  if (!ctx?.rpc?.sharedState) return
  ctx.rpc.sharedState
    .get('component-highlighter:highlight-active')
    .then((state: any) =>
      state.mutate((s: any) => {
        s.value = active
      }),
    )
    .catch(() => {})
}

export function syncHighlighterTabActive(active: boolean) {
  if (!rpcCallFn) return
  const ctx = getHostClientContext()
  if (!ctx?.rpc?.sharedState) return
  ctx.rpc.sharedState
    .get('component-highlighter:highlighter-tab-active')
    .then((state: any) =>
      state.mutate((s: any) => {
        s.value = active
      }),
    )
    .catch(() => {})
}

export function syncHighlightsVisible(visible: boolean) {
  // Deferred: this runs from inside a highlight-machine action, and a failed
  // RPC send must not abort the transition.
  queueMicrotask(() => {
    try {
      highlightsVisibleState?.mutate((s) => {
        s.value = visible
      })
    } catch {}
  })
}

export function notifyClickThrough(enabled: boolean) {
  if (!rpcCallFn) return
  const message = enabled
    ? 'Click-through enabled — press Alt to disable'
    : 'Click-through disabled'
  rpcCallFn('component-highlighter:notify', { message, level: 'info' }).catch(
    () => {},
  )
}

// ─── Machine action callback for highlight clicks ────────────────────

export function handleHighlightClick(instance: ComponentInstance, e: MouseEvent) {
  if (takePickedComponent(instance)) return
  const actor = getHighlightActor()
  actor.send({
    type: 'SELECT_COMPONENT',
    component: instance,
    x: e.clientX,
    y: e.clientY,
  })
}
