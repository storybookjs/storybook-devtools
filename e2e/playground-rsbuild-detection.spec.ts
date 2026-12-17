import { registerMcpSuite } from './common-mcp-suite'
import { test, expect } from '@playwright/test'
import { registerReactDetectionSuite } from './common-react-detection-suite'
import { registerCommonHighlighterSuite } from './common-highlighter-suite'
import { registerHighlightPanelStateSuite } from './common-highlight-panel-state-suite'
import { registerLivePropEditSuite } from './common-live-prop-edit-suite'
import { registerListenersReplaySuite } from './common-listeners-replay-suite'
import { registerPanelRenderSuite } from './common-panel-render-suite'
import { registerAgentChatSuite } from './common-agent-chat-suite'

registerReactDetectionSuite(test as any, {
  suiteTitle: 'Rsbuild playground detection coverage',
  // playground/rsbuild/src is a symlink to the canonical playground/react/src;
  // rspack resolves it to the real path, so assert the component file itself
  // rather than a playground-specific prefix.
  taskListFilePath: '/src/components/TaskList.tsx',
})
registerCommonHighlighterSuite(test as any)
registerHighlightPanelStateSuite(test as any)
registerLivePropEditSuite(test as any)
registerListenersReplaySuite(test as any)
registerPanelRenderSuite(test as any, expect as any, { componentName: 'TaskCard' })
registerAgentChatSuite(test, expect)

registerMcpSuite()
