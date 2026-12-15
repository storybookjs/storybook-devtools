import { readFileSync } from 'node:fs'
import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  dts: true,
  plugins: [{
    name: 'token-css-text',
    load(id) {
      if (!id.endsWith('/tokens.css?raw')) return
      return `export default ${JSON.stringify(readFileSync(id.slice(0, -4), 'utf8'))}`
    },
  }],
})
