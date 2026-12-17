import { CROSSHAIR_ICON } from '@storybook/experimental-devtools-ui'
import type { ModuleUi } from '../../panel/context'
import { setupHighlighter } from './panel/state'

/** Browser contributions for component inspection. */
export const highlighterUi: ModuleUi = {
  setup: setupHighlighter,
  panelTabs: [{
    id: 'highlighter',
    title: 'Component Details',
    icon: CROSSHAIR_ICON,
    order: 20,
    hidden: true,
    load: () => import('./panel/highlighter-tab'),
  }],
}
