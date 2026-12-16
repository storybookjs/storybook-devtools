import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getSbTokenStyles, CODE_ICON, MENU_CODE_ICON, EYE_ICON, MENU_EYE_ICON, editInitialText } from './index'

describe('shared UI', () => {
  it('uses the document tokens unchanged inside shadow roots', () => {
    const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')
    expect(getSbTokenStyles()).toBe(css.replaceAll(':root', ':host'))
    expect(getSbTokenStyles()).toContain('@media (prefers-color-scheme: dark)')
    expect(getSbTokenStyles()).toContain('--sb-color-brand: #FF4785;')
    expect(getSbTokenStyles()).toContain('--sb-syntax-string: rgb(233, 63, 59);')
  })

  it('preserves the icon dimensions of both surfaces', () => {
    expect(MENU_CODE_ICON).toBe(CODE_ICON.replace('width="12" height="12"', 'width="14" height="14"'))
    expect(MENU_EYE_ICON).toBe(EYE_ICON.replace('width="12" height="12"', 'width="14" height="14"'))
  })

  it('preserves the editor input seeds', () => {
    expect(editInitialText('hello', 'string')).toBe('hello')
    expect(editInitialText(7, 'number')).toBe('7')
    expect(editInitialText(true, 'boolean')).toBe('true')
    expect(editInitialText(false, 'boolean')).toBe('false')
    expect(editInitialText({ iso: '2026-05-18T00:00:00.000Z' }, 'date')).toBe('2026-05-18T00:00:00.000Z')
    expect(editInitialText({ a: 1 }, 'json')).toBe('{\n  "a": 1\n}')
    expect(editInitialText(undefined, 'json')).toBe('null')
  })
})
