/**
 * React Transform
 *
 * Non-intrusive instrumentation. Instead of wrapping components in an HOC
 * (which pollutes the fiber/DOM tree and forces every component into a client
 * boundary — breaking RSC), this only appends a single idempotent metadata
 * tag per exported component:
 *
 *   __chRegisterMeta(Button, { componentName, filePath, ... })
 *
 * The tag attaches a non-enumerable symbol to the component function. The
 * runtime reads it off the live fiber tree via the React DevTools global hook.
 * The rendered tree is left completely untouched.
 *
 * `module-facts.ts` parses the module and reads what the transform needs to
 * know about it; everything here works on those facts and on the source text.
 */

import * as path from 'pathe'
import type { TransformOptions } from '@storybook/experimental-devtools/internal'
import { readModuleFacts } from './module-facts'

function createHash(data: string): string {
  let hash = 0
  for (let i = 0; i < data.length; i++) {
    const char = data.charCodeAt(i)
    hash = (hash << 5) - hash + char
    hash = hash & hash
  }
  return Math.abs(hash).toString(36)
}

/** Virtual module ID for React runtime */
export const VIRTUAL_MODULE_ID = 'virtual:component-highlighter/runtime'

const TAG_FN = '__chRegisterMeta'

/**
 * Transform React JSX/TSX files: collect exported component bindings and
 * append metadata tags. The component declarations themselves are never
 * modified.
 */
export interface ReactTransformOptions extends TransformOptions {
  /** Only instrument modules with their own `"use client"` directive. */
  rsc?: boolean
}

export const transform = (
  code: string,
  id: string,
  options: ReactTransformOptions = {},
): string | undefined => {
  try {
    const facts = readModuleFacts(code, id)

    // RSC gate: in `rsc` mode, only client components (modules with a
    // `"use client"` directive) are instrumented. Server components never
    // mount a client fiber, so tagging them is useless and would pull the
    // client runtime into the server module graph. In a plain SPA (rsc off)
    // there is no directive but every component is a client component, so we
    // tag everything — hence this gate is opt-in.
    if (options.rsc && !facts.useClient) {
      return undefined
    }

    const { hasJsx, exportedNames, defaultExportName } = facts

    // name -> isDefaultExport
    const componentBindings = new Map<string, boolean>()
    for (const name of facts.components) {
      if (exportedNames.has(name)) {
        componentBindings.set(name, name === defaultExportName)
      }
    }

    // Surface non-fatal detection gaps as diagnostics — only for files that
    // actually render JSX (component modules), so unrelated PascalCase factory
    // exports in non-component files aren't flagged.
    if (hasJsx && options.onIssue) {
      if (facts.anonymousDefaultLoc) {
        options.onIssue({
          code: 'unsupported-pattern',
          file: id,
          name: 'default',
          loc: facts.anonymousDefaultLoc,
          detail:
            'Anonymous default export can’t be detected for story generation. Give it a name, e.g. `function Foo() {}; export default Foo`.',
        })
      }
      for (const [name, loc] of facts.unsupportedHoc) {
        if (exportedNames.has(name) && !componentBindings.has(name)) {
          options.onIssue({
            code: 'unsupported-pattern',
            file: id,
            name,
            loc,
            detail: `“${name}” is assigned from a call this plugin can’t statically resolve (e.g. a custom HOC), so it can’t be tagged for story generation. Export the inner component and use it directly, or wrap it with memo()/forwardRef().`,
          })
        }
      }
    }

    if (!hasJsx || componentBindings.size === 0) {
      return undefined
    }

    const relativeFilePath = path.relative(process.cwd(), id)

    // Append the import and the tag statements after the module body: the
    // import is hoisted, the tags run once const bindings are initialized,
    // and the module's own code keeps its text and line numbers.
    //   import { __chRegisterMeta } from 'virtual:...'
    //   __chRegisterMeta(Button, { componentName: "Button", ... })
    const appended = [
      `import { ${TAG_FN} } from ${JSON.stringify(VIRTUAL_MODULE_ID)};`,
    ]
    for (const [name, isDefaultExport] of componentBindings) {
      const sourceId = createHash(id + ':' + name)
      const meta = [
        `componentName: ${JSON.stringify(name)}`,
        `filePath: ${JSON.stringify(id)}`,
        `relativeFilePath: ${JSON.stringify(relativeFilePath)}`,
        `sourceId: ${JSON.stringify(sourceId)}`,
        `isDefaultExport: ${isDefaultExport}`,
      ]
      appended.push(`${TAG_FN}(${name}, {\n  ${meta.join(',\n  ')},\n});`)
    }

    return `${code}${code.endsWith('\n') ? '' : '\n'}${appended.join('\n')}\n`
  } catch (error) {
    const detail = (error as { message?: string })?.message || String(error)
    // Prefer a structured diagnostic (the plugin routes it to ctx.diagnostics);
    // fall back to console when the transform runs standalone (e.g. tests).
    if (options.onIssue) {
      options.onIssue({ code: 'transform-failed', file: id, detail })
    } else {
      console.warn(`[component-highlighter] Failed to transform ${id}:`, error)
    }
    return undefined
  }
}

/** Detect if a file is a React file */
export function detectReact(code: string, id: string): boolean {
  if (!id.match(/\.(tsx|jsx)$/)) {
    return false
  }
  const hasReactImport =
    /import\s+(?:React|\{[^}]*\})\s+from\s+['"]react['"]/.test(code)
  const hasJSX = /<[A-Z][a-zA-Z]*|<[a-z]+[^>]*>/.test(code)
  return hasReactImport || hasJSX
}
