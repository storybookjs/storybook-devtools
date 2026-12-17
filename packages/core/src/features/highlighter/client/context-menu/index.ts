/**
 * Context menu (tooltip) for the component highlighter overlay.
 *
 * Rendered inside a Shadow DOM so the host app's styles can never leak in
 * and our styles can never leak out.
 */
import type { ComponentInstance } from '../../../../kernel/framework'
import { UI_MARKER, isCurrentlyRecording } from '../../../story-generation/client/interaction-recorder'
import { buildLLMPrompt } from '../html-preview'
import { toBreadcrumbs, suggestStoryName } from '../format-utils'
import { MENU_EYE_ICON as EYE_ICON, MENU_CODE_ICON as CODE_ICON, COPY_PROMPT_ICON, CLOSE_ICON, MENU_AGENT_ICON } from '@storybook/experimental-devtools-ui'
import { buildCreateStorySection } from './create-story-section'
import { buildPropertiesSection } from './properties-section'
import { buildStoriesSection, type StoriesSectionCallbacks } from './stories-section'
import { STYLES } from './styles'

// ─── Helpers ────────────────────────────────────────────────────────────────

// Re-exported so imports of suggestStoryName from the context menu keep working
export { suggestStoryName } from '../format-utils'

// ─── Public interface ───────────────────────────────────────────────────────

export interface ContextMenuCallbacks {
  openInEditor: (filePath: string) => void
  isOpenInEditorAvailable: () => Promise<boolean>
  onSaveStory: (storyName: string) => void
  onSaveStoryWithInteractions: (storyName: string) => void
  onClose: () => void
  visitStory?: (relativeFilePath: string, storyName?: string) => void | Promise<void>
  /** Enables story previews. */
  previews?: Pick<StoriesSectionCallbacks, 'loadStories' | 'startStorybook'>
  /** Present only when the host offers agents. */
  askAgent?: () => void
}

export interface ContextMenuHandle {
  host: HTMLDivElement
  showSaveFeedback: (status: 'success' | 'error') => void
  enableGoToStory: (storyPath: string) => void
  enableViewStory: () => void
  destroy: () => void
}

/**
 * Create and show a context menu anchored at (x, y).
 * Rendering is fully encapsulated in a Shadow DOM.
 */
export function createContextMenu(
  instance: ComponentInstance,
  x: number,
  y: number,
  storyInfo: { hasStory: boolean; storyPath: string | null },
  callbacks: ContextMenuCallbacks,
): ContextMenuHandle {
  const meta = instance.meta
  const props = instance.props
  const serializedProps = instance.serializedProps
  const displayProps = serializedProps || props
  const propEntries = Object.entries(displayProps)
  const suggestedName = suggestStoryName(props)
  const relativePath = meta.relativeFilePath || meta.filePath
  const recording = isCurrentlyRecording()

  // ── Host element ──────────────────────────────────────────────────────
  const host = document.createElement('div')
  host.setAttribute(UI_MARKER, 'true')
  host.style.cssText = `
    position: fixed;
    left: 0;
    top: 0;
    z-index: 2147483647;
    pointer-events: none;
    width: 0;
    height: 0;
    overflow: visible;
  `

  const shadow = host.attachShadow({ mode: 'open' })

  const styleEl = document.createElement('style')
  styleEl.textContent = STYLES
  shadow.appendChild(styleEl)

  // ── Build DOM ─────────────────────────────────────────────────────────
  const panel = document.createElement('div')
  panel.className = 'panel'

  const body = document.createElement('div')
  body.className = 'panel-body'

  // Breadcrumb row: path on the left, close (×) button on the right
  const breadcrumbRow = document.createElement('div')
  breadcrumbRow.className = 'breadcrumb-row'

  const breadcrumb = document.createElement('div')
  breadcrumb.className = 'breadcrumb'
  breadcrumb.innerHTML = toBreadcrumbs(relativePath)

  const breadcrumbCopyBtn = document.createElement('button')
  breadcrumbCopyBtn.className = 'breadcrumb-copy'
  breadcrumbCopyBtn.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>`
  breadcrumbCopyBtn.title = 'Copy component path'
  breadcrumbCopyBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    navigator.clipboard.writeText(meta.filePath).then(() => {
      breadcrumbCopyBtn.classList.add('copied')
      breadcrumbCopyBtn.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`
      setTimeout(() => {
        if (breadcrumbCopyBtn.isConnected) {
          breadcrumbCopyBtn.classList.remove('copied')
          breadcrumbCopyBtn.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>`
        }
      }, 1500)
    })
  })
  breadcrumb.appendChild(breadcrumbCopyBtn)

  // Close (×) button — top-right, same row as the breadcrumb
  const closeBtn = document.createElement('button')
  closeBtn.className = 'icon-btn'
  closeBtn.innerHTML = CLOSE_ICON
  closeBtn.title = 'Close'
  closeBtn.addEventListener('click', () => callbacks.onClose())

  breadcrumbRow.appendChild(breadcrumb)
  breadcrumbRow.appendChild(closeBtn)
  body.appendChild(breadcrumbRow)

  // Header row: component name + action buttons
  const header = document.createElement('div')
  header.className = 'header'

  const nameSpan = document.createElement('span')
  nameSpan.className = 'component-name'
  nameSpan.textContent = meta.componentName
  header.appendChild(nameSpan)

  const actions = document.createElement('div')
  actions.className = 'header-actions'

  // 1. Open Code button
  const openCodeBtn = document.createElement('button')
  openCodeBtn.className = 'icon-btn'
  openCodeBtn.id = 'open-component-btn'
  openCodeBtn.innerHTML = CODE_ICON
  openCodeBtn.title = 'Open component in editor'
  openCodeBtn.addEventListener('click', () =>
    callbacks.openInEditor(meta.filePath),
  )
  callbacks.isOpenInEditorAvailable().then((avail) => {
    if (!avail) openCodeBtn.style.display = 'none'
  })
  actions.appendChild(openCodeBtn)

  // 2. Copy Prompt button — copies LLM-friendly context about this component
  const copyPromptBtn = document.createElement('button')
  copyPromptBtn.className = 'icon-btn copy-prompt-btn'
  copyPromptBtn.innerHTML = COPY_PROMPT_ICON
  copyPromptBtn.title = 'Copy component context as a prompt for an LLM'
  copyPromptBtn.addEventListener('click', () => {
    const prompt = buildLLMPrompt(
      instance,
      storyInfo.hasStory,
      storyInfo.storyPath,
    )
    navigator.clipboard.writeText(prompt).then(() => {
      copyPromptBtn.classList.add('copied')
      copyPromptBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
      setTimeout(() => {
        if (copyPromptBtn.isConnected) {
          copyPromptBtn.classList.remove('copied')
          copyPromptBtn.innerHTML = COPY_PROMPT_ICON
        }
      }, 1500)
    })
  })
  actions.appendChild(copyPromptBtn)

  // 3. Open Story button (pink Storybook icon) — only when story exists
  let goToStoryBtn: HTMLButtonElement | undefined
  if (storyInfo.hasStory) {
    goToStoryBtn = document.createElement('button')
    goToStoryBtn.className = 'icon-btn'
    goToStoryBtn.innerHTML = CODE_ICON
    goToStoryBtn.title = 'Open story in editor'
    goToStoryBtn.addEventListener('click', () =>
      callbacks.openInEditor(storyInfo.storyPath!),
    )
    actions.appendChild(goToStoryBtn)
  }

  // 4. View Story in Storybook panel button — only when story exists
  let viewStoryBtn: HTMLButtonElement | undefined
  if (callbacks.visitStory && storyInfo.hasStory) {
    viewStoryBtn = document.createElement('button')
    viewStoryBtn.className = 'icon-btn'
    viewStoryBtn.innerHTML = EYE_ICON
    viewStoryBtn.title = 'View story in Storybook'
    const relPath = meta.relativeFilePath || meta.filePath
    const visitCb = callbacks.visitStory
    viewStoryBtn.addEventListener('click', () => {
      visitCb(relPath)
      callbacks.onClose()
    })
    actions.appendChild(viewStoryBtn)
  }

  header.appendChild(actions)
  body.appendChild(header)

  if (callbacks.askAgent) {
    const { askAgent } = callbacks
    const askAgentBtn = document.createElement('button')
    askAgentBtn.className = 'ask-agent'
    askAgentBtn.id = 'ask-agent-btn'
    askAgentBtn.innerHTML = MENU_AGENT_ICON
    askAgentBtn.append('Ask an agent')
    askAgentBtn.addEventListener('click', () => {
      askAgent()
      callbacks.onClose()
    })
    body.appendChild(askAgentBtn)
  }

  const { previews } = callbacks
  if (previews && storyInfo.hasStory) {
    buildStoriesSection(body, {
      ...previews,
      openStory: storyName => {
        void callbacks.visitStory?.(relativePath, storyName)
        callbacks.onClose()
      },
    })
  }

  const dismissPopover = buildPropertiesSection(body, shadow, instance, propEntries, recording)
  const saveBtn = buildCreateStorySection(body, recording, suggestedName, callbacks)

  panel.appendChild(body)
  shadow.appendChild(panel)

  // ── Append to document & position ─────────────────────────────────────
  // Place the panel at the click point initially, then adjust in the next frame
  panel.style.left = `${x}px`
  panel.style.top = `${y}px`

  document.body.appendChild(host)

  // Story previews load later and can push the panel past the viewport.
  const resizeObserver = new ResizeObserver(() => {
    const rect = panel.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    let left = x
    let top = y

    // If overflows right, shift left
    if (left + rect.width > vw - 10) left = Math.max(10, x - rect.width - 10)
    // If overflows bottom, shift up
    if (top + rect.height > vh - 10) top = Math.max(10, vh - rect.height - 10)
    // Final bounds
    if (left < 10) left = 10
    if (top < 10) top = 10

    panel.style.left = `${left}px`
    panel.style.top = `${top}px`
  })
  resizeObserver.observe(panel)

  // ── External event handlers ───────────────────────────────────────────
  const onClickOutside = (e: MouseEvent) => {
    // Check if click is inside the panel (composedPath crosses shadow boundary)
    const path = e.composedPath()
    if (!path.includes(panel) && !path.includes(host)) {
      dismissPopover()
      handle.destroy()
      callbacks.onClose()
    }
  }
  const onEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      dismissPopover()
      handle.destroy()
      callbacks.onClose()
    }
  }
  setTimeout(() => document.addEventListener('click', onClickOutside), 10)
  document.addEventListener('keydown', onEscape)

  // ── Handle ────────────────────────────────────────────────────────────
  const handle: ContextMenuHandle = {
    host,
    showSaveFeedback(status) {
      if (status === 'success') {
        saveBtn.textContent = '✓ Saved!'
        saveBtn.classList.add('success')
      } else {
        saveBtn.textContent = '✗ Failed'
        saveBtn.classList.add('error')
      }
      setTimeout(() => {
        if (host.isConnected) {
          saveBtn.textContent = 'Create'
          saveBtn.classList.remove('success', 'error')
          saveBtn.disabled = false
        }
      }, 2000)
    },
    enableGoToStory(storyPath) {
      if (goToStoryBtn) {
        goToStoryBtn.onclick = () => callbacks.openInEditor(storyPath)
        return
      }
      goToStoryBtn = document.createElement('button')
      goToStoryBtn.className = 'icon-btn'
      goToStoryBtn.innerHTML = CODE_ICON
      goToStoryBtn.title = 'Open story in editor'
      goToStoryBtn.addEventListener('click', () => callbacks.openInEditor(storyPath))
      actions.appendChild(goToStoryBtn)
    },
    enableViewStory() {
      if (viewStoryBtn || !callbacks.visitStory) return
      viewStoryBtn = document.createElement('button')
      viewStoryBtn.className = 'icon-btn'
      viewStoryBtn.innerHTML = EYE_ICON
      viewStoryBtn.title = 'View story in Storybook'
      const relPath = meta.relativeFilePath || meta.filePath
      const visitCb = callbacks.visitStory
      viewStoryBtn.addEventListener('click', () => {
        visitCb(relPath)
        callbacks.onClose()
      })
      actions.appendChild(viewStoryBtn)
    },
    destroy() {
      dismissPopover()
      resizeObserver.disconnect()
      document.removeEventListener('click', onClickOutside)
      document.removeEventListener('keydown', onEscape)
      host.remove()
    },
  }

  return handle
}
