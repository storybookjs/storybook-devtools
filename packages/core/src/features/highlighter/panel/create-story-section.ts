import { highlighterState } from './state'
import { invalidateStorybookIndex } from '../../storybook-process/panel/navigation'
import type { PanelContext } from '../../../panel/context'
import { storyNameFromExport } from 'storybook/internal/csf/csf-utils'
import { findMatchingStories } from './detail-tabs'
import { scrollToStoryCard, refreshStoriesAfterCreate } from './story-cards'
import { invalidateCoverage, refreshCoverage } from '../../coverage/panel/coverage-tab'
import { fetchRegistry, suggestStoryName } from '../../coverage/panel/create-stories'
import { buildHighlighterPanel } from './highlighter-tab'
import { type RegistryInstance } from '../../../panel/types'

/** The story creation form shared by every detail tab. */
export function buildCreateStorySection(panel: PanelContext, comp: RegistryInstance): HTMLElement {
  const createSection = document.createElement('div')
  createSection.className = 'hl-create-story'

  const createHdr = document.createElement('div')
  createHdr.className = 'hl-section-hdr'
  createHdr.innerHTML = `<span class="hl-section-title">Create Story</span>`

  createSection.appendChild(createHdr)

  // Story name input
  const storyNameRow = document.createElement('div')
  storyNameRow.className = 'hl-story-name-row'
  const storyNameInput = document.createElement('input')
  storyNameInput.className = 'hl-prop-input'
  storyNameInput.type = 'text'
  storyNameInput.placeholder = 'Story name\u2026'
  storyNameInput.setAttribute('aria-label', 'Story name')
  storyNameInput.value = suggestStoryName(comp.serializedProps || {})
  storyNameInput.addEventListener('focus', () => storyNameInput.select())
  storyNameRow.appendChild(storyNameInput)

  const addBtn = document.createElement('button')
  addBtn.className = 'create-all-btn'
  addBtn.textContent = 'Create story'
  addBtn.addEventListener('click', async () => {
    const signal = highlighterState.controller.signal
    const isCurrent = (): boolean => !signal.aborted && panel.selectedComponent?.id === comp.id
    addBtn.disabled = true
    addBtn.textContent = 'Creating\u2026'
    try {
      // Re-resolve the latest registry entry so live prop edits (the panel
      // pencil → set-prop → overrideProps) are reflected in the story file,
      // not the snapshot captured when this inspector was rendered.
      const latest =
        fetchRegistry(panel).find((i) => i.id === comp.id) ?? comp
      const requestedName = storyNameInput.value.trim()
      const preIds = new Set(
        (
          await findMatchingStories(
            panel,
            comp.meta.relativeFilePath || comp.meta.filePath,
            comp.meta.componentName,
          )
        ).map((st) => st.id),
      )
      await panel.rpcCall('component-highlighter:create-story', {
        meta: latest.meta,
        serializedProps: latest.serializedProps,
        storyName: requestedName || undefined,
        // Stay on this view: the new story appears in the Stories tab
        // instead of the panel jumping to the Storybook tab.
        skipNavigation: true,
      })
      invalidateCoverage()
      invalidateStorybookIndex()
      if (!isCurrent()) {
        addBtn.disabled = false
        addBtn.textContent = 'Create story'
        return
      }
      // Bust the storybook index cache and retry until the new story appears
      const refreshAfterCreate = async () => {
        try {
          invalidateCoverage()
          refreshCoverage()
          // Retry with cache busting until the index contains the NEW story —
          // a non-empty list isn't enough, pre-existing stories satisfy that
          // immediately while the indexer is still catching up.
          const expectedName = storyNameFromExport(requestedName)
          for (let i = 0; i < 20; i++) {
            if (!isCurrent()) return
            invalidateStorybookIndex()
            const stories = await findMatchingStories(
              panel,
              comp.meta.relativeFilePath || comp.meta.filePath,
              comp.meta.componentName,
            )
            if (!isCurrent()) return
            const fresh = stories.some(
              (st) => !preIds.has(st.id) || st.name === expectedName,
            )
            if (fresh) {
              const updated = await refreshStoriesAfterCreate(
                panel,
                comp.meta.relativeFilePath || comp.meta.filePath,
                comp.meta.componentName,
                requestedName,
              )
              if (!isCurrent()) return
              if (!updated) {
                await buildHighlighterPanel()
                if (isCurrent()) scrollToStoryCard(requestedName)
              }
              return
            }
            await new Promise(r => setTimeout(r, 1000))
          }
          if (isCurrent()) void buildHighlighterPanel()
        } finally {
          // The in-place refresh keeps this button alive — reset it.
          addBtn.disabled = false
          addBtn.textContent = 'Create story'
        }
      }
      const timer = setTimeout(refreshAfterCreate, 1500)
      signal.addEventListener('abort', () => {
        clearTimeout(timer)
        addBtn.disabled = false
        addBtn.textContent = 'Create story'
      }, { once: true })
    } catch {
      addBtn.disabled = false
      addBtn.textContent = 'Create story'
    }
  })
  storyNameRow.appendChild(addBtn)

  createSection.appendChild(storyNameRow)
  return createSection
}
