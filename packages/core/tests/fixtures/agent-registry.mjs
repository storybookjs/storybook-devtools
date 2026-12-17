import { createServer } from 'node:http'

/** The ACP registry format, with one agent that can be added and one that cannot. */
const REGISTRY = {
  version: '1.0.0',
  agents: [
    { id: 'fixture', name: 'Fixture agent', description: 'Only in tests', version: '1.2.3', distribution: { npx: { package: 'fixture-agent@1.2.3' } } },
    { id: 'download', name: 'Download agent', description: 'Needs a download', version: '1.0.0', distribution: { binary: {} } },
  ],
}

createServer((_request, response) => {
  response.setHeader('content-type', 'application/json')
  response.end(JSON.stringify(REGISTRY))
}).listen(Number(process.argv[2]), '127.0.0.1')
