import { expect, it, onTestFinished } from 'vitest'
import { startPageToolsServer } from './mcp-server'

async function post(headers: Record<string, string>, body: object, ask = async (): Promise<unknown> => 'ok'): Promise<{ status: number; result?: any }> {
  const server = await startPageToolsServer(ask)
  onTestFinished(() => server.close())
  const { url, headers: credentials } = server.connection as { url: string; headers: { name: string; value: string }[] }
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      ...Object.fromEntries(credentials.map(({ name, value }) => [name, value])),
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...body }),
  })
  const text = await response.text()
  const json = text.match(/^data: (.*)$/m)?.[1] ?? text
  return { status: response.status, ...(response.ok ? { result: JSON.parse(json).result } : {}) }
}

it.each([
  { name: 'a wrong token', headers: { Authorization: 'Bearer nope' }, status: 401 },
  { name: 'no token', headers: { Authorization: '' }, status: 401 },
  { name: 'a browser page', headers: { Origin: 'http://localhost:5173' }, status: 403 },
])('refuses $name', async ({ headers, status }) => {
  expect(await post(headers, { method: 'tools/list' })).toEqual({ status })
})

it('offers only read-only tools', async () => {
  const { result } = await post({}, { method: 'tools/list' })
  expect(result.tools.map((tool: any) => [tool.name, tool.annotations.readOnlyHint])).toEqual([
    ['list_components', true], ['inspect_component', true], ['get_page_errors', true],
  ])
})

it.each([
  { name: 'an answer', tool: 'get_page_errors', ask: async () => ['boom'], expected: { text: '[\n  "boom"\n]' } },
  { name: 'a page failure', tool: 'get_page_errors', ask: async () => { throw new Error('No page') }, expected: { text: 'No page', isError: true } },
  { name: 'a tool agents may not use', tool: 'capture', ask: async () => 'secret', expected: { text: 'Unknown tool "capture".', isError: true } },
])('returns $name', async ({ tool, ask, expected }) => {
  const { result } = await post({}, { method: 'tools/call', params: { name: tool, arguments: {} } }, ask)
  expect({ text: result.content[0].text, ...(result.isError ? { isError: true } : {}) }).toEqual(expected)
})
