/// <reference types="vite/client" />

import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import { storybookDevtools } from '../../packages/core/src/builders/vite'
import { react as reactFramework } from '../../packages/react/src'
import { playgroundAgents, playgroundAgentSettings } from '../agents'

const r = (filepath: string) =>
  fileURLToPath(new URL(filepath, import.meta.url))

export default defineConfig({
  devtools: {
    // Storybook's own Vite builder loads this same config with
    // `STORYBOOK=true` set; mounting Vite's native DevTools hub there too
    // would put a second, unrelated devframe hub on a `977x` sidecar port.
    enabled: !process.env.STORYBOOK,
    clientAuth: false,
  },
  // `devtools.enabled` above is enough when not under Storybook — Vite
  // mounts `@vitejs/devtools` itself for the dev server; a manual
  // `DevTools()` plugin here would register it twice (DTK0034).
  plugins: [
    react(),
    process.env.STORYBOOK
      ? null
      : storybookDevtools({
          framework: reactFramework(),
          storybookUrl: process.env.STORYBOOK_E2E_URL || 'http://localhost:6006',
          agents: playgroundAgents,
          agentSettings: playgroundAgentSettings,
          agentPageTools: true,
          debugMode: true,
        }),
  ].filter(Boolean),
  resolve: {
    alias: {
      '@storybook/experimental-devtools/client/listeners': r(
        '../../packages/core/src/client/listeners.ts',
      ),
      '@storybook/experimental-devtools/client/overlay': r(
        '../../packages/core/src/features/highlighter/client/overlay/index.ts',
      ),
      '@storybook/experimental-devtools/client/vite-devtools': r(
        '../../packages/core/src/client/vite-devtools.ts',
      ),
    },
  },
})
