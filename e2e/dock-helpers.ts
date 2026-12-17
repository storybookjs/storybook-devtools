import type { Locator, Page } from '@playwright/test'

export type StorybookDockEntry =
  | 'Storybook UI'
  | 'Component Inspector'
  | 'Coverage'
  | 'Agent Chats'
  | 'Agent Settings'
  | 'About'

const DOCK = 'devframes-dock-embedded'

/** The dock-bar button that holds every Storybook entry. */
export function storybookDock(page: Page): Locator {
  return page.locator(`${DOCK} button[aria-label="Storybook"]`)
}

/** An entry in the group's menu. The sidebar of an open panel labels its buttons instead. */
export function dockMenuEntry(page: Page, name: StorybookDockEntry): Locator {
  return page.locator(`${DOCK} button:not([aria-label])`).getByText(name, { exact: true })
}

/**
 * Opens an entry from the group's menu on a fresh page. Dispatches the clicks,
 * because the collapsed dock intercepts real pointer events.
 */
export async function openDockEntry(page: Page, name: StorybookDockEntry): Promise<void> {
  // Next compiles the dock's routes on the first request.
  await storybookDock(page).waitFor({ state: 'attached', timeout: 90_000 })
  await storybookDock(page).dispatchEvent('click')
  await dockMenuEntry(page, name).dispatchEvent('click')
}

/** Switches to another entry while one is open. */
export async function switchDockEntry(page: Page, name: StorybookDockEntry): Promise<void> {
  await page.locator(DOCK).getByRole('button', { name, exact: true }).first().dispatchEvent('click')
}

/** Closes the open entry and waits until the browser would not restore it. */
export async function closeDockEntry(page: Page): Promise<void> {
  await storybookDock(page).dispatchEvent('click')
  await page.waitForFunction(() => {
    const { selectedDockId, groupLastChildIds } = JSON.parse(sessionStorage.getItem('devframes-dock-session') ?? '{}')
    return !selectedDockId && !groupLastChildIds?.storybook
  })
}

export function selectedDock(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const w = window as any
    return (w.__VITE_DEVTOOLS_CLIENT_CONTEXT__ || w.__DEVFRAME_HUB_CLIENT_CONTEXT__).docks.selectedId
  })
}
