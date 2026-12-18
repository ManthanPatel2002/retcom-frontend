import { describe, expect, it } from 'vitest'
import { Calibration, DataQuality, Jobs, Opportunities, SystemHealth } from '../schemas'

// Shapes mirror backend responses (backend tests: test_scanner_api, test_system_jobs_api,
// test_calibration_api). Values here are test inputs, not market data.
const opp = {
  id: '6f1c2a9e-3b7d-4c1e-9a2f-0d4b8e7c5a31', strategy_id: 'tech_52wk_breakout', strategy_version: 1,
  agent: 'technical-trader', style: 'swing', symbol: 'INFY', side: 'buy', state: 'confirmed',
  setup_day: '2026-12-17', last_seen_day: '2026-12-17', trigger: null, trigger_level: '1520.50000000',
  entry: '1521.20000000', stop: '1490.00000000', targets: [{ price: '1583.60', pct_qty: 50 }],
  valid_until: null, reasons: ['52-week-high breakout'], rec_id: null,
  updated_at: '2026-12-18T11:00:00+00:00', closed_at: null,
}

describe('market-intelligence payloads', () => {
  it('parses opportunities and refuses an unknown state', () => {
    expect(Opportunities.safeParse({ total: 1, items: [opp], active_by_state: { confirmed: 1 } }).success).toBe(true)
    expect(Opportunities.safeParse({ total: 1, items: [{ ...opp, state: 'bought' }], active_by_state: {} }).success).toBe(false)
  })
  it('parses system health with unavailable sections (old database)', () => {
    const off = { available: false }
    const h = {
      generated_at: '2026-12-18T11:00:00+00:00', trading_mode: 'paper', host: { available: false },
      queue: off, workers: off, scanner: off, backtests: off, providers: off, coverage: off,
    }
    expect(SystemHealth.safeParse(h).success).toBe(true)
    expect(SystemHealth.safeParse({ ...h, trading_mode: 'live' }).success).toBe(false)
  })
  it('parses jobs and calibration', () => {
    const job = {
      id: 1, kind: 'backtest', klass: 'backtest', priority: 50, status: 'queued', progress: 0, progress_note: '',
      attempts: 0, max_attempts: 3, payload: { strategy_id: 'tech_pullback' }, result: {}, error: null,
      requested_by: 'api:1', cancel_requested: false, created_at: null, run_after: null, started_at: null, finished_at: null,
    }
    expect(Jobs.safeParse({ available: true, items: [job] }).success).toBe(true)
    expect(Jobs.safeParse({ available: true, items: [{ ...job, status: 'exploded' }] }).success).toBe(false)
    const band = { band: 'high', n: 31, wins: 18, status: 'calibrated', win_rate: '0.5806', ci_low: '0.4073', ci_high: '0.7348', mean_score: '71.0000' }
    const rep = { scope: 'all', created_at: '2026-12-18T11:00:00+00:00', source: 'paper_closed', n: 31, wins: 18, status: 'calibrated', bands: [band], note: '' }
    expect(Calibration.safeParse({ available: true, min_n: 30, items: [rep] }).success).toBe(true)
  })
})

// Mirrors backend test_detail_data_quality_from_coverage_and_stale_inputs (test inputs, not market data).
describe('rec detail data_quality', () => {
  const bars = {
    status: 'ok', years: '9.80', first_date: '2016-01-04', last_date: '2026-12-04', gaps: 0,
    source: 'hist.candles_1d', refreshed_at: '2026-12-18T12:00:00+00:00',
  }
  it('accepts measured and not-measured coverage', () => {
    const dq = DataQuality.parse({ coverage: { bars_1d: bars, fundamentals: null }, stale_inputs: ['quotes'] })
    expect(dq.coverage.bars_1d?.years).toBe('9.80')
    expect(dq.coverage.fundamentals).toBeNull()
  })
  it('rejects an unknown coverage status', () => {
    expect(() => DataQuality.parse({ coverage: { bars_1d: { ...bars, status: 'great' }, fundamentals: null }, stale_inputs: [] })).toThrow()
  })
})
