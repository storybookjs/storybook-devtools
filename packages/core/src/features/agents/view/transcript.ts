import type { AgentChat, ChatEntry, PermissionPrompt, ToolDiff, ToolEntry } from '../types'
import { button, el } from './dom'
import { renderMarkdown } from './markdown'

const STATUS_LABELS: Record<ToolEntry['status'], string> = {
  pending: 'Waiting',
  in_progress: 'Running',
  completed: 'Done',
  failed: 'Failed',
  cancelled: 'Stopped',
}

/** Renders a chat's entries, replacing only the ones that changed. */
export function createTranscript(
  openFile: (path: string) => void,
  respond: (permissionId: string, optionId: string) => void,
): { element: HTMLElement; update(chat: AgentChat): void } {
  const element = el('div', 'ag-transcript')
  element.setAttribute('role', 'log')
  element.setAttribute('aria-label', 'Conversation')
  let rendered: { key: string; node: HTMLElement }[] = []
  let chatId: string | undefined

  return {
    element,
    update(chat) {
      if (chat.id !== chatId) {
        chatId = chat.id
        rendered = []
        element.replaceChildren()
      }
      const pinned = element.scrollHeight - element.scrollTop - element.clientHeight < 40
      chat.entries.forEach((entry, index) => {
        const permission = entry.type === 'tool'
          ? chat.permissions.find(({ toolId }) => toolId === entry.id)
          : undefined
        const key = JSON.stringify([entry, permission])
        const previous = rendered[index]
        if (previous?.key === key) return
        const node = renderEntry(openFile, entry, permission, respond)
        if (previous) {
          const wasOpen = previous.node.querySelector('details')?.open
          const details = node.querySelector('details')
          if (details && wasOpen !== undefined) details.open = wasOpen
          previous.node.replaceWith(node)
        } else {
          element.append(node)
        }
        rendered[index] = { key, node }
      })
      for (const { node } of rendered.splice(chat.entries.length)) node.remove()
      if (pinned) element.scrollTop = element.scrollHeight
    },
  }
}

function renderEntry(
  openFile: (path: string) => void,
  entry: ChatEntry,
  permission: PermissionPrompt | undefined,
  respond: (permissionId: string, optionId: string) => void,
): HTMLElement {
  switch (entry.type) {
    case 'user': {
      const node = el('div', 'ag-user')
      if (entry.component) node.append(el('div', 'ag-user-context', entry.component))
      node.append(el('div', '', entry.text))
      if (entry.screenshots) {
        node.append(el('div', 'ag-hint', entry.screenshots > 1 ? `${entry.screenshots} screenshots` : '1 screenshot'))
      }
      return node
    }
    case 'agent': {
      const node = el('div', 'ag-agent')
      node.append(renderMarkdown(entry.text))
      return node
    }
    case 'thought': {
      const node = el('div', 'ag-thought')
      const details = el('details')
      details.append(el('summary', '', 'Thinking'), el('div', '', entry.text))
      node.append(details)
      return node
    }
    case 'plan': {
      const node = el('ul', 'ag-plan')
      for (const { text, status } of entry.steps) {
        const step = el('li', '', text)
        step.dataset['status'] = status
        node.append(step)
      }
      return node
    }
    case 'notice':
      return el('div', 'ag-notice', entry.text)
    case 'tool':
      return renderTool(openFile, entry, permission, respond)
  }
}

function renderTool(
  openFile: (path: string) => void,
  tool: ToolEntry,
  permission: PermissionPrompt | undefined,
  respond: (permissionId: string, optionId: string) => void,
): HTMLElement {
  const node = el('div', 'ag-tool')
  node.dataset['status'] = tool.status
  const details = el('details')
  // An approval must show what it approves.
  details.open = !!permission
  const summary = el('summary')
  summary.append(
    el('span', 'ag-tool-title', tool.title),
    el('span', 'ag-tool-status', permission ? 'Needs approval' : STATUS_LABELS[tool.status]),
  )
  details.append(summary)

  if (tool.command) details.append(el('pre', 'ag-code', tool.command))
  const files = [...new Set([...tool.locations, ...tool.diffs].map(({ path }) => path))]
  for (const file of files) {
    const link = button('ag-file', file, () => openFile(file))
    link.title = 'Open in editor'
    details.append(link)
    for (const diff of tool.diffs) if (diff.path === file) details.append(renderDiff(diff))
  }
  if (tool.output) details.append(el('pre', 'ag-code', tool.output))
  node.append(details)

  if (permission) {
    const actions = el('div', 'ag-actions')
    for (const option of permission.options) {
      actions.append(button(
        option.kind.startsWith('allow') ? 'ag-btn ag-btn-primary' : 'ag-btn',
        option.name,
        () => respond(permission.id, option.id),
      ))
    }
    node.append(actions)
  }
  return node
}

function renderDiff({ oldText, newText }: ToolDiff): HTMLElement {
  const node = el('pre', 'ag-code ag-diff')
  if (oldText) node.append(el('del', '', oldText))
  if (newText) node.append(el('ins', '', newText))
  return node
}
