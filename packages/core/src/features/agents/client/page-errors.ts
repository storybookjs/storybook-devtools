export interface PageError {
  level: 'error' | 'warning' | 'uncaught' | 'build'
  message: string
  time?: string
}

const MAX_ERRORS = 50
const MAX_MESSAGE = 2_000
/** Lets a reloaded page record from its first script, before it connects. */
const ENABLED_KEY = 'storybook-devtools:page-errors'
const BUILD_OVERLAYS = ['vite-error-overlay', 'rsbuild-error-overlay', 'nextjs-portal']

const errors: PageError[] = []
let recording = false

/** Records from now on, and from the start of the next page load. */
export function enablePageErrors(): void {
  try { sessionStorage.setItem(ENABLED_KEY, '1') } catch { /* storage is blocked */ }
  record()
}

export function forgetPageErrors(): void {
  try { sessionStorage.removeItem(ENABLED_KEY) } catch { /* storage is blocked */ }
}

export function resumePageErrors(): void {
  try { if (sessionStorage.getItem(ENABLED_KEY)) record() } catch { /* storage is blocked */ }
}

export function readPageErrors(): PageError[] {
  const build = BUILD_OVERLAYS.flatMap((tag): PageError[] => {
    const root = document.querySelector(tag)?.shadowRoot
    // Next keeps its portal mounted; only a dialog reports an error.
    const source = tag === 'nextjs-portal' ? root?.querySelector('[role="dialog"]') : root
    const text = source && readText(source)
    return text ? [{ level: 'build', message: text.slice(0, MAX_MESSAGE) }] : []
  })
  return [...build, ...errors]
}

function record(): void {
  if (recording) return
  recording = true
  for (const [method, level] of [['error', 'error'], ['warn', 'warning']] as const) {
    const original = console[method]
    console[method] = (...args: unknown[]) => {
      add(level, args.map(format).join(' '))
      original.apply(console, args)
    }
  }
  window.addEventListener('error', event => add('uncaught', format(event.error ?? event.message)))
  window.addEventListener('unhandledrejection', event => add('uncaught', format(event.reason)))
}

function add(level: PageError['level'], message: string): void {
  errors.push({ level, message: message.slice(0, MAX_MESSAGE), time: new Date().toISOString() })
  if (errors.length > MAX_ERRORS) errors.shift()
}

function format(value: unknown): string {
  if (value instanceof Error) return value.stack ?? value.message
  if (typeof value === 'string') return value
  try { return JSON.stringify(value) ?? String(value) } catch { return String(value) }
}

function readText(root: ParentNode): string {
  return Array.from(root.querySelectorAll('*'))
    .filter(node => !node.childElementCount && !['STYLE', 'SCRIPT'].includes(node.tagName))
    .map(node => node.textContent?.trim())
    .filter(Boolean)
    .join('\n')
}
