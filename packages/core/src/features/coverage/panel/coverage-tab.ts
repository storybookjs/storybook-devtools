import type { PanelContext } from '../../../panel/context'
import type { CoverageData } from '../../../panel/types'
import { buildCoveragePanel } from './coverage-view'
import { disposeActionPopover } from './action-popover'

let mounted: { pane: HTMLElement; panel: PanelContext } | null = null
let lastCoverageJson = ''
let lastVisibilityKey = ''
let refreshVersion = 0

/** Fetches coverage independently of whether its tab is mounted. */
export async function fetchCoverage(panel: PanelContext): Promise<CoverageData | null> {
  try {
    return await panel.rpcCall('component-highlighter:get-coverage') as CoverageData
  } catch {
    return null
  }
}

/** Invalidates the retained view after story creation. */
export function invalidateCoverage(): void {
  lastCoverageJson = ''
}

/** Clears the bulk-preview affordance when another highlight takes over. */
export function resetCoveragePreview(): void {
  const button = mounted?.pane.querySelector('.cov-preview-btn')
  button?.setAttribute('aria-pressed', 'false')
  button?.classList.remove('active')
}

/** Removes all coverage highlights from the app. */
export function clearCoverageHighlights(panel: PanelContext): void {
  resetCoveragePreview()
  void panel.rpcCall('component-highlighter:highlight-coverage-instances', null).catch(() => {})
}

/** Refreshes the active tab when coverage or the registry changes. */
export async function refreshCoverage(): Promise<void> {
  if (!mounted) return
  const { pane, panel } = mounted
  const version = ++refreshVersion
  const coverage = await fetchCoverage(panel)
  if (!coverage || version !== refreshVersion || !mounted) return
  const json = JSON.stringify(coverage)
  const paths = panel.registry.filter(instance => instance.meta?.filePath && instance.isConnected)
    .map(instance => instance.meta.filePath)
  const registryKey = [...new Set(paths)].sort().join('|')
  if (json === lastCoverageJson && registryKey === lastVisibilityKey) return
  lastCoverageJson = json
  lastVisibilityKey = registryKey
  clearCoverageHighlights(panel)
  buildCoveragePanel(panel, pane, coverage)
}

/** Owns coverage polling and registry subscriptions while active. */
export function mount(pane: HTMLElement, panel: PanelContext): () => void {
  mounted = { pane, panel }
  if (!pane.firstChild) {
    pane.innerHTML = '<div class="coverage-root"><div class="empty">Loading coverage data…</div></div>'
  }
  const refresh = (): void => { void refreshCoverage() }
  const interval = setInterval(refresh, 5000)
  const cleanups = [panel.on('registry', refresh), panel.on('ready', refresh)]
  cleanups.push(panel.on('visibility', () => {
    if (!panel.visible) clearCoverageHighlights(panel)
  }))
  refresh()
  return () => {
    clearInterval(interval)
    cleanups.forEach(cleanup => cleanup())
    clearCoverageHighlights(panel)
    disposeActionPopover()
    refreshVersion++
    mounted = null
  }
}
