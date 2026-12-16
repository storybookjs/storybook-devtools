import { CLIENT_BUNDLE_HEADERS, readClientBundleFile } from '@storybook/experimental-devtools/internal'

/**
 * Builds a dedicated catch-all route serving the dock's self-contained
 * client bundle — mount it at
 * `app/__storybook-devtools-client/[[...path]]/route.ts`. Next's
 * file-system routing can't answer two top-level path prefixes from the hub
 * route module.
 */
export function createStorybookDevtoolsClientBundleRoute() {
  const GET = async (request: Request): Promise<Response> => {
    const basename = new URL(request.url).pathname.split('/').pop() ?? ''
    const file = await readClientBundleFile(basename)
    if (!file.ok) {
      return new Response(file.message, {
        status: file.status,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    }
    return new Response(new Uint8Array(file.data), {
      status: 200,
      headers: CLIENT_BUNDLE_HEADERS,
    })
  }
  return { GET }
}
