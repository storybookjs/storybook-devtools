import { componentRegistry } from '../../../client/registry-sync'
import type { ComponentInstance } from '../../../kernel/framework'
import { PAGE_TOOLS, type PageToolName } from '../page/tools'
import { readPageErrors } from './page-errors'

const MAX_COMPONENTS = 200
const MAX_HTML = 8_000
const STYLES = [
  'display', 'position', 'width', 'height', 'margin', 'padding', 'gap', 'flex-direction',
  'align-items', 'justify-content', 'grid-template-columns', 'overflow', 'color',
  'background-color', 'background-image', 'border', 'border-radius', 'box-shadow', 'opacity',
  'visibility', 'z-index', 'transform', 'font-family', 'font-size', 'font-weight', 'line-height',
  'text-align',
]
const UNSET = new Set(['none', 'normal', 'auto', 'static', '0px', 'rgba(0, 0, 0, 0)'])

/** The experimental browser API; absent in most browsers. */
interface ModelContext {
  registerTool(tool: {
    name: string
    description: string
    inputSchema: object
    annotations: { readOnlyHint: boolean }
    execute(args: Record<string, unknown>): Promise<{ content: { type: 'text'; text: string }[] }>
  }): unknown
}

export function runPageTool(tool: PageToolName, args: Record<string, unknown>): unknown {
  switch (tool) {
    case 'list_components':
      return listComponents(args['name'])
    case 'inspect_component':
      return inspectComponent(args)
    case 'get_page_errors': {
      const errors = readPageErrors()
      return errors.length ? errors : 'No errors recorded.'
    }
  }
}

/** Offers the same tools to agents built into the browser (WebMCP). */
export function registerWebMcpTools(): void {
  const context = (document as { modelContext?: ModelContext }).modelContext
    ?? (navigator as { modelContext?: ModelContext }).modelContext
  for (const { name, description, inputSchema } of context ? PAGE_TOOLS : []) {
    try {
      const result = context!.registerTool({
        name: `storybook_${name}`,
        description,
        inputSchema,
        annotations: { readOnlyHint: true },
        execute: async args => ({
          content: [{ type: 'text', text: JSON.stringify(runPageTool(name, args), null, 2) }],
        }),
      })
      void Promise.resolve(result).catch(() => {})
    } catch { /* the draft API changed */ }
  }
}

function listComponents(name: unknown): object {
  const matches = rendered().filter(({ meta }) => !name || meta.componentName === name)
  return {
    page: location.href,
    viewport: { width: innerWidth, height: innerHeight },
    total: matches.length,
    components: matches.slice(0, MAX_COMPONENTS).map(instance => ({
      id: instance.id,
      name: instance.meta.componentName,
      file: instance.meta.relativeFilePath || instance.meta.filePath,
      ...measure(instance.element),
    })),
  }
}

function inspectComponent({ id, name, selector }: Record<string, unknown>): object {
  const instances = rendered()
  const named = instances.filter(({ meta }) => meta.componentName === name)
  const instance = instances.find(item => item.id === id)
    ?? named.find(({ element }) => measure(element).inViewport)
    ?? named[0]
  if (!instance) {
    const names = [...new Set(instances.map(({ meta }) => meta.componentName))].join(', ')
    throw new Error(`No such component in the page. Rendered components: ${names || 'none'}.`)
  }
  const element = selector ? instance.element.querySelector(String(selector)) : instance.element
  if (!element) throw new Error(`Nothing in ${instance.meta.componentName} matches "${String(selector)}".`)

  const computed = getComputedStyle(element)
  const html = element.outerHTML
  return {
    id: instance.id,
    name: instance.meta.componentName,
    file: instance.meta.relativeFilePath || instance.meta.filePath,
    ...measure(element),
    styles: Object.fromEntries(STYLES
      .map(property => [property, computed.getPropertyValue(property)] as const)
      .filter(([, value]) => value && !UNSET.has(value))),
    props: instance.serializedProps ?? {},
    html: html.length > MAX_HTML ? `${html.slice(0, MAX_HTML)}… (truncated)` : html,
  }
}

function rendered(): ComponentInstance[] {
  return [...componentRegistry.values()]
    .filter(({ element }) => element?.isConnected && element.nodeType === Node.ELEMENT_NODE)
}

function measure(element: Element): { rect: Record<'x' | 'y' | 'width' | 'height', number>; inViewport: boolean } {
  const { x, y, width, height, right, bottom } = element.getBoundingClientRect()
  return {
    rect: { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) },
    inViewport: width > 0 && height > 0 && right > 0 && bottom > 0 && x < innerWidth && y < innerHeight,
  }
}
