import { highlighterState } from './state'
import { disposeActionPopover } from '../../coverage/panel/action-popover'
import type { PanelContext } from '../../../panel/context'
import { getStorybookUrl, esc, openInEditor } from '../../../panel/helpers'
import { buildDetailTabs, type DetailTab, STORIES_PANEL_ID, DOCS_PANEL_ID, findMatchingStories, findMatchingDocsEntry } from './detail-tabs'
import { fetchCoverage } from '../../coverage/panel/coverage-tab'
import { ELLIPSIS_ICON, CODE_ICON, BULLSEYE_ICON } from '@storybook/experimental-devtools-ui'
import { showHighlighterPopover } from './highlighter-popover'
import { buildStoriesSection } from './stories-section'
import { buildCreateStorySection } from './create-story-section'
import { buildPropertiesSection } from './properties-section'

let mounted: { pane: HTMLElement; panel: PanelContext } | null = null

/** Subscribes the inspector while retaining its previews and draft form. */
export function mount(pane: HTMLElement, panel: PanelContext): () => void {
  mounted = { pane, panel }
  highlighterState.controller = new AbortController()
  const refresh = (): void => { void buildHighlighterPanel() }
  const cleanups = [panel.on('selection', refresh), panel.on('ready', refresh)]
  refresh()
  return () => {
    mounted = null
    highlighterState.buildVersion++
    highlighterState.controller.abort()
    cleanups.forEach(cleanup => cleanup())
    disposeActionPopover()
  }
}

/** Refreshes the active inspector without replacing retained previews. */
export async function buildHighlighterPanel(): Promise<void> {
  if (!mounted) return
  const { pane, panel } = mounted
  const buildVersion = ++highlighterState.buildVersion
  const requestedTab = highlighterState.requestedDetailTab

  if (!panel.selectedComponent) {
    highlighterState.requestedDetailTab = null
    pane.innerHTML = `
      <div class="hl-empty">
        <div class="hl-empty-title">Select a component</div>
        <div class="hl-empty-sub">Hover and click a component in your app to inspect it.</div>
      </div>`
    return
  }

  const comp = panel.selectedComponent
  const relPath = comp.meta.relativeFilePath || comp.meta.filePath
  const root = document.createElement('div')
  root.className = 'hl-root'

  // Look up stories first so we can conditionally show story-related actions
  const matchingStories = await findMatchingStories(panel, relPath, comp.meta.componentName)
  const hasStories = matchingStories.length > 0
  const docsEntry = await findMatchingDocsEntry(panel, relPath, comp.meta.componentName)

  // Also look up the coverage entry to find storyPath
  let storyPath: string | null = null
  try {
    const covData = await fetchCoverage(panel)
    if (covData) {
      const covEntry = covData.entries.find(e => e.filePath === comp.meta.filePath)
      if (covEntry?.storyPath) storyPath = covEntry.storyPath
    }
  } catch { /* best effort */ }

  // ── Header ──
  const hdr = document.createElement('div')
  hdr.className = 'hl-hdr'

  const hdrInfo = document.createElement('div')
  hdrInfo.className = 'hl-hdr-info'
  hdrInfo.innerHTML = `
    <div class="hl-comp-name">${esc(comp.meta.componentName)}</div>
    <div class="hl-comp-file">${esc(relPath)}</div>
  `
  hdr.appendChild(hdrInfo)

  const hdrActions = document.createElement('div')
  hdrActions.className = 'hl-hdr-actions'

  // Locate (scroll to) button
  const locateBtn = document.createElement('button')
  locateBtn.className = 'act-btn'
  locateBtn.innerHTML = BULLSEYE_ICON
  locateBtn.title = 'Locate component'
  locateBtn.addEventListener('click', () => {
    panel.rpcCall('component-highlighter:scroll-to-component', {
      componentName: comp.meta.componentName,
      id: comp.id,
    }).catch(() => {})
  })
  hdrActions.appendChild(locateBtn)

  // Open in editor button
  const editorBtn = document.createElement('button')
  editorBtn.className = 'act-btn'
  editorBtn.innerHTML = CODE_ICON
  editorBtn.title = 'Open component in editor'
  editorBtn.setAttribute('aria-label', editorBtn.title)
  editorBtn.addEventListener('click', () => openInEditor(comp.meta.filePath, panel))
  hdrActions.appendChild(editorBtn)

  // More actions dropdown
  const moreBtn = document.createElement('button')
  moreBtn.className = 'act-btn'
  moreBtn.innerHTML = ELLIPSIS_ICON
  moreBtn.title = 'More actions'
  moreBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    showHighlighterPopover(panel, moreBtn, comp, hasStories, storyPath)
  })
  hdrActions.appendChild(moreBtn)

  hdr.appendChild(hdrActions)
  root.appendChild(hdr)

  const propertiesPanel = document.createElement('div')
  propertiesPanel.id = 'hl-properties-panel'
  propertiesPanel.className = 'hl-properties-panel'
  propertiesPanel.setAttribute('role', 'tabpanel')
  propertiesPanel.setAttribute('aria-labelledby', 'hl-properties-tab')
  root.appendChild(propertiesPanel)

  buildPropertiesSection(panel, comp, propertiesPanel)
  const createSection = buildCreateStorySection(panel, comp)
  const { storiesSection, docsBody, sbRunning } = await buildStoriesSection(
    panel,
    relPath,
    matchingStories,
    docsEntry,
  )

  // A slow index/coverage lookup must not replace a newer selection.
  if (buildVersion !== highlighterState.buildVersion) return
  highlighterState.requestedDetailTab = null
  const existingRoot = pane.querySelector<HTMLElement>(':scope > .hl-root')
  const sameInstance = existingRoot?.dataset['instance'] === comp.id
  const renderKey = JSON.stringify([matchingStories.map(story => story.id), docsEntry?.id, sbRunning])
  if (sameInstance && existingRoot.dataset['renderKey'] === renderKey) {
    existingRoot.querySelector('.hl-hdr')?.replaceWith(hdr)
    const oldProps = existingRoot.querySelector<HTMLElement>('#hl-properties-panel')
    oldProps?.replaceChildren(...Array.from(propertiesPanel.childNodes))
    if (requestedTab) existingRoot.querySelector<HTMLButtonElement>(`[role="tab"][aria-controls="${requestedTab === 'properties' ? 'hl-properties-panel' : requestedTab === 'stories' ? STORIES_PANEL_ID : DOCS_PANEL_ID}"]`)?.click()
    return
  }
  const initialTab = requestedTab ?? (sameInstance ? existingRoot.dataset['detailTab'] as DetailTab : 'properties')
  root.dataset['instance'] = comp.id
  root.dataset['component'] = comp.meta.filePath
  root.dataset['renderKey'] = renderKey
  const tabs = buildDetailTabs(matchingStories.length, !!docsEntry, initialTab, tab => {
    root.dataset['detailTab'] = tab
    propertiesPanel.hidden = tab !== 'properties'
    storiesSection.hidden = tab !== 'stories'
    if (docsBody && docsEntry) {
      docsBody.hidden = tab !== 'docs'
      if (tab === 'docs' && !docsBody.querySelector('iframe')) {
        const iframe = document.createElement('iframe')
        iframe.className = 'hl-docs-iframe'
        iframe.src = `${getStorybookUrl(panel)}/iframe.html?viewMode=docs&id=${encodeURIComponent(docsEntry.id)}`
        iframe.title = `${comp.meta.componentName} docs`
        docsBody.appendChild(iframe)
      }
    }
  })
  root.insertBefore(tabs, propertiesPanel)
  root.appendChild(storiesSection)
  if (docsBody) root.appendChild(docsBody)
  // Creation belongs to the selected instance, not an individual tab. Keep
  // the same form across index refreshes too, preserving drafts and saves.
  root.appendChild(
    (sameInstance && existingRoot.querySelector('.hl-create-story')) || createSection,
  )
  pane.replaceChildren(root)
}
