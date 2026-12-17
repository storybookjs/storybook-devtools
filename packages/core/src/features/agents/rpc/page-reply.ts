import { defineRpcFunction } from 'devframe'
import { getPageQueries } from '../page/query'
import type { PageReply } from '../page/tools'

// Page → server: the answer to a `do-query-page` broadcast.
export const pageReply = defineRpcFunction({
  name: 'page-reply',
  type: 'action',
  setup: ctx => ({
    handler: async (reply: PageReply) => getPageQueries(ctx).reply(reply),
  }),
})
