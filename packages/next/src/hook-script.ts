import { normalizeHubBase } from '@devframes/hub/constants'
import { getDevToolsHookScript } from '@storybook/experimental-devtools-react'
import {
  DEFAULT_BASE,
  type NextComponentHighlighterOptions,
  type ResolvedNextComponentHighlighterOptions,
} from './options'

/**
 * Body of the `virtual:component-highlighter/devtools-hook` module for
 * Next: the React DevTools global-hook bootstrap, plus (when enabled) a
 * script that mounts the hub-ui embedded dock — Next serves no HTML the way
 * Vite's `transformIndexHtml` does, so the dock has to be mounted from
 * client JS instead. Uses `document.createElement` + `appendChild`, not a
 * dynamic `import()`, so webpack never tries to resolve `<base>embedded.js`
 * as a module at build time.
 */
export function composeNextHookScript(
  opts: Pick<ResolvedNextComponentHighlighterOptions, 'base' | 'mountEmbeddedDock'>,
): string {
  const reactSnippet = getDevToolsHookScript()
  if (!opts.mountEmbeddedDock) return reactSnippet
  const embeddedSrc = `${opts.base}embedded.js`
  // Mount only after the window has loaded: the dock styles the <html>
  // element (hub-ui's safe-area CSS variables), and doing that while React
  // is still hydrating makes React 19 report a server/client attribute
  // mismatch on the root element.
  return `${reactSnippet}\n(function(){\n  if (window.__storybookDevtoolsEmbeddedDockMounted) return;\n  window.__storybookDevtoolsEmbeddedDockMounted = true;\n  var mount = function() {\n    var s = document.createElement('script');\n    s.type = 'module';\n    s.src = ${JSON.stringify(embeddedSrc)};\n    document.head.appendChild(s);\n  };\n  if (document.readyState === 'complete') setTimeout(mount, 0);\n  else window.addEventListener('load', function(){ setTimeout(mount, 0); });\n})();`
}

/**
 * The devtools-hook script text, for manual delivery when entry injection
 * isn't viable — e.g. `<Script strategy="beforeInteractive">` in the root
 * layout.
 */
export function getNextDevToolsHookScript(
  options: Pick<NextComponentHighlighterOptions, 'base' | 'mountEmbeddedDock'> = {},
): string {
  return composeNextHookScript({
    base: normalizeHubBase(options.base ?? DEFAULT_BASE),
    mountEmbeddedDock: options.mountEmbeddedDock ?? true,
  })
}
