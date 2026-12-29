import { describe, expect, it } from 'vitest'
import { parseFrames } from '../client'
import { ideaQuestions, incomingQuestion, ladder, segments, writerNotice } from '../format'
import { abort, newTurn, reduce, type TurnView } from '../reducer'
import { type AdvisorEvent, ChatQuota } from '../schemas'
import fixture from './fixtures/advisor_event.v1.json'

const frame = (e: object): string => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`

describe('SSE frames', () => {
  it('parses frames split at any byte and keeps the rest', () => {
    const text = frame(fixture.events.meta) + frame(fixture.events.delta) + frame(fixture.events.done)
    for (const cut of [1, 17, 60, text.length - 5]) {
      const a = parseFrames(text.slice(0, cut))
      const b = parseFrames(a.rest + text.slice(cut) + '\n\n')
      expect([...a.events, ...b.events].map((e) => e.type)).toEqual(['meta', 'delta', 'done'])
    }
  })

  it('drops frames that are not JSON or fail the schema', () => {
    const r = parseFrames('data: {oops\n\n' + frame({ type: 'validation', verdict: 'buy' }) + frame(fixture.events.delta))
    expect(r.events.map((e) => e.type)).toEqual(['delta'])
    expect(r.dropped).toBe(2)
  })
})

function play(events: object[]): TurnView {
  let t = newTurn('q')
  for (const e of events) t = reduce(t, e as AdvisorEvent)
  return t
}

describe('turn reducer', () => {
  const running = fixture.events.agent_status // fundamental · running
  const finished = fixture.statuses.find((s) => s.type === 'agent_status')!

  it('builds the turn from the real stream', () => {
    const t = play([fixture.events.meta, fixture.events.plan, running, finished, fixture.events.validation,
      fixture.events.delta, fixture.events.cards, fixture.events.citations, fixture.events.done])
    expect(t.phase).toBe('done')
    expect(t.verdict).toBe('conditional')
    expect(t.text).toBe(fixture.events.done.final_text) // final text is authoritative
    expect(t.steps.find((s) => s.id === 's2')?.status).toBe('insufficient_data')
    expect(t.citations[0]?.id).toBe('E1')
  })

  it('never moves a finished step back to running', () => {
    const t = play([fixture.events.plan, finished, running])
    expect(t.steps.find((s) => s.id === 's2')?.status).toBe('insufficient_data')
  })

  it('marks unfinished steps as stopped, never done, on error or Stop', () => {
    const t = play([fixture.events.plan, running, fixture.events.error])
    expect(t.phase).toBe('error')
    expect(t.steps.every((s) => s.status !== 'running' && s.status !== 'ok')).toBe(true)
    const s = abort(play([fixture.events.plan, running]), 'Stopped.')
    expect(s.steps.find((x) => x.id === 's2')?.status).toBe('cancelled')
    expect(abort(play([fixture.events.done]), 'x').phase).toBe('done')
  })

  it('ignores events after done', () => {
    const t = play([fixture.events.done, fixture.events.delta])
    expect(t.text).toBe(fixture.events.done.final_text)
  })
})

describe('formatting', () => {
  it('links only known citation ids', () => {
    const s = segments('Price 177.75 [E1], bad [E9].', new Set(['E1']))
    expect(s).toEqual([
      { type: 'text', text: 'Price 177.75 ' },
      { type: 'cite', id: 'E1' },
      { type: 'text', text: ', bad [E9].' },
    ])
  })

  it('places stop, zone and targets on one scale with exact decimals', () => {
    const l = ladder('168.60', '175.00', '176.75', ['190.50', '197.80'])
    expect(l?.stop).toBe(0)
    expect(l?.targets.at(-1)).toBe(100)
    expect(l?.entryLow).toBeCloseTo(21.9178, 3)
    expect(ladder('100', '90', '95', ['80'])).toBeNull()
  })
})

describe('why there is no AI answer', () => {
  const quota = ChatQuota.parse({
    configured: true, provider: 'openrouter', model: 'm', writer: 'ready', ai_requests_today: 25, ai_requests_limit: 25,
    ai_resets_at: '2026-12-30T00:00:00+00:00', used_today: 3, daily_limit: 50, budget_left: true,
  })
  it('says nothing when the writer works', () => expect(writerNotice(quota)).toBeNull())
  it('names the real reason', () => {
    expect(writerNotice({ ...quota, writer: 'no_key' })).toContain('OPENROUTER_API_KEY')
    expect(writerNotice({ ...quota, writer: 'limit' })).toMatch(/25\/25.*05:30 IST/)
    expect(writerNotice({ ...quota, writer: 'busy' })).toContain('busy')
  })
})

describe('a question that comes with the page', () => {
  it('sends only what the user typed in the app; a link just fills the box', () => {
    const link = new URLSearchParams('style=swing&ask=Buy%20TCS%3F')
    expect(incomingQuestion({ ask: ' What is RSI? ' }, link)).toEqual({ text: 'What is RSI?', send: true })
    expect(incomingQuestion(null, link)).toEqual({ text: 'Buy TCS?', send: false })
  })
  it('ignores empty or odd values', () => {
    for (const s of [null, undefined, 'x', { ask: 5 }, { ask: '  ' }]) expect(incomingQuestion(s, new URLSearchParams())).toBeNull()
  })
})

it('quick questions name the open idea', () => {
  const qs = ideaQuestions('TCS', 'IT', 'buy')
  expect(qs).toHaveLength(3)
  expect(qs.every((x) => x.q.includes('TCS'))).toBe(true)
})
