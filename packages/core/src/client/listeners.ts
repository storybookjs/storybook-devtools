import type { ComponentInstance } from '../kernel/framework'
import {
  setComponentRegistry,
  showContextMenu,
  hideContextMenu,
  drawAllHighlights,
  createOverlayDOM,
  removeOverlayDOM,
  setClickThroughDOM,
  updateInstanceRects,
  pushSelectedComponentRPC,
  selectComponentById,
  toggleHighlightsHidden,
  setHighlightsVisibilityListener,
} from '../features/highlighter/client/overlay/index'
import { setRegistryRef, scrollToComponent } from '../features/coverage/client/coverage-actions'
import { warn } from './logger'
import { installNotificationStyles } from '../features/notifications/client/styles'
import { createHighlightActor, isOverlayActive, isClickThrough, type HighlightEvent } from '../features/highlighter/client/highlight-machine'
import { autoInitRpc } from './rpc-handlers'
import { componentRegistry, scheduleRegistryPush, pendingDiff, serializeInstance } from './registry-sync'
import { syncHighlightsVisible, handleHighlightClick, notifyClickThrough, syncHighlighterTabActive, syncHighlightState } from './highlight-sync'
import { handleKeyDown, handleMouseMove } from './dom-events'

// The package's `client/listeners` entry keeps exposing these.
export { autoInitRpc } from './rpc-handlers'
export { getComponentRegistry, setRegistryRpcCall } from './registry-sync'

// Type declarations for globals
declare global {
  interface Window {
    __componentHighlighterRegistry?: Map<string, ComponentInstance>
    __componentHighlighterInitialized?: boolean
    __componentHighlighterEnable?: () => void
    __componentHighlighterDisable?: () => void
    __componentHighlighterIsActive?: () => boolean
  }
}

// ─── Initialize ──────────────────────────────────────────────────────

function initialize() {
  if (typeof window === 'undefined') return
  if (window.__componentHighlighterInitialized) {
    warn('Already initialized, skipping duplicate initialization')
    return
  }

  window.__componentHighlighterInitialized = true

  setComponentRegistry(componentRegistry)
  setRegistryRef(componentRegistry)

  // Create the machine actor with real side-effect actions
  const actor = createHighlightActor({
    createOverlayDOM: () => {
      createOverlayDOM()
      document.body.style.cursor = 'crosshair'
    },
    removeOverlayDOM: () => {
      removeOverlayDOM()
      document.body.style.cursor = ''
    },
    drawHighlights: ({ context }: { context: any }) => {
      drawAllHighlights(
        context.hoveredComponentId,
        context.selectedComponentId,
        isClickThrough(actor),
        handleHighlightClick,
      )
    },
    showContextMenu: ({ context }: { context: any }) => {
      if (!context.selectedComponent) return
      showContextMenu(
        context.selectedComponent,
        context.selectX,
        context.selectY,
        () => actor.send({ type: 'CONTEXT_MENU_CLOSED' }),
      )
    },
    hideContextMenu: () => hideContextMenu(),
    pushSelectedComponent: ({ context }: { context: any }) => {
      pushSelectedComponentRPC(context.selectedComponent)
    },
    clearSelectedComponentRPC: () => {
      pushSelectedComponentRPC(null)
    },
    syncHighlightActiveRPC: ({ context }: { context: any }) => {
      syncHighlightState(context.mode === 'dock' || context.dockWasActive)
    },
    syncHighlighterTabInactiveRPC: () => {
      syncHighlighterTabActive(false)
    },
    enableClickThroughDOM: () => {
      setClickThroughDOM(true)
      document.body.style.cursor = ''
    },
    disableClickThroughDOM: () => {
      setClickThroughDOM(false)
      if (isOverlayActive(actor)) {
        document.body.style.cursor = 'crosshair'
      }
    },
    notifyClickThrough: () => {
      notifyClickThrough(isClickThrough(actor))
    },
    deactivateDock: () => {
      const deactivate = (
        window as unknown as {
          __componentHighlighterDeactivateDock?: () => void
        }
      ).__componentHighlighterDeactivateDock
      if (typeof deactivate === 'function') {
        deactivate()
      } else {
        actor.send({ type: 'DOCK_DEACTIVATE' })
      }
    },
    suspendForRecording: () => {
      removeOverlayDOM()
      document.body.style.cursor = ''
    },
    resumeAfterRecording: () => {
      createOverlayDOM()
      document.body.style.cursor = 'crosshair'
      const ctx = actor.getSnapshot().context
      drawAllHighlights(
        ctx.hoveredComponentId,
        ctx.selectedComponentId,
        isClickThrough(actor),
        handleHighlightClick,
      )
    },
  })

  // Expose machine send for overlay.ts (recording flow)
  ;(
    window as unknown as {
      __highlightMachineSend?: (event: HighlightEvent) => void
    }
  ).__highlightMachineSend = (event: HighlightEvent) => actor.send(event)

  // Event listeners for registry synchronization
  window.addEventListener('component-highlighter:register', ((
    event: CustomEvent,
  ) => {
    const instance = event.detail
    componentRegistry.set(instance.id, instance)
    pendingDiff.added.push(serializeInstance(instance))
    scheduleRegistryPush()
  }) as EventListener)

  window.addEventListener('component-highlighter:unregister', ((
    event: CustomEvent,
  ) => {
    const id = event.detail
    componentRegistry.delete(id)
    pendingDiff.removed.push(id)
    scheduleRegistryPush()
  }) as EventListener)

  window.addEventListener('component-highlighter:update-props', ((
    event: CustomEvent,
  ) => {
    const { id, props, serializedProps } = event.detail
    const instance = componentRegistry.get(id)
    if (instance) {
      instance.props = props
      if (serializedProps) {
        instance.serializedProps = serializedProps
      }
      pendingDiff.updated.push(serializeInstance(instance))
      scheduleRegistryPush()
    }
  }) as EventListener)

  // The framework runtime may have registered components before this module
  // loaded (its register events fired with nobody listening — this module is
  // pulled in by the async DevTools client, after the app's first commit).
  // Announce readiness so every runtime replays its registry; see
  // `onListenersReady` in runtime-helpers.ts.
  window.dispatchEvent(new CustomEvent('component-highlighter:listeners-ready'))

  // DOM event listeners
  document.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('keydown', handleKeyDown)

  window.addEventListener(
    'scroll',
    () => {
      if (isOverlayActive(actor)) {
        updateInstanceRects()
        const ctx = actor.getSnapshot().context
        drawAllHighlights(
          ctx.hoveredComponentId,
          ctx.selectedComponentId,
          isClickThrough(actor),
          handleHighlightClick,
        )
      }
    },
    { passive: true },
  )

  setHighlightsVisibilityListener(syncHighlightsVisible)

  // Export for debugging and E2E testing
  window.__componentHighlighterRegistry = componentRegistry

  ;(
    window as unknown as { __componentHighlighterEnable?: () => void }
  ).__componentHighlighterEnable = () => {
    actor.send({ type: 'DOCK_ACTIVATE' })
  }
  ;(
    window as unknown as { __componentHighlighterDisable?: () => void }
  ).__componentHighlighterDisable = () => {
    actor.send({ type: 'DOCK_DEACTIVATE' })
    actor.send({ type: 'PANEL_HIGHLIGHTER_DEACTIVATE' })
  }
  ;(
    window as unknown as { __componentHighlighterIsActive?: () => boolean }
  ).__componentHighlighterIsActive = () => {
    return actor.getSnapshot().context.mode !== 'inactive'
  }
  ;(
    window as unknown as {
      __componentHighlighterSelectById?: (id: string) => boolean
    }
  ).__componentHighlighterSelectById = (id: string) =>
    selectComponentById(id, (inst, x, y) => {
      actor.send({ type: 'SELECT_COMPONENT', component: inst, x, y })
    })

  // Test hooks for panel highlighter state simulation
  ;(
    window as unknown as {
      __componentHighlighterSetPanelActive?: (active: boolean) => void
    }
  ).__componentHighlighterSetPanelActive = (active: boolean) => {
    if (active) {
      actor.send({ type: 'PANEL_HIGHLIGHTER_ACTIVATE' })
    } else {
      actor.send({ type: 'PANEL_HIGHLIGHTER_DEACTIVATE' })
    }
  }
  ;(
    window as unknown as {
      __componentHighlighterLocate?: (name: string, id?: string) => void
    }
  ).__componentHighlighterLocate = scrollToComponent
  ;(
    window as unknown as { __componentHighlighterToggleVisibility?: () => void }
  ).__componentHighlighterToggleVisibility = toggleHighlightsHidden
  ;(
    window as unknown as {
      __componentHighlighterIsDockActive?: () => boolean
    }
  ).__componentHighlighterIsDockActive = () => {
    const ctx = actor.getSnapshot().context
    return ctx.mode === 'dock' || ctx.dockWasActive
  }
  ;(
    window as unknown as {
      __componentHighlighterIsPanelActive?: () => boolean
    }
  ).__componentHighlighterIsPanelActive = () =>
    actor.getSnapshot().context.mode === 'panel'

  // Start auto-initialization of RPC
  installNotificationStyles()
  autoInitRpc()
}

// Run initialization
initialize()
