

function normalizeJsxIdentifierToken(raw: string): string {
  const parts = raw.match(/[A-Za-z0-9_$]+/g)
  if (!parts || parts.length === 0) return ''

  return parts
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')
}

/** Normalize non-identifier JSX tags, e.g. <Styled(Link)> -> <StyledLink> */
export function normalizeNonIdentifierJsxTags(jsxSource: string): string {
  const openingTagPattern = /<([A-Z][A-Za-z0-9_$]*)\(([^)]+)\)(?=\s|\/?>)/g
  const closingTagPattern = /<\/([A-Z][A-Za-z0-9_$]*)\(([^)]+)\)\s*>/g

  const normalizeName = (prefix: string, innerRaw: string): string => {
    const normalizedInner = normalizeJsxIdentifierToken(innerRaw)
    return normalizedInner ? `${prefix}${normalizedInner}` : prefix
  }

  let normalized = jsxSource.replace(
    openingTagPattern,
    (_match, prefix, inner) => {
      return `<${normalizeName(prefix, inner)}`
    },
  )

  normalized = normalized.replace(
    closingTagPattern,
    (_match, prefix, inner) => {
      return `</${normalizeName(prefix, inner)}>`
    },
  )

  return normalized
}

/** Extract component names from JSX source */
export function extractComponentNamesFromJSXSource(
  jsxSource: string,
): Set<string> {
  const componentNames = new Set<string>()
  const normalizedSource = normalizeNonIdentifierJsxTags(jsxSource)
  const jsxTagPattern = /<([A-Z][a-zA-Z0-9]*)(?:\s|>|\.)/g
  let match

  while ((match = jsxTagPattern.exec(normalizedSource)) !== null) {
    const componentName = match[1]
    if (
      componentName &&
      componentName !== 'Fragment' &&
      componentName !== 'React'
    ) {
      componentNames.add(componentName)
    }
  }

  return componentNames
}

/** Format a prop key (handle keys that need quoting) */

export function replaceFunctionHandlersInJSX(jsxSource: string): string {
  let result = jsxSource
  let pos = 0

  while (pos < result.length) {
    const propMatch = result.slice(pos).match(/(\w+)=\{/)
    if (!propMatch) break

    const propStart = pos + propMatch.index!
    const propName = propMatch[1]
    const braceStart = propStart + propMatch[0].length - 1

    let braceCount = 0
    let braceEnd = braceStart
    let inString = false
    let stringChar = ''

    for (let i = braceStart; i < result.length; i++) {
      const char = result[i]
      const prevChar = i > 0 ? result[i - 1] : ''

      if ((char === '"' || char === "'" || char === '`') && prevChar !== '\\') {
        if (!inString) {
          inString = true
          stringChar = char
        } else if (char === stringChar) {
          inString = false
        }
        continue
      }

      if (inString) continue

      if (char === '{') {
        braceCount++
      } else if (char === '}') {
        braceCount--
        if (braceCount === 0) {
          braceEnd = i
          break
        }
      }
    }

    if (braceCount !== 0) {
      pos = braceStart + 1
      continue
    }

    const content = result.slice(braceStart + 1, braceEnd).trim()
    const functionPatterns = [
      /^\([^)]*\)\s*=>/,
      /^async\s*\([^)]*\)\s*=>/,
      /^function(?:\s+\w+)?\s*\(/,
      /^[\w.]+\([^)]*\)/,
    ]

    const isFunctionHandler = functionPatterns.some((pattern) =>
      pattern.test(content),
    )

    if (isFunctionHandler) {
      result =
        result.slice(0, propStart) +
        `${propName}={fn()}` +
        result.slice(braceEnd + 1)
      pos = propStart + `${propName}={fn()}`.length
    } else {
      pos = braceEnd + 1
    }
  }

  return result
}

/** Check if JSX source contains function handlers */
export function hasFunctionHandlersInJSX(jsxSource: string): boolean {
  let pos = 0

  while (pos < jsxSource.length) {
    const propMatch = jsxSource.slice(pos).match(/(\w+)=\{/)
    if (!propMatch) break

    const propStart = pos + propMatch.index!
    const braceStart = propStart + propMatch[0].length - 1

    let braceCount = 0
    let braceEnd = braceStart
    let inString = false
    let stringChar = ''

    for (let i = braceStart; i < jsxSource.length; i++) {
      const char = jsxSource[i]
      const prevChar = i > 0 ? jsxSource[i - 1] : ''

      if ((char === '"' || char === "'" || char === '`') && prevChar !== '\\') {
        if (!inString) {
          inString = true
          stringChar = char
        } else if (char === stringChar) {
          inString = false
        }
        continue
      }

      if (inString) continue

      if (char === '{') {
        braceCount++
      } else if (char === '}') {
        braceCount--
        if (braceCount === 0) {
          braceEnd = i
          break
        }
      }
    }

    if (braceCount !== 0) {
      pos = braceStart + 1
      continue
    }

    const content = jsxSource.slice(braceStart + 1, braceEnd).trim()
    const functionPatterns = [
      /^\([^)]*\)\s*=>/,
      /^async\s*\([^)]*\)\s*=>/,
      /^function(?:\s+\w+)?\s*\(/,
      /^[\w.]+\([^)]*\)/,
    ]

    const isFunctionHandler = functionPatterns.some((pattern) =>
      pattern.test(content),
    )

    if (isFunctionHandler) {
      return true
    }

    pos = braceEnd + 1
  }

  return false
}

/** Replace styled components and unknown components in JSX with divs */
export function replaceStyledComponentsInJSX(
  jsxSource: string,
  componentRegistry?: Map<string, string>,
): string {
  let result = jsxSource

  result = result.replace(/<styled\.([a-zA-Z][a-zA-Z0-9]*)/g, '<div')
  result = result.replace(/<\/styled\.([a-zA-Z][a-zA-Z0-9]*)>/g, '</div>')

  if (componentRegistry) {
    const componentNames = extractComponentNamesFromJSXSource(result)

    for (const componentName of componentNames) {
      if (!componentRegistry.has(componentName)) {
        const fallbackReason = `The component ${componentName} could not be used as it is not exported, so a simple div was used instead. Please replace it.`
        const fallbackAttribute = ` data-important-read-this="${fallbackReason}"`
        const openingTagRegex = new RegExp(`<${componentName}(\\s|>)`, 'g')
        result = result.replace(openingTagRegex, `<div${fallbackAttribute}$1`)

        const closingTagRegex = new RegExp(`</${componentName}>`, 'g')
        result = result.replace(closingTagRegex, '</div>')
      }
    }
  }

  return result
}

/** Format a prop value for output */
