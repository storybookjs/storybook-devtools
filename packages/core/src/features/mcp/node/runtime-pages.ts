import type { DevframeNodeContext } from 'devframe'
import type { RuntimePage, RuntimePages, RuntimeQuery } from '../types'

const SNAPSHOT_METHOD = 'component-highlighter:runtime-snapshot'

/**
 * Asks every trusted browser peer for a fresh snapshot. The broadcast filter
 * only enumerates peers; each is then called individually to keep its reply,
 * because the shared registry holds one page at a time.
 */
export async function queryRuntimePages(
  ctx: DevframeNodeContext,
  query: RuntimeQuery,
  timeoutMs = 2000,
): Promise<RuntimePages> {
  const requests: Array<Promise<RuntimePage | null>> = []
  await ctx.rpc.broadcast({
    method: SNAPSHOT_METHOD,
    args: [query],
    filter(client) {
      if (client.$meta.isTrusted === false) return false
      requests.push(
        new Promise((resolve) => {
          const timeout = setTimeout(() => resolve(null), timeoutMs)
          const settle = (page: RuntimePage | null) => {
            clearTimeout(timeout)
            resolve(page)
          }
          client
            .$callRaw({ method: SNAPSHOT_METHOD, args: [query], optional: true, event: false })
            .then(
              (value) => settle((value as unknown as RuntimePage | null) ?? null),
              () => settle(null),
            )
        }),
      )
      return false
    },
  })
  const results = await Promise.all(requests)
  return {
    pages: results.filter((page): page is RuntimePage => !!page),
    unavailableClients: results.filter((page) => !page).length,
  }
}
