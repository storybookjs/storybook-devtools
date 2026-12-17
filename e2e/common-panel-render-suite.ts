import type { test as testBase, expect as expectBase } from '@playwright/test'
import { closeDockEntry, dockMenuEntry, openDockEntry, selectedDock, storybookDock, switchDockEntry } from './dock-helpers'

/**
 * Opens the real DevTools dock panel (the Storybook dock group and its iframe)
 * and asserts the panel SPA actually renders and receives synced data —
 * the seam every window-global-driven suite skips.
 */
export function registerPanelRenderSuite(
  test: typeof testBase,
  expect: typeof expectBase,
  opts: { componentName: string },
) {
  test.describe('storybook panel render', () => {
    test('one Storybook dock groups every entry and toggles the inspector', async ({ page }) => {
      test.setTimeout(120_000)
      const duplicateRpcWarnings: string[] = []
      page.on('console', message => {
        if (message.text().includes('DF0021')) duplicateRpcWarnings.push(message.text())
      })
      await page.goto('/')
      await page.request.get('/__devframes/__connection.json').catch(() => {})
      const isActive = () => page.evaluate(() =>
        (window as any).__componentHighlighterIsActive?.() ?? false,
      )
      for (let round = 0; round < 2; round++) {
        // The group shows its menu first, also after a view was open.
        await storybookDock(page).waitFor({ state: 'attached', timeout: 90_000 })
        await storybookDock(page).dispatchEvent('click')
        await expect(dockMenuEntry(page, 'Component Inspector')).toBeVisible()
        expect(await selectedDock(page)).toBeNull()
        await dockMenuEntry(page, 'Component Inspector').dispatchEvent('click')
        await expect.poll(isActive).toBe(true)
        expect(await selectedDock(page)).toBe('component-highlighter')
        await page.getByRole('heading', { name: 'All Tasks' }).hover()
        await expect(page.locator('#component-highlighter-container [data-highlight-id]').first()).toBeVisible()
        // Inspecting stays on the page: a click opens the floating menu, not the panel.
        await page.locator('#component-highlighter-container [data-highlight-id]').last().dispatchEvent('click')
        await expect(page.locator('#save-story-with-interactions-btn')).toBeVisible()
        await expect(page.locator('devframes-dock-embedded iframe')).toHaveCount(0)
        await storybookDock(page).dispatchEvent('click')
        await expect.poll(isActive).toBe(false)
        expect(await selectedDock(page)).toBeNull()
      }
      await expect(page.locator('devframes-dock-embedded').getByText('Component Highlighter')).toHaveCount(0)
      expect(duplicateRpcWarnings).toEqual([])
    })

    test('the Storybook button shows its menu, also after a view was open', async ({ page }) => {
      test.setTimeout(120_000)
      await page.goto('/')
      await page.request.get('/__devframes/__connection.json').catch(() => {})
      const dock = page.locator('devframes-dock-embedded')
      for (const reload of [false, true]) {
        await openDockEntry(page, 'Coverage')
        await expect.poll(() => selectedDock(page)).toBe('storybook-devtools:coverage')
        await expect(dock.locator('iframe')).toBeVisible()
        await closeDockEntry(page)
        // Clicks right after the reload, before the page client has loaded.
        if (reload) await page.reload()
        await storybookDock(page).waitFor({ state: 'attached' })
        await storybookDock(page).dispatchEvent('click')
        // Outlasts the fade of the menu that was used before.
        await page.waitForTimeout(500)
        expect(await selectedDock(page)).toBeNull()
        await expect(dockMenuEntry(page, 'Component Inspector')).toBeVisible()
        // Closes the menu again.
        await storybookDock(page).dispatchEvent('click')
      }
    })

    test('the inspector keeps its menu after a tab closed with Component Details open', async ({ page }) => {
      test.setTimeout(120_000)
      await page.goto('/')
      await page.request.get('/__devframes/__connection.json').catch(() => {})
      await storybookDock(page).waitFor({ state: 'attached', timeout: 90_000 })
      const flag = (leave: boolean) => page.evaluate(async leave => {
        const w = window as any
        const { rpc } = w.__VITE_DEVTOOLS_CLIENT_CONTEXT__ || w.__DEVFRAME_HUB_CLIENT_CONTEXT__
        const state = await rpc.sharedState.get('component-highlighter:highlighter-tab-active')
        if (leave) state.mutate((active: { value: boolean }) => { active.value = true })
        return state.value().value
      }, leave)
      // What a tab leaves on the server when it closes without reporting.
      await flag(true)
      await page.reload()
      await storybookDock(page).waitFor({ state: 'attached' })
      await expect.poll(() => flag(false)).toBe(true)
      await openDockEntry(page, 'Component Inspector')
      await page.getByRole('heading', { name: 'All Tasks' }).hover()
      await page.locator('#component-highlighter-container [data-highlight-id]').last().dispatchEvent('click')
      await expect(page.locator('#save-story-btn')).toBeVisible()
    })

    test('panel renders and coverage lists a component from the page', async ({
      page,
    }) => {
      test.setTimeout(120_000)
      await page.goto('/')
      // Compile-on-demand hosts (next dev) build the hub route on first
      // hit — warm it so the dock's embedded script can connect promptly.
      await page
        .request.get('/__devframes/__connection.json')
        .catch(() => {})

      await openDockEntry(page, 'Storybook UI')
      const panel = page.frameLocator('devframes-dock-embedded iframe')

      // The panel SPA booted (fails on stale/unserved assets). The dock group
      // is its only navigation, and every entry shares one iframe.
      await expect(panel.locator('#pane-storybook')).toBeVisible({ timeout: 15_000 })
      await switchDockEntry(page, 'About')
      await expect(panel.locator('#pane-about')).toBeVisible()
      await expect(page.locator('devframes-dock-embedded iframe')).toHaveCount(1)
      const docsUrl = await page.evaluate(async () => {
        const w = window as any
        const ctx = w.__VITE_DEVTOOLS_CLIENT_CONTEXT__ || w.__DEVFRAME_HUB_CLIENT_CONTEXT__
        return (await ctx.rpc.call('component-highlighter:get-config')).storybookDocsUrl
      })
      await expect(panel.getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', docsUrl)

      // Coverage requires the full pipeline: transform tracking on the
      // server, registry sync from the app page, and the get-coverage RPC.
      await switchDockEntry(page, 'Coverage')
      await expect(panel.locator('#pane-coverage')).toContainText(
        opts.componentName,
        { timeout: 20_000 },
      )
      const search = panel.getByRole('searchbox', { name: 'Find components' })
      await search.fill('no-component-matches-this')
      await expect(panel.getByText('No matching components')).toBeVisible()
      await search.fill(opts.componentName)
      await expect(panel.locator('.cov-item')).toHaveCount(1)
      const row = panel.locator('.cov-item')
      await expect(row.locator('.cov-warning-icon, .cov-check-icon')).toHaveCount(0)
      await expect(row.getByRole('button', { name: /More actions/ })).toBeVisible()
      await expect(row.locator('.cov-primary-action')).toHaveText(/Create story|View stories/)
      await row.getByRole('button', { name: `Inspect ${opts.componentName}`, exact: true }).click()
      await expect(panel.getByRole('tab', { name: 'Properties', exact: true })).toHaveAttribute('aria-selected', 'true')
      // The dock follows a link between views.
      await expect.poll(() => selectedDock(page)).toBe('storybook-devtools:highlighter')
      await expect(panel.locator('#hl-properties-panel')).toBeVisible()
      const storyName = panel.getByRole('textbox', { name: 'Story name' })
      const createStory = panel.getByRole('button', { name: 'Create story', exact: true })
      await expect(createStory).toBeVisible()
      await storyName.fill('My edited variant')
      await panel.getByRole('tab', { name: /^Stories/ }).click()
      await expect(panel.locator('.hl-story-name-row')).toBeVisible()
      await expect(storyName).toHaveValue('My edited variant')
      await expect(panel.locator('#hl-properties-panel')).toBeHidden()
      await panel.getByRole('tab', { name: /^Stories/ }).press('Home')
      await expect(panel.getByRole('tab', { name: 'Properties', exact: true })).toBeFocused()
      await expect(storyName).toHaveValue('My edited variant')
      await expect(createStory).toBeVisible()
      // Saving stays reachable while the property list scrolls.
      await panel.locator('#hl-properties-panel').evaluate(el => { el.scrollTop = el.scrollHeight })
      await expect(createStory).toBeInViewport()
      await panel.getByRole('tab', { name: 'Properties', exact: true }).press('End')
      await expect(panel.getByRole('tab', { name: /^Stories/ })).toHaveAttribute('aria-selected', 'true')
      // Search state survives leaving and returning to Coverage.
      await switchDockEntry(page, 'Coverage')
      await expect(search).toHaveValue(opts.componentName)
      await search.fill('')

      await page.evaluate(async () => {
        const w = window as any
        const ctx = w.__VITE_DEVTOOLS_CLIENT_CONTEXT__ || w.__DEVFRAME_HUB_CLIENT_CONTEXT__
        await ctx.rpc.call('component-highlighter:notify', { message: 'Design notification check', level: 'success' })
      })
      const toast = page.locator('devframes-dock-embedded .z-dock-toast > div').filter({ hasText: 'Design notification check' })
      await expect(toast).toBeVisible()
      await expect(toast).toHaveCSS('background-color', 'rgba(26, 57, 77, 0.97)')
      await expect(toast.locator('.font-medium')).toHaveCSS('font-size', '12px')
      await page.emulateMedia({ colorScheme: 'dark' })
      await expect(toast).toHaveCSS('background-color', 'rgba(238, 243, 246, 0.97)')
      await page.emulateMedia({ colorScheme: 'light' })
      await toast.locator('button').last().click()
      await expect(toast).toHaveCount(0)

      await panel.getByRole('button', { name: `Inspect ${opts.componentName}`, exact: true }).click()
      await page.waitForFunction(() => (window as any).__componentHighlighterIsActive?.())
      await page.evaluate((name) => {
        const w = window as any
        const instance = [...w.__componentHighlighterRegistry.values()].find((i: any) => i.meta.componentName === name)
        w.__componentHighlighterSelectById(instance.id)
      }, opts.componentName)
      await expect(panel.getByTitle('Open component in editor', { exact: true })).toBeVisible()
      await panel.locator('.hl-hdr-actions').getByTitle('More actions').click()
      await expect(panel.locator('.act-popover')).not.toContainText('Open component in editor')
    })
  })
}
