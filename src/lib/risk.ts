// Risk on trade = |entry − stop| × qty × multiplier (INR). Compared with equity × risk-per-trade %
// (knowledge 05-technical-analysis/risk-management-position-sizing.md: 0.5–1% per trade).
import { type Dec, dec, div, mul, mulInt } from './decimal'

export type TradeRisk = { risk: Dec; pctOfEquity: Dec | null; limit: Dec | null; over: boolean }

export function tradeRisk(
  entry: Dec,
  stop: string,
  qty: number,
  multiplier: string,
  equity: string | null | undefined,
  riskPct: string | null | undefined,
): TradeRisk | null {
  if (!/^\d+(\.\d+)?$/.test(stop) || entry <= 0n || qty <= 0) return null
  const s = dec(stop)
  if (s <= 0n) return null
  const dist = entry > s ? entry - s : s - entry
  const risk = mul(mulInt(dist, qty), dec(multiplier))
  const eq = equity ? dec(equity) : 0n
  if (eq <= 0n) return { risk, pctOfEquity: null, limit: null, over: false }
  const pctOfEquity = div(mulInt(risk, 100), eq)
  const limit = riskPct ? div(mul(eq, dec(riskPct)), dec('100')) : null
  return { risk, pctOfEquity, limit, over: limit !== null && risk > limit }
}
