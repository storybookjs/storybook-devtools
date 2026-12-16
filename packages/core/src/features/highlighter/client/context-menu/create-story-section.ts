import { isCurrentlyRecording } from '../../../story-generation/client/interaction-recorder'
import { type ContextMenuCallbacks } from './index'

/** Renders the story name input and save buttons; returns the save button. */
export function buildCreateStorySection(
  body: HTMLElement,
  recording: boolean,
  suggestedName: string,
  callbacks: ContextMenuCallbacks,
): HTMLButtonElement {
  const storyTitle = document.createElement('div')
  storyTitle.className = 'create-story-title'
  storyTitle.textContent = 'Create New Story'
  body.appendChild(storyTitle)

  const inputWrap = document.createElement('div')
  inputWrap.className = 'story-input-wrapper'

  const storyInput = document.createElement('input')
  storyInput.className = 'story-input'
  storyInput.id = 'story-name-input'
  storyInput.type = 'text'
  storyInput.value = suggestedName
  storyInput.placeholder = 'Enter story name…'
  storyInput.addEventListener('focus', () => storyInput.select())
  inputWrap.appendChild(storyInput)

  body.appendChild(inputWrap)

  // Buttons
  const btnRow = document.createElement('div')
  btnRow.className = 'btn-row'

  const saveBtn = document.createElement('button')
  saveBtn.className = 'btn btn-save'
  saveBtn.id = 'save-story-btn'
  saveBtn.textContent = 'Create'
  saveBtn.title = 'Save a story with the current props'

  const interactionsBtn = document.createElement('button')
  interactionsBtn.className = 'btn btn-interactions'
  interactionsBtn.id = 'save-story-with-interactions-btn'
  interactionsBtn.textContent = 'Create with Interactions'
  interactionsBtn.title =
    'Record interactions then save as a story with a play function'
  if (recording) {
    interactionsBtn.disabled = true
  }

  saveBtn.addEventListener('click', () => {
    const name = storyInput.value.trim() || suggestedName
    saveBtn.textContent = 'Creating…'
    saveBtn.disabled = true
    callbacks.onSaveStory(name)
  })

  interactionsBtn.addEventListener('click', () => {
    if (isCurrentlyRecording()) return
    const name = storyInput.value.trim() || suggestedName
    callbacks.onSaveStoryWithInteractions(name)
  })

  storyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      saveBtn.click()
    }
  })

  btnRow.appendChild(saveBtn)
  btnRow.appendChild(interactionsBtn)
  body.appendChild(btnRow)
  return saveBtn
}
