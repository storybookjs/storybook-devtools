import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import type { RuntimeMcp } from './server'

export const RUNTIME_MCP_PATH = '/__storybook-devtools/mcp'

const LOOPBACK_ADDRESSES = ['127.0.0.1', '::1', '::ffff:127.0.0.1']
const MAX_BODY_BYTES = 16_384

/** Connect middleware serving the runtime MCP on a Node dev server. */
export function runtimeMcpMiddleware(getMcp: () => Promise<RuntimeMcp>) {
  return async (
    req: IncomingMessage,
    res: ServerResponse,
    next: (error?: unknown) => void,
  ) => {
    if (req.url?.split('?')[0] !== RUNTIME_MCP_PATH) return next()
    // An Origin header can be forged; the socket peer cannot.
    if (!LOOPBACK_ADDRESSES.includes(req.socket.remoteAddress ?? '')) {
      res.writeHead(403).end('Local connections only')
      return
    }
    try {
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        const data = Buffer.from(chunk)
        size += data.length
        if (size > MAX_BODY_BYTES) {
          res.writeHead(413).end('Request too large')
          return
        }
        chunks.push(data)
      }
      const headers = new Headers()
      for (const [key, value] of Object.entries(req.headers)) {
        if (value) headers.set(key, Array.isArray(value) ? value.join(', ') : value)
      }
      const method = req.method ?? 'POST'
      const mcp = await getMcp()
      const response = await mcp.fetch(
        new Request(`http://localhost${RUNTIME_MCP_PATH}`, {
          method,
          headers,
          ...(['GET', 'HEAD'].includes(method) ? {} : { body: Buffer.concat(chunks) }),
        }),
      )
      res.statusCode = response.status
      response.headers.forEach((value, key) => res.setHeader(key, value))
      if (response.body) {
        Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]).pipe(res)
      } else {
        res.end()
      }
    } catch (error) {
      next(error)
    }
  }
}
