import type { SerializedProps } from '../../../kernel/framework'
import * as path from 'pathe'


/**
 * Shared utilities for story generation
 */

/** Convert a string to a valid JavaScript identifier in PascalCase */
export function toValidStoryName(name: string): string {
  let validName = name
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join('')

  if (!validName || /^\d/.test(validName)) {
    return 'Default'
  }

  return validName
}

/** Generate a story name from component props */
export function generateStoryName(props: SerializedProps): string {
  const meaningfulProps = ['variant', 'type', 'size', 'mode', 'status', 'kind']

  for (const propName of meaningfulProps) {
    if (propName in props && typeof props[propName] === 'string') {
      const value = props[propName] as string
      return capitalizeFirst(value)
    }
  }

  return 'Default'
}

function capitalizeFirst(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

/** Get relative import path between two directories */
export function getRelativeImportPath(
  fromDir: string,
  toFilePath: string,
): string {
  const relativePath = path
    .relative(fromDir, toFilePath)
    .replace(/\.(tsx?|jsx?)$/i, '')
  if (!relativePath.startsWith('.')) {
    return `./${relativePath}`
  }
  return relativePath
}

/** Type guard for JSX serialized values */
