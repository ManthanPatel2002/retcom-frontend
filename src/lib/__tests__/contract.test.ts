import { describe, expect, it } from 'vitest'
import { RecCard } from '../schemas'
import fixture from './fixtures/rec_card.v1.json'

// The fixture is a byte-identical copy of backend tests/contracts/rec_card.v1.json, produced from a
// real pipeline record (backend tests/v1/test_rec_contract.py checks the copy matches).
describe('rec-card.v1 contract', () => {
  it('parses the backend fixture', () => {
    const card = RecCard.parse(fixture)
    expect(card.validation).toBe('validated')
    expect(card.lifecycle).toEqual({ status: 'approved', validation: 'validated' })
    expect(card.provenance?.source).toBe('agents.consensus')
    expect(card.confidence_note).toContain('NOT a probability')
  })

  it('knows every field the backend sends', () => {
    const known = new Set(Object.keys(RecCard.shape))
    const unknown = Object.keys(fixture).filter((k) => !known.has(k))
    expect(unknown).toEqual([])
  })

  it('accepts a pre-provenance record with explicit nulls', () => {
    const old = {
      ...fixture,
      instrument_id: null,
      lifecycle: { status: null, validation: 'unvalidated' },
      provenance: Object.fromEntries(Object.keys(fixture.provenance).map((k) => [k, null])),
    }
    expect(RecCard.parse(old).provenance?.source).toBeNull()
  })

  it('rejects a malformed contract value', () => {
    expect(() => RecCard.parse({ ...fixture, lifecycle: { status: 'approved', validation: 'approved' } })).toThrow()
  })
})
