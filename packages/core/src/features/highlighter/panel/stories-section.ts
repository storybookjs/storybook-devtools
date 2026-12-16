import { highlighterState } from './state'
import { invalidateStorybookIndex } from '../../storybook-process/panel/navigation'
import type { PanelContext } from '../../../panel/context'
import { getStorybookUrl, esc } from '../../../panel/helpers'
import { STORIES_PANEL_ID, DOCS_PANEL_ID, DOCS_TAB_ID, STORIES_TAB_ID } from './detail-tabs'
import { createStoryCard } from './story-cards'
import { renderStorybookState, getStorybookStatus, checkStorybook } from '../../storybook-process/panel/storybook-tab'
import { openStorybookTerminal } from '../../storybook-process/panel/terminal'
import { buildHighlighterPanel } from './highlighter-tab'
import { type StorybookIndexEntry } from '../../storybook-process/panel/navigation'

/** Matching stories, or the Storybook status when it is not running. */
export async function buildStoriesSection(
  panel: PanelContext,
  relPath: string,
  matchingStories: StorybookIndexEntry[],
  docsEntry: StorybookIndexEntry | null,
) {
  const storiesSection = document.createElement('div')
  storiesSection.className = 'hl-section hl-stories-section'

  const storiesBody = document.createElement('div')
  storiesBody.className = 'hl-stories-body'
  storiesSection.id = STORIES_PANEL_ID
  storiesSection.setAttribute('role', 'tabpanel')
  storiesSection.setAttribute('aria-labelledby', STORIES_TAB_ID)

  const docsBody = docsEntry ? document.createElement('div') : null
  if (docsBody) {
    docsBody.className = 'hl-docs-body'
    docsBody.id = DOCS_PANEL_ID
    docsBody.setAttribute('role', 'tabpanel')
    docsBody.setAttribute('aria-labelledby', DOCS_TAB_ID)
    docsBody.hidden = true
  }

  const sbRunning = await checkStorybook(panel)

  if (!sbRunning) {
    // Storybook not running — show indicator and start button
    const notRunning = document.createElement('div')
    notRunning.className = 'hl-sb-status'
    notRunning.innerHTML = `
      <div class="hl-sb-status-msg">Storybook is not running</div>
      <div class="hl-sb-status-sub">Start Storybook to preview stories for this component.</div>
    `
    const startBtn = document.createElement('button')
    startBtn.className = 'start-btn'
    startBtn.textContent = 'Start Storybook'
    startBtn.addEventListener('click', async () => {
      const signal = highlighterState.controller.signal
      startBtn.disabled = true
      startBtn.textContent = 'Starting\u2026'

      try {
        await panel.rpcCall('component-highlighter:start-storybook')
      } catch { /* best effort */ }

      if (signal.aborted) return

      // Replace with loading spinner
      notRunning.innerHTML = `
        <div class="spinner"></div>
        <div class="hl-sb-status-msg">Starting Storybook\u2026</div>
      `
      startBtn.remove()

      // Poll until Storybook is ready, then refresh the panel in place
      let attempts = 0
      const poll = setInterval(async () => {
        attempts++
        const status = await getStorybookStatus(panel)
        if (signal.aborted) return
        if (status.startFailure) {
          clearInterval(poll)
          // Mirror the failure on the Storybook tab, but keep the user here.
          renderStorybookState(panel, 'failed', status.startFailure)
          notRunning.innerHTML = `
            <div class="hl-sb-status-msg">Storybook failed to start</div>
            ${
              status.startFailure.detail
                ? `<pre class="sb-error-detail">${esc(status.startFailure.detail)}</pre>`
                : '<div class="hl-sb-status-sub">The terminal has the error output.</div>'
            }
          `
          const errBtn = document.createElement('button')
          errBtn.className = 'start-btn'
          errBtn.textContent = 'Open Terminal'
          errBtn.addEventListener('click', () => openStorybookTerminal(panel))
          notRunning.appendChild(errBtn)
        } else if (status.running) {
          clearInterval(poll)
          // Also refresh the Storybook tab iframe in the background
          renderStorybookState(panel, 'running')
          // Bust index cache and rebuild this panel
          invalidateStorybookIndex()
          buildHighlighterPanel()
        } else if (attempts > 120) {
          clearInterval(poll)
          notRunning.innerHTML = `
            <div class="hl-sb-status-msg">Failed to start Storybook</div>
          `
        }
      }, 1000)
      signal.addEventListener('abort', () => clearInterval(poll), { once: true })
    })
    notRunning.appendChild(startBtn)
    storiesBody.appendChild(notRunning)
  } else if (matchingStories.length === 0) {
    // Storybook running but no stories found for this component
    const noStories = document.createElement('div')
    noStories.className = 'hl-sb-status'
    noStories.innerHTML = `<div class="hl-sb-status-msg">No stories found for this component</div>`
    storiesBody.appendChild(noStories)
  } else {
    // Storybook running and stories found — render iframe previews
    const storiesList = document.createElement('div')
    storiesList.className = 'hl-stories-list'

    const sbUrl = getStorybookUrl(panel)
    for (const story of matchingStories) {
      storiesList.appendChild(createStoryCard(panel, story, relPath, sbUrl))
    }
    storiesBody.appendChild(storiesList)
  }

  storiesSection.appendChild(storiesBody)
  return { storiesSection, docsBody, sbRunning }
}
