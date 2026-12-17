import { afterEach, expect, it } from 'vitest'
import { componentRegistry } from '../../../client/registry-sync'
import { enablePageErrors, forgetPageErrors } from './page-errors'
import { registerWebMcpTools, runPageTool } from './page-tools'

afterEach(() => {
  componentRegistry.clear()
  document.body.replaceChildren()
  forgetPageErrors()
  delete (document as any).modelContext
})

function render(id: string, componentName: string, html: string): void {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  componentRegistry.set(id, {
    id, props: {}, serializedProps: { label: 'Save' }, element: host.firstElementChild as HTMLElement,
    meta: { componentName, filePath: `/app/${componentName}.tsx`, relativeFilePath: `${componentName}.tsx`, sourceId: id, isDefaultExport: true },
  })
}

const BUTTON = '<button style="color: rgb(1, 2, 3); width: 80px; height: 20px; padding: 0"><i style="color: rgb(4, 5, 6)">Save</i></button>'

it.each([
  { name: 'by ID', args: { id: 'b1' }, expected: { id: 'b1', color: 'rgb(1, 2, 3)' } },
  { name: 'by name, when the ID is gone', args: { id: 'old', name: 'Button' }, expected: { id: 'b1', color: 'rgb(1, 2, 3)' } },
  { name: 'an element inside', args: { id: 'b1', selector: 'i' }, expected: { id: 'b1', color: 'rgb(4, 5, 6)' } },
])('inspects $name', ({ args, expected }) => {
  render('b1', 'Button', BUTTON)
  const result = runPageTool('inspect_component', args) as any
  expect({ id: result.id, color: result.styles.color }).toEqual(expected)
})

it.each([
  { name: 'an unknown component', args: { name: 'Card' }, expected: 'No such component in the page. Rendered components: Button.' },
  { name: 'an unknown element', args: { id: 'b1', selector: 'a' }, expected: 'Nothing in Button matches "a".' },
])('explains $name', ({ args, expected }) => {
  render('b1', 'Button', BUTTON)
  expect(() => runPageTool('inspect_component', args)).toThrow(expected)
})

it('lists connected components by name', () => {
  render('b1', 'Button', BUTTON)
  render('c1', 'Card', '<p>Card</p>')
  render('b2', 'Button', BUTTON)
  componentRegistry.get('b2')!.element.remove()
  const { total, components } = runPageTool('list_components', { name: 'Button' }) as any
  expect({ total, ids: components.map((item: any) => item.id), width: components[0].rect.width })
    .toEqual({ total: 1, ids: ['b1'], width: 80 })
})

it('reports console errors and the build overlay', () => {
  enablePageErrors()
  console.error('Broken', { id: 1 })
  const overlay = document.createElement('rsbuild-error-overlay')
  overlay.attachShadow({ mode: 'open' }).innerHTML = '<style>a{}</style><pre>Unexpected token</pre>'
  document.body.append(overlay)
  expect((runPageTool('get_page_errors', {}) as any[]).map(({ level, message }) => ({ level, message }))).toEqual([
    { level: 'build', message: 'Unexpected token' },
    { level: 'error', message: 'Broken {"id":1}' },
  ])
})

it('offers the tools to browser agents through WebMCP', async () => {
  const tools: any[] = []
  ;(document as any).modelContext = { registerTool: (tool: unknown) => { tools.push(tool) } }
  registerWebMcpTools()
  expect(tools.map(({ name }) => name)).toEqual([
    'storybook_list_components', 'storybook_inspect_component', 'storybook_get_page_errors',
  ])
  render('b1', 'Button', BUTTON)
  const { content } = await tools[0].execute({})
  expect(JSON.parse(content[0].text).total).toBe(1)
})
