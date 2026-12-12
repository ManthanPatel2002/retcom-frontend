import { describe, expect, it } from 'vitest'
import { RecCard } from '../schemas'

describe('recommendation validation label', () => {
  it('accepts only validated / unvalidated', () => {
    const shape = RecCard.shape.validation
    expect(shape.parse('validated')).toBe('validated')
    expect(shape.parse('unvalidated')).toBe('unvalidated')
    expect(shape.parse(undefined)).toBeUndefined() // older API: the badge shows "unvalidated"
    expect(() => shape.parse('approved')).toThrow()
  })
})
