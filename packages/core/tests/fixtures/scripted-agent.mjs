/** Deterministic ACP agent for tests: the prompt text selects what it does. */
import { Readable, Writable } from 'node:stream'
import { agent, methods, ndJsonStream, PROTOCOL_VERSION, RequestError } from '@agentclientprotocol/sdk'

let signedIn = !process.env.SCRIPTED_AGENT_AUTH
let model = 'fast'
let stop = () => {}
let pageTools

/** @example callPageTool('inspect_component', { name: 'Button' }) */
async function callPageTool(name, args) {
  const response = await fetch(pageTools.url, {
    method: 'POST',
    headers: {
      ...Object.fromEntries(pageTools.headers.map(header => [header.name, header.value])),
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  })
  const body = await response.text()
  const { result, error } = JSON.parse(body.match(/^data: (.*)$/m)?.[1] ?? body)
  if (error) throw new Error(error.message)
  return result.content[0].text
}

const configOptions = () => [{
  type: 'select',
  id: 'model',
  name: 'Model',
  category: 'model',
  currentValue: model,
  options: [{ value: 'fast', name: 'Fast' }, { value: 'smart', name: 'Smart' }],
}]

agent({ name: 'scripted-agent' })
  .onRequest(methods.agent.initialize, () => ({
    protocolVersion: PROTOCOL_VERSION,
    agentCapabilities: process.env.SCRIPTED_AGENT_PLAIN
      ? {}
      : { mcpCapabilities: { http: true }, promptCapabilities: { image: true } },
    authMethods: [{ id: 'login', name: 'Sign in' }],
  }))
  .onRequest(methods.agent.authenticate, () => {
    signedIn = true
    return {}
  })
  .onRequest(methods.agent.session.new, ({ params }) => {
    if (!signedIn) throw RequestError.authRequired()
    pageTools = params.mcpServers[0]
    return { sessionId: 'session', configOptions: configOptions() }
  })
  .onRequest(methods.agent.session.setConfigOption, ({ params }) => {
    model = params.value
    return { configOptions: configOptions() }
  })
  .onNotification(methods.agent.session.cancel, () => stop())
  .onRequest(methods.agent.session.prompt, async ({ params, client }) => {
    const { sessionId } = params
    const text = params.prompt.flatMap(block => block.type === 'text' ? [block.text] : []).join('\n')
    const update = value => client.notify(methods.client.session.update, { sessionId, update: value })
    const say = value => update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: value } })

    if (text.startsWith('crash')) {
      console.error('scripted crash')
      process.exit(3)
    }
    if (text.startsWith('wait')) {
      await update({ sessionUpdate: 'tool_call', toolCallId: 'wait', title: 'Waiting', kind: 'execute', status: 'in_progress' })
      await new Promise(resolve => { stop = resolve })
      return { stopReason: 'cancelled' }
    }
    if (text.startsWith('edit')) {
      await update({
        sessionUpdate: 'tool_call',
        toolCallId: 'edit',
        title: 'Edit Button',
        kind: 'edit',
        status: 'pending',
        locations: [{ path: '/app/src/Button.tsx', line: 2 }],
        content: [{ type: 'diff', path: '/app/src/Button.tsx', oldText: 'blue', newText: 'pink' }],
      })
      const { outcome } = await client.request(methods.client.session.requestPermission, {
        sessionId,
        toolCall: { toolCallId: 'edit' },
        options: [
          { optionId: 'yes', name: 'Allow once', kind: 'allow_once' },
          { optionId: 'no', name: 'Reject', kind: 'reject_once' },
        ],
      })
      if (outcome.outcome === 'cancelled') return { stopReason: 'cancelled' }
      const allowed = outcome.optionId === 'yes'
      await update({ sessionUpdate: 'tool_call_update', toolCallId: 'edit', status: allowed ? 'completed' : 'failed' })
      await say(allowed ? 'Edited the button.' : 'Left the button alone.')
      return { stopReason: 'end_turn' }
    }
    // `look at <tool> <json arguments>` answers with what the page returned.
    const [, tool, args] = text.match(/^look at (\w+)(?: (\{.*\}))?/) ?? []
    if (tool) {
      await say(pageTools ? await callPageTool(tool, JSON.parse(args ?? '{}')) : 'No page tools.')
      return { stopReason: 'end_turn' }
    }
    for (const block of params.prompt) {
      if (block.type === 'image') await say(`Saw a ${block.mimeType} screenshot. `)
    }
    await say('You said: ')
    await say(text)
    return { stopReason: 'end_turn' }
  })
  .connect(ndJsonStream(Writable.toWeb(process.stdout), Readable.toWeb(process.stdin)))
