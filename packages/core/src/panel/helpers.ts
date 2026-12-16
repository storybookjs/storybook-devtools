import type { PanelContext } from './context'

// ─── Helpers ────────────────────────────────────────────────────────

export function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function coverageColorClass(pct: number): string {
  if (pct >= 80) return 'green'
  if (pct >= 50) return 'yellow'
  if (pct >= 25) return 'orange'
  return 'red'
}

const OPEN_SERVICE = '@devframes/service-open'

export function openInEditor(filePath: string, panel: PanelContext): void {
  const client = panel.rpcClient as unknown as {
    services?: { has: (pkg: string) => boolean }
    call: (method: string, ...args: unknown[]) => Promise<unknown>
  } | null
  if (client?.services?.has(OPEN_SERVICE)) {
    client
      .call('devframes:service:open:open-in-editor', { path: filePath })
      .catch(() => {})
    return
  }
  // Vite's built-in endpoint — the fallback on hosts without the service.
  fetch(`/__open-in-editor?file=${encodeURIComponent(filePath)}`).catch(
    () => {},
  )
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * The Storybook URL, with its hostname aligned to the page's when both are
 * loopback. `localhost` and `127.0.0.1` are different *sites* to the
 * browser, so an embedded cross-site Storybook is denied storage access
 * (third-party blocking) and its manager boots to a blank page.
 */
export function getStorybookUrl(panel: PanelContext): string {
  try {
    const url = new URL(panel.storybookUrl)
    const pageHost = window.location.hostname
    if (
      LOOPBACK_HOSTS.has(url.hostname) &&
      LOOPBACK_HOSTS.has(pageHost) &&
      url.hostname !== pageHost
    ) {
      url.hostname = pageHost
      return url.toString().replace(/\/$/, '')
    }
  } catch {
    /* malformed configured URL — use as-is */
  }
  return panel.storybookUrl
}
