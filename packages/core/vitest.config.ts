import { defineConfig } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'

// More info at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon
export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        optimizeDeps: { include: [
          'storybook/internal/csf/csf-utils', 'xstate', '@medv/finder', '@testing-library/dom', 'dom-accessibility-api',
        ] },
        test: {
          name: 'browser',
          include: ['src/**/*.browser.test.ts'],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: 'chromium' }],
          },
        },
      },
      {
        extends: true,
        test: {
          name: 'node',
          include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
          environment: 'node',
          exclude: ['src/**/*.browser.test.ts'],
        },
      },
    ],
  },
})
