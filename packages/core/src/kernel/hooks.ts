import { createHooks, type Hookable } from 'hookable'
import type { CreateStorybookDevframeDeps } from './context'
import type { DevtoolsModule } from './module'

export interface DevtoolsHooks {
  /** A story file was created or appended to on disk. */
  'story:written': (
    event: { filePath: string },
    host: CreateStorybookDevframeDeps,
  ) => void | Promise<void>
  /** The dev server is shutting down; release processes it owns. */
  'host:close': () => void | Promise<void>
}

export type DevtoolsHookable = Hookable<DevtoolsHooks>

/** One hook registry per host, with every module's `hooks` registered once. */
export function createHostHooks(modules: readonly DevtoolsModule[]): DevtoolsHookable {
  const hooks = createHooks<DevtoolsHooks>()
  for (const module of modules) {
    if (module.hooks) hooks.addHooks(module.hooks)
  }
  return hooks
}
