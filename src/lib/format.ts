// Display formatting helpers shared by pages (no React components here).
import type { SystemStatus } from './schemas'
import { istHm, istShort } from './time'

const PHASE_TEXT: Record<SystemStatus['market']['phase'], string> = {
  weekend: 'Closed · weekend',
  holiday: 'Closed · exchange holiday',
  closed: 'Closed',
  pre_open: 'Pre-open · order entry',
  pre_open_match: 'Pre-open · matching',
  open: 'Market open',
  closing_auction: 'Closing auction',
  post_close: 'Post-close session',
}

export function marketLine(s: SystemStatus['market']): string {
  const base = PHASE_TEXT[s.phase]
  if (s.is_live) return base
  return `${base} · opens ${istShort(s.next_open)} ${istHm(s.next_open)}`
}


/** Heat colour for a % change: green up, red down, intensity by size (capped at 3%). */
export function heatStyle(pct: string | null | undefined): { background: string; borderColor: string } {
  if (!pct) return { background: '#1C1530', borderColor: '#2A2140' }
  const v = Number(pct) // display only
  const a = Math.min(Math.abs(v) / 3, 1) * 0.55 + 0.1
  return v >= 0
    ? { background: `rgba(61,220,151,${a.toFixed(2)})`, borderColor: '#123D2D' }
    : { background: `rgba(255,61,110,${a.toFixed(2)})`, borderColor: '#4A1427' }
}

