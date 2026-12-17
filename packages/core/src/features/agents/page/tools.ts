/** A read-only question about the running page. */
export interface PageTool {
  name: PageToolName
  title: string
  description: string
  /** JSON Schema, shared by MCP and WebMCP. */
  inputSchema: {
    type: 'object'
    properties: Record<string, { type: 'string'; description: string }>
  }
}

export type PageToolName = 'list_components' | 'inspect_component' | 'get_page_errors'

/** Server → page. */
export interface PageQuery {
  id: string
  tool: PageToolName
  args: Record<string, unknown>
}

/** Page → server. */
export type PageReply =
  | { id: string; status: 'done'; value: unknown }
  | { id: string; status: 'failed'; message: string }

export const PAGE_TOOLS: readonly PageTool[] = [
  {
    name: 'list_components',
    title: 'List rendered components',
    description: 'Lists the components rendered in the app page the user has open, with their instance ID, source file, position and size.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Only components with this exact name.' },
      },
    },
  },
  {
    name: 'inspect_component',
    title: 'Inspect a rendered component',
    description: 'Returns the live HTML, computed styles, size and props of a component in the page the user has open. Use it to check how a component renders, before and after a change.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Instance ID from list_components or the message context. IDs change when a component remounts.' },
        name: { type: 'string', description: 'Component name, used when no instance has the ID. Picks the first visible one.' },
        selector: { type: 'string', description: 'CSS selector of one element inside the component to inspect instead of its root.' },
      },
    },
  },
  {
    name: 'get_page_errors',
    title: 'Read page errors',
    description: 'Returns recent console errors and warnings, uncaught exceptions, and the build error overlay of the page the user has open. Check it after editing code.',
    inputSchema: { type: 'object', properties: {} },
  },
]
