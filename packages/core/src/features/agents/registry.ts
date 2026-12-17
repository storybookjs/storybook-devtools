import { z } from 'zod'
import type { AgentDefinition, AgentsOption, AgentSettingsOption, RegistryAgent } from './types'

const DEFAULT_REGISTRY = 'https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json'
const CACHE_MS = 5 * 60_000
const FETCH_TIMEOUT_MS = 10_000

// Windows starts npx through a shell, so nothing here may mean something to it.
const VERSION = /^\d[\w.+-]*$/
const PACKAGE = /^((?:@[\w-][\w.-]*\/)?\w[\w.-]*)(@|==)(\d[\w.+-]*)$/
const ARGUMENT = /^[\w@./=:+,-]+$/

const RECIPE = z.object({
  package: z.string().regex(PACKAGE),
  args: z.array(z.string().regex(ARGUMENT)).default([]),
  env: z.record(z.string(), z.string()).optional(),
})
const ENTRY = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().default(''),
  version: z.string().regex(VERSION),
  distribution: z.object({ npx: z.unknown(), uvx: z.unknown() }).partial(),
})

export interface AgentRegistry {
  /** Agents that start through `npx` or `uvx`; others need a download. */
  list(): Promise<RegistryAgent[]>
  /** Launches what the registry says, at `version` if given. */
  find(id: string, version?: string): Promise<AgentDefinition | undefined>
}

/** The registry URL, or `null` when users cannot add agents themselves. */
export function resolveAgentRegistry(
  agents: AgentsOption | undefined,
  settings: AgentSettingsOption = agents === true,
): string | null {
  if (!agents || !settings) return null
  return (settings !== true && settings.registry) || DEFAULT_REGISTRY
}

export function createAgentRegistry(url: string): AgentRegistry {
  let cached: { at: number; entries: Promise<RegistryEntry[]> } | undefined

  return {
    list: async () => (await load()).map(({ id, name, description, version }) => ({ id, name, description, version })),
    async find(id, version) {
      const entry = (await load()).find(item => item.id === id)
      if (!entry) return undefined
      if (version && !VERSION.test(version)) throw new Error(`Invalid version "${version}".`)
      return entry.launch(version ?? entry.version)
    },
  }

  function load(): Promise<RegistryEntry[]> {
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.entries
    const entries = fetchEntries(url)
    const next = { at: Date.now(), entries }
    cached = next
    entries.catch(() => { if (cached === next) cached = undefined })
    return entries
  }
}

interface RegistryEntry extends RegistryAgent {
  launch(version: string): AgentDefinition
}

async function fetchEntries(url: string): Promise<RegistryEntry[]> {
  const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }).catch(() => undefined)
  if (!response?.ok) throw new Error('Could not load the agent registry. Check your connection.')
  const { agents } = z.object({ agents: z.array(z.unknown()) }).parse(await response.json())
  return agents.flatMap(agent => parseEntry(agent) ?? [])
}

/** Skips entries it cannot start, so one odd entry does not hide the others. */
function parseEntry(input: unknown): RegistryEntry | undefined {
  const entry = ENTRY.safeParse(input).data
  if (!entry) return undefined
  const { distribution, ...agent } = entry
  for (const runner of ['npx', 'uvx'] as const) {
    const recipe = RECIPE.safeParse(distribution[runner]).data
    if (!recipe) continue
    const [, name, separator, version] = PACKAGE.exec(recipe.package)!
    return {
      ...agent,
      version: version!,
      launch: version => ({
        id: agent.id,
        name: agent.name,
        command: runner,
        args: [...runner === 'npx' ? ['--yes'] : [], `${name}${separator}${version}`, ...recipe.args],
        ...(recipe.env ? { env: recipe.env } : {}),
      }),
    }
  }
  return undefined
}
