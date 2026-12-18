import { describe, expect, it } from 'vitest'
import { Notifications, OpportunityEvent } from '../schemas'
import fixture from './fixtures/opportunity_event.v1.json'

// The fixture is a byte-identical copy of stock-market tests/contracts/opportunity_event.v1.json
// (checked there by test_opportunity_events.py::test_frontend_copy_is_identical).
describe('opportunity-event.v1 contract', () => {
  it('parses every golden event', () => {
    for (const e of fixture) expect(OpportunityEvent.safeParse(e).success).toBe(true)
  })
  it('refuses unknown keys, bad states and exponent numbers', () => {
    const base = fixture[1]
    for (const bad of [{ extra: 1 }, { to_state: 'bought' }, { entry: '1e3' }, { side: 'BUY' }]) {
      expect(OpportunityEvent.safeParse({ ...base, ...bad }).success).toBe(false)
    }
  })
})

describe('notifications payload', () => {
  it('parses an inbox page and rejects unknown kinds', () => {
    const item = {
      id: 1, kind: 'opportunity', severity: 'info', title: 'INFY: confirmed (Buy)', body: 'x',
      link: '/scanner', entity_type: 'opportunity', entity_id: 'abc', created_at: '2026-12-18T10:00:00+00:00', read_at: null,
    }
    expect(Notifications.safeParse({ items: [item], unread: 1 }).success).toBe(true)
    expect(Notifications.safeParse({ items: [{ ...item, kind: 'spam' }], unread: 1 }).success).toBe(false)
  })
})
