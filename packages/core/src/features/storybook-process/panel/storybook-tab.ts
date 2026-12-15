import type { PanelContext } from '../../../panel/context'
import { esc, getStorybookUrl } from '../../../panel/helpers'
import { openStorybookTerminal } from './terminal'

// ─── Storybook tab ──────────────────────────────────────────────────

type SbState = 'checking' | 'not-running' | 'starting' | 'running' | 'failed'
type SbStartFailure = { code: number | null; detail?: string | null }
type SbStatus = {
  running: boolean
  startFailure?: SbStartFailure | null | undefined
  /** Whether the host has a Terminals dock the Storybook session can be opened in. */
  terminalDockAvailable?: boolean
}

/**
 * Last known answer from `storybook-status`. Render "Open Terminal" only
 * when the host reports an available dock.
 */
let terminalDockAvailable = false
let renderVersion = 0
let initializedUrl: string | undefined
let initializedClient: PanelContext['rpcClient']

function openTerminalButton(id: string): string {
  return terminalDockAvailable
    ? `<button class="start-btn" id="${id}">Open Terminal</button>`
    : ''
}

/** Updates the retained Storybook pane, even while another tab is open. */
export function renderStorybookState(panel: PanelContext, state: SbState, failure?: SbStartFailure | null): void {
  renderVersion++
  const pane = document.getElementById('pane-storybook')
  if (!pane) return

  const sbUrl = getStorybookUrl(panel)

  switch (state) {
    case 'checking':
      pane.innerHTML = `
        <div class="sb-state">
          <div class="spinner"></div>
          <div class="msg">Checking if Storybook is running\u2026</div>
        </div>`
      break

    case 'not-running':
      pane.innerHTML = `
        <div class="sb-state">
          <div class="msg">Storybook is not running at <strong>${esc(sbUrl)}</strong></div>
          <button class="start-btn" id="sb-start-btn">Start Storybook</button>
        </div>`
      document
        .getElementById('sb-start-btn')
        ?.addEventListener('click', () => { void startStorybook(panel) })
      break

    case 'starting':
      pane.innerHTML = `
        <div class="sb-state">
          <div class="spinner"></div>
          <div class="msg">Starting Storybook\u2026</div>
          ${openTerminalButton('sb-viewlog-btn')}
        </div>`
      document
        .getElementById('sb-viewlog-btn')
        ?.addEventListener('click', () => openStorybookTerminal(panel))
      break

    case 'running':
      pane.innerHTML = `<iframe class="sb-iframe" src="${esc(sbUrl)}"></iframe>`
      break

    case 'failed':
      pane.innerHTML = `
        <div class="sb-state">
          <div class="msg">Storybook failed to start${
            failure?.code != null ? ` (exit code ${failure.code})` : ''
          }</div>
          ${
            failure?.detail
              ? `<pre class="sb-error-detail">${esc(failure.detail)}</pre>`
              : ''
          }
          <div class="btn-row">
            ${openTerminalButton('sb-error-btn')}
            <button class="start-btn" id="sb-retry-btn">Try again</button>
          </div>
        </div>`
      document
        .getElementById('sb-error-btn')
        ?.addEventListener('click', () => openStorybookTerminal(panel))
      document
        .getElementById('sb-retry-btn')
        ?.addEventListener('click', () => { void startStorybook(panel) })
      break
  }
}

/**
 * Put the Storybook pane into its failed state — the failure detail lives
 * in the Terminals dock's Storybook session, a click away via its button on
 * hosts that have that dock.
 */
export function markStorybookStartFailed(panel: PanelContext, failure: SbStartFailure | null | undefined): void {
  renderStorybookState(panel, 'failed', failure)
  void panel.openTab('storybook')
}

export async function getStorybookStatus(panel: PanelContext): Promise<SbStatus> {
  try {
    const data = (await panel.rpcCall(
      'component-highlighter:storybook-status',
    )) as SbStatus
    terminalDockAvailable = data.terminalDockAvailable === true
    return { running: data.running === true, startFailure: data.startFailure }
  } catch {
    return { running: false }
  }
}

export async function checkStorybook(panel: PanelContext): Promise<boolean> {
  return (await getStorybookStatus(panel)).running
}

/** Keeps the manager iframe alive across rail switches. */
export function mount(el: HTMLElement, panel: PanelContext): () => void {
  const initialize = async (): Promise<void> => {
    const url = getStorybookUrl(panel)
    if (el.firstChild && initializedUrl === url && initializedClient === panel.rpcClient) return
    initializedUrl = url
    initializedClient = panel.rpcClient
    renderStorybookState(panel, 'checking')
    const version = renderVersion
    const running = await checkStorybook(panel)
    if (version === renderVersion) renderStorybookState(panel, running ? 'running' : 'not-running')
  }
  void initialize()
  return panel.on('ready', () => { void initialize() })
}

async function startStorybook(panel: PanelContext): Promise<void> {
  renderStorybookState(panel, 'starting')

  try {
    await panel.rpcCall('component-highlighter:start-storybook')
  } catch {
    // Server may not support terminal start; fall through to polling
  }

  // Poll until Storybook is ready (max ~120s)
  let attempts = 0
  const poll = setInterval(async () => {
    attempts++
    const status = await getStorybookStatus(panel)
    if (status.startFailure) {
      clearInterval(poll)
      markStorybookStartFailed(panel, status.startFailure)
    } else if (status.running) {
      clearInterval(poll)
      renderStorybookState(panel, 'running')
      // Auto-switch back to the Storybook tab once it's up
      void panel.openTab('storybook')
    } else if (attempts > 120) {
      clearInterval(poll)
      renderStorybookState(panel, 'not-running')
    }
  }, 1000)
}
