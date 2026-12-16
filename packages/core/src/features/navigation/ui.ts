import { HELP_ICON } from '@storybook/experimental-devtools-ui'
import type { ModuleUi } from '../../panel/context'

/** Documentation and project links. */
export const navigationUi: ModuleUi = {
  panelTabs: [{
    id: 'about',
    title: 'About',
    icon: HELP_ICON,
    order: 40,
    end: true,
    load: () => import('./panel/about-tab'),
  }],
}
