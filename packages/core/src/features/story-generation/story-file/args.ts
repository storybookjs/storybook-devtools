import type { SerializedProps } from '../../../kernel/framework'

import { isUnserializableObjectValue, isDateSerializedValue, isFunctionSerializedValue, isJSXSerializedValue } from './serialized-values'
import { replaceStyledComponentsInJSX, replaceFunctionHandlersInJSX, normalizeNonIdentifierJsxTags } from './jsx'

export function formatPropKey(key: string): string {
  if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key)) {
    return key
  }
  return JSON.stringify(key)
}

/** Generate args object content with proper formatting */
export function generateArgsContent(
  props: SerializedProps,
  indentLevel: number,
  componentRegistry?: Map<string, string>,
): string {
  const indent = '  '.repeat(indentLevel)
  const innerIndent = '  '.repeat(indentLevel + 1)
  const entries = Object.entries(props)

  if (entries.length === 0) {
    return '{}'
  }

  const propsContent = entries
    .map(([key, value]) => {
      const formattedValue = formatPropValue(
        value,
        indentLevel + 1,
        componentRegistry,
      )
      return `${innerIndent}${formatPropKey(key)}: ${formattedValue},`
    })
    .join('\n')

  return `{\n${propsContent}\n${indent}}`
}

/** Replace function handlers in JSX with fn() */

export function formatPropValue(
  value: unknown,
  indentLevel: number,
  componentRegistry?: Map<string, string>,
): string {
  if (isJSXSerializedValue(value)) {
    let jsxSource = normalizeNonIdentifierJsxTags(value.source)
    jsxSource = replaceFunctionHandlersInJSX(jsxSource)
    jsxSource = replaceStyledComponentsInJSX(jsxSource, componentRegistry)

    if (jsxSource.includes('\n')) {
      const indent = '  '.repeat(indentLevel)
      const lines = jsxSource.split('\n')
      const indentedJsx = lines
        .map((line, i) => (i === 0 ? line : indent + line))
        .join('\n')
      return `(\n${indent}${indentedJsx}\n${'  '.repeat(indentLevel - 1)})`
    }
    return jsxSource
  }

  if (isFunctionSerializedValue(value)) {
    return 'fn()'
  }

  if (isDateSerializedValue(value)) {
    return `new Date(${JSON.stringify(value.iso)})`
  }

  if (isUnserializableObjectValue(value)) {
    // Map/Set/class instances can't be reconstructed as a literal — emit a
    // placeholder the author can fill in rather than a bogus object.
    return `undefined /* ${value.name || 'Object'}: non-serializable value, provide one */`
  }

  if (value === null) return 'null'
  if (value === undefined) return 'undefined'

  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }

  if (typeof value === 'function') {
    return 'fn()'
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return '[]'

    const indent = '  '.repeat(indentLevel)
    const innerIndent = '  '.repeat(indentLevel + 1)
    const items = value
      .map(
        (item) =>
          `${innerIndent}${formatPropValue(item, indentLevel + 1, componentRegistry)},`,
      )
      .join('\n')
    return `[\n${items}\n${indent}]`
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value)
    if (entries.length === 0) return '{}'

    const indent = '  '.repeat(indentLevel)
    const innerIndent = '  '.repeat(indentLevel + 1)
    const props = entries
      .map(([k, v]) => {
        const formattedKey = formatPropKey(k)
        const formattedValue = formatPropValue(
          v,
          indentLevel + 1,
          componentRegistry,
        )
        return `${innerIndent}${formattedKey}: ${formattedValue},`
      })
      .join('\n')
    return `{\n${props}\n${indent}}`
  }

  return String(value)
}

/** Extract storybook/test imports from import statement */
