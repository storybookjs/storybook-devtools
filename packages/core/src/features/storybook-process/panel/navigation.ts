import type { PanelContext } from '../../../panel/context'
import { esc, getStorybookUrl } from '../../../panel/helpers'
import { pickStoryId } from '../../../shared/story-matching'
import { checkStorybook, getStorybookStatus, markStorybookStartFailed, renderStorybookState } from './storybook-tab'

/** A story or docs page from the Storybook index. */
export interface StorybookIndexEntry {
  id: string
  title: string
  name: string
  importPath: string
  type: string
  tags?: string[]
  /** Docs entries only: story files this docs page must pre-load (`attached-mdx`). */
  storiesImports?: string[]
}

let storybookIndexCache: Record<string, StorybookIndexEntry> | null = null
let storybookIndexFetchedAt = 0

/** Forces the next lookup to fetch the current index. */
export function invalidateStorybookIndex(): void {
  storybookIndexCache = null
}

export async function getStorybookIndex(panel: PanelContext): Promise<
  Record<string, StorybookIndexEntry>
> {
  // Cache for 30 seconds
  if (storybookIndexCache && Date.now() - storybookIndexFetchedAt < 30_000) {
    return storybookIndexCache
  }
  try {
    const data = (await panel.rpcCall('component-highlighter:storybook-index')) as {
      entries?: Record<string, StorybookIndexEntry>
    }
    storybookIndexCache = data.entries || {}
    storybookIndexFetchedAt = Date.now()
    return storybookIndexCache!
  } catch {
    return {}
  }
}

/**
 * Find a story ID by matching the component's relative file path against
 * Storybook index entries (shared matcher: `shared/story-matching.ts`).
 *
 * `requirePreferred` makes the lookup fail (null) unless the preferred story
 * name is actually present — used while polling a possibly-stale index for a
 * story that was just created, where falling back to an OLDER story of the
 * same component would navigate to the wrong story.
 */
async function findStoryId(
  panel: PanelContext,
  relativeFilePath: string,
  preferredStoryName?: string,
  opts: { requirePreferred?: boolean } = {},
): Promise<string | null> {
  const entries = await getStorybookIndex(panel)
  if (!entries || Object.keys(entries).length === 0) return null
  return pickStoryId(entries, relativeFilePath, preferredStoryName, opts)
}

/**
 * Build a Storybook URL for a specific story.
 * Returns null if no matching story is found.
 */
async function buildStoryUrl(
  panel: PanelContext,
  relativeFilePath: string,
  preferredStoryName?: string,
): Promise<string | null> {
  const storyId = await findStoryId(panel, relativeFilePath, preferredStoryName)
  if (!storyId) return null
  const sbUrl = getStorybookUrl(panel)
  return `${sbUrl}/?path=/story/${encodeURIComponent(storyId)}&nav=0`
}

/**
 * Navigate to a story in the Storybook iframe.
 *
 * @param relativeFilePath - Component's relative file path.
 * @param preferredStoryName - Optional story name to prefer when multiple
 *   stories exist for the component (e.g. the name used during creation).
 *   When provided, the function will also retry index lookups with cache
 *   invalidation so that a story that was just written to disk is found even
 *   before Storybook's HMR cycle finishes.
 */
export async function visitStory(
  panel: PanelContext,
  relativeFilePath: string,
  preferredStoryName?: string,
): Promise<void> {
  const running = await checkStorybook(panel)
  if (running) {
    // Fast path: Storybook is already running, index is available.
    // For newly created stories the index cache may be stale — bust it and
    // retry until the story appears (Storybook needs a moment to process HMR).
    const maxAttempts = preferredStoryName ? 20 : 1
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (attempt > 0) {
        // Bust the index cache so we re-fetch on the next iteration
        storybookIndexCache = null
        await new Promise((r) => setTimeout(r, 500))
      }
      // While waiting for the (possibly stale) index to pick up a
      // just-created story, do NOT accept a fallback to an older story of
      // the same component — that would navigate to the wrong story and
      // short-circuit the retry loop. Only the final attempt may fall back.
      const storyId = await findStoryId(panel, relativeFilePath, preferredStoryName, {
        requirePreferred: !!preferredStoryName && attempt < maxAttempts - 1,
      })
      if (storyId) {
        await panel.openTab('storybook')
        // Try channel API first (no reload), fall back to iframe src navigation
        if (!navigateStorybookViaChannel(storyId)) {
          const targetUrl = await buildStoryUrl(
            panel,
            relativeFilePath,
            preferredStoryName,
          )
          if (targetUrl) navigateStorybookPane(targetUrl)
        }
        return
      }
    }
    return
  }

  // Start Storybook and navigate once ready. Stay on the Storybook tab —
  // the pane shows the starting state; the log stays a click away in the
  // Terminals dock (not force-switched).
  await panel.openTab('storybook')
  renderStorybookState(panel, 'starting')
  try {
    await panel.rpcCall('component-highlighter:start-storybook')
  } catch {
    // Server may not support terminal start
  }

  // Poll until Storybook is ready, then build the URL and navigate
  let attempts = 0
  const poll = setInterval(async () => {
    attempts++
    const status = await getStorybookStatus(panel)
    if (status.startFailure) {
      clearInterval(poll)
      markStorybookStartFailed(panel, status.startFailure)
      return
    }
    if (status.running) {
      clearInterval(poll)
      renderStorybookState(panel, 'running')
      await panel.openTab('storybook')
      // Storybook just started — index may take a moment to become available
      for (let retry = 0; retry < 10; retry++) {
        storybookIndexCache = null
        const storyId = await findStoryId(panel, relativeFilePath, preferredStoryName, {
          requirePreferred: !!preferredStoryName && retry < 9,
        })
        if (storyId) {
          if (!navigateStorybookViaChannel(storyId)) {
            const targetUrl = await buildStoryUrl(
              panel,
              relativeFilePath,
              preferredStoryName,
            )
            if (targetUrl) navigateStorybookPane(targetUrl)
          }
          break
        }
        await new Promise((r) => setTimeout(r, 1000))
      }
    } else if (attempts > 120) {
      clearInterval(poll)
      renderStorybookState(panel, 'not-running')
    }
  }, 1000)
}

function navigateStorybookViaChannel(storyId: string): boolean {
  const iframe = document.querySelector<HTMLIFrameElement>('.sb-iframe')
  if (!iframe?.contentWindow) return false
  try {
    const channel = (iframe.contentWindow as any).__STORYBOOK_ADDONS_CHANNEL__
    if (!channel || typeof channel.emit !== 'function') return false
    channel.emit('setCurrentStory', { storyId, viewMode: 'story' })
    return true
  } catch {
    return false // cross-origin or not loaded yet
  }
}

/** Set the Storybook iframe to a given URL, creating it if needed. */
function navigateStorybookPane(targetUrl: string) {
  const pane = document.getElementById('pane-storybook')
  if (!pane) return

  const iframe = pane.querySelector<HTMLIFrameElement>('.sb-iframe')
  if (iframe) {
    iframe.src = targetUrl
  } else {
    pane.innerHTML = `<iframe class="sb-iframe" src="${esc(targetUrl)}"></iframe>`
  }
}
