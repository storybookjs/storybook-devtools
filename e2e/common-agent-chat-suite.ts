import type { Browser, Locator, Page, PlaywrightWorkerArgs, test as testBase, expect as expectBase } from '@playwright/test'
import { closeDockEntry, openDockEntry, storybookDock } from './dock-helpers'

/**
 * Drives the chat box on the page and the Agent Chats view against `packages/core/tests/fixtures/scripted-agent.mjs`,
 * a real ACP process, through each host's RPC transport.
 */
export function registerAgentChatSuite(
  test: typeof testBase,
  expect: typeof expectBase,
): void {
  test.describe('agent chat', () => {
    test('starts from the component menu, asks before editing, and keeps the thread', async ({ page }) => {
      test.setTimeout(120_000)
      await openPage(page)
      await expect(page.locator('devframes-dock-embedded').getByText('Ask an agent')).toHaveCount(0)
      // Only names reach the browser, never commands or environment.
      expect(await page.evaluate(async () => {
        const w = window as any
        const ctx = w.__VITE_DEVTOOLS_CLIENT_CONTEXT__ || w.__DEVFRAME_HUB_CLIENT_CONTEXT__
        const { agents } = await ctx.rpc.call('component-highlighter:get-config')
        return agents.at(-1)
      })).toEqual({ id: 'scripted', name: 'Scripted agent' })

      const { box, message, conversation } = await askAboutButton(page)
      await expect(page.locator('#save-story-btn')).toHaveCount(0)
      await message.fill('Describe this')
      await message.press('Enter')
      await expect(conversation).toContainText('You said: Describe this')
      await expect(conversation).toContainText(/Source: .*Button\.(tsx|vue)/)

      // The agent reads this page through the dev server.
      await box.getByRole('button', { name: 'Send' }).waitFor()
      await message.fill('look at inspect_component {"name":"Button"}')
      await message.press('Enter')
      await expect(conversation.getByText(/"html": "<button/)).toBeVisible()
      await page.evaluate(() => console.error('Broken on purpose'))
      await box.getByRole('button', { name: 'Send' }).waitFor()
      await message.fill('look at get_page_errors')
      await message.press('Enter')
      await expect(conversation).toContainText('"message": "Broken on purpose"')

      await box.getByRole('button', { name: 'Send' }).waitFor()
      await message.fill('edit the button')
      await message.press('Enter')
      await expect(conversation.locator('del')).toHaveText('blue')
      await expect(conversation.locator('ins')).toHaveText('pink')
      await conversation.getByRole('button', { name: 'Allow once' }).click()
      await expect(conversation).toContainText('Edited the button.')
      await message.press('Escape')
      await expect(box).toHaveCount(0)

      // The server owns the conversation, so reloading the app keeps it.
      await page.reload()
      await openDockEntry(page, 'Agent Chats')
      const panel = page.frameLocator('devframes-dock-embedded iframe')
      await panel.getByRole('button', { name: /^Describe this/ }).first().click()
      const thread = panel.getByRole('log', { name: 'Conversation' })
      await expect(thread).toContainText('Edited the button.', { timeout: 30_000 })
      await panel.getByRole('textbox', { name: 'Message' }).fill('One more thing')
      await panel.getByRole('button', { name: 'Send' }).click()
      await expect(thread).toContainText('You said: One more thing')
      await panel.getByRole('button', { name: 'All chats' }).click()
      await panel.getByRole('button', { name: /^Describe this/ }).first().click()
      await panel.getByRole('button', { name: 'Close chat' }).click()
      await expect(thread).toHaveCount(0)
    })

    test('offers the agents chosen in Agent Settings', async ({ page }) => {
      test.setTimeout(120_000)
      await openPage(page)
      await openDockEntry(page, 'Agent Settings')
      const panel = page.frameLocator('devframes-dock-embedded iframe')
      await expect(panel.getByRole('button', { name: /^Add / }).first()).toBeVisible({ timeout: 20_000 })
      const add = panel.getByRole('button', { name: 'Add Fixture agent' })
      test.skip(!await add.isVisible(), 'A reused dev server lists the real registry.')
      await expect(panel.getByText('Download agent')).toHaveCount(0)
      await add.click()
      await expect(panel.getByRole('button', { name: 'Remove Fixture agent' })).toBeVisible()
      await panel.getByRole('checkbox', { name: 'Codex' }).uncheck()

      // Kept in this browser, and shared with the page.
      await closeDockEntry(page)
      await page.reload()
      const { box } = await askAboutButton(page)
      const names = await box.getByRole('combobox', { name: 'Agent' }).locator('option').allTextContents()
      expect(names).toEqual(['Claude', 'Gemini', 'GitHub Copilot', 'Scripted agent', 'Fixture agent'])
    })

    test('attaches screenshots without the devtools in them', async ({ playwright, baseURL }) => {
      test.setTimeout(120_000)
      const browser = await launchSharingBrowser(playwright)
      try {
        const page = await browser.newPage({ baseURL: baseURL!, viewport: { width: 1280, height: 720 } })
        await openPage(page)
        const { box, message, conversation } = await askAboutButton(page)
        await expect(box.locator('.ag-thumbnail')).toHaveCount(2, { timeout: 20_000 })
        await message.fill('Describe this')
        await message.press('Enter')
        await expect(conversation).toContainText('Saw a image/png screenshot. Saw a image/png screenshot.', { timeout: 20_000 })
        await expect(conversation).toContainText('with the selected component outlined')

        await page.evaluate(() => {
          const marker = document.createElement('div')
          marker.style.cssText = 'position: fixed; inset: 0; background: rgb(255, 0, 0); z-index: 1'
          document.body.append(marker)
        })
        // The box would cover part of the marker.
        const { x, y, width, height } = (await box.boundingBox())!
        await box.getByRole('button', { name: /^Attach a screenshot/ }).click()
        // The page comes first, then a close-up of the component.
        const thumbnail = box.locator('.ag-thumbnail').first()
        await expect(thumbnail).toBeVisible({ timeout: 20_000 })
        expect(await thumbnail.evaluate(async (image: HTMLImageElement, points) => {
          await image.decode()
          const canvas = document.createElement('canvas')
          const context = canvas.getContext('2d')!
          canvas.width = image.naturalWidth
          canvas.height = image.naturalHeight
          context.drawImage(image, 0, 0)
          const scale = image.naturalWidth / innerWidth
          return points.map(([x, y]) => {
            const [red, green, blue] = context.getImageData(x * scale, y * scale, 1, 1).data
            return red! > 200 && green! < 60 && blue! < 60 ? 'app' : `rgb(${red} ${green} ${blue})`
          })
          // The box's place, and the corner the capture marks while it waits.
        }, [[x + width / 2, y + height - 20], [4, 4]] as [number, number][])).toEqual(['app', 'app'])
        await expect(box).toBeVisible()

        await box.getByRole('button', { name: 'Open full chat' }).click()
        await expect(box).toHaveCount(0)
        const panel = page.frameLocator('devframes-dock-embedded iframe')
        await expect(panel.getByRole('log', { name: 'Conversation' })).toContainText('Describe this', { timeout: 30_000 })
        await panel.getByRole('button', { name: 'Close chat' }).click()
      } finally {
        await browser.close()
      }
    })
  })
}

/** Accepts the share prompt, which only the full browser shows. */
function launchSharingBrowser(playwright: PlaywrightWorkerArgs['playwright']): Promise<Browser> {
  return playwright.chromium.launch({
    channel: 'chromium',
    args: [
      '--auto-accept-this-tab-capture',
      '--auto-select-tab-capture-source-by-title=TaskFlow',
      '--use-fake-ui-for-media-stream',
    ],
  })
}

async function openPage(page: Page): Promise<void> {
  await page.goto('/')
  await page.request.get('/__devframes/__connection.json').catch(() => {})
  await storybookDock(page).waitFor({ state: 'attached', timeout: 90_000 })
  await waitForReceiver(page, 'component-highlighter:do-open-panel-tab')
}

/** Opens the chat box from the inspector, on a new chat with the scripted agent. */
async function askAboutButton(page: Page): Promise<Record<'box' | 'message' | 'conversation', Locator>> {
  await openDockEntry(page, 'Component Inspector')
  await clickInApp(page)
  await page.getByRole('button', { name: 'Ask an agent' }).click()
  const box = page.getByRole('dialog', { name: 'Ask an agent' })
  await box.getByRole('button', { name: 'Detach Button' }).waitFor({ timeout: 20_000 })
  // The server may still hold a chat from an earlier test.
  const newChat = box.getByRole('button', { name: 'New chat' })
  if (await newChat.isVisible()) await newChat.click()
  await box.getByRole('combobox', { name: 'Agent' }).selectOption('scripted')
  return {
    box,
    message: box.getByRole('textbox', { name: 'Message' }),
    conversation: box.getByRole('log', { name: 'Conversation' }),
  }
}

/** Waits until the page can receive a broadcast, which it misses before. */
async function waitForReceiver(page: Page, name: string): Promise<void> {
  await page.waitForFunction(name => {
    const w = window as any
    const ctx = w.__VITE_DEVTOOLS_CLIENT_CONTEXT__ || w.__DEVFRAME_HUB_CLIENT_CONTEXT__
    return w.__componentHighlighterEnable && ctx?.rpc.client.definitions.has(name)
  }, name)
}

/** Clicks the first Button's highlight with a real mouse, as a user would. */
async function clickInApp(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as any).__componentHighlighterIsActive?.())
  // Async pages register their components after the overlay starts.
  const button = await page.waitForFunction(() =>
    [...(window as any).__componentHighlighterRegistry.values()]
      .find((instance: any) => instance.meta.componentName === 'Button')?.element as HTMLElement)
  const box = (await button.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.waitForFunction(([x, y]) =>
    (document.elementFromPoint(x, y) as HTMLElement | null)?.dataset['highlightId'], [x, y] as const, { timeout: 5_000 })
  await page.mouse.click(x, y)
}
