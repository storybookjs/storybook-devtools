import { readFileSync } from 'node:fs'
import { defineConfig } from 'tsdown'

const cssText = {
  name: 'css-text',
  load(id: string): string | undefined {
    if (!id.endsWith('.css?raw')) return
    return `export default ${JSON.stringify(readFileSync(id.slice(0, -4), 'utf8'))}`
  },
}

export default defineConfig([
  {
    entry: {
      index: 'src/index.ts',
      vite: 'src/builders/vite/index.ts',
      rsbuild: 'src/builders/rsbuild/index.ts',
      devframe: 'src/devframe.ts',
      internal: 'src/internal.ts',
      'runtime-helpers': 'src/instrumentation/runtime-helpers.ts',
      'client/listeners': 'src/client/listeners.ts',
      'client/overlay': 'src/features/highlighter/client/overlay/index.ts',
      'client/vite-devtools': 'src/client/vite-devtools.ts',
    },
    format: ['esm'],
    plugins: [cssText],
    dts: true,
    noExternal: ['@storybook/experimental-devtools-ui'],
    external: [
      'vite',
      'unplugin',
      'unplugin-utils',
      'webpack-virtual-modules',
      '@vitejs/devtools-kit',
      '@vitejs/devtools-kit/node',
      '@vitejs/devtools-kit/client',
      '@vitejs/devtools-kit/constants',
      '@devframes/hub',
      '@devframes/hub/initiate',
      '@devframes/hub/constants',
      '@devframes/hub-ui',
      'devframe',
      'devframe/client',
      /^storybook(\/.*)?$/,
    ],
  },
  {
    // Self-contained ESM bundle of the dock client script for hosts with no
    // `/@id/{specifier}` module-graph URL to resolve a bare import from —
    // served directly by URL instead.
    entry: ['src/client/vite-devtools.ts'],
    format: ['esm'],
    plugins: [cssText],
    platform: 'browser',
    dts: false,
    outDir: 'dist/client-bundled',
    fixedExtension: true,
    noExternal: [/.*/],
  },
])
