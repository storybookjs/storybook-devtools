/** A story that Storybook can render on its own. */
export interface StoryPreview {
  name: string
  url: string
}

export type StoryPreviews =
  | { status: 'running'; stories: StoryPreview[] }
  | { status: 'stopped' | 'failed' }

export interface StoriesSectionCallbacks {
  loadStories: () => Promise<StoryPreviews>
  startStorybook: () => Promise<void>
  openStory: (storyName: string) => void
}

const POLL_INTERVAL = 1000
const MAX_POLLS = 120

/** Previews one story at a time; the others are a click away. */
export function buildStoriesSection(body: HTMLElement, callbacks: StoriesSectionCallbacks): void {
  const section = document.createElement('div')
  section.className = 'stories'
  body.appendChild(section)

  showMessage('Loading stories…')
  void refresh()

  async function refresh(): Promise<StoryPreviews['status']> {
    const previews = await callbacks.loadStories().catch((): StoryPreviews => ({ status: 'stopped' }))
    if (previews.status !== 'running') showStart(previews.status)
    else if (previews.stories.length) showStories(previews.stories)
    else showMessage('No stories in Storybook yet')
    return previews.status
  }

  function showMessage(text: string): HTMLElement {
    const message = document.createElement('div')
    message.className = 'stories-message'
    message.textContent = text
    section.replaceChildren(message)
    return message
  }

  function showStart(status: 'stopped' | 'failed'): void {
    const message = showMessage(status === 'failed' ? 'Storybook failed to start' : 'Start Storybook to preview stories')
    const button = document.createElement('button')
    button.className = 'stories-start'
    button.textContent = status === 'failed' ? 'Try again' : 'Start Storybook'
    button.addEventListener('click', event => {
      // The button is gone by the time the click reaches the click-outside listener.
      event.stopPropagation()
      void start()
    })
    message.appendChild(button)
  }

  async function start(): Promise<void> {
    showMessage('Starting Storybook…')
    await callbacks.startStorybook().catch(() => {})
    for (let poll = 0; poll < MAX_POLLS && section.isConnected; poll++) {
      const previews = await callbacks.loadStories().catch((): StoryPreviews => ({ status: 'stopped' }))
      if (previews.status === 'failed') return showStart('failed')
      if (previews.status === 'running' && previews.stories.length) return showStories(previews.stories)
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL))
    }
    if (section.isConnected) await refresh()
  }

  function showStories(stories: StoryPreview[]): void {
    const preview = document.createElement('button')
    preview.className = 'story-preview'
    const frame = document.createElement('iframe')
    frame.tabIndex = -1
    preview.appendChild(frame)

    const names = document.createElement('div')
    names.className = 'story-names'
    const buttons = stories.map(story => {
      const button = document.createElement('button')
      button.className = 'story-name'
      button.textContent = story.name
      button.addEventListener('click', () => select(story))
      return button
    })
    names.append(...buttons)

    let selected = stories[0]!
    preview.addEventListener('click', () => callbacks.openStory(selected.name))
    select(selected)
    section.replaceChildren(preview, names)

    function select(story: StoryPreview): void {
      selected = story
      frame.src = story.url
      frame.title = story.name
      preview.title = `Open ${story.name} in Storybook`
      buttons.forEach((button, index) =>
        button.setAttribute('aria-pressed', String(stories[index] === story)))
    }
  }
}
