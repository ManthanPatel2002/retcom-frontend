import { describe, expect, it } from 'vitest'
import { Scoreboard } from '../schemas'

const bt = { trades: 60, avg_r: '0.10', profit_factor: '1.38', max_drawdown_pct: '6.10', win_rate_pct: null }
const version = {
  version: 1, status: 'paper', validation: 'unvalidated', since: '2026-12-29T06:00:00+00:00', note: '', params: { hold: '20' },
  gates_passed: false, synthetic: false, backtest: bt, wide: null, real_options: { backtest: bt, holds: false },
  paper: { closed: 0, open: 1, wins: 0, win_rate_pct: null, avg_r: null, net_inr: '0.00', last_exit_at: null },
  light: 'wait', reading: 'Too early to judge',
}
const board = {
  as_of: '2026-12-29T06:00:00+00:00',
  items: [{ strategy_id: 'tech_pullback', agent: 'technical-trader', agent_name: 'Technical Trader', horizon: 'swing', instrument: 'equity', timeframe: '1d', versions: [version] }],
  decisions: [{ strategy_id: 'tech_pullback', current: 1, version: 2, status: 'candidate', code: 'try_on_paper', text: 'x' }],
  loop: { scans: { intraday: { at: null, ideas: 0, taken: 0, without_data: 0 }, daily: { at: null, ideas: 0, taken: 0, without_data: 1 } }, option_chain: { last_at: null, rows_today: 0 } },
  totals: { strategies_on_paper: 1, closed_trades: 0, open_trades: 1, net_inr: '0.00' },
  rules: { min_trades: 30, min_days: 20 },
}

describe('Scoreboard', () => {
  it('accepts the server shape', () => {
    expect(Scoreboard.parse(board).items[0]?.versions[0]?.light).toBe('wait')
  })
  it('refuses an unknown light or a money value that is not text', () => {
    const bad = (v: object) => ({ ...board, items: [{ ...board.items[0], versions: [{ ...version, ...v }] }] })
    expect(Scoreboard.safeParse(bad({ light: 'great' })).success).toBe(false)
    expect(Scoreboard.safeParse(bad({ paper: { ...version.paper, net_inr: 12 } })).success).toBe(false)
  })
})
