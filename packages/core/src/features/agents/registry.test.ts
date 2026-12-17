import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAgentRegistry, resolveAgentRegistry } from './registry'
import type { AgentsOption, AgentSettingsOption } from './types'

const npx = (pkg: string, args?: string[]) => ({ npx: { package: pkg, ...(args ? { args } : {}) } })
const entry = (id: string, distribution: object) => ({ id, name: id.toUpperCase(), description: 'An agent', version: '9.9.9', distribution })

afterEach(() => vi.unstubAllGlobals())

function serve(...agents: object[]) {
  const fetch = vi.fn(async () => Response.json({ version: '1.0.0', agents }))
  vi.stubGlobal('fetch', fetch)
  return { registry: createAgentRegistry('https://registry.test'), fetch }
}

describe('find', () => {
  it.each([
    { name: 'npx', distribution: npx('@scope/agent@1.2.3', ['--acp']), version: undefined, expected: 'npx --yes @scope/agent@1.2.3 --acp' },
    { name: 'uvx', distribution: { uvx: { package: 'agent==0.1.0', args: ['-x'] } }, version: undefined, expected: 'uvx agent==0.1.0 -x' },
    { name: 'the version added earlier', distribution: npx('agent@1.2.3'), version: '1.0.0', expected: 'npx --yes agent@1.0.0' },
    { name: 'npx before a download', distribution: { binary: {}, ...npx('agent@1.2.3') }, version: undefined, expected: 'npx --yes agent@1.2.3' },
  ])('launches $name', async ({ distribution, version, expected }) => {
    const agent = await serve(entry('a', distribution)).registry.find('a', version)
    expect([agent?.command, ...agent?.args ?? []].join(' ')).toBe(expected)
  })

  it('passes the environment of the recipe', async () => {
    const { registry } = serve(entry('a', { npx: { package: 'agent@1.0.0', env: { NO_UPDATE: '1' } } }))
    expect((await registry.find('a'))?.env).toEqual({ NO_UPDATE: '1' })
  })

  it('refuses a version that could reach a shell', async () => {
    const { registry } = serve(entry('a', npx('agent@1.2.3')))
    await expect(registry.find('a', '1.0.0 & calc')).rejects.toThrowErrorMatchingInlineSnapshot(`[Error: Invalid version "1.0.0 & calc".]`)
  })

  it('does not know other agents', async () => {
    expect(await serve(entry('a', npx('agent@1.2.3'))).registry.find('/bin/sh')).toBeUndefined()
  })
})

describe('list', () => {
  it('offers only what it can start safely', async () => {
    const { registry } = serve(
      entry('good', npx('agent@1.2.3')),
      entry('download', { binary: { 'linux-x86_64': { archive: 'https://a.test/a.zip', cmd: './a' } } }),
      entry('unpinned', npx('agent@latest')),
      entry('flag', npx('--package=evil@1.0.0')),
      entry('shell', npx('agent@1.2.3', ['--acp && calc'])),
      { id: 'broken' },
    )
    expect(await registry.list()).toMatchInlineSnapshot(`
      [
        {
          "description": "An agent",
          "id": "good",
          "name": "GOOD",
          "version": "1.2.3",
        },
      ]
    `)
  })

  it('asks once, but again after a failure', async () => {
    const { registry, fetch } = serve(entry('a', npx('agent@1.2.3')))
    fetch.mockResolvedValueOnce(new Response('', { status: 503 }))
    await expect(registry.list()).rejects.toThrow('Could not load the agent registry.')
    await registry.list()
    await registry.list()
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})

it.each<{ name: string; agents: AgentsOption | undefined; settings?: AgentSettingsOption; expected: string | null }>([
  { name: 'off without agents', agents: undefined, settings: true, expected: null },
  { name: 'on for `true`', agents: true, expected: 'https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json' },
  { name: 'off for a fixed list', agents: ['claude'], expected: null },
  { name: 'on for a list that asks for it', agents: ['claude'], settings: { registry: 'https://mirror.test' }, expected: 'https://mirror.test' },
  { name: 'off when turned off', agents: true, settings: false, expected: null },
])('settings are $name', ({ agents, settings, expected }) => {
  expect(resolveAgentRegistry(agents, settings)).toBe(expected)
})
