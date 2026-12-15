import type { PanelContext } from '../../../panel/context'
import { findDocsEntry, findStoryCandidates, stripExtForMatch } from '../../../shared/story-matching'
import { type StorybookIndexEntry, getStorybookIndex } from '../../storybook-process/panel/navigation'

// ─── Stories/Docs tabs ──────────────────────────────────────────────

export const STORIES_TAB_ID = 'hl-stories-tab-stories'
export const DOCS_TAB_ID = 'hl-stories-tab-docs'
export const STORIES_PANEL_ID = 'hl-stories-panel-stories'
export const DOCS_PANEL_ID = 'hl-stories-panel-docs'

export type DetailTab = 'properties' | 'stories' | 'docs'

/** Peer inspector tabs, with automatic activation and roving keyboard focus. */
export function buildDetailTabs(count: number, hasDocs: boolean, initial: DetailTab, onSelect: (tab: DetailTab) => void) {
  const tabs = document.createElement('div')
  tabs.className = 'hl-detail-tabs'
  tabs.setAttribute('role', 'tablist')
  tabs.setAttribute('aria-label', 'Component details')
  const names: DetailTab[] = hasDocs ? ['properties', 'stories', 'docs'] : ['properties', 'stories']
  const buttons = names.map(name => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'hl-detail-tab'
    button.id = name === 'properties' ? 'hl-properties-tab' : name === 'stories' ? STORIES_TAB_ID : DOCS_TAB_ID
    button.setAttribute('role', 'tab')
    button.setAttribute('aria-controls', name === 'properties' ? 'hl-properties-panel' : name === 'stories' ? STORIES_PANEL_ID : DOCS_PANEL_ID)
    button.textContent = name === 'properties' ? 'Properties' : name === 'stories' ? 'Stories' : 'Docs'
    if (name === 'stories' && count) {
      const badge = document.createElement('span')
      badge.className = 'cov-section-count'
      badge.textContent = String(count)
      button.appendChild(badge)
    }
    button.addEventListener('click', () => select(name))
    button.addEventListener('keydown', event => {
      const index = names.indexOf(name)
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? names.length - 1
        : event.key === 'ArrowRight' ? (index + 1) % names.length
        : event.key === 'ArrowLeft' ? (index + names.length - 1) % names.length : -1
      if (next < 0) return
      event.preventDefault()
      buttons[next]!.focus()
      select(names[next]!)
    })
    tabs.appendChild(button)
    return button
  })
  function select(name: DetailTab) {
    buttons.forEach((button, index) => {
      const selected = names[index] === name
      button.setAttribute('aria-selected', String(selected))
      button.tabIndex = selected ? 0 : -1
    })
    onSelect(name)
  }
  select(names.includes(initial) ? initial : 'properties')
  return tabs
}

/**
 * Update the Stories header's count in place, without touching the tablist
 * (when a Docs tab is present) — a full `innerHTML` rewrite here would
 * discard the tabs and desync whichever one is currently selected.
 */
export function updateStoriesHeaderCount(hdr: Element, count: number) {
  const label = hdr.querySelector(`#${STORIES_TAB_ID}`) ?? hdr.querySelector('.hl-section-title')
  if (!label) return
  let countEl = label.querySelector('.cov-section-count')
  if (!countEl) {
    countEl = document.createElement('span')
    countEl.className = 'cov-section-count'
    label.append(' ', countEl)
  }
  countEl.textContent = String(count)
}

/** Find stories matching a component by file path or title */
export async function findMatchingStories(panel: PanelContext, relativeFilePath: string, componentName?: string): Promise<StorybookIndexEntry[]> {
  const entries = await getStorybookIndex(panel)
  if (!entries || Object.keys(entries).length === 0) return []
  const baseName =
    stripExtForMatch(relativeFilePath).split('/').pop() || relativeFilePath
  return findStoryCandidates(
    entries,
    relativeFilePath,
    componentName || baseName,
  ) as StorybookIndexEntry[]
}

/**
 * Find the component's docs entry (autodocs or attached MDX), if Storybook's
 * index has one. `null` when the component has no stories, or has stories
 * but no docs page — the Stories section then renders without a Docs tab.
 */
export async function findMatchingDocsEntry(
  panel: PanelContext,
  relativeFilePath: string,
  componentName?: string,
): Promise<StorybookIndexEntry | null> {
  const entries = await getStorybookIndex(panel)
  if (!entries || Object.keys(entries).length === 0) return null
  const baseName =
    stripExtForMatch(relativeFilePath).split('/').pop() || relativeFilePath
  const candidates = findStoryCandidates(
    entries,
    relativeFilePath,
    componentName || baseName,
  )
  return findDocsEntry(entries, candidates) as StorybookIndexEntry | null
}

/** Build the highlighter panel — empty state or component detail */
