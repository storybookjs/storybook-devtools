import type { FrameworkBundlerConfig, FrameworkConfig } from '../../kernel/framework'

const EMPTY: Required<FrameworkBundlerConfig> = { alias: {}, optimizeDeps: [], dedupe: [] }

export function resolveFrameworkBundlerConfig(
  framework: FrameworkConfig,
  appRoot: string,
  logDebug: (...args: unknown[]) => void,
): Required<FrameworkBundlerConfig> {
  const config = framework.bundlerConfig?.({ appRoot, logDebug })
  return { ...EMPTY, ...config }
}
