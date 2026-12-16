import type { DevToolsClientContext } from '@vitejs/devtools-kit/client'
import { componentRegistry, rpcCallFn, serializeInstance } from '../../../client/registry-sync'
import { getHighlightActor } from '../../highlighter/client/highlight-machine'
import type { RuntimeInstance, RuntimePage, RuntimeQuery } from '../types'

const MAX_INSTANCES = 200
const MAX_PROPS_LENGTH = 32_000

// `getRandomValues` also works on non-HTTPS LAN dev URLs, where `randomUUID` does not.
const pageId = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
  n.toString(16),
).join('-')

function captureRuntimePage(query: RuntimeQuery): RuntimePage | null {
  // Props are only serialized once the page is trusted.
  if (!rpcCallFn || (query.pageId && query.pageId !== pageId)) return null
  const getTree = window.__componentHighlighterGetComponentTree
  // A tree node can be a fragment, a text-only component or a transparent
  // wrapper, none of which has a highlighter element of its own.
  const renderedIds =
    query.instanceId && getTree
      ? new Set(getTree(Infinity).nodes.map((node) => node.id))
      : undefined
  const mounted = [...componentRegistry.values()].filter(
    (instance) => instance.element?.isConnected || renderedIds?.has(instance.id),
  )
  const matches = query.instanceId
    ? mounted.filter((instance) => instance.id === query.instanceId)
    : mounted
  let propsTruncated = false
  const instances = matches.slice(0, MAX_INSTANCES).map((instance) => {
    const data: RuntimeInstance = serializeInstance(instance)
    if (renderedIds) data.isRendered = renderedIds.has(instance.id)
    if (!query.instanceId) {
      delete data.serializedProps
    } else if (JSON.stringify(data.serializedProps ?? {}).length > MAX_PROPS_LENGTH) {
      delete data.serializedProps
      propsTruncated = true
    }
    return data
  })
  return {
    pageId,
    url: location.origin + location.pathname,
    capturedAt: new Date().toISOString(),
    selectedInstanceId: getHighlightActor().getSnapshot().context.selectedComponentId,
    instances,
    totalInstances: mounted.length,
    truncated: matches.length > instances.length,
    propsTruncated,
    componentTreeSupported: !!getTree,
    ...(query.includeTree && getTree ? { componentTree: getTree() } : {}),
  }
}

/** Lets the server query this page's mounted components on demand. */
export function registerRuntimeSnapshotHandler(
  client: NonNullable<DevToolsClientContext['rpc']['client']>,
): void {
  client.register({
    name: 'component-highlighter:runtime-snapshot',
    type: 'query',
    handler: captureRuntimePage,
  })
}
