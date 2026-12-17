import type { SessionUpdate } from '@agentclientprotocol/sdk'
import { expect, it } from 'vitest'
import { applySessionUpdate, endTurn } from './transcript'
import type { AgentChat } from './types'

function chatAfter(updates: SessionUpdate[]): AgentChat {
  const chat: AgentChat = {
    id: 'chat', agentId: 'a', agentName: 'A', title: 'New chat', status: 'working', acceptsImages: true, error: null,
    signIn: [], options: [], entries: [], permissions: [],
  }
  for (const update of updates) applySessionUpdate(chat, update)
  return chat
}

const text = (value: string) => ({ type: 'text' as const, text: value })

it('joins message chunks and keeps thoughts apart', () => {
  expect(chatAfter([
    { sessionUpdate: 'agent_thought_chunk', content: text('Hmm') },
    { sessionUpdate: 'agent_message_chunk', content: text('Hel') },
    { sessionUpdate: 'agent_message_chunk', content: text('lo') },
  ]).entries).toMatchInlineSnapshot(`
    [
      {
        "text": "Hmm",
        "type": "thought",
      },
      {
        "text": "Hello",
        "type": "agent",
      },
    ]
  `)
})

it('merges tool updates, keeping omitted fields', () => {
  expect(chatAfter([
    { sessionUpdate: 'tool_call', toolCallId: '1', title: 'Run tests', kind: 'execute', rawInput: { command: 'pnpm test' } },
    { sessionUpdate: 'tool_call_update', toolCallId: '1', status: 'completed', content: [{ type: 'content', content: text('ok') }] },
  ]).entries).toMatchInlineSnapshot(`
    [
      {
        "command": "pnpm test",
        "diffs": [],
        "id": "1",
        "kind": "execute",
        "locations": [],
        "output": "ok",
        "status": "completed",
        "title": "Run tests",
        "type": "tool",
      },
    ]
  `)
})

it('updates the plan in place', () => {
  expect(chatAfter([
    { sessionUpdate: 'plan', entries: [{ content: 'Edit', priority: 'high', status: 'pending' }] },
    { sessionUpdate: 'agent_message_chunk', content: text('Working') },
    { sessionUpdate: 'plan', entries: [{ content: 'Edit', priority: 'high', status: 'completed' }] },
  ]).entries).toMatchInlineSnapshot(`
    [
      {
        "steps": [
          {
            "status": "completed",
            "text": "Edit",
          },
        ],
        "type": "plan",
      },
      {
        "text": "Working",
        "type": "agent",
      },
    ]
  `)
})

it('flattens grouped options and skips toggles', () => {
  expect(chatAfter([{
    sessionUpdate: 'config_option_update',
    configOptions: [
      { type: 'select', id: 'model', name: 'Model', currentValue: 'a', options: [{ group: 'g', name: 'G', options: [{ value: 'a', name: 'A' }] }] },
      { type: 'boolean', id: 'fast', name: 'Fast', currentValue: true },
    ],
  }]).options).toMatchInlineSnapshot(`
    [
      {
        "choices": [
          {
            "name": "A",
            "value": "a",
          },
        ],
        "id": "model",
        "name": "Model",
        "value": "a",
      },
    ]
  `)
})

it('stops unfinished tools when a turn ends', () => {
  const chat = chatAfter([{ sessionUpdate: 'tool_call', toolCallId: '1', title: 'Run', status: 'in_progress' }])
  endTurn(chat)
  expect(chat.entries[0]).toMatchObject({ status: 'cancelled' })
})
