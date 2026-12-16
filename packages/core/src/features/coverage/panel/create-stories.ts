import type { PanelContext } from '../../../panel/context'
import {
  pickRepresentativeByKey,
  propsFingerprint,
} from '../../../shared/instance-selection'
import { type RegistryInstance } from '../../../panel/types'

// ─── Story creation from coverage ───────────────────────────────────

/** Suggest a story name based on meaningful prop values */
export function suggestStoryName(props: Record<string, unknown>): string {
  const meaningfulProps = ['variant', 'type', 'size', 'mode', 'status', 'kind', 'color', 'intent', 'appearance']
  for (const propName of meaningfulProps) {
    const value = props[propName]
    if (typeof value === 'string' && value.length > 0 && value.length < 30) {
      return value.charAt(0).toUpperCase() + value.slice(1)
    }
  }
  for (const [, value] of Object.entries(props)) {
    if (typeof value === 'boolean' && value) continue
    if (typeof value === 'string' && value.length > 0 && value.length < 30) {
      return value.charAt(0).toUpperCase() + value.slice(1)
    }
  }
  return 'Default'
}

/** Fetch the registry snapshot from the server (RPC) */
/** Read the registry from shared state (synced automatically from client) */
export function fetchRegistry(panel: PanelContext): RegistryInstance[] {
  try {
    return panel.registry
  } catch {
    return []
  }
}

/** A representative instance picked for story creation, plus its position among live siblings sharing the same filePath (for the creation toast). */
interface InstanceSelection {
  instance: RegistryInstance
  /** 1-based position among all connected instances of this component. */
  index: number
  /** Total connected instances of this component (siblings). */
  total: number
}

/**
 * Collect unique instances of a component from the server registry snapshot,
 * deduplicated by their serialized props fingerprint. When several instances
 * share a fingerprint, the one carrying live edits is kept (see
 * `pickRepresentativeByKey`) so an edited sibling's props are never silently
 * dropped in favor of an unedited one.
 */
async function collectUniqueInstances(
  panel: PanelContext,
  filePath: string,
): Promise<InstanceSelection[]> {
  const instances = await fetchRegistry(panel)
  const matching = instances.filter(
    (i) => i.meta?.filePath === filePath && i.isConnected,
  )
  const representatives = pickRepresentativeByKey(matching, (i) =>
    i.serializedProps ? propsFingerprint(i.serializedProps) : '{}',
  )
  return representatives.map((instance) => ({
    instance,
    index: matching.indexOf(instance) + 1,
    total: matching.length,
  }))
}

/**
 * Collect all unique visible instances across ALL components from the server
 * registry snapshot. Deduplicates by (filePath + propsFingerprint), same
 * edited-instance preference as `collectUniqueInstances`.
 */
export async function collectAllVisibleInstances(panel: PanelContext): Promise<InstanceSelection[]> {
  const instances = await fetchRegistry(panel)
  const connected = instances.filter((i) => i.meta?.filePath && i.isConnected)
  const representatives = pickRepresentativeByKey(connected, (i) => {
    const fp = i.serializedProps ? propsFingerprint(i.serializedProps) : '{}'
    return `${i.meta.filePath}::${fp}`
  })
  return representatives.map((instance) => {
    const siblings = connected.filter(
      (i) => i.meta.filePath === instance.meta.filePath,
    )
    return {
      instance,
      index: siblings.indexOf(instance) + 1,
      total: siblings.length,
    }
  })
}

/**
 * Create stories for a component by calling the server's create-story RPC
 * directly with instance data from the registry snapshot.
 */
export async function createStoryForComponent(panel: PanelContext, filePath: string): Promise<boolean> {
  const selections = await collectUniqueInstances(panel, filePath)
  if (selections.length === 0) return false

  for (const { instance, index, total } of selections) {
    try {
      await panel.rpcCall('component-highlighter:create-story', {
        meta: instance.meta,
        serializedProps: instance.serializedProps,
        ...(total > 1 ? { sourceInstance: { index, total } } : {}),
      })
    } catch {
      // Best effort; continue with remaining instances
    }
  }
  return true
}

/**
 * Check whether a component is currently rendered using the server registry snapshot.
 */
