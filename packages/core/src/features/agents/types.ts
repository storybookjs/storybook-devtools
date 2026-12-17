/** An Agent Client Protocol (ACP) agent the dev server may launch. */
export interface AgentDefinition {
  /** Stable identifier. Reusing a built-in ID replaces that agent. */
  id: string
  /** Name shown in the chat. */
  name: string
  /** Executable speaking ACP over stdio. */
  command: string
  args?: readonly string[]
  /** Added to the dev server's environment. Never sent to the browser. */
  env?: Readonly<Record<string, string>>
}

export type BuiltinAgentId = 'claude' | 'codex' | 'gemini' | 'copilot'

/** `true` offers every built-in agent; a list offers exactly those agents. */
export type AgentsOption = boolean | readonly (BuiltinAgentId | AgentDefinition)[]

/** Whether people can choose their own agents, and from which registry. */
export type AgentSettingsOption = boolean | {
  /** URL in the format of the ACP registry, such as a company mirror. */
  registry?: string
}

/** An agent anyone can add from the registry. */
export interface RegistryAgent extends AgentSummary {
  description: string
  version: string
}

/** The part of an agent definition the browser may see. */
export interface AgentSummary {
  id: string
  name: string
}

/** Points at a rendered component; its live props are looked up by `id`. */
export interface ComponentRef {
  id: string
  name: string
  filePath: string
}

/** A picture of the app, base64-encoded. */
export interface Screenshot {
  /** The visible page, or a close-up of the component. */
  view: 'page' | 'component'
  mimeType: 'image/png'
  data: string
}

export type AgentChatStatus =
  | 'connecting'
  | 'auth-required'
  | 'ready'
  | 'working'
  | 'failed'

export type ToolStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled'

export interface ToolDiff {
  path: string
  /** `null` for a new file. */
  oldText: string | null
  newText: string
}

export interface ToolEntry {
  type: 'tool'
  id: string
  title: string
  kind: string
  status: ToolStatus
  /** Shell command, when the tool runs one. */
  command: string | null
  locations: { path: string; line: number | null }[]
  diffs: ToolDiff[]
  output: string
}

export type ChatEntry =
  | { type: 'user'; text: string; component: string | null; screenshots: number }
  | { type: 'agent' | 'thought' | 'notice'; text: string }
  | { type: 'plan'; steps: { text: string; status: string }[] }
  | ToolEntry

export interface PermissionPrompt {
  id: string
  /** The tool entry awaiting approval. */
  toolId: string
  options: { id: string; name: string; kind: string }[]
}

/** A session setting the agent exposes, such as its model or mode. */
export interface AgentChatOption {
  id: string
  name: string
  value: string
  choices: { value: string; name: string }[]
}

export interface AgentChat {
  id: string
  agentId: string
  agentName: string
  title: string
  status: AgentChatStatus
  /** Whether the agent can see screenshots; `null` until it has started. */
  acceptsImages: boolean | null
  /** Why the chat failed or cannot start a session. */
  error: string | null
  signIn: { id: string; name: string; description: string | null }[]
  options: AgentChatOption[]
  entries: ChatEntry[]
  permissions: PermissionPrompt[]
}
