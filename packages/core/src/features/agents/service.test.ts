import { fileURLToPath } from 'node:url'
import type { McpServer } from '@agentclientprotocol/sdk'
import { expect, it, onTestFinished, vi } from 'vitest'
import { startPageToolsServer } from './page/mcp-server'
import { createAgentService, type AgentService } from './service'
import type { AgentChat, AgentDefinition } from './types'

const SCRIPTED: AgentDefinition = {
  id: 'scripted',
  name: 'Scripted',
  command: process.execPath,
  args: [fileURLToPath(new URL('../../../tests/fixtures/scripted-agent.mjs', import.meta.url))],
}

const BUTTON = { id: 'button-1', name: 'Button', filePath: '/app/Button.tsx' }

/** Starts a chat with a real agent process. */
async function start(agent: AgentDefinition = SCRIPTED, workflow: string | null = null, mcpServers: McpServer[] = []): Promise<{
  service: AgentService
  chatId: string
  chat: () => AgentChat
  status: (expected: AgentChat['status']) => Promise<void>
}> {
  let chats: AgentChat[] = []
  const service = createAgentService({
    findAgent: async id => id === agent.id ? agent : undefined,
    cwd: process.cwd(),
    publish: next => { chats = next },
    describeComponent: async ({ name, filePath }) => ({ name, filePath, storyPath: null, props: { label: 'Save' } }),
    describeWorkflow: async () => workflow,
    getMcpServers: async () => mcpServers,
  })
  onTestFinished(() => service.dispose())
  const chatId = await service.createChat(agent.id)
  return {
    service,
    chatId,
    chat: () => chats[0]!,
    status: expected => vi.waitFor(() => expect(chats[0]?.status).toBe(expected), 5_000),
  }
}

it('answers a message about the selected component', async () => {
  const { service, chatId, chat, status } = await start()
  await status('ready')
  await service.sendMessage(chatId, { text: 'Hello', component: BUTTON })
  await status('ready')
  expect(chat().title).toBe('Hello')
  expect(chat().entries).toMatchInlineSnapshot(`
    [
      {
        "component": "Button",
        "screenshots": 0,
        "text": "Hello",
        "type": "user",
      },
      {
        "text": "You said: Hello
    Context: the component selected in the running app.
    - Name: Button
    - Source: /app/Button.tsx
    - Stories: none yet
    - Current props: {"label":"Save"}",
        "type": "agent",
      },
    ]
  `)
})

it('holds the first message until the agent has started', async () => {
  const { service, chatId, chat } = await start()
  expect(chat().status).toBe('connecting')
  await service.sendMessage(chatId, { text: 'Hello' })
  await expect(service.sendMessage(chatId, { text: 'Again' })).rejects.toThrow('not ready')
  await vi.waitFor(() => expect(chat().entries.at(-1)).toEqual({ type: 'agent', text: 'You said: Hello' }))
})

it('holds the first message through sign-in', async () => {
  const { service, chatId, chat, status } = await start({ ...SCRIPTED, env: { SCRIPTED_AGENT_AUTH: '1' } })
  await service.sendMessage(chatId, { text: 'Hello' })
  await status('auth-required')
  service.authenticate(chatId, 'login')
  await vi.waitFor(() => expect(chat().entries.at(-1)).toEqual({ type: 'agent', text: 'You said: Hello' }))
})

it.each([
  { name: 'sends screenshots', env: {}, reply: 'Saw a image/png screenshot. Saw a image/png screenshot. You said: Look\nScreenshot: the visible page.\nScreenshot: close-up of the selected component.' },
  { name: 'leaves screenshots out for agents without image support', env: { SCRIPTED_AGENT_PLAIN: '1' }, reply: 'You said: Look' },
])('$name', async ({ env, reply }) => {
  const { service, chatId, chat } = await start({ ...SCRIPTED, env })
  await service.sendMessage(chatId, {
    text: 'Look',
    screenshots: [
      { view: 'page', mimeType: 'image/png', data: 'AAAA' },
      { view: 'component', mimeType: 'image/png', data: 'AAAA' },
    ],
  })
  await vi.waitFor(() => expect(chat().entries.at(-1)).toEqual({ type: 'agent', text: reply }))
  expect(chat().entries[0]).toEqual({ type: 'user', text: 'Look', component: null, screenshots: 2 })
  expect(chat().entries.some(({ type }) => type === 'notice')).toBe(reply === 'You said: Look')
  // Chats are re-sent on every change, so they never carry the image.
  expect(JSON.stringify(chat())).not.toContain('AAAA')
})

it('gives agents the page tools', async () => {
  const server = await startPageToolsServer(async (tool, args) => ({ tool, args }))
  onTestFinished(() => server.close())
  const { service, chatId, chat } = await start(SCRIPTED, null, [server.connection])
  await service.sendMessage(chatId, { text: 'look at inspect_component {"name":"Button"}' })
  await vi.waitFor(() => expect(chat().entries.at(-1)).toMatchObject({ type: 'agent' }))
  expect(JSON.parse((chat().entries.at(-1) as { text: string }).text))
    .toEqual({ tool: 'inspect_component', args: { name: 'Button' } })
})

it('says when an agent cannot use the page tools', async () => {
  const server = await startPageToolsServer(async () => null)
  onTestFinished(() => server.close())
  const { chat, status } = await start({ ...SCRIPTED, env: { SCRIPTED_AGENT_PLAIN: '1' } }, null, [server.connection])
  await status('ready')
  expect(chat().entries).toMatchInlineSnapshot(`
    [
      {
        "text": "This agent cannot connect to the page tools, so it cannot look at the page.",
        "type": "notice",
      },
    ]
  `)
})

it('sends the project workflow with the first message only', async () => {
  const { service, chatId, chat } = await start(SCRIPTED, 'Follow the skills.')
  await service.sendMessage(chatId, { text: 'One' })
  await vi.waitFor(() => expect(chat().entries.at(-1)).toEqual({ type: 'agent', text: 'You said: One\nFollow the skills.' }))
  await vi.waitFor(() => expect(chat().status).toBe('ready'))
  await service.sendMessage(chatId, { text: 'Two' })
  await vi.waitFor(() => expect(chat().entries.at(-1)).toEqual({ type: 'agent', text: 'You said: Two' }))
})

it.each([
  { optionId: 'yes', tool: 'completed', reply: 'Edited the button.' },
  { optionId: 'no', tool: 'failed', reply: 'Left the button alone.' },
])('waits for approval and forwards "$optionId"', async ({ optionId, tool, reply }) => {
  const { service, chatId, chat, status } = await start()
  await status('ready')
  await service.sendMessage(chatId, { text: 'edit the button' })
  await vi.waitFor(() => expect(chat().permissions).toHaveLength(1))
  const permissionId = chat().permissions[0]!.id
  expect(() => service.respond(chatId, permissionId, 'made-up')).toThrow('no longer open')
  service.respond(chatId, permissionId, optionId)
  await status('ready')
  expect(chat().permissions).toEqual([])
  expect(chat().entries.slice(1)).toMatchObject([
    { type: 'tool', status: tool, diffs: [{ oldText: 'blue', newText: 'pink' }] },
    { type: 'agent', text: reply },
  ])
})

it('stops a running turn and accepts another message', async () => {
  const { service, chatId, chat, status } = await start()
  await status('ready')
  await service.sendMessage(chatId, { text: 'wait' })
  await vi.waitFor(() => expect(chat().entries.at(-1)).toMatchObject({ status: 'in_progress' }))
  await service.cancel(chatId)
  await status('ready')
  expect(chat().entries.slice(1)).toMatchObject([
    { type: 'tool', status: 'cancelled' },
    { type: 'notice', text: 'Stopped.' },
  ])
  await service.sendMessage(chatId, { text: 'Hi' })
  await vi.waitFor(() => expect(chat().entries.at(-1)).toEqual({ type: 'agent', text: 'You said: Hi' }))
})

it('closes an open permission when the turn is stopped', async () => {
  const { service, chatId, chat, status } = await start()
  await status('ready')
  await service.sendMessage(chatId, { text: 'edit the button' })
  await vi.waitFor(() => expect(chat().permissions).toHaveLength(1))
  await service.cancel(chatId)
  await status('ready')
  expect(chat().permissions).toEqual([])
})

it('signs in before opening a session', async () => {
  const { service, chatId, chat, status } = await start({ ...SCRIPTED, env: { SCRIPTED_AGENT_AUTH: '1' } })
  await status('auth-required')
  expect(chat().signIn).toEqual([{ id: 'login', name: 'Sign in', description: null }])
  service.authenticate(chatId, 'login')
  await status('ready')
})

it('changes a session option', async () => {
  const { service, chatId, chat, status } = await start()
  await status('ready')
  await service.setOption(chatId, 'model', 'smart')
  await vi.waitFor(() => expect(chat().options[0]?.value).toBe('smart'))
})

it('reports an agent that crashes', async () => {
  const { service, chatId, chat, status } = await start()
  await status('ready')
  await service.sendMessage(chatId, { text: 'crash' })
  await status('failed')
  expect(chat().error).toMatchInlineSnapshot(`
    "Scripted stopped (exit code 3).
    scripted crash"
  `)
})

it('reports a command that cannot start', async () => {
  const { chat, status } = await start({ id: 'missing', name: 'Missing', command: 'no-such-agent-command' })
  await status('failed')
  expect(chat().error).toContain('Could not start no-such-agent-command')
})

it('only launches known agents', async () => {
  const { service } = await start()
  await expect(service.createChat('/bin/sh')).rejects.toThrow('Unknown agent "/bin/sh".')
})

it('drops a closed chat', async () => {
  const { service, chatId, chat, status } = await start()
  await status('ready')
  service.closeChat(chatId)
  expect(chat()).toBeUndefined()
  await expect(service.sendMessage(chatId, { text: 'Hi' })).rejects.toThrow('This chat is closed.')
})
