import { getHostClientContext } from '../../../client/host-context'
import type { PageQuery, PageReply } from '../page/tools'
import { describeError } from './describe-error'
import { enablePageErrors, forgetPageErrors } from './page-errors'
import { registerWebMcpTools, runPageTool } from './page-tools'

/** Lets the tab the user is looking at answer before background ones. */
const HIDDEN_PAGE_DELAY_MS = 500

/** Questions are repeated until a page answers. */
const seen = new Set<string>()

/** Turns the page tools on when the dev server offers them to agents. */
export async function initPageTools(): Promise<void> {
  try {
    const rpc = getHostClientContext()?.rpc
    await rpc?.ensureTrusted()
    const config = await rpc?.call('component-highlighter:get-config')
    if (!config?.agentPageTools) return forgetPageErrors()
    enablePageErrors()
    registerWebMcpTools()
  } catch { /* not connected: no agent can ask */ }
}

/** Answers a question the server asked every open page; the first reply wins. */
export async function answerPageQuery({ id, tool, args }: PageQuery): Promise<void> {
  if (seen.has(id)) return
  seen.add(id)
  const reply = (value: PageReply): void => {
    void getHostClientContext()?.rpc?.call('component-highlighter:page-reply', value).catch(() => {})
  }
  try {
    if (document.hidden) await new Promise(resolve => setTimeout(resolve, HIDDEN_PAGE_DELAY_MS))
    reply({ id, status: 'done', value: runPageTool(tool, args) })
  } catch (error) {
    reply({ id, status: 'failed', message: describeError(error) })
  }
}
