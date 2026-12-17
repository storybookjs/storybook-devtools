import { describe, expect, it } from 'vitest'
import { resolveAgents } from './definitions'
import type { AgentsOption } from './types'

const custom = { id: 'mine', name: 'Mine', command: 'my-agent', args: ['acp'] }

describe('resolveAgents', () => {
  it.each<{ name: string; input: AgentsOption | undefined; expected: string[] }>([
    { name: 'is off by default', input: undefined, expected: [] },
    { name: 'can be turned off', input: false, expected: [] },
    { name: 'offers every built-in', input: true, expected: ['claude', 'codex', 'gemini', 'copilot'] },
    { name: 'mixes built-in and custom agents', input: ['codex', custom], expected: ['codex', 'mine'] },
    { name: 'lets a definition replace a built-in', input: ['claude', { ...custom, id: 'claude' }], expected: ['claude'] },
  ])('$name', ({ input, expected }) => {
    expect(resolveAgents(input).map(({ id }) => id)).toEqual(expected)
  })

  it('keeps the replacement definition', () => {
    expect(resolveAgents(['claude', { ...custom, id: 'claude' }])[0]?.command).toBe('my-agent')
  })

  it('rejects an unknown built-in', () => {
    expect(() => resolveAgents(['nope' as 'claude'])).toThrowErrorMatchingInlineSnapshot(`[Error: [storybook-devtools] Unknown agent "nope". Built-in agents: claude, codex, gemini, copilot.]`)
  })
})
