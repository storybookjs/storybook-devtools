import { defineCommand } from '@devframes/hub'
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
  setupHub({ ctx }) {
    ctx.commands.register(
      defineCommand({
        id: 'storybook:toggle-highlight-mode',
        title: 'Toggle Component Inspector',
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
