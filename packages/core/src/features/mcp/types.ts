import type { SerializedRegistryInstance } from '../../shared/registry'

export interface RuntimeMcpOptions {
  /** Bearer token callers must send. Without one, only local callers are accepted. */
  token?: string
}

/** Compact parent-first forest; parentId is the nearest instrumented ancestor. */
export interface ComponentTreeNode {
  id: string
  parentId: string | null
  meta: SerializedRegistryInstance['meta']
}

export interface RenderedComponentTree {
  /** Name of the framework runtime that captured the tree. */
  framework: string
  rootIds: string[]
  nodes: ComponentTreeNode[]
  totalNodes: number
  truncated: boolean
}

export interface RuntimeInstance extends SerializedRegistryInstance {
  /** The component's subtree has connected DOM, even without an anchor of its own. */
  isRendered?: boolean
}

export interface RuntimePage {
  pageId: string
  /** Origin and pathname only. */
  url: string
  capturedAt: string
  selectedInstanceId: string | null
  totalInstances: number
  truncated: boolean
  instances: RuntimeInstance[]
  propsTruncated?: boolean
  componentTreeSupported?: boolean
  componentTree?: RenderedComponentTree
}

export interface RuntimeQuery {
  pageId?: string
  instanceId?: string
  includeTree?: boolean
}

export interface RuntimePages {
  pages: RuntimePage[]
  unavailableClients: number
}
