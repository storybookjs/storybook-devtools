import { defineDevtoolsModule } from '../../kernel/module'
import type { RenderedComponentTree, RuntimePage, RuntimeQuery } from './types'

/**
 * Runtime MCP: read-only tools over the live component registry. The endpoint
 * is HTTP, so each builder mounts it with `createRuntimeMcp`; the module owns
 * the browser query the tools read from.
 */
export const mcpModule = defineDevtoolsModule({
  name: 'mcp',
})

declare module 'devframe' {
  interface DevframeRpcClientFunctions {
    'component-highlighter:runtime-snapshot': (query: RuntimeQuery) => RuntimePage | null
  }
}

declare global {
  interface Window {
    /** Installed by framework runtimes that can report their component tree. */
    __componentHighlighterGetComponentTree?: (maxNodes?: number) => RenderedComponentTree
  }
}
