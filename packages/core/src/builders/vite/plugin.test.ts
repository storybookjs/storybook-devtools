import * as path from 'pathe'
import type { ResolvedConfig, Plugin, UserConfig } from 'vite'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fixtureFramework } from '../../../tests/fixtures/framework'

const createStoryIndexServiceMock = vi.fn((_options: unknown) => ({
  cwd: '',
  project: Promise.resolve(null),
  getIndex: vi.fn(),
  invalidate: vi.fn(),
}))

vi.mock('../../features/story-index/service', () => ({
  createStoryIndexService: (options: unknown) =>
    createStoryIndexServiceMock(options),
}))

describe('storybookDevtools', () => {
  beforeEach(() => {
    createStoryIndexServiceMock.mockClear()
  })

  it('resolves optimized client dependencies from the plugin in non-hoisted consumers', async () => {
    const { storybookDevtools } = await import('./plugin')
    const plugin = storybookDevtools({ framework: fixtureFramework })[0]!
    const configure = plugin.config as (config: UserConfig) => void
    const config: UserConfig = {}
    configure(config)
    for (const dependency of ['xstate', 'nanoevents', '@medv/finder', 'dom-accessibility-api']) {
      expect(config.optimizeDeps!.include).toContain(`@storybook/experimental-devtools > ${dependency}`)
      expect(config.optimizeDeps!.include).not.toContain(dependency)
    }
    expect(config.optimizeDeps!.include).toContain(
      'storybook/internal/csf/csf-utils',
    )
  })

  it('builds the story-index service from the resolved Vite root, not process.cwd()', async () => {
    const { storybookDevtools } = await import('./plugin')

    const monorepoAppRoot = path.resolve(process.cwd(), 'apps/storefront')
    expect(monorepoAppRoot).not.toBe(process.cwd())

    const plugins = storybookDevtools({ framework: fixtureFramework })
    const transformPlugin = plugins[0] as Plugin

    // No service built yet — the plugin factory runs before Vite resolves
    // `root`.
    expect(createStoryIndexServiceMock).not.toHaveBeenCalled()

    const configResolved = transformPlugin.configResolved as (
      config: ResolvedConfig,
    ) => void
    configResolved({
      root: monorepoAppRoot,
      command: 'serve',
      base: '/',
    } as unknown as ResolvedConfig)

    expect(createStoryIndexServiceMock).toHaveBeenCalledTimes(1)
    expect(createStoryIndexServiceMock).toHaveBeenCalledWith(
      expect.objectContaining({ cwd: monorepoAppRoot }),
    )
  })

  it('runs host:close when the dev server closes', async () => {
    const { createServer } = await import('vite')
    const { storybookDevtools } = await import('./plugin')
    const onClose = vi.fn()
    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      server: { middlewareMode: true, ws: false },
      optimizeDeps: { noDiscovery: true, include: [] },
      plugins: storybookDevtools({
        framework: fixtureFramework,
        modules: [{ name: 'test', hooks: { 'host:close': onClose } }],
      }),
    })
    expect(onClose).not.toHaveBeenCalled()
    await server.close()
    expect(onClose).toHaveBeenCalled()
  })
})
