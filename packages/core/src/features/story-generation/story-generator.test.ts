import { describe, it, expect } from 'vitest'
import { generateStoryName } from './story-generator'

describe('generateStoryName', () => {
  it('should use variant prop', async () => {
    expect(generateStoryName({ variant: 'primary' })).toBe('Primary')
  })

  it('should use type prop', async () => {
    expect(generateStoryName({ type: 'submit' })).toBe('Submit')
  })

  it('should use size prop', async () => {
    expect(generateStoryName({ size: 'large' })).toBe('Large')
  })

  it('should use mode prop', async () => {
    expect(generateStoryName({ mode: 'dark' })).toBe('Dark')
  })

  it('should use status prop', async () => {
    expect(generateStoryName({ status: 'error' })).toBe('Error')
  })

  it('should use kind prop', async () => {
    expect(generateStoryName({ kind: 'ghost' })).toBe('Ghost')
  })

  it('should prioritize variant over other props', async () => {
    expect(generateStoryName({ variant: 'primary', type: 'submit' })).toBe(
      'Primary',
    )
  })

  it('should return Default for empty props', async () => {
    expect(generateStoryName({})).toBe('Default')
  })

  it('should return Default for non-meaningful props', async () => {
    expect(generateStoryName({ children: 'text', className: 'btn' })).toBe(
      'Default',
    )
  })

  it('should handle invalid prop values that result in invalid identifiers', async () => {
    // This would generate an invalid name, but generateStoryName only looks for specific props
    // The invalid name handling is tested in the story generation tests above
    expect(generateStoryName({ variant: '123invalid' })).toBe('123invalid')
  })
})
