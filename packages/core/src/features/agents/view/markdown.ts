import { el } from './dom'

const INLINE = /`([^`\n]+)`|\*\*([^*\n]+)\*\*/g

/**
 * Renders the Markdown agents commonly reply with: fenced code, headings,
 * inline code and bold. Builds DOM nodes, so agent text is never HTML.
 */
export function renderMarkdown(source: string): DocumentFragment {
  const fragment = document.createDocumentFragment()
  let text: string[] = []
  let code: string[] | null = null

  const flushText = (): void => {
    const paragraph = text.join('\n').trim()
    text = []
    if (paragraph) fragment.append(renderInline('p', paragraph))
  }
  const flushCode = (): void => {
    if (code) {
      const pre = el('pre', 'ag-code')
      pre.append(el('code', '', code.join('\n')))
      fragment.append(pre)
    }
    code = null
  }

  for (const line of source.split('\n')) {
    if (/^\s*```/.test(line)) {
      if (code) flushCode()
      else {
        flushText()
        code = []
      }
    } else if (code) {
      code.push(line)
    } else if (/^#{1,6}\s/.test(line)) {
      flushText()
      fragment.append(renderInline('h4', line.replace(/^#+\s+/, '')))
    } else if (!line.trim()) {
      flushText()
    } else {
      text.push(line)
    }
  }
  // A reply still streaming can end inside a fence.
  flushCode()
  flushText()
  return fragment
}

function renderInline(tag: 'p' | 'h4', text: string): HTMLElement {
  const node = el(tag)
  let end = 0
  for (const match of text.matchAll(INLINE)) {
    node.append(text.slice(end, match.index))
    node.append(match[1] !== undefined ? el('code', '', match[1]) : el('strong', '', match[2]))
    end = match.index + match[0].length
  }
  node.append(text.slice(end))
  return node
}
