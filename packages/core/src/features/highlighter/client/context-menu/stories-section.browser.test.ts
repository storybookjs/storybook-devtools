import { afterEach, expect, it, vi } from 'vitest'
import { buildStoriesSection, type StoryPreviews } from './stories-section'

const RUNNING: StoryPreviews = {
  status: 'running',
  stories: [{ name: 'Primary', url: 'about:blank#primary' }, { name: 'Disabled', url: 'about:blank#disabled' }],
}

afterEach(() => document.body.replaceChildren())

function setup(...results: StoryPreviews[]) {
  const callbacks = {
    loadStories: vi.fn(async () => results.length > 1 ? results.shift()! : results[0]!),
    startStorybook: vi.fn(async () => {}),
    openStory: vi.fn(),
  }
  const body = document.createElement('div')
  document.body.append(body)
  buildStoriesSection(body, callbacks)
  return {
    callbacks,
    button: (name: string) => Array.from(document.querySelectorAll('button')).find(({ textContent }) => textContent === name)!,
  }
}

it.each<{ name: string; result: StoryPreviews; expected: string }>([
  { name: 'stopped', result: { status: 'stopped' }, expected: 'Start Storybook to preview storiesStart Storybook' },
  { name: 'failed', result: { status: 'failed' }, expected: 'Storybook failed to startTry again' },
  { name: 'running without stories', result: { status: 'running', stories: [] }, expected: 'No stories in Storybook yet' },
  { name: 'running', result: RUNNING, expected: 'PrimaryDisabled' },
])('shows the state of Storybook: $name', async ({ result, expected }) => {
  setup(result)
  await expect.poll(() => document.querySelector('.stories')?.textContent).toBe(expected)
})

it('previews the chosen story and opens it in Storybook', async () => {
  const { button, callbacks } = setup(RUNNING)
  await expect.poll(() => document.querySelector('iframe')?.title).toBe('Primary')
  button('Disabled').click()
  expect(document.querySelector('iframe')!.src).toBe('about:blank#disabled')
  document.querySelector<HTMLButtonElement>('.story-preview')!.click()
  expect(callbacks.openStory).toHaveBeenCalledExactlyOnceWith('Disabled')
})

it('shows the stories once Storybook has started', async () => {
  const { button, callbacks } = setup({ status: 'stopped' }, { status: 'stopped' }, RUNNING)
  await expect.poll(() => button('Start Storybook')).toBeTruthy()
  button('Start Storybook').click()
  await expect.poll(() => document.querySelector('iframe')?.title, { timeout: 5000 }).toBe('Primary')
  expect(callbacks.startStorybook).toHaveBeenCalledOnce()
})
