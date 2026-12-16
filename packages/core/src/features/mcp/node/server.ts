import * as fs from 'fs'
import * as path from 'pathe'
import type { DevframeNodeContext } from 'devframe'
import { getStorybookDevframeContext } from '../../../kernel/context'
import { findPackageRoot } from '../../../kernel/package-root'
import { queryRuntimePages } from './runtime-pages'
import { registerRuntimeTools } from './tools'
import type { RuntimeMcpOptions } from '../types'

/**
 * Builds the MCP fetch handler for a devframe context. The tools live on a
 * separate agent context, so nothing else registered on the hub (terminals,
 * actions, shared state) is reachable through it.
 */
export async function createRuntimeMcp(
  ctx: DevframeNodeContext,
  options: RuntimeMcpOptions = {},
) {
  if (options.token !== undefined && (typeof options.token !== 'string' || !options.token.trim())) {
    throw new Error('Runtime MCP token must be non-empty when configured.')
  }
  const host = getStorybookDevframeContext(ctx)
  // Kept out of webpack's graph so Next loads devframe's own Node build.
  const [{ createHostContext }, { createMcpFetchHandler }] = await Promise.all([
    import(/* webpackIgnore: true */ 'devframe/node'),
    import(/* webpackIgnore: true */ 'devframe/adapters/mcp'),
  ])
  const agentContext = await createHostContext({ cwd: ctx.cwd, mode: 'dev', host: ctx.host })
  registerRuntimeTools(agentContext, {
    cwd: host.storyIndexService.cwd,
    storybookUrl: host.storybookUrl,
    getPages: (query) => queryRuntimePages(ctx, query),
    getIndex: () => host.storyIndexService.getIndex(),
  })
  const packageJson = path.join(findPackageRoot(import.meta.url), 'package.json')
  const { version } = JSON.parse(fs.readFileSync(packageJson, 'utf-8')) as { version: string }
  return createMcpFetchHandler(agentContext, {
    serverName: 'storybook-devtools-runtime',
    serverVersion: version,
    exposeSharedState: false,
    authorization: options.token ?? false,
  })
}

export type RuntimeMcp = Awaited<ReturnType<typeof createRuntimeMcp>>
