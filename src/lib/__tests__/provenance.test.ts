import { describe, expect, it } from 'vitest'
import { provenanceText } from '../provenance'
import { RecCard } from '../schemas'
import fixture from './fixtures/rec_card.v1.json'

describe('provenanceText', () => {
  it('describes a pipeline record', () => {
    const card = RecCard.parse(fixture)
    const now = Date.parse('2026-12-07T16:00:00Z')
    const t = provenanceText(card, now)
    expect(t).toContain('From agent consensus')
    expect(t).toContain('leader book')
    expect(t).toContain('run run-0001')
    expect(t).toMatch(/market data .*2/)
  })

  it('says so when a record has no provenance', () => {
    expect(provenanceText({ book: 'agent', provenance: undefined })).toContain('not recorded')
  })
})
