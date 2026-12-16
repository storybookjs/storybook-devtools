import type { PanelContext } from '../../../panel/context'
import { visitStory } from '../../storybook-process/panel/navigation'
import { EYE_ICON, CODE_ICON, BULLSEYE_ICON } from '@storybook/experimental-devtools-ui'
import { openInEditor } from '../../../panel/helpers'
import { type CoverageEntry } from '../../../panel/types'

// ─── Action popover (singleton, reused per row) ─────────────────────────────
let _actionPopover: HTMLDivElement | null = null

export function getActionPopover(): HTMLDivElement {
  if (!_actionPopover) {
    _actionPopover = document.createElement('div')
    _actionPopover.className = 'act-popover'
    _actionPopover.hidden = true
    document.body.appendChild(_actionPopover)
    document.addEventListener('click', hideActionPopover)
  }
  return _actionPopover
}

function hideActionPopover(): void {
  if (_actionPopover) _actionPopover.hidden = true
}

/** Removes the shared popover and its document listener. */
export function disposeActionPopover(): void {
  _actionPopover?.remove()
  _actionPopover = null
  document.removeEventListener('click', hideActionPopover)
}

/**
 * Open the popover right-aligned to the anchor, below it — or above when a
 * row near the viewport bottom would push items off-screen; clamp when
 * neither side fully fits.
 */
export function positionPopover(popover: HTMLDivElement, anchor: HTMLElement) {
  const rect = anchor.getBoundingClientRect()
  popover.style.left = `${rect.right}px`
  popover.style.transform = 'translateX(-100%)'
  popover.style.top = `${rect.bottom + 4}px`
  popover.hidden = false
  const height = popover.offsetHeight
  if (rect.bottom + 4 + height > window.innerHeight) {
    const above = rect.top - 4 - height
    popover.style.top = `${above >= 0 ? above : Math.max(4, window.innerHeight - height - 4)}px`
  }
}

export function makePopoverItem(
  icon: string,
  label: string,
  action: () => void,
): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.className = 'act-popover-item'
  btn.innerHTML = `${icon}<span>${label}</span>`
  btn.addEventListener('click', (e) => {
    e.stopPropagation()
    getActionPopover().hidden = true
    action()
  })
  return btn
}

export function showActionPopover(panel: PanelContext, anchor: HTMLElement, entry: CoverageEntry): void {
  const popover = getActionPopover()
  // Toggle off if already open for this entry
  if (!popover.hidden && popover.dataset['entry'] === entry.componentName) {
    popover.hidden = true
    return
  }

  popover.innerHTML = ''
  popover.dataset['entry'] = entry.componentName

  popover.appendChild(
    makePopoverItem(BULLSEYE_ICON, 'Locate component', () => {
      panel.rpcCall('component-highlighter:scroll-to-component', {
        componentName: entry.componentName,
      }).catch(() => {})
    }),
  )
  popover.appendChild(
    makePopoverItem(CODE_ICON, 'Open component in editor', () =>
      openInEditor(entry.filePath, panel),
    ),
  )
  if (entry.hasStory && entry.storyPath) {
    popover.appendChild(
      makePopoverItem(CODE_ICON, 'Open story in editor', () =>
        openInEditor(entry.storyPath!, panel),
      ),
    )
  }
  if (entry.hasStory) {
    popover.appendChild(
      makePopoverItem(EYE_ICON, 'View story in Storybook', () =>
        visitStory(panel, entry.relativeFilePath),
      ),
    )
  }

  positionPopover(popover, anchor)
}

/**
 * Navigate to a story via the Storybook channel API (postMessage).
 * This avoids a full page reload when Storybook is already loaded.
 * Returns true if the channel was available and the message was sent.
 */
