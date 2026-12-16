import type { FrameworkConfig } from '@storybook/experimental-devtools/internal'
import { react } from '@storybook/experimental-devtools-react'

/** React instrumentation (RSC mode by default) with `@storybook/nextjs` story output. */
export function nextFramework(options: { rsc?: boolean } = {}): FrameworkConfig {
  return {
    ...react({ rsc: options.rsc ?? true }),
    storybookFramework: '@storybook/nextjs',
  }
}
