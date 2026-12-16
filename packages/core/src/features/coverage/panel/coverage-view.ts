import type { PanelContext } from '../../../panel/context'
import { pickRepresentativeByKey } from '../../../shared/instance-selection'
import { showActionPopover } from './action-popover'
import { ELLIPSIS_ICON, EYE_ICON, PLUS_ICON, COMPONENT_ICON } from '@storybook/experimental-devtools-ui'
import { createStoryForComponent, fetchRegistry, collectAllVisibleInstances } from './create-stories'
import { type DetailTab } from '../../highlighter/panel/detail-tabs'
import { requestDetailTab } from '../../highlighter/panel/state'
import { esc, coverageColorClass } from '../../../panel/helpers'
import { type CoverageData } from '../../../panel/types'
import { invalidateCoverage, refreshCoverage, resetCoveragePreview } from './coverage-tab'

let coverageSearch = ''
let coverageGenerating = false

/** Renders connected components with story actions. */
export function buildCoveragePanel(panel: PanelContext, pane: HTMLElement, coverage: CoverageData): void {

  // Filter to only components visible on the current page
  const registryInstances = fetchRegistry(panel)
  const visibleFilePaths = new Set<string>()
  for (const inst of registryInstances) {
    if (inst.meta?.filePath && inst.isConnected) {
      visibleFilePaths.add(inst.meta.filePath)
    }
  }
  const visibleEntries = coverage.entries.filter((e) =>
    visibleFilePaths.has(e.filePath),
  )
  const totalVisible = visibleEntries.length
  const coveredVisible = visibleEntries.filter((e) => e.hasStory).length
  const pctVisible =
    totalVisible > 0 ? Math.round((coveredVisible / totalVisible) * 100) : 0
  const cc = coverageColorClass(pctVisible)

  const missingEntries = visibleEntries.filter((e) => !e.hasStory)

  const root = document.createElement('div')
  root.className = 'coverage-root'

  // ── Header with donut chart ──
  const hdr = document.createElement('div')
  hdr.className = 'cov-hdr'

  const hdrText = document.createElement('div')
  hdrText.className = 'cov-hdr-text'
  const title = document.createElement('h2')
  title.textContent = 'Coverage'
  hdrText.appendChild(title)
  const subtitle = document.createElement('div')
  subtitle.className = 'cov-hdr-subtitle'
  subtitle.textContent = `${coveredVisible}/${totalVisible} components on this page have stories`
  hdrText.appendChild(subtitle)
  hdr.appendChild(hdrText)

  // Donut chart
  const donut = document.createElement('div')
  donut.className = 'cov-donut'
  const r = 18 // radius
  const circumference = 2 * Math.PI * r
  const offset = circumference - (pctVisible / 100) * circumference
  donut.innerHTML = `
    <svg viewBox="0 0 44 44">
      <circle class="cov-donut-track" cx="22" cy="22" r="${r}" />
      <circle class="cov-donut-fill ${cc}" cx="22" cy="22" r="${r}"
        stroke-dasharray="${circumference}" stroke-dashoffset="${offset}" />
    </svg>
    <span class="cov-donut-label">${pctVisible}</span>
  `
  hdr.appendChild(donut)
  root.appendChild(hdr)

  // Empty state
  if (visibleEntries.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'empty'
    empty.textContent =
      'No components detected yet. Navigate your app to discover components.'
    root.appendChild(empty)
    pane.innerHTML = ''
    pane.appendChild(root)
    return
  }

  // Highlight/clear helpers — delegate to client via RPC broadcast
  const highlightInstances = (componentName: string, hasStory: boolean) => {
    resetCoveragePreview()
    panel.rpcCall('component-highlighter:highlight-coverage-instances', {
      componentName,
      hasStory,
    }).catch(() => {})
  }

  const clearHighlights = () => {
    panel.rpcCall('component-highlighter:highlight-coverage-instances', null).catch(
      () => {},
    )
  }

  const toolbar = document.createElement('div')
  toolbar.className = 'cov-toolbar'
  const search = document.createElement('input')
  search.type = 'search'
  search.className = 'cov-search'
  search.placeholder = 'Find components…'
  search.setAttribute('aria-label', 'Find components')
  search.value = coverageSearch
  toolbar.appendChild(search)
  root.appendChild(toolbar)

  if (missingEntries.length) {
    const bulk = document.createElement('div')
    bulk.className = 'cov-bulk-actions'
    const previewBtn = document.createElement('button')
    previewBtn.className = 'cov-preview-btn'
    previewBtn.textContent = 'Highlight missing'
    previewBtn.setAttribute('aria-pressed', 'false')
    previewBtn.addEventListener('click', () => {
      const previewing = previewBtn.getAttribute('aria-pressed') !== 'true'
      previewBtn.setAttribute('aria-pressed', String(previewing))
      previewBtn.classList.toggle('active', previewing)
      panel.rpcCall('component-highlighter:highlight-coverage-batch', previewing
        ? missingEntries.map(e => ({ componentName: e.componentName, hasStory: false })) : []).catch(() => {})
    })
    bulk.appendChild(previewBtn)
    const generate = document.createElement('button')
    generate.className = 'create-all-btn'
    generate.textContent = coverageGenerating ? 'Generating…' : 'Generate all'
    generate.disabled = coverageGenerating
    generate.title = 'Create stories for all components on this page that need stories'
    generate.addEventListener('click', async () => {
      if (coverageGenerating) return
      coverageGenerating = true
      generate.disabled = true
      generate.textContent = 'Generating…'
      try {
        const paths = new Set(missingEntries.map(e => e.filePath))
        const selections = (await collectAllVisibleInstances(panel)).filter(sel => paths.has(sel.instance.meta.filePath))
        await panel.rpcCall('component-highlighter:create-stories', selections.map(({ instance, index, total }) => ({
          meta: instance.meta,
          serializedProps: instance.serializedProps,
          ...(total > 1 ? { sourceInstance: { index, total } } : {}),
        })))
      } catch {
        await panel.notify('Could not generate stories. Try again.', 'error').catch(() => {})
      } finally {
        coverageGenerating = false
        invalidateCoverage()
        await refreshCoverage()
      }
    })
    bulk.appendChild(generate)
    toolbar.appendChild(bulk)
  }

  const listWrap = document.createElement('div')
  listWrap.className = 'cov-list-wrap'
  root.appendChild(listWrap)
  const renderList = () => {
    listWrap.replaceChildren()
    const query = coverageSearch.trim().toLowerCase()
    const filtered = visibleEntries.filter(e => `${e.componentName} ${e.relativeFilePath}`.toLowerCase().includes(query))
    if (!filtered.length) {
      const empty = document.createElement('div')
      empty.className = 'empty'
      empty.textContent = 'No matching components'
      listWrap.appendChild(empty)
    }
    for (const hasStory of [false, true]) {
      const entries = filtered.filter(e => e.hasStory === hasStory)
      if (!entries.length) continue
      const section = document.createElement('section')
      section.className = 'cov-section'
      const heading = document.createElement('h3')
      heading.className = 'cov-section-title'
      heading.innerHTML = `${hasStory ? 'Has stories' : 'Needs stories'} <span class="cov-section-count">${entries.length}</span>`
      section.appendChild(heading)
      const list = document.createElement('ul')
      list.className = 'cov-list'
      for (const entry of entries) {
        const li = document.createElement('li')
        li.className = 'cov-item'
        const inspect = document.createElement('button')
        inspect.className = 'cov-item-info'
        inspect.setAttribute('aria-label', `Inspect ${entry.componentName}`)
        inspect.innerHTML = `<span class="cov-component-icon" aria-hidden="true">${COMPONENT_ICON}</span><span class="cov-item-text"><span class="comp-name">${esc(entry.componentName)}</span><span class="comp-file" title="${esc(entry.relativeFilePath)}">${esc(entry.relativeFilePath)}</span></span>`
        const openInspector = (tab: DetailTab) => {
          const selection = pickRepresentativeByKey(fetchRegistry(panel).filter(i => i.meta.filePath === entry.filePath && i.isConnected), i => i.meta.filePath)[0]
          if (!selection) return
          panel.selectedComponent = selection
          requestDetailTab(tab)
          panel.openTab('highlighter')
        }
        inspect.addEventListener('click', () => openInspector('properties'))
        li.appendChild(inspect)
        const actions = document.createElement('div')
        actions.className = 'cov-item-actions'
        const primary = document.createElement('button')
        primary.className = 'cov-primary-action'
        primary.innerHTML = `${hasStory ? EYE_ICON : PLUS_ICON}<span>${hasStory ? 'View stories' : 'Create story'}</span>`
        primary.setAttribute('aria-label', `${hasStory ? 'View stories for' : 'Create story for'} ${entry.componentName}`)
        primary.addEventListener('click', async () => {
          if (hasStory) { openInspector('stories'); return }
          primary.disabled = true
          primary.textContent = 'Creating…'
          try {
            await createStoryForComponent(panel, entry.filePath)
          } finally {
            invalidateCoverage()
            await refreshCoverage()
          }
        })
        actions.appendChild(primary)
        const more = document.createElement('button')
        more.className = 'act-btn more-btn'
        more.innerHTML = ELLIPSIS_ICON
        more.title = `More actions for ${entry.componentName}`
        more.setAttribute('aria-label', more.title)
        more.addEventListener('click', event => { event.stopPropagation(); showActionPopover(panel, more, entry) })
        actions.appendChild(more)
        li.appendChild(actions)
        li.addEventListener('mouseenter', () => highlightInstances(entry.componentName, hasStory))
        li.addEventListener('mouseleave', clearHighlights)
        li.addEventListener('focusin', () => highlightInstances(entry.componentName, hasStory))
        li.addEventListener('focusout', event => { if (!li.contains(event.relatedTarget as Node)) clearHighlights() })
        list.appendChild(li)
      }
      section.appendChild(list)
      listWrap.appendChild(section)
    }
  }
  search.addEventListener('input', () => { coverageSearch = search.value; renderList() })
  renderList()
  const restoreSearchFocus = document.activeElement?.classList.contains('cov-search')
  pane.replaceChildren(root)
  if (restoreSearchFocus) search.focus()
}
