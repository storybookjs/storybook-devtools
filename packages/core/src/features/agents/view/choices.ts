import type { AgentSummary } from '../types'

/** An agent added from the registry, at the version current back then. */
export interface AddedAgent extends AgentSummary {
  version: string
}

export interface AgentChoices {
  /** IDs of the project's agents that are turned off. */
  disabled: string[]
  added: AddedAgent[]
}

/** What the dev server offers. */
export interface AgentOffer {
  agents: readonly AgentSummary[]
  /** Whether people can choose their own agents. */
  agentSettings: boolean
}

const CHOICES_KEY = 'storybook-devtools:agents'

/** The page and the panel share an origin, so both see the same choices. */
export function readChoices(): AgentChoices {
  try {
    const { disabled, added } = JSON.parse(localStorage.getItem(CHOICES_KEY) ?? '{}') as Partial<AgentChoices>
    return {
      disabled: Array.isArray(disabled) ? disabled : [],
      added: Array.isArray(added) ? added.filter(agent => agent?.id && agent.name && agent.version) : [],
    }
  } catch {
    return { disabled: [], added: [] }
  }
}

export function writeChoices(choices: AgentChoices): void {
  localStorage.setItem(CHOICES_KEY, JSON.stringify(choices))
}

/** The agents to chat with, after the user's own choices. */
export function chosenAgents({ agents, agentSettings }: AgentOffer): AgentSummary[] {
  if (!agentSettings) return [...agents]
  const { disabled, added } = readChoices()
  return [
    ...agents.filter(({ id }) => !disabled.includes(id)),
    ...added.filter(({ id }) => !agents.some(agent => agent.id === id)),
  ]
}
