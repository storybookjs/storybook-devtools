import type { IncomingMessage, ServerResponse } from 'http'
import {
  CLIENT_BUNDLE_HEADERS,
  CLIENT_BUNDLE_ROUTE_PREFIX,
  readClientBundleFile,
} from '../shared/client-bundle'

/** Connect middleware serving the dock's self-contained client bundle by URL. */
export function createClientBundleMiddleware() {
  return (
    req: IncomingMessage,
    res: ServerResponse,
    next: (err?: unknown) => void,
  ) => {
    const url = req.url ?? ''
    if (!url.startsWith(CLIENT_BUNDLE_ROUTE_PREFIX)) {
      next()
      return
    }
    const basename = url.slice(CLIENT_BUNDLE_ROUTE_PREFIX.length).split('?')[0] ?? ''
    void readClientBundleFile(basename).then((file) => {
      if (!file.ok) {
        res.statusCode = file.status
        res.setHeader('Content-Type', 'text/plain; charset=utf-8')
        res.end(file.message)
        return
      }
      res.statusCode = 200
      for (const [key, value] of Object.entries(CLIENT_BUNDLE_HEADERS)) {
        res.setHeader(key, value)
      }
      res.end(file.data)
    })
  }
}
