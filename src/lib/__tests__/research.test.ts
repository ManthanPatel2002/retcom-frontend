import { describe, expect, it } from 'vitest'
import { isLive, num, pollMs, startState, summaryLine, winRateText } from '../research'
import { ResearchCurrent, ResearchDetail, ResearchEvents, ResearchTest } from '../schemas'
import backtest from './fixtures/research_backtest.v1.json'
import fixture from './fixtures/research_session.v1.json'

// The fixture is the real output of stock-market research/view.py for a test session with fake
// models and fake prices (tests/research/world.py). The numbers are test inputs, not market data.
const market = { phase: 'market_open', label: 'Market open', session_day: '2026-12-17', calendar_note: '', watchlist_reason: '' }
const head = Object.fromEntries(Object.keys(ResearchCurrent.shape.session.unwrap().shape).map((k) => [k, (fixture.session as Record<string, unknown>)[k]]))
const cur = (over: Record<string, unknown> = {}, rest: Record<string, unknown> = {}) =>
  ResearchCurrent.parse({ session: { ...head, ...over }, worker_alive: true, market, ...rest })

describe('research payloads', () => {
  it('parses a whole session and knows every top-level field', () => {
    const d = ResearchDetail.parse(fixture.session)
    expect(d.agents).toHaveLength(5)
    expect(d.hypotheses.map((h) => h.status)).toEqual(['backlog', 'failed'])
    const known = new Set(Object.keys(ResearchDetail.shape))
    expect(Object.keys(fixture.session).filter((k) => !known.has(k))).toEqual([])
    expect(ResearchEvents.parse({ items: fixture.events }).items.length).toBeGreaterThan(5)
  })
  it('parses the full output of a real backtest (tech_pullback, stored prices, gates failed)', () => {
    const t = ResearchTest.parse(backtest)
    expect(t.passed).toBe(false)
    expect(t.out_of_sample.deflated_sharpe?.verdict).toBe('fail')
    expect(winRateText(t.out_of_sample)).toBe('49% of 200 trades (95% range 42%–56%)')
    expect(Object.keys(t.in_sample.extended?.regimes ?? {})).toEqual(['down', 'range', 'up'])
  })
  it('accepts a session that has just started (empty summary)', () => {
    expect(cur({ status: 'running', summary: {}, finished_at: null }).session?.summary).toEqual({})
  })
  it('refuses unknown states and impossible progress', () => {
    expect(() => cur({ status: 'guessing' })).toThrow()
    expect(() => cur({ progress: 140 })).toThrow()
  })
})

describe('start button', () => {
  it('is ready when nothing has run yet', () => {
    const s = startState(ResearchCurrent.parse({ session: null, worker_alive: true, market }), true, false)
    expect(s).toEqual({ text: 'Start researching', disabled: false, note: '', tone: '' })
  })
  it('shows the server progress and blocks a second start', () => {
    const s = startState(cur({ status: 'running', progress: 42 }), true, false)
    expect([s.text, s.disabled]).toEqual(['Researching… 42%', true])
    expect(startState(cur({ status: 'cancelling' }), true, false).disabled).toBe(true)
    expect(startState(cur(), true, true)).toMatchObject({ text: 'Starting…', disabled: true })
  })
  it('can start again after any finished session', () => {
    for (const status of ['completed', 'partial', 'failed', 'cancelled'])
      expect(startState(cur({ status }), true, false)).toMatchObject({ text: 'Start new research', disabled: false })
  })
  it('says why nothing will happen', () => {
    expect(startState(cur({}, { worker_alive: false }), true, false)).toMatchObject({ tone: 'bad', disabled: false })
    expect(startState(cur({ status: 'queued' }, { worker_alive: false }), true, false).note).toContain('worker')
    expect(startState(cur({}, { market: { ...market, watchlist_reason: 'Weekend.' } }), true, false).note).toBe('Weekend.')
    expect(startState(cur(), false, false)).toMatchObject({ disabled: true, note: 'Only an admin can start research.' })
    expect(startState(undefined, true, false).disabled).toBe(true)
  })
})

describe('research text', () => {
  it('polls fast only while a session is live', () => {
    expect([pollMs('running'), pollMs('queued'), pollMs('completed'), pollMs(undefined)]).toEqual([3000, 3000, 60000, 60000])
    expect(isLive('partial')).toBe(false)
  })
  it('never shows a win rate without its sample and range', () => {
    expect(winRateText({ trades: 25, win_rate: 0.52, win_rate_ci95: [0.33, 0.7] })).toBe('52% of 25 trades (95% range 33%–70%)')
    expect(winRateText({})).toBe('no trades')
  })
  it('keeps missing numbers missing', () => {
    expect([num(null), num(undefined), num(0)]).toEqual(['–', '–', '0.00'])
    expect(summaryLine(cur().session!)).toContain('5/5 agents')
    expect(summaryLine(cur({ summary: {} }).session!)).toBe('')
  })
})
