/**
 * `withStorybookDevtools` runs inside next.config's module graph while the
 * routes run inside compiled route handlers: two module instances that share
 * state through this `globalThis` singleton, as `@devframes/next` does.
 */
import * as path from 'pathe'
import {
  createHostState,
  createStoryIndexService,
  type ChDiagnostics,
  type StoryIndexService,
  type StorybookDevframeState,
} from '@storybook/experimental-devtools/internal'
import type { ResolvedNextComponentHighlighterOptions } from './options'
import { PersistedComponentMap } from './persisted-component-map'

export interface StorybookDevtoolsNextGlobalState {
  resolvedOptions: ResolvedNextComponentHighlighterOptions | null
  state: StorybookDevframeState
  diagnostics: ChDiagnostics | null
  /**
   * Lazily built on first access (see `getStoryIndexService` below) — `null`
   * until then. Kept on the `globalThis` singleton because
   * `withStorybookDevtools` and `createStorybookDevtoolsRoute` are separate
   * module instances within a process: sharing through it means one index
   * per process rather than one per module instance. It does not cross
   * process boundaries — see `PersistedComponentMap` for state that
   * has to.
   */
  storyIndexService: StoryIndexService | null
  /**
   * Resolved sidecar port per hub `base`, memoised so Next's dev-time route
   * re-evaluation probes ports once rather than on every request — same
   * reasoning as `@devframes/next`'s own `nextDevframeHub` registry.
   */
  sidecarPortByBase: Map<string, Promise<number>>
}

const GLOBAL_STATE_KEY = '__storybookDevtoolsNextGlobalState__'

export function getGlobalState(): StorybookDevtoolsNextGlobalState {
  const g = globalThis as unknown as Record<
    string,
    StorybookDevtoolsNextGlobalState | undefined
  >
  let existing = g[GLOBAL_STATE_KEY]
  if (!existing) {
    existing = {
      resolvedOptions: null,
      state: createHostState(
        new PersistedComponentMap(
          path.join(
            process.cwd(),
            '.next',
            'cache',
            'storybook-devtools',
            'coverage-manifest.json',
          ),
        ),
      ),
      diagnostics: null,
      storyIndexService: null,
      sidecarPortByBase: new Map(),
    }
    g[GLOBAL_STATE_KEY] = existing
  }
  return existing
}

/**
 * Lazily builds (once per `globalThis` singleton) the story index service
 * for the Next host, memoised on `StorybookDevtoolsNextGlobalState`. Its
 * logger reads `debugMode` off that same global state at call time, so the
 * service behaves the same whichever module instance builds it first.
 */
export function getStoryIndexService(
  globalState: StorybookDevtoolsNextGlobalState,
): StoryIndexService {
  if (!globalState.storyIndexService) {
    globalState.storyIndexService = createStoryIndexService({
      cwd: process.cwd(),
      logDebug: (...args) => {
        if (globalState.resolvedOptions?.debugMode) {
          console.log('[component-highlighter]', ...args)
        }
      },
    })
  }
  return globalState.storyIndexService
}
