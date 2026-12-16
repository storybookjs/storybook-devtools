import { describe, expect, it } from 'vitest'
import {
  assertStorybookPeer,
  compareVersions,
  loadStorybookInternal,
  parseVersionFloor,
  storybookPeerProblem,
} from './storybook-peer'

describe('storybook peer check', () => {
  it('parses the floor of a caret or >= range', () => {
    expect(parseVersionFloor('^11.0.0')).toBe('11.0.0')
    expect(parseVersionFloor('>=11.0.0')).toBe('11.0.0')
    expect(parseVersionFloor('>= 11.2.0')).toBe('11.2.0')
    expect(parseVersionFloor(undefined)).toBeUndefined()
  })

  it('keeps the prerelease of a floor', () => {
    expect(parseVersionFloor('^11.1.0-alpha.2')).toBe('11.1.0-alpha.2')
    expect(storybookPeerProblem('11.1.0-alpha.1', '^11.1.0-alpha.2', 'pkg')).toContain(
      'Upgrade storybook to 11.1.0-alpha.2 or newer',
    )
    expect(storybookPeerProblem('11.1.0-alpha.2', '^11.1.0-alpha.2', 'pkg')).toBeNull()
    expect(storybookPeerProblem('11.1.0', '^11.1.0-alpha.2', 'pkg')).toBeNull()
  })

  const range = '^11.0.0'

  it('declares a peer range that starts at Storybook 11 stable', async () => {
    const own = (await import('../../package.json')).default as {
      peerDependencies: Record<string, string>
    }
    expect(own.peerDependencies['storybook']).toBe(range)
  })

  it('compares x.y.z versions numerically', () => {
    expect(compareVersions('11.0.0', '11.0.0')).toBe(0)
    expect(compareVersions('11.10.0', '11.6.0')).toBeGreaterThan(0)
    expect(compareVersions('10.9.9', '11.0.0')).toBeLessThan(0)
  })

  it('orders a prerelease before its release and after lower releases', () => {
    expect(compareVersions('11.0.0-alpha.1', '11.0.0')).toBeLessThan(0)
    expect(compareVersions('11.1.0-alpha.2', '11.0.6')).toBeGreaterThan(0)
    expect(compareVersions('11.0.0-alpha.1', '11.0.0-alpha.1')).toBe(0)
    expect(compareVersions('11.0.0-alpha.2', '11.0.0-alpha.10')).toBeLessThan(0)
    expect(compareVersions('11.0.0-alpha.1', '11.0.0-beta.0')).toBeLessThan(0)
  })

  it('names the peer requirement when storybook is missing', () => {
    expect(storybookPeerProblem(undefined, range, 'pkg')).toContain(
      'storybook ^11.0.0',
    )
  })

  it.each(['11.0.0', '11.0.6', '11.1.0-alpha.2', '11.3.0'])(
    'accepts storybook %s against the declared range',
    (version) => {
      expect(storybookPeerProblem(version, range, 'pkg')).toBeNull()
    },
  )

  it.each(['10.6.3', '11.0.0-alpha.1', '11.0.0-rc.0', '9.1.20'])(
    'rejects storybook %s against the declared range and names the floor',
    (version) => {
      const problem = storybookPeerProblem(version, range, 'pkg')
      expect(problem).toContain(`storybook ${version} is installed`)
      expect(problem).toContain('Upgrade storybook to 11.0.0 or newer')
    },
  )

  it('passes against this repo and loads an internal subpath synchronously', () => {
    expect(() => assertStorybookPeer()).not.toThrow()
    const csfTools = loadStorybookInternal<{ loadCsf: unknown }>(
      'csf-tools',
    )
    expect(typeof csfTools.loadCsf).toBe('function')
    expect(loadStorybookInternal('csf-tools')).toBe(csfTools)
  })
})
