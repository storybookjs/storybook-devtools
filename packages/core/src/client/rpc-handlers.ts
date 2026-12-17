import { getHostClientContext } from './host-context'
import {
  getActiveSurface,
  surfaceHandlesPanelActions,
} from './active-surface'
import { toggleHighlightsHidden } from '../features/highlighter/client/overlay/index'
import { scrollToComponent, showCoverageHighlights, showBatchCoverageHighlights, clearCoverageHighlights } from '../features/coverage/client/coverage-actions'
import { getHighlightActor } from '../features/highlighter/client/highlight-machine'
import { registerRuntimeSnapshotHandler } from '../features/mcp/client/runtime-snapshot'
import { syncHighlightsVisible } from './highlight-sync'
import { answerPageQuery, initPageTools } from '../features/agents/client/answer-page-query'
import { setInspecting } from './inspecting'
import { openPanelDock, selectedPanelTab } from './panel-docks'
import { setRegistryRpcCallWhenTrusted, rpcCallFn } from './registry-sync'

/**
 * Auto-initialize RPC: registry sync + client broadcast handlers.
 */
let rpcHandlersRegistered = false

export function autoInitRpc() {
  if (rpcCallFn && rpcHandlersRegistered) return

  let attempts = 0
  const tryInit = () => {
    attempts++
    const ctx = getHostClientContext()
    if (ctx?.rpc?.call) {
      if (!rpcCallFn) {
        setRegistryRpcCallWhenTrusted(ctx)
      }

      if (!rpcHandlersRegistered && ctx.rpc.client) {
        rpcHandlersRegistered = true
        void initPageTools()
        try {
          registerRuntimeSnapshotHandler(ctx.rpc.client)

          ctx.rpc.client.register({
            name: 'component-highlighter:do-query-page',
            type: 'action',
            handler: answerPageQuery,
          })

          ctx.rpc.client.register({
            name: 'component-highlighter:do-scroll-to-component',
            type: 'action',
            handler: (data: { componentName: string; id?: string }) => {
              scrollToComponent(data.componentName, data.id)
            },
          })

          ctx.rpc.client.register({
            name: 'component-highlighter:do-toggle-highlight-visibility',
            type: 'action',
            handler: () => {
              toggleHighlightsHidden()
            },
          })

          ctx.rpc.client.register({
            name: 'component-highlighter:do-highlight-coverage',
            type: 'action',
            handler: (
              data: { componentName: string; hasStory: boolean } | null,
            ) => {
              if (data) {
                showCoverageHighlights(data.componentName, data.hasStory)
              } else {
                clearCoverageHighlights()
              }
            },
          })

          ctx.rpc.client.register({
            name: 'component-highlighter:do-highlight-coverage-batch',
            type: 'action',
            handler: (
              data: Array<{ componentName: string; hasStory: boolean }>,
            ) => {
              showBatchCoverageHighlights(data)
            },
          })

          ctx.rpc.client.register({
            name: 'component-highlighter:do-set-highlight-mode',
            type: 'action',
            handler: (data: { enabled: boolean; toggle?: boolean }) => {
              const actor = getHighlightActor()
              const ctx = actor.getSnapshot().context
              if (data.toggle) {
                if (ctx.mode === 'dock' || ctx.dockWasActive) {
                  actor.send({ type: 'DOCK_DEACTIVATE' })
                } else {
                  actor.send({ type: 'DOCK_ACTIVATE' })
                }
              } else if (data.enabled) {
                actor.send({ type: 'DOCK_ACTIVATE' })
              } else {
                actor.send({ type: 'DOCK_DEACTIVATE' })
              }
            },
          })

          ctx.rpc.client.register({
            name: 'component-highlighter:do-set-prop',
            type: 'action',
            handler: (data: {
              id: string
              path: Array<string | number>
              payload: { kind: string; text: string }
            }) => {
              const setProp = (
                window as unknown as {
                  __componentHighlighterSetProp?: (
                    id: string,
                    path: Array<string | number>,
                    payload: { kind: string; text: string },
                  ) => { ok: boolean; error?: string }
                }
              ).__componentHighlighterSetProp
              setProp?.(data.id, data.path, data.payload)
            },
          })

          ctx.rpc.client.register({
            name: 'component-highlighter:do-reset-prop',
            type: 'action',
            handler: (data: {
              id: string
              path: Array<string | number>
            }) => {
              const resetProp = (
                window as unknown as {
                  __componentHighlighterResetProp?: (
                    id: string,
                    path: Array<string | number>,
                  ) => { ok: boolean; error?: string }
                }
              ).__componentHighlighterResetProp
              resetProp?.(data.id, data.path)
            },
          })

          ctx.rpc.client.register({
            name: 'component-highlighter:do-open-url',
            type: 'action',
            handler: (data: { url: string }) => {
              window.open(data.url, '_blank')
            },
          })

          ctx.rpc.client.register({
            name: 'component-highlighter:do-open-panel-tab',
            type: 'action',
            handler: async ({ tab }: { tab: string }) => {
              const clientCtx = getHostClientContext()
              // This runs in the app page (the embedded surface). Skip opening
              // the in-page dock when the user is driving from a standalone
              // surface (extension) — its own panel switches instead.
              const active = await getActiveSurface(clientCtx?.rpc)
              if (!surfaceHandlesPanelActions('embedded', active)) return
              if (clientCtx?.docks) await openPanelDock(clientCtx.docks, tab)
            },
          })
        } catch {
          // Client RPC registration not supported
        }
      }

      if (ctx.rpc.sharedState) {
        ctx.rpc.sharedState
          .get('component-highlighter:highlights-visible')
          .then((state: any) => {
            highlightsVisibleState = state
            // The value is server-global; a fresh page starts shown.
            syncHighlightsVisible(true)
          })
          .catch(() => {})
      }

      // Subscribe to highlighter-tab-active shared state
      if (ctx.rpc.sharedState) {
        ctx.rpc.sharedState
          .get('component-highlighter:highlighter-tab-active')
          .then((state: any) => {
            // The flag is server-global: another browser tab may have set it,
            // or closed without clearing it.
            const handleTabChange = async (): Promise<void> => {
              const isDriven = !!state.value()?.value && (!!selectedPanelTab(ctx.docks)
                || await getActiveSurface(ctx.rpc) === 'standalone')
              setInspecting('panel', isDriven && !!state.value()?.value)
            }
            void handleTabChange()
            state.on('updated', handleTabChange)
          })
          .catch(() => {})
      }

      return
    }
    if (attempts < 60) {
      setTimeout(tryInit, 500)
    }
  }
  tryInit()
}

// Fetched once at init so later publishes are a local mutate on a cached
// handle rather than a fresh subscription round-trip.
export let highlightsVisibleState: { mutate: (fn: (s: { value: boolean }) => void) => void } | null = null
