import { COVERAGE_TAB_ICON } from '@storybook/experimental-devtools-ui'
import type { ModuleUi } from '../../panel/context'

/** Browser contributions for component coverage. */
export const coverageUi: ModuleUi = {
  panelTabs: [{
    id: 'coverage',
    title: 'Coverage',
    icon: COVERAGE_TAB_ICON,
    order: 30,
    load: () => import('./panel/coverage-tab'),
  }],
}
