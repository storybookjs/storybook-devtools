import { pathToFileURL } from 'node:url'
import type { ContentBlock } from '@agentclientprotocol/sdk'
import type { Screenshot } from './types'

const MAX_PROPS_LENGTH = 4_000

/** The component a message is about. */
export interface PromptComponent {
  /** Live instance, for agents that can query the page. */
  id?: string
  name: string
  filePath: string
  storyPath: string | null
  props: Record<string, unknown> | undefined
}

/**
 * Builds the prompt, with the component's source, stories and live props, and
 * the project workflow when a chat starts.
 */
export function buildPrompt(
  text: string,
  component: PromptComponent | null,
  workflow: string | null = null,
): ContentBlock[] {
  const blocks: ContentBlock[] = [{ type: 'text', text }]
  if (workflow) blocks.push({ type: 'text', text: workflow })
  if (!component) return blocks

  const props = component.props && JSON.stringify(component.props)
  blocks.push({
    type: 'text',
    text: [
      'Context: the component selected in the running app.',
      `- Name: ${component.name}`,
      ...(component.id ? [`- Instance ID: ${component.id}`] : []),
      `- Source: ${component.filePath}`,
      `- Stories: ${component.storyPath ?? 'none yet'}`,
      ...(props
        ? [`- Current props: ${props.length > MAX_PROPS_LENGTH ? `${props.slice(0, MAX_PROPS_LENGTH)}… (truncated)` : props}`]
        : []),
    ].join('\n'),
  })
  for (const file of [component.filePath, component.storyPath]) {
    if (!file) continue
    blocks.push({
      type: 'resource_link',
      uri: pathToFileURL(file).href,
      name: file.split('/').at(-1) ?? file,
    })
  }
  return blocks
}

/** Captions each screenshot, for agents that can see them. */
export function buildImages(screenshots: readonly Screenshot[], hasComponent: boolean): ContentBlock[] {
  return screenshots.flatMap(({ view, mimeType, data }): ContentBlock[] => [
    {
      type: 'text',
      text: view === 'component'
        ? 'Screenshot: close-up of the selected component.'
        : `Screenshot: the visible page${hasComponent ? ', with the selected component outlined' : ''}.`,
    },
    { type: 'image', mimeType, data },
  ])
}
