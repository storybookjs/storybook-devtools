import type { ComponentInstance } from '../../../../kernel/framework'
import { getHostClientContext } from '../../../../client/host-context'
import { leaveInspector } from '../../../../client/inspecting'
import { debug } from '../../../../client/logger'
import { isCurrentlyRecording, startRecording, stopRecording } from '../../../story-generation/client/interaction-recorder'
import { openAgentBox } from '../../../agents/client/agent-box'
import { hasAgents } from '../../../agents/client/has-agents'
import { createContextMenu } from '../context-menu/index'
import type { HighlightEvent } from '../highlight-machine'
import { pickStoryId } from '../../../../shared/story-matching'
import { overlayState } from './state'
import { loadStoryPreviews, startStorybook } from './story-previews'
import { emitCreateStory } from './story-events'
import { isOpenInEditorAvailable, openInEditor } from './editor'
import { checkStoryFile } from './story-status'

// ─── Context menu ───────────────────────────────────────────────────

/**
 * Show context menu for a selected component.
 * @param onMenuClosed Called when the context menu closes itself (click outside, Escape, etc.)
 */
export async function showContextMenu(
  instance: ComponentInstance,
  x: number,
  y: number,
  onMenuClosed: () => void,
) {
  hideContextMenu()

  const meta = instance.meta
  // Resolve the *latest* registry entry at save time so live prop edits
  // (renderer.overrideProps via the tooltip/panel pencil) are reflected in
  // the generated story — not the snapshot captured when the menu opened.
  const liveInstance = () => overlayState.componentRegistry?.get(instance.id) ?? instance

  const [storyInfo, canAskAgent] = await Promise.all([checkStoryFile(meta.filePath), hasAgents()])

  overlayState.contextMenuHandle = createContextMenu(instance, x, y, storyInfo, {
    ...(canAskAgent ? {
      askAgent() {
        // The app stays usable during the chat, and the dock stops taking Escape.
        leaveInspector()
        void openAgentBox(liveInstance())
      },
    } : {}),
    openInEditor,
    isOpenInEditorAvailable,
    onSaveStory(storyName: string) {
      debug('Save Story clicked (without interactions)', {
        component: meta.componentName,
      })

      if (isCurrentlyRecording()) {
        debug(
          'Active recording detected during Save Story, stopping recording first',
        )
        stopRecording()
      }

      const live = liveInstance()
      const payload: Parameters<typeof emitCreateStory>[0] = {
        meta,
        storyName,
      }
      if (live.serializedProps) {
        payload.serializedProps = live.serializedProps
      }
      emitCreateStory(payload, false)
    },
    onSaveStoryWithInteractions(storyName: string) {
      if (isCurrentlyRecording()) {
        debug(
          'Save Story with Interactions ignored because recording is already active',
        )
        return
      }

      debug(
        'Save Story with Interactions clicked, starting recording session',
        { component: meta.componentName, storyName },
      )

      // The machine will handle suspending the overlay via START_RECORDING event.
      // We need to import the machine to send events... but to avoid circular deps,
      // we use a callback pattern: the caller (listeners.ts) provides onStartRecording.
      // Actually, we can just use the window hook for recording.
      const sendEvent = (
        window as unknown as {
          __highlightMachineSend?: (event: HighlightEvent) => void
        }
      ).__highlightMachineSend
      if (sendEvent) {
        sendEvent({ type: 'START_RECORDING' })
      }

      startRecording((interactions) => {
        debug(
          'Recording callback received, creating story with recorded interactions',
          {
            component: meta.componentName,
            storyName,
            interactions: interactions.length,
          },
        )

        const live = liveInstance()
        const payload: Parameters<typeof emitCreateStory>[0] = {
          meta,
          storyName,
        }
        if (live.serializedProps) {
          payload.serializedProps = live.serializedProps
        }

        emitCreateStory(payload, true)

        // Resume highlighting via machine
        if (sendEvent) {
          sendEvent({ type: 'STOP_RECORDING' })
        }
      })
    },
    onClose() {
      const h = overlayState.contextMenuHandle
      overlayState.contextMenuHandle = null
      h?.destroy()
      onMenuClosed()
    },
    previews: { loadStories: () => loadStoryPreviews(instance), startStorybook },
    async visitStory(relativeFilePath: string, storyName?: string) {
      // Don't open a dock here. `visit-story` broadcasts `do-visit-story` to
      // every surface: each panel navigates its own Storybook iframe, and the
      // surface currently driving (see active-surface routing) opens/switches
      // its dock. Opening it locally would pop the in-app embedded dock even
      // when the user is working in a separate DevTools-panel/extension.
      try {
        const rpcCtx = getHostClientContext()
        if (rpcCtx?.rpc?.call) {
          await rpcCtx.rpc.call('component-highlighter:visit-story', {
            relativeFilePath,
            ...(storyName ? { preferredStoryName: storyName } : {}),
          })
          return
        }
      } catch {
        // RPC not available
      }

      try {
        const rpcCtx = getHostClientContext()
        if (!rpcCtx?.rpc?.call) return
        const data = await rpcCtx.rpc.call(
          'component-highlighter:storybook-index',
        )
        const entries = data.entries || {}
        const storyId = pickStoryId(entries, relativeFilePath)
        if (storyId) {
          window.open(
            `http://localhost:6006/?path=/story/${encodeURIComponent(storyId)}&nav=0`,
            '_blank',
          )
        }
      } catch {
        // Storybook not available
      }
    },
  })
}

export function hideContextMenu() {
  if (overlayState.contextMenuHandle) {
    overlayState.contextMenuHandle.destroy()
    overlayState.contextMenuHandle = null
  }
}

// No-op hover menu exports (label is attached to highlight box)
export function showHoverMenu(
  _instance: ComponentInstance,
  _x: number,
  _y: number,
) {}

export function hideHoverMenu() {}
