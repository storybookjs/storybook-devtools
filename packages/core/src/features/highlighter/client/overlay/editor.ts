import { getHostClientContext } from '../../../../client/host-context'
import { debug, warn, error as logError } from '../../../../client/logger'

// Open-in-editor availability
const OPEN_SERVICE = '@devframes/service-open'
let openInEditorAvailable: boolean | undefined

/** Whether the host advertises the open wire service (synchronous snapshot). */
function hasOpenService(): boolean {
  return !!getHostClientContext()?.rpc.services?.has(OPEN_SERVICE)
}

export async function isOpenInEditorAvailable(): Promise<boolean> {
  if (hasOpenService()) return true
  if (openInEditorAvailable !== undefined) return openInEditorAvailable

  try {
    const res = await fetch('/__open-in-editor?file=__probe__', {
      method: 'HEAD',
    })
    openInEditorAvailable = res.status !== 404
  } catch {
    openInEditorAvailable = false
  }
  return openInEditorAvailable
}

export async function openInEditor(filePath: string) {
  if (hasOpenService()) {
    try {
      const ctx = getHostClientContext()
      await (ctx!.rpc.call as (m: string, ...a: unknown[]) => Promise<unknown>)(
        'devframes:service:open:open-in-editor',
        { path: filePath },
      )
      debug('Opened file via open service:', filePath)
      return
    } catch (e) {
      logError('Failed to open file via open service:', e)
      return
    }
  }

  if (!(await isOpenInEditorAvailable())) {
    warn(
      'Cannot open file in editor — the /__open-in-editor endpoint is not available.',
    )
    return
  }

  try {
    await fetch(`/__open-in-editor?file=${encodeURIComponent(filePath)}`)
    debug('Opened file:', filePath)
  } catch (e) {
    logError('Failed to open file:', e)
  }
}
