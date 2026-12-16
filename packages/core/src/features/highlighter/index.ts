import {
  defineCommand,
  defineDockEntry,
  type DevframeViewAction,
} from '@devframes/hub'
import { defineDevtoolsModule } from '../../kernel/module'
import type { SerializedRegistryInstance } from '../../shared/registry'
import { highlightTarget } from './rpc/highlight-target'
import { pushRegistryDiff } from './rpc/push-registry-diff'
import { resetProp } from './rpc/reset-prop'
import { scrollToComponent } from './rpc/scroll-to-component'
import { selectComponent } from './rpc/select-component'
import { setHighlightMode } from './rpc/set-highlight-mode'
import { setProp } from './rpc/set-prop'
import { toggleHighlightVisibility } from './rpc/toggle-highlight-visibility'
import { toggleOverlay } from './rpc/toggle-overlay'

const COMPONENT_HIGHLIGHTER_ICON =
  "data:image/svg+xml;utf8,<svg width='14' height='14' viewBox='0 0 14 14' fill='none' xmlns='http://www.w3.org/2000/svg'><path d='M12 1C12.5523 1 13 1.44772 13 2V7.5C13 7.77614 12.7761 8 12.5 8C12.2239 8 12 7.77614 12 7.5V2H2V12.0039H7.5C7.77612 12.0039 7.99996 12.2278 8 12.5039C8 12.78 7.77614 13.0039 7.5 13.0039H2C1.44771 13.0039 1 12.5562 1 12.0039V2C1 1.44772 1.44771 1 2 1H12Z' fill='%23515151'/><path d='M9.50098 6.00391C9.77697 6.00444 10.0004 6.22885 10 6.50488C9.99946 6.78088 9.77506 7.00427 9.49902 7.00391L7.70801 7.00098L12.8535 12.1465C13.0488 12.3417 13.0488 12.6583 12.8535 12.8535C12.6583 13.0488 12.3417 13.0488 12.1465 12.8535L7 7.70703V9.5C7 9.77614 6.77614 10 6.5 10C6.22386 10 6 9.77614 6 9.5V6.50391C6 6.46848 6.00276 6.43373 6.00977 6.40039C6.05604 6.1717 6.25871 5.99968 6.50098 6L9.50098 6.00391Z' fill='%23515151'/></svg>"

export const highlighterModule = defineDevtoolsModule({
  name: 'highlighter',
  rpc: [
    highlightTarget,
    toggleOverlay,
    pushRegistryDiff,
    scrollToComponent,
    setProp,
    resetProp,
    setHighlightMode,
    toggleHighlightVisibility,
    selectComponent,
  ],
  sharedState: {
    registry: [],
    'highlight-active': { value: false },
    'selected-component': { value: null },
    'highlighter-tab-active': { value: false },
    'highlights-visible': { value: true },
    // Which DevTools surface ('embedded' | 'standalone') is currently
    // driving — set when a surface activates the highlighter, read by the
    // panel-open/navigation handlers to route to that surface only.
    'active-surface': { value: null },
  },
  setupHub({ ctx, devtoolsDockId, dockClientScript }) {
    ctx.docks.register(
      defineDockEntry<DevframeViewAction>({
        id: devtoolsDockId,
        title: 'Component Highlighter',
        icon: COMPONENT_HIGHLIGHTER_ICON,
        type: 'action',
        action: dockClientScript,
      }),
    )
    ctx.commands.register(
      defineCommand({
        id: 'storybook:toggle-highlight-mode',
        title: 'Toggle Component Highlighter',
        description: 'Start or stop inspecting components on the page',
        icon: 'ph:crosshair',
        category: 'Storybook',
        keybindings: [{ key: 'Mod+Shift+H' }],
        handler: () => {
          ctx.rpc.broadcast({
            method: 'component-highlighter:do-set-highlight-mode',
            args: [{ enabled: true, toggle: true }],
          })
        },
      }),
    )
  },
})

declare module 'devframe' {
  interface DevframeRpcClientFunctions {
    'component-highlighter:do-scroll-to-component': (data: {
      componentName: string
      id?: string
    }) => void
    'component-highlighter:do-toggle-highlight-visibility': () => void
    'component-highlighter:do-set-highlight-mode': (data: {
      enabled: boolean
      toggle?: boolean
    }) => void
    'component-highlighter:do-select-component': (
      data: SerializedRegistryInstance | null,
    ) => void
    'component-highlighter:do-set-prop': (data: {
      id: string
      path: Array<string | number>
      payload: { kind: string; text: string }
    }) => void
    'component-highlighter:do-reset-prop': (data: {
      id: string
      path: Array<string | number>
    }) => void
  }

  // `registry` is an array and stays flat; scalar states use `{ value }`.
  interface DevframeRpcSharedStates {
    'component-highlighter:registry': SerializedRegistryInstance[]
    'component-highlighter:highlight-active': { value: boolean }
    'component-highlighter:selected-component': {
      value: SerializedRegistryInstance | null
    }
    'component-highlighter:highlighter-tab-active': { value: boolean }
    'component-highlighter:highlights-visible': { value: boolean }
  }
}
