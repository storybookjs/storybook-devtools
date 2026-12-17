import { componentRegistry } from '../../../client/registry-sync'
import { COLORS } from '../../highlighter/client/overlay/colors'
import { UI_MARKER } from '../../story-generation/client/interaction-recorder'
import type { Screenshot } from '../types'

const PADDING = 16
const OUTLINE_WIDTH = 3
/** Larger images are scaled down by the models anyway. */
const MAX_SIDE = 1_568
const DEVTOOLS = `devframes-dock-embedded, [${UI_MARKER}], #nuxt-devtools-container`

const MARKER_SIZE = 8
const MARKER_TOLERANCE = 24
const MARKER_TIMEOUT_MS = 5_000
const POLL_MS = 50

type Color = [red: number, green: number, blue: number]

/** This tab, shared by the user until `stop` or the browser's own button. */
export interface AppShare {
  readonly active: boolean
  /** Pictures the visible page, and the component when one is given. */
  capture(componentId: string | null): Promise<Screenshot[]>
  stop(): void
}

/** Asks the user to share this tab, which needs a recent click. */
export async function shareApp(): Promise<AppShare> {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    audio: false,
    video: { displaySurface: 'browser' },
    preferCurrentTab: true,
    selfBrowserSurface: 'include',
    surfaceSwitching: 'exclude',
  } as DisplayMediaStreamOptions)
  const stop = (): void => stream.getTracks().forEach(track => track.stop())
  if (stream.getVideoTracks()[0]?.getSettings().displaySurface !== 'browser') {
    stop()
    throw new Error('Share this tab, not a window or the whole screen.')
  }
  const video = document.createElement('video')
  video.muted = true
  video.srcObject = stream
  return {
    get active() { return stream.active },
    capture: componentId => capture(video, componentId),
    stop,
  }
}

async function capture(video: HTMLVideoElement, componentId: string | null): Promise<Screenshot[]> {
  const hide = document.createElement('style')
  hide.textContent = `${DEVTOOLS} { opacity: 0 !important; }`
  const color = Array.from(crypto.getRandomValues(new Uint8Array(3))) as Color
  const marker = createMarker(color)
  try {
    const element = componentId ? componentRegistry.get(componentId)?.element : undefined
    element?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    document.head.append(hide)
    document.body.append(marker)
    marker.showPopover?.()
    await waitForMarker(video, marker, color)
    const page = new DOMRect(0, 0, innerWidth, innerHeight)
    if (!element) return [crop(video, 'page', page)]
    const bounds = element.getBoundingClientRect()
    return [crop(video, 'page', page, bounds), crop(video, 'component', bounds)]
  } finally {
    hide.remove()
    marker.remove()
  }
}

/**
 * Video frames lag behind the page by an unknown time. Once this square shows
 * up in one, the devtools hidden along with it are gone, and it is this tab.
 */
function createMarker(color: Color): HTMLElement {
  const marker = document.createElement('div')
  // Shown above modal dialogs, which no z-index can reach.
  marker.popover = 'manual'
  marker.style.cssText = `all: initial; position: fixed; inset: 0 auto auto 0; z-index: 2147483647;
    width: ${MARKER_SIZE}px; height: ${MARKER_SIZE}px; background: rgb(${color.join()});`
  return marker
}

async function waitForMarker(video: HTMLVideoElement, marker: HTMLElement, color: Color): Promise<void> {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  const deadline = performance.now() + MARKER_TIMEOUT_MS
  // Resolves with the first frame, which a page that never repaints may not send.
  void video.play().catch(() => {})
  for (let poll = 0; performance.now() < deadline; poll++) {
    marker.style.opacity = poll % 2 ? '1' : '0.99'
    const center = MARKER_SIZE / 2 * video.videoWidth / innerWidth
    context.drawImage(video, center, center, 1, 1, 0, 0, 1, 1)
    const pixel = context.getImageData(0, 0, 1, 1).data
    if (color.every((value, index) => Math.abs(value - pixel[index]!) <= MARKER_TOLERANCE)) return
    await new Promise(resolve => setTimeout(resolve, POLL_MS))
  }
  throw new Error('The shared picture does not show this page. Share this tab.')
}

/** Cuts `rect` out of the current frame, drawing a box around `outline`. */
function crop(video: HTMLVideoElement, view: Screenshot['view'], rect: DOMRect, outline?: DOMRect): Screenshot {
  const scale = video.videoWidth / innerWidth
  const left = Math.max(0, rect.left - PADDING)
  const top = Math.max(0, rect.top - PADDING)
  const width = Math.min(innerWidth, rect.right + PADDING) - left
  const height = Math.min(innerHeight, rect.bottom + PADDING) - top
  if (width <= 0 || height <= 0) throw new Error('This component is not visible in the page.')

  const canvas = document.createElement('canvas')
  const output = Math.min(scale, MAX_SIDE / Math.max(width, height))
  canvas.width = Math.round(width * output)
  canvas.height = Math.round(height * output)
  const context = canvas.getContext('2d')!
  context.scale(output, output)
  context.drawImage(video, left * scale, top * scale, width * scale, height * scale, 0, 0, width, height)
  // Covers the marker with the pixels next to it, edges included.
  const size = MARKER_SIZE + 1
  context.drawImage(video, size * scale, 0, size * scale, size * scale, -left, -top, size, size)
  if (outline) {
    context.strokeStyle = COLORS.uncovered.stroke
    context.lineWidth = OUTLINE_WIDTH
    const gap = OUTLINE_WIDTH / 2
    context.strokeRect(outline.left - left - gap, outline.top - top - gap, outline.width + gap * 2, outline.height + gap * 2)
  }
  return { view, mimeType: 'image/png', data: canvas.toDataURL('image/png').split(',')[1]! }
}
