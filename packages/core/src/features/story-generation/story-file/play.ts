import type { SerializedProps } from '../../../kernel/framework'

import { hasAnyFunctionProps } from './serialized-values'

/**
 * The `storybook/test` bindings a story needs: `fn` for mocked function
 * props, plus every name the recorded play function imports (the client only
 * ever generates `storybook/test` imports — see `src/codegen/`).
 */
export function collectStorybookTestNames(
  props: SerializedProps,
  playImports?: string[],
): string[] {
  const names = new Set<string>()
  if (hasAnyFunctionProps(props)) names.add('fn')
  for (const playImport of playImports ?? []) {
    for (const name of extractStorybookTestImports(playImport)) {
      names.add(name)
    }
  }
  return [...names]
}


export function extractStorybookTestImports(importStatement: string): string[] {
  const match = importStatement.match(/import\s*\{([^}]+)\}/)
  if (!match || !match[1]) return []
  return match[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

/** Escape special regex characters */
export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Format play function for story */
export function formatPlayFunctionForStory(playLines: string[]): string {
  return playLines
    .map((line, i) => {
      const indented = `  ${line}`
      if (i === playLines.length - 1 && line === '}') {
        return `${indented},`
      }
      return indented
    })
    .join('\n')
}
