import { fileURLToPath } from 'node:url'

/** Built-in agents, plus a scripted one the E2E suites drive without a model. */
export const playgroundAgents = [
  'claude' as const,
  'codex' as const,
  'gemini' as const,
  'copilot' as const,
  {
    id: 'scripted',
    name: 'Scripted agent',
    command: process.execPath,
    args: [fileURLToPath(new URL('../packages/core/tests/fixtures/scripted-agent.mjs', import.meta.url))],
  },
]

/** The E2E suites serve their own registry. */
export const playgroundAgentSettings = process.env.AGENT_REGISTRY_URL
  ? { registry: process.env.AGENT_REGISTRY_URL }
  : true
