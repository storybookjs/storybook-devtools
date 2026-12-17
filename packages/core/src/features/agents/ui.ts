import { AGENTS_TAB_ICON, SETTINGS_TAB_ICON } from '@storybook/experimental-devtools-ui'
import type { ModuleUi } from '../../panel/context'

/** Chat with the coding agents the dev server offers. */
export const agentsUi: ModuleUi = {
  panelTabs: [{
    id: 'agents',
    title: 'Agent Chats',
    icon: AGENTS_TAB_ICON,
    order: 60,
    available: ({ agents, agentSettings }) => agents.length > 0 || agentSettings,
    load: () => import('./panel/agents-tab'),
  }, {
    id: 'agent-settings',
    title: 'Agent Settings',
    icon: SETTINGS_TAB_ICON,
    order: 65,
    available: ({ agentSettings }) => agentSettings,
    load: () => import('./panel/settings-tab'),
  }],
}
