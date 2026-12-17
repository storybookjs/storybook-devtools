import type { DevframeNodeContext } from 'devframe'

/** Opens a panel tab, whether or not the panel is already showing. */
export function openPanelTab(ctx: DevframeNodeContext, tab: string): void {
  // Shared state covers a panel that loads later; the broadcasts cover an
  // open dock (switch to the panel) and an open panel (switch tabs).
  ctx.rpc.sharedState
    .get('component-highlighter:pending-tab')
    .then((store) =>
      store.mutate((s: { value: string | null }) => {
        s.value = tab
      }),
    )
    .catch(() => {})
  ctx.rpc.broadcast({
    method: 'component-highlighter:do-open-panel-tab',
    args: [{ tab }],
  })
  ctx.rpc.broadcast({
    method: 'component-highlighter:do-switch-tab',
    args: [{ tab }],
  })
}
