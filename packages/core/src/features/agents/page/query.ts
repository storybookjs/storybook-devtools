import { randomUUID } from 'node:crypto'
import type { DevframeNodeContext } from 'devframe'
import type { PageQuery, PageReply } from './tools'

const REPLY_TIMEOUT_MS = 10_000
/** A reloading page misses broadcasts, which is common right after an edit. */
const RESEND_INTERVAL_MS = 500

export interface PageQueries {
  /** Resolves with the first page's answer. */
  ask(tool: PageQuery['tool'], args: Record<string, unknown>): Promise<unknown>
  reply(reply: PageReply): void
}

const instances = new WeakMap<DevframeNodeContext, PageQueries>()

/** Asks the app page questions; broadcasts cannot return a value themselves. */
export function getPageQueries(ctx: DevframeNodeContext): PageQueries {
  let queries = instances.get(ctx)
  if (!queries) {
    queries = createPageQueries(query => {
      void ctx.rpc.broadcast({
        method: 'component-highlighter:do-query-page',
        args: [query],
        optional: true,
        event: true,
      })
    })
    instances.set(ctx, queries)
  }
  return queries
}

export function createPageQueries(send: (query: PageQuery) => void): PageQueries {
  const pending = new Map<string, (reply: PageReply) => void>()
  return {
    ask(tool, args) {
      const id = randomUUID()
      return new Promise((resolve, reject) => {
        const settle = (): void => {
          clearInterval(resend)
          clearTimeout(timer)
          pending.delete(id)
        }
        const fail = (message: string): void => {
          settle()
          reject(new Error(message))
        }
        const resend = setInterval(() => send({ id, tool, args }), RESEND_INTERVAL_MS)
        const timer = setTimeout(
          () => fail('The app page did not answer. Is it open in a browser?'),
          REPLY_TIMEOUT_MS,
        )
        pending.set(id, reply => {
          if (reply.status === 'failed') return fail(reply.message)
          settle()
          resolve(reply.value)
        })
        send({ id, tool, args })
      })
    },
    reply: reply => pending.get(reply.id)?.(reply),
  }
}
