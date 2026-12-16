import type { DevframeHubContext } from '@devframes/hub'

/** Structured diagnostics dispatch, registered on hubs that provide `ctx.diagnostics`. */
export type ChDiagnostics = {
  CH_TRANSFORM_FAILED: (p: {
    file: string
    detail: string
    sources?: string[]
  }) => unknown
  CH_UNSUPPORTED_PATTERN: (p: {
    name: string
    file: string
    detail: string
    sources?: string[]
  }) => unknown
}

/**
 * Registers the coded catalog of non-fatal detection gaps the transform
 * reports, instead of bare console warnings.
 */
export function registerInstrumentationDiagnostics(
  ctx: DevframeHubContext,
): ChDiagnostics | null {
  if (!ctx.diagnostics) return null
  const defined = ctx.diagnostics.defineDiagnostics({
    // Function form returns a clean URL for every code (the string form
    // would append the lowercased code as a path segment).
    docsBase: () =>
      'https://github.com/storybookjs/vite-plugin-experimental-storybook-devtools/blob/main/docs/REACT_PATTERNS.md',
    codes: {
      CH_TRANSFORM_FAILED: {
        why: (p: { file: string; detail: string }) =>
          `Failed to instrument ${p.file} for component detection: ${p.detail}`,
        fix: 'The file was served unmodified, so its components have no stories/highlights. Check that it parses as valid TS/JSX.',
      },
      CH_UNSUPPORTED_PATTERN: {
        why: (p: { name: string; detail: string }) =>
          `Component "${p.name}" can’t be detected: ${p.detail}`,
        fix: 'See the supported authoring-pattern matrix for the recommended form.',
      },
    },
  })
  ctx.diagnostics.register(defined)
  return defined as ChDiagnostics
}
