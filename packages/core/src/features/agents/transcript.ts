import type {
  SessionConfigOption,
  SessionUpdate,
  ToolCallUpdate,
} from '@agentclientprotocol/sdk'
import type { AgentChat, AgentChatOption, ToolDiff, ToolEntry } from './types'

/** The whole chat is re-sent on every change, so tool payloads stay bounded. */
const MAX_TOOL_TEXT = 20_000

/** A chat takes one message at a time, the first one even before it is ready. */
export function canSend(chat: AgentChat): boolean {
  return chat.status === 'ready'
    || (chat.status === 'connecting' && !chat.entries.some(({ type }) => type === 'user'))
}

/** Folds one streamed agent update into the chat. */
export function applySessionUpdate(chat: AgentChat, update: SessionUpdate): void {
  switch (update.sessionUpdate) {
    case 'agent_message_chunk':
    case 'agent_thought_chunk': {
      if (update.content.type !== 'text') return
      appendText(
        chat,
        update.sessionUpdate === 'agent_message_chunk' ? 'agent' : 'thought',
        update.content.text,
      )
      return
    }
    case 'tool_call':
    case 'tool_call_update':
      upsertTool(chat, update)
      return
    case 'plan': {
      const steps = update.entries.map(({ content, status }) => ({ text: content, status }))
      const turnStart = chat.entries.findLastIndex(({ type }) => type === 'user')
      const current = chat.entries.find(
        (entry, index) => index > turnStart && entry.type === 'plan',
      )
      if (current?.type === 'plan') current.steps = steps
      else chat.entries.push({ type: 'plan', steps })
      return
    }
    case 'config_option_update':
      chat.options = toChatOptions(update.configOptions)
      return
    case 'session_info_update':
      if (update.title) chat.title = update.title
      return
  }
}

/** Creates or updates a tool entry; omitted fields keep their value. */
export function upsertTool(chat: AgentChat, update: ToolCallUpdate): void {
  let tool = chat.entries.find(
    (entry): entry is ToolEntry => entry.type === 'tool' && entry.id === update.toolCallId,
  )
  if (!tool) {
    tool = {
      type: 'tool',
      id: update.toolCallId,
      title: 'Tool call',
      kind: 'other',
      status: 'pending',
      command: null,
      locations: [],
      diffs: [],
      output: '',
    }
    chat.entries.push(tool)
  }
  if (update.title) tool.title = update.title
  if (update.kind) tool.kind = update.kind
  if (update.status) tool.status = update.status
  tool.command = readCommand(update.rawInput) ?? tool.command
  if (update.locations) {
    tool.locations = update.locations.map(({ path, line }) => ({ path, line: line ?? null }))
  }
  if (update.content) {
    tool.diffs = update.content.flatMap((item): ToolDiff[] => item.type === 'diff'
      ? [{
          path: item.path,
          oldText: item.oldText == null ? null : truncate(item.oldText),
          newText: truncate(item.newText),
        }]
      : [])
    tool.output = truncate(update.content.flatMap(item =>
      item.type === 'content' && item.content.type === 'text' ? [item.content.text] : [],
    ).join('\n'))
  }
}

/** Keeps the choices the chat can render as a select. */
export function toChatOptions(
  options: readonly SessionConfigOption[] | null | undefined,
): AgentChatOption[] {
  return (options ?? []).flatMap(option => option.type === 'select'
    ? [{
        id: option.id,
        name: option.name,
        value: option.currentValue,
        choices: option.options
          .flatMap(choice => 'options' in choice ? choice.options : [choice])
          .map(({ value, name }) => ({ value, name })),
      }]
    : [])
}

/** Closes what a finished or stopped turn left open. */
export function endTurn(chat: AgentChat): void {
  chat.permissions = []
  for (const entry of chat.entries) {
    if (entry.type === 'tool' && (entry.status === 'pending' || entry.status === 'in_progress')) {
      entry.status = 'cancelled'
    }
  }
}

function appendText(chat: AgentChat, type: 'agent' | 'thought', text: string): void {
  const last = chat.entries.at(-1)
  if (last?.type === type) last.text += text
  else chat.entries.push({ type, text })
}

function readCommand(rawInput: unknown): string | null {
  const command = (rawInput as { command?: unknown } | null | undefined)?.command
  if (typeof command === 'string') return command
  return Array.isArray(command) ? command.join(' ') : null
}

function truncate(text: string): string {
  return text.length > MAX_TOOL_TEXT ? `${text.slice(0, MAX_TOOL_TEXT)}\n… (truncated)` : text
}
