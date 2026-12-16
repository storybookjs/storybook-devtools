import type { PanelContext } from '../../../panel/context'
import { storyNameFromExport } from 'storybook/internal/csf/csf-utils'
import { updateStoriesHeaderCount, findMatchingStories } from './detail-tabs'
import { getStorybookUrl } from '../../../panel/helpers'
import { visitStory, type StorybookIndexEntry } from '../../storybook-process/panel/navigation'

// ─── Highlighter tab ────────────────────────────────────────────────

/**
 * Scroll a story card into view after creation — match the requested export
 * name against its Storybook-derived display name; fall back to the newest
 * card.
 */
export function scrollToStoryCard(name?: string) {
  const cards = document.querySelectorAll<HTMLElement>('.hl-story-card')
  if (cards.length === 0) return
  let target: HTMLElement | undefined
  if (name) {
    const expectedName = storyNameFromExport(name)
    target = Array.from(cards).find(
      (c) =>
        (c.querySelector('.hl-story-label')?.textContent || '') ===
        expectedName,
    )
  }
  const card = target ?? cards[cards.length - 1]
  if (!card) return
  card.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  // The cards' lazy preview iframes grow the list after the first scroll —
  // re-assert once the layout has settled.
  setTimeout(() => card.scrollIntoView({ block: 'nearest' }), 700)
}

export function createStoryCard(
  panel: PanelContext,
  story: StorybookIndexEntry,
  relPath: string,
  sbUrl: string,
): HTMLElement {
  const storyCard = document.createElement('div')
  storyCard.className = 'hl-story-card'
  storyCard.dataset['storyId'] = story.id

  const iframe = document.createElement('iframe')
  iframe.className = 'hl-story-iframe'
  iframe.src = `${sbUrl}/iframe.html?id=${encodeURIComponent(story.id)}&viewMode=story&shortcuts=false&singleStory=true`
  iframe.title = story.name
  iframe.setAttribute('loading', 'lazy')
  storyCard.appendChild(iframe)

  const storyLabel = document.createElement('div')
  storyLabel.className = 'hl-story-label'
  storyLabel.textContent = story.name
  storyCard.appendChild(storyLabel)

  // Click to navigate in the Storybook tab
  storyCard.addEventListener('click', () => {
    visitStory(panel, relPath, story.name)
    panel.openTab('storybook')
  })

  return storyCard
}

/**
 * After a story is created, update the stories list in place — appending
 * only the new card keeps every existing preview iframe alive (a full pane
 * rebuild reloads them all, which reads as a flash) and gives the new card
 * its final fixed-height layout immediately, so scrolling to it is reliable.
 * Returns false when the list isn't updatable in place (pane gone, or no
 * stories resolvable yet) so the caller can fall back to a full rebuild.
 */
export async function refreshStoriesAfterCreate(
  panel: PanelContext,
  relPath: string,
  componentName: string | undefined,
  requestedName: string,
): Promise<boolean> {
  const pane = document.getElementById('pane-highlighter')
  const body = pane?.querySelector('.hl-stories-body')
  if (!pane || !body || panel.activeTab !== 'highlighter') return false
  const instanceId = panel.selectedComponent?.id

  const stories = await findMatchingStories(panel, relPath, componentName)
  if (stories.length === 0 || panel.activeTab !== 'highlighter' || panel.selectedComponent?.id !== instanceId) return false

  let list = body.querySelector('.hl-stories-list')
  if (!list) {
    // First story: replace the empty-state / not-running card with a list
    body.innerHTML = ''
    list = document.createElement('div')
    list.className = 'hl-stories-list'
    body.appendChild(list)
  }

  const sbUrl = getStorybookUrl(panel)
  const existing = new Set(
    Array.from(list.querySelectorAll<HTMLElement>('.hl-story-card')).map(
      (c) => c.dataset['storyId'],
    ),
  )
  let appended: HTMLElement | null = null
  for (const story of stories) {
    if (existing.has(story.id)) continue
    appended = createStoryCard(panel, story, relPath, sbUrl)
    list.appendChild(appended)
  }

  const hdr = pane.querySelector('.hl-detail-tabs')
  if (hdr) updateStoriesHeaderCount(hdr, stories.length)

  const expectedName = storyNameFromExport(requestedName)
  const target =
    Array.from(list.querySelectorAll<HTMLElement>('.hl-story-card')).find(
      (c) =>
        (c.querySelector('.hl-story-label')?.textContent || '') ===
        expectedName,
    ) ??
    appended ??
    list.lastElementChild
  if (target) {
    scrollCardIntoView(target as HTMLElement, body as HTMLElement)
  }
  return true
}

/**
 * Scroll a story card into view and verify it landed. A single
 * scrollIntoView is unreliable here: the panel iframe is 0x0 whenever the
 * dock is closed (scrolls silently no-op), smooth scrolls get cancelled by
 * layout shifts, and late rebuilds reset scrollTop. Retry with instant
 * scrolls until the card is actually within the scroller, or give up.
 */
function scrollCardIntoView(card: HTMLElement, scroller: HTMLElement) {
  let attempts = 0
  const tick = () => {
    if (!card.isConnected || !card.closest('.tab-pane.active')) return
    const cr = card.getBoundingClientRect()
    const sr = scroller.getBoundingClientRect()
    const visibleViewport = sr.height > 0
    const inView =
      visibleViewport && cr.top >= sr.top - 2 && cr.bottom <= sr.bottom + 2
    if (inView) return
    if (visibleViewport) card.scrollIntoView({ block: 'nearest' })
    attempts++
    if (attempts < 40) setTimeout(tick, 250)
  }
  tick()
}
