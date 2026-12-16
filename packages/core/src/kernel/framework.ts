/**
 * The contract a framework package implements: build-time detection and
 * transform, the browser runtime the transform imports, and story generation.
 */
import type { GeneratedStory, StoryGenerationData } from '../features/story-generation/story-generator'

/**
 * Metadata about a component, injected at build time
 */
export interface ComponentMeta {
  /** The component's display name */
  componentName: string
  /** Absolute file path */
  filePath: string
  /** Relative file path from project root */
  relativeFilePath: string
  /** Unique hash for this component definition */
  sourceId: string
  /** Whether this is the default export */
  isDefaultExport: boolean
  /** Source line number (optional) */
  line?: number
  /** Source column number (optional) */
  column?: number
}

/**
 * A live component instance tracked at runtime
 */
export interface ComponentInstance {
  /** Unique instance ID (sourceId + random suffix) */
  id: string
  /** Static metadata from build time */
  meta: ComponentMeta
  /** Current props (live reference) */
  props: Record<string, unknown>
  /** Serialized props for story generation */
  serializedProps?: SerializedProps
  /** Cached bounding rectangle */
  rect?: DOMRect
  /** DOM element reference for positioning */
  element: HTMLElement
}

/**
 * Serialized JSX value (for story generation)
 */
export interface JSXSerializedValue {
  __isJSX: true
  /** The JSX source code string */
  source: string
  /** Component names referenced in the JSX (for imports) */
  componentRefs: string[]
}

/**
 * Serialized function value (for story generation)
 */
export interface FunctionSerializedValue {
  __isFunction: true
  /** Function name (if available) */
  name: string
}

/**
 * Serialized props object
 */
export interface SerializedProps {
  [key: string]: JSXSerializedValue | FunctionSerializedValue | unknown
}

/**
 * A non-fatal instrumentation issue surfaced by a transform — reported to the
 * plugin (via {@link TransformOptions.onIssue}) so it can raise a structured
 * DevTools diagnostic. Distinct from a hard failure: the file is still served,
 * the component just isn't (fully) detectable.
 */
export interface TransformIssue {
  /** `transform-failed`: the file couldn't be parsed/instrumented at all.
   *  `unsupported-pattern`: a component-shaped binding can't be tagged. */
  code: 'transform-failed' | 'unsupported-pattern'
  /** Absolute path of the offending module. */
  file: string
  /** Human-readable detail (used as the diagnostic message). */
  detail: string
  /** For `unsupported-pattern`: the binding name (or `'default'`). */
  name?: string
  /** `file:line:column` of the offending source, when known. */
  loc?: string
}

/**
 * Options passed to a framework transform per file.
 */
export interface TransformOptions {
  /**
   * Reporter for non-fatal instrumentation issues (unsupported patterns, parse
   * failures). The plugin forwards these to `ctx.diagnostics`. Optional so the
   * transform stays usable standalone (e.g. in unit tests).
   */
  onIssue?: (issue: TransformIssue) => void
}

/**
 * Transform function signature
 * Takes source code, file ID, and optional per-file options; returns
 * transformed code or undefined (no transform).
 */
export type TransformFunction = (
  code: string,
  id: string,
  options?: TransformOptions,
) => string | undefined

/**
 * Framework detection function signature
 * Returns true if the file should be processed by this framework
 */
export type FrameworkDetector = (code: string, id: string) => boolean

/** Browser runtime module served to instrumented components. */
export interface FrameworkRuntimeModule {
  /** Virtual id the transformed components import. */
  virtualModuleId: string
  /** Source file, served through the dev server when it can transform it. */
  source: string
  /** Built file, served otherwise. */
  built: string
}

/**
 * Bundler settings the runtime module needs, applied by the Vite and Rsbuild
 * builders.
 * Paths are absolute so dependencies resolve from the framework package.
 */
export interface FrameworkBundlerConfig {
  alias?: Record<string, string>
  /** Bare ids to pre-bundle where the bundler needs it (Vite). */
  optimizeDeps?: string[]
  /** Packages that must resolve to a single copy across app and runtime. */
  dedupe?: string[]
}

export type GenerateStory = (data: StoryGenerationData) => Promise<GeneratedStory>

export interface FrameworkConfig {
  /** Framework identifier */
  name: string
  /** Display name for UI */
  displayName: string
  /** File extensions this framework handles */
  extensions: string[]
  /** Detect if a file belongs to this framework */
  detect: FrameworkDetector
  /** Transform function for this framework */
  transform: TransformFunction
  runtime: FrameworkRuntimeModule
  /** Storybook framework package written into generated stories. */
  storybookFramework: string
  /** Extension of generated story files. */
  storyFileExtension: 'ts' | 'tsx'
  loadStoryGenerator: () => Promise<GenerateStory>
  /**
   * Optional inline `<script>` body injected into the HTML <head> before any
   * module scripts. Used to install the framework's DevTools global hook
   * before the renderer registers.
   */
  htmlHeadSnippet?: () => string | undefined
  bundlerConfig?: (context: {
    appRoot: string
    logDebug: (...args: unknown[]) => void
  }) => FrameworkBundlerConfig
}

export function defineFramework(config: FrameworkConfig): FrameworkConfig {
  return config
}
