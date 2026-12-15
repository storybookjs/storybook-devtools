import { highlighterState } from './state'
import type { PanelContext } from '../../../panel/context'
import { positionPopover, makePopoverItem, getActionPopover } from '../../coverage/panel/action-popover'
import { visitStory } from '../../storybook-process/panel/navigation'
import { EYE_ICON, CODE_ICON } from '@storybook/experimental-devtools-ui'
import { openInEditor } from '../../../panel/helpers'
import { type RegistryInstance } from '../../../panel/types'

const COPY_ICON = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`
const HIGHLIGHT_ICON = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5Z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`

/** Show a popover with actions for the highlighter panel's selected component */
export function showHighlighterPopover(
  panel: PanelContext,
  anchor: HTMLElement,
  comp: RegistryInstance,
  hasStories: boolean,
  storyPath: string | null,
) {
  const popover = getActionPopover()
  if (!popover.hidden && popover.dataset['entry'] === `hl-${comp.meta.componentName}`) {
    popover.hidden = true
    return
  }

  popover.innerHTML = ''
  popover.dataset['entry'] = `hl-${comp.meta.componentName}`
  const relPath = comp.meta.relativeFilePath || comp.meta.filePath

  if (hasStories && storyPath) {
    popover.appendChild(
      makePopoverItem(CODE_ICON, 'Open story in editor', () =>
        openInEditor(storyPath, panel),
      ),
    )
  }

  popover.appendChild(
    makePopoverItem(COPY_ICON, 'Copy path', () => {
      navigator.clipboard.writeText(relPath).catch(() => {})
    }),
  )

  popover.appendChild(
    makePopoverItem(
      HIGHLIGHT_ICON,
      highlighterState.highlightsVisible ? 'Hide highlights' : 'Show highlights',
      () => {
        panel.rpcCall('component-highlighter:toggle-highlight-visibility').catch(
          () => {},
        )
      },
    ),
  )

  if (hasStories) {
    popover.appendChild(
      makePopoverItem(EYE_ICON, 'Open in Storybook', () =>
        visitStory(panel, relPath),
      ),
    )
  }

  positionPopover(popover, anchor)
}
