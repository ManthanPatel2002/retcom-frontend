import { describe, expect, it } from 'vitest'
import { AdvisorEvent, EVENT_SHAPES, TradePlan } from '../schemas'
import fixture from './fixtures/advisor_event.v1.json'

// Byte-identical copy of backend tests/contracts/advisor_event.v1.json, made from a real chat
// stream (backend tests/v1/test_advisor_event_contract.py checks the copy matches).
const all = [...Object.values(fixture.events), ...fixture.statuses]

describe('advisor-event.v1 contract', () => {
  it('parses every event in the backend fixture', () => {
    for (const e of all) expect(AdvisorEvent.safeParse(e).success, JSON.stringify(e).slice(0, 80)).toBe(true)
    expect(fixture.sequence).toEqual(['meta', 'plan', 'validation', 'cards', 'citations', 'done'])
  })

  it('knows every top-level field the backend sends', () => {
    for (const e of all) {
      const shape = EVENT_SHAPES[e.type as keyof typeof EVENT_SHAPES]
      expect(shape, e.type).toBeDefined()
      const known = new Set(Object.keys(shape.shape))
      expect(Object.keys(e).filter((k) => !known.has(k)), e.type).toEqual([])
    }
  })

  it('reads the real trade plan card', () => {
    const cards = AdvisorEvent.parse(fixture.events.cards)
    if (cards.type !== 'cards') throw new Error('not cards')
    const plan = cards.cards.find((c) => c.kind === 'trade_plan')
    const p = TradePlan.parse(plan?.data)
    expect(p.verdict).toBe('conditional')
    expect(Number(p.stop) < Number(p.entry_zone[0])).toBe(true)
    expect(p.quote_live).toBe(false)
  })

  it('is tolerant of additions and strict on values', () => {
    const extra = { ...fixture.events.done, new_field: 1 }
    expect(AdvisorEvent.safeParse(extra).success).toBe(true)
    expect(AdvisorEvent.safeParse({ ...fixture.events.validation, verdict: 'buy_now' }).success).toBe(false)
    expect(AdvisorEvent.safeParse({ ...fixture.events.agent_status, status: 'done' }).success).toBe(false)
    expect(AdvisorEvent.safeParse({ type: 'mystery' }).success).toBe(false)
  })
})
