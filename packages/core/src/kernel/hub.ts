/**
 * Hub-level surfaces (docks, commands, terminals, messages, diagnostics).
 *
 * `DevframeHubContext` (from `@devframes/hub`) is the shape every bundler
 * kit's context is built on, so this runs unchanged under any host.
 */
import type { DevframeHubContext } from '@devframes/hub'
import {
  registerInstrumentationDiagnostics,
  type ChDiagnostics,
} from '../instrumentation/diagnostics'
import { getStorybookDevframeContext } from './context'
import { registerStorybookDocks, type DockClientScript } from './dock-group'

export interface StorybookHubSetupOptions {
  /** Dock ID of the component inspector. */
  devtoolsDockId: string
  /**
   * Client script for the Storybook docks. Vite hosts pass the bare
   * package specifier (resolved via the host's clientModuleResolution
   * template); other hosts pass a URL path to a served self-contained
   * bundle.
   */
  dockClientScript: DockClientScript
}

/**
 * Registers instrumentation diagnostics and the Storybook docks, then runs
 * every module's `setupHub`. Excludes the Vite-only `clientModuleResolution` pre-seed,
 * which stays with the Vite builder.
 */
export function registerStorybookHubSurfaces(
  ctx: DevframeHubContext,
  options: StorybookHubSetupOptions,
): { diagnostics: ChDiagnostics | null } {
  const host = getStorybookDevframeContext(ctx)
  const diagnostics = registerInstrumentationDiagnostics(ctx)
  registerStorybookDocks(ctx, {
    modules: host.modules,
    inspectorDockId: options.devtoolsDockId,
    clientScript: options.dockClientScript,
    agents: host.agents,
    agentSettings: !!host.agentRegistry,
  })
  for (const module of host.modules) {
    module.setupHub?.({ ctx, host })
  }
  return { diagnostics }
}
