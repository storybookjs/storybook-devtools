import * as fs from 'fs'
import * as path from 'pathe'

/**
 * `transformedComponents` is written by the webpack transform in the compiler
 * process but read by the hub route handler, which Next may run in a separate
 * render-worker process — a `globalThis` singleton doesn't cross that
 * boundary. Persist through a manifest under `.next/cache`: the writer
 * flushes debounced on set, readers re-hydrate when the file changes.
 * Exported for tests.
 */
export class PersistedComponentMap extends Map<string, string> {
  private file: string
  private flushTimer: ReturnType<typeof setTimeout> | null = null
  private lastLoadedMtime = 0

  constructor(file: string) {
    super()
    this.file = file
  }

  override set(key: string, value: string): this {
    super.set(key, value)
    if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null
        try {
          // Merge the persisted entries first: on a warm webpack cache only
          // edited modules re-transform, so the in-memory map is a subset of
          // what the manifest already knows — writing it out unmerged would
          // shrink coverage to just the edited components.
          this.hydrate()
          fs.mkdirSync(path.dirname(this.file), { recursive: true })
          fs.writeFileSync(this.file, JSON.stringify([...super.entries()]))
        } catch {
          // best effort — coverage just stays partial
        }
      }, 250)
      this.flushTimer.unref?.()
    }
    return this
  }

  private hydrate(): void {
    try {
      const stat = fs.statSync(this.file)
      if (stat.mtimeMs <= this.lastLoadedMtime) return
      this.lastLoadedMtime = stat.mtimeMs
      const entries = JSON.parse(fs.readFileSync(this.file, 'utf-8')) as [
        string,
        string,
      ][]
      for (const [k, v] of entries) {
        if (!super.has(k)) super.set(k, v)
      }
    } catch {
      // no manifest yet
    }
  }

  override [Symbol.iterator](): MapIterator<[string, string]> {
    this.hydrate()
    return super[Symbol.iterator]()
  }

  override entries(): MapIterator<[string, string]> {
    this.hydrate()
    return super.entries()
  }

  override get size(): number {
    this.hydrate()
    return super.size
  }
}
