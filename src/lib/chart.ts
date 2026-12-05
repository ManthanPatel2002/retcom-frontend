// Chart helpers (display-only number conversion; no money maths).
import type { UTCTimestamp } from 'lightweight-charts'
import type { Tf } from './schemas'

export const IST_OFFSET = 19_800 // show IST wall-clock on the time axis
export const TF_MIN: Record<Tf, number> = { '1m': 1, '5m': 5, '15m': 15, '1h': 60, '1d': 1440 }
export const TF_DAYS: Record<Tf, number> = { '1m': 2, '5m': 5, '15m': 10, '1h': 45, '1d': 400 }
export type IndicatorKey = 'ema20' | 'ema50' | 'vwap' | 'rsi14'
export const INDICATOR_LABEL: Record<IndicatorKey, string> = {
  ema20: 'EMA 20',
  ema50: 'EMA 50',
  vwap: 'VWAP',
  rsi14: 'RSI 14',
}
export const COLORS: Record<IndicatorKey, string> = {
  ema20: '#C4A6FF',
  ema50: '#FF8FA8',
  vwap: '#FFC857',
  rsi14: '#9B6BFF',
}

export const n = (s: string) => Number(s)
export const t = (iso: string) => (Math.floor(Date.parse(iso) / 1000) + IST_OFFSET) as UTCTimestamp

/** Start of the tf bucket containing `iso` (sessions anchored at 09:15 IST for intraday tfs). */
export function bucket(iso: string, tf: Tf): UTCTimestamp {
  const secs = Math.floor(Date.parse(iso) / 1000) + IST_OFFSET
  if (tf === '1d') return (secs - (secs % 86_400)) as UTCTimestamp
  const dayStart = secs - (secs % 86_400)
  const open = dayStart + 9 * 3600 + 15 * 60
  const step = TF_MIN[tf] * 60
  const k = Math.floor((secs - open) / step)
  return (open + k * step) as UTCTimestamp
}

