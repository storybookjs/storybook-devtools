import type {
  ComponentMeta,
  SerializedProps,
  JSXSerializedValue,
  FunctionSerializedValue,
} from '../../../kernel/framework'
import type { StoryFormat } from '../csf-format'

// Re-export types for consumers
export type { SerializedProps, JSXSerializedValue, FunctionSerializedValue, StoryFormat }

export interface StoryGenerationData {
  meta: ComponentMeta
  props: SerializedProps
  /** Map of component name to file path for import resolution */
  componentRegistry?: Map<string, string>
  /** Custom story name (defaults to auto-generated name) */
  storyName?: string
  /** Existing file content to append to */
  existingContent?: string
  /** Play function code lines generated from recorded interactions */
  playFunction?: string[]
  /** Import statements required by the play function */
  playImports?: string[]
  /** Storybook framework package for the `Meta`/`StoryObj` type import (defaults to the generator's framework package) */
  storybookFramework?: string
  /**
   * Format of a newly created story file (defaults to CSF3). Ignored when
   * `existingContent` is set: an append follows the existing file's format.
   */
  storyFormat?: StoryFormat
}

export interface GeneratedStory {
  /** The generated story file content */
  content: string
  /** Suggested file path for the story */
  filePath: string
  /** List of imports that need to be added */
  imports: Array<{ name: string; path: string }>
  /** The story name that was used */
  storyName: string
  /**
   * Why the CSF AST append was abandoned for the text-splice fallback, when
   * it was (`features/story-generation/csf-writer.ts`).
   */
  fallbackReason?: string
}

/** How a story export is written in a file: as a CSF factory call or a CSF3 object. */
export type ExportStyle =
  | { kind: 'factory'; metaName: string }
  | { kind: 'csf3'; annotation?: string; satisfies?: string }

/** The story object literal around already-rendered members. */
