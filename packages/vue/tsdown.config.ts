import { defineConfig } from 'tsdown'

export default defineConfig([
  {
    entry: ['src/index.ts'],
    format: ['esm'],
    dts: true,
  },
  {
    // Served to the browser as a virtual module; the runtime-helpers import
    // is resolved by the core plugin, the rest by the app's bundler.
    entry: ['src/runtime-module.ts'],
    format: ['esm'],
    dts: false,
    external: [/^virtual:/, /^react/, 'vue'],
  },
])
