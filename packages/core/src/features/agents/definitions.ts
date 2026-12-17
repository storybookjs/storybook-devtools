import type { AgentDefinition, AgentsOption, BuiltinAgentId } from './types'

// Pinned: a dev server must not run whatever a registry published last.
const BUILTIN_AGENTS: readonly (AgentDefinition & { id: BuiltinAgentId })[] = [
  npxAgent('claude', 'Claude', '@agentclientprotocol/claude-agent-acp@0.117.1'),
  npxAgent('codex', 'Codex', '@agentclientprotocol/codex-acp@2.15.0'),
  npxAgent('gemini', 'Gemini', '@google/gemini-cli@0.73.0', '--acp'),
  npxAgent('copilot', 'GitHub Copilot', '@github/copilot@1.0.126', '--acp'),
]

/** Expands the `agents` option into the agents the server may launch. */
export function resolveAgents(option: AgentsOption | undefined): AgentDefinition[] {
  if (!option) return []
  if (option === true) return [...BUILTIN_AGENTS]
  const agents = option.map(agent => {
    if (typeof agent !== 'string') return agent
    const builtin = BUILTIN_AGENTS.find(({ id }) => id === agent)
    if (!builtin) {
      const known = BUILTIN_AGENTS.map(({ id }) => id).join(', ')
      throw new Error(`[storybook-devtools] Unknown agent "${agent}". Built-in agents: ${known}.`)
    }
    return builtin
  })
  return [...new Map(agents.map(agent => [agent.id, agent])).values()]
}

function npxAgent<const Id extends BuiltinAgentId>(
  id: Id,
  name: string,
  pkg: string,
  ...args: string[]
): AgentDefinition & { id: Id } {
  return { id, name, command: 'npx', args: ['--yes', pkg, ...args] }
}
