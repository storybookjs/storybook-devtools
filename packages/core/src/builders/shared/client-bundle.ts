import * as fs from 'fs'
import * as path from 'pathe'
import { findPackageRoot } from '../../kernel/package-root'

/**
 * Public path of the dock's self-contained client bundle, for hosts with no
 * bare-specifier module resolution (Rsbuild, Next). A consuming app can
 * `import()` the same URL so the browser keeps one client instance.
 */
export const CLIENT_BUNDLE_ROUTE_PREFIX = '/__storybook-devtools-client/'
export const CLIENT_BUNDLE_PUBLIC_PATH = `${CLIENT_BUNDLE_ROUTE_PREFIX}vite-devtools.mjs`

/** A bare filename never needs `/`; anything else is a traversal attempt. */
const SAFE_BASENAME = /^[\w.-]+$/

export type ClientBundleFile =
  | { ok: true; data: Buffer }
  | { ok: false; status: 404; message: string }

/** Reads one file of `dist/client-bundled`, rejecting unsafe names. */
export async function readClientBundleFile(basename: string): Promise<ClientBundleFile> {
  const bundleDir = path.join(findPackageRoot(import.meta.url), 'dist', 'client-bundled')
  const filePath = basename ? path.join(bundleDir, basename) : ''
  const isSafe =
    !!basename &&
    SAFE_BASENAME.test(basename) &&
    filePath.startsWith(bundleDir + path.sep)
  if (!isSafe) return { ok: false, status: 404, message: 'Not found' }
  try {
    return { ok: true, data: await fs.promises.readFile(filePath) }
  } catch {
    return {
      ok: false,
      status: 404,
      message: `[component-highlighter] ${basename} not found in dist/client-bundled — run \`pnpm build\` first.`,
    }
  }
}

export const CLIENT_BUNDLE_HEADERS = {
  'Content-Type': 'text/javascript; charset=utf-8',
  'Cache-Control': 'no-store',
} as const
