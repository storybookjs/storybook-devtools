import type { ComponentInstance } from '../kernel/framework'
import type { SerializedRegistryInstance, RegistryDiff } from '../shared/registry'
import { getHostClientContext } from './host-context'

// Component registry
export const componentRegistry = new Map<string, ComponentInstance>()

export function getComponentRegistry(): Map<string, ComponentInstance> {
  return componentRegistry
}

// ─── Incremental registry sync to server ─────────────────────────────

export const pendingDiff: RegistryDiff = { added: [], removed: [], updated: [] }
let diffFlushTimer: ReturnType<typeof setTimeout> | null = null
export let rpcCallFn:
  | ((method: string, ...args: unknown[]) => Promise<unknown>)
  | null = null

export function setRegistryRpcCall(
  fn: (method: string, ...args: unknown[]) => Promise<unknown>,
) {
  if (rpcCallFn) return
  rpcCallFn = fn
  // A DevTools client is now connected — turn on prop serialization. This
  // synchronously backfills serialized props for already-mounted instances.
  ;(
    window as unknown as { __componentHighlighterActivateTracking?: () => void }
  ).__componentHighlighterActivateTracking?.()
  pushFullRegistry()
}

export async function setRegistryRpcCallWhenTrusted(
  ctx: NonNullable<ReturnType<typeof getHostClientContext>>,
) {
  if (rpcCallFn) return
  try {
    await ctx.rpc.ensureTrusted()
  } catch {
    return
  }
  setRegistryRpcCall(async (method: string, ...args: unknown[]) => {
    // `ctx.rpc.call` only accepts a literal method name from
    // `DevframeRpcServerFunctions`; this passthrough forwards an arbitrary
    // runtime method string, which no literal-keyed signature can type.
    return (
      ctx.rpc.call as (m: string, ...a: unknown[]) => Promise<unknown>
    )(method, ...args)
  })
}

function pushFullRegistry() {
  if (!rpcCallFn || componentRegistry.size === 0) return

  pendingDiff.added = []
  pendingDiff.removed = []
  pendingDiff.updated = []
  if (diffFlushTimer) {
    clearTimeout(diffFlushTimer)
    diffFlushTimer = null
  }

  const added: SerializedRegistryInstance[] = []
  for (const instance of componentRegistry.values()) {
    added.push(serializeInstance(instance))
  }
  rpcCallFn('component-highlighter:push-registry-diff', {
    added,
    removed: [],
    updated: [],
    fullSync: true,
  }).catch(() => {})
}

export function serializeInstance(
  instance: ComponentInstance,
): SerializedRegistryInstance {
  const result: SerializedRegistryInstance = {
    id: instance.id,
    meta: { ...instance.meta },
    isConnected: instance.element?.isConnected ?? false,
  }
  if (instance.serializedProps !== undefined) {
    result.serializedProps = instance.serializedProps
  }
  // React only: which top-level props currently differ from their original.
  const getEdited = (
    window as unknown as {
      __componentHighlighterGetEditedProps?: (id: string) => string[]
    }
  ).__componentHighlighterGetEditedProps
  const edited = getEdited?.(instance.id)
  if (edited && edited.length > 0) {
    result.editedProps = edited
  }
  return result
}

export function scheduleRegistryPush() {
  if (diffFlushTimer) clearTimeout(diffFlushTimer)
  diffFlushTimer = setTimeout(flushRegistryDiff, 500)
}

function flushRegistryDiff() {
  diffFlushTimer = null
  if (!rpcCallFn) return
  if (
    pendingDiff.added.length === 0 &&
    pendingDiff.removed.length === 0 &&
    pendingDiff.updated.length === 0
  )
    return

  pendingDiff.added = []
  pendingDiff.removed = []
  pendingDiff.updated = []

  const added: SerializedRegistryInstance[] = []
  for (const instance of componentRegistry.values()) {
    added.push(serializeInstance(instance))
  }

  rpcCallFn('component-highlighter:push-registry-diff', {
    added,
    removed: [],
    updated: [],
    fullSync: true,
  }).catch(() => {})
}
