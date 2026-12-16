import type { SerializedProps } from '../../../kernel/framework'
import type { CsfImportRequest } from '../csf-writer'
import type { StoryFormat } from '../csf-format'

import { collectStorybookTestNames } from './play'
import { type ExportStyle } from './types'

export function wrapStoryObject(members: string): string {
  return `{${members}\n}`
}

/** `export const <name> ...` for a story object literal, in the given style. */
export function renderStoryExport(
  style: ExportStyle,
  name: string,
  objectSource: string,
): string {
  const object = objectSource.trim()
  if (style.kind === 'factory') {
    return `export const ${name} = ${style.metaName}.story(${object});\n`
  }
  if (style.satisfies) {
    return `export const ${name} = ${object} satisfies ${style.satisfies};\n`
  }
  return `export const ${name}${style.annotation ? `: ${style.annotation}` : ''} = ${object};\n`
}

/**
 * Header of a new story file: the imports, then the meta. CSF3 imports the
 * `Meta`/`StoryObj` types from the framework package and declares a `Story`
 * alias; a factory file imports the project's preview and creates the meta
 * from it, needing neither type.
 */
export function renderStoryFileHeader(options: {
  componentName: string
  format: StoryFormat
  /** Framework package the CSF3 type import comes from. */
  storybookFramework: string
  /** Import lines ahead of the storybook/component imports (e.g. React). */
  leadingImports?: string[]
  requiredImports: CsfImportRequest[]
}): string {
  const { componentName, format, storybookFramework, requiredImports } = options
  const imports = [
    ...(options.leadingImports ?? []),
    ...(format.kind === 'factory'
      ? [`import preview from '${format.previewImport}';`]
      : [`import type { Meta, StoryObj } from '${storybookFramework}';`]),
    ...requiredImports.map(printImportStatement),
  ].join('\n')

  if (format.kind === 'factory') {
    return `${imports}

const meta = preview.meta({
  component: ${componentName},
});

`
  }
  return `${imports}

const meta: Meta<typeof ${componentName}> = {
  component: ${componentName},
};

export default meta;
type Story = StoryObj<typeof ${componentName}>;

`
}

/** The style a story export takes in a file this generator creates. */
export function newFileExportStyle(format: StoryFormat): ExportStyle {
  return format.kind === 'factory'
    ? { kind: 'factory', metaName: 'meta' }
    : { kind: 'csf3', annotation: 'Story' }
}

/**
 * The imports an appended story needs on top of what the story file already
 * has: `fn` for function props, the play function's `storybook/test` names,
 * and the component imports the story renders.
 */
export function collectRequiredImports(options: {
  props: SerializedProps
  imports: Array<{ name: string; path: string }>
  playImports?: string[]
}): CsfImportRequest[] {
  const requests: CsfImportRequest[] = []

  const testNames = collectStorybookTestNames(options.props, options.playImports)
  if (testNames.length > 0) {
    requests.push({ source: 'storybook/test', specifiers: testNames })
  }

  for (const imp of options.imports) {
    if (imp.name.startsWith('{')) {
      requests.push({
        source: imp.path,
        specifiers: [imp.name.replace(/[{}]/g, '').trim()],
      })
    } else {
      requests.push({ source: imp.path, defaultSpecifier: imp.name.trim() })
    }
  }

  return requests
}

/** Render an import request as the source line a new story file carries. */
export function printImportStatement(request: CsfImportRequest): string {
  const bindings: string[] = []
  if (request.defaultSpecifier) bindings.push(request.defaultSpecifier)
  if (request.specifiers?.length) {
    bindings.push(`{ ${request.specifiers.join(', ')} }`)
  }
  return `import ${request.typeOnly ? 'type ' : ''}${bindings.join(', ')} from '${request.source}';`
}
