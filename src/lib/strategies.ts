// Strategy-builder templates: pick strikes around ATM from the chain rows (pure, unit-tested).
import type { Chain, ChainCell } from './schemas'

export type TemplateKey = 'bull_call' | 'bear_put' | 'iron_condor' | 'straddle' | 'strangle'
export const TEMPLATES: { key: TemplateKey; label: string }[] = [
  { key: 'bull_call', label: 'Bull call spread' },
  { key: 'bear_put', label: 'Bear put spread' },
  { key: 'iron_condor', label: 'Iron condor' },
  { key: 'straddle', label: 'Straddle' },
  { key: 'strangle', label: 'Strangle' },
]

export interface LegPick {
  kind: 'CE' | 'PE'
  side: 'BUY' | 'SELL'
  strike: string
  cell: ChainCell
}

type Spec = [kind: 'CE' | 'PE', side: 'BUY' | 'SELL', offset: number]
const SPECS: Record<TemplateKey, Spec[]> = {
  bull_call: [['CE', 'BUY', 0], ['CE', 'SELL', 2]],
  bear_put: [['PE', 'BUY', 0], ['PE', 'SELL', -2]],
  iron_condor: [['PE', 'BUY', -4], ['PE', 'SELL', -2], ['CE', 'SELL', 2], ['CE', 'BUY', 4]],
  straddle: [['CE', 'BUY', 0], ['PE', 'BUY', 0]],
  strangle: [['PE', 'BUY', -2], ['CE', 'BUY', 2]],
}

/** Legs for a template, or null when the chain lacks a needed strike or contract. */
export function templateLegs(key: TemplateKey, rows: Chain['rows'], atmStrike: string | null): LegPick[] | null {
  const i = rows.findIndex((r) => r.strike === atmStrike)
  if (i < 0) return null
  const out: LegPick[] = []
  for (const [kind, side, off] of SPECS[key]) {
    const row = rows[i + off]
    const cell = row?.[kind]
    if (!row || !cell) return null
    out.push({ kind, side, strike: row.strike, cell })
  }
  return out
}

/** Row strike closest to spot (exact decimal strings compared as numbers for display choice only). */
export function atmOf(rows: Chain['rows'], spot: string | null): string | null {
  if (!spot || rows.length === 0) return null
  const s = Number(spot)
  let best = rows[0]?.strike ?? null
  for (const r of rows) if (Math.abs(Number(r.strike) - s) < Math.abs(Number(best) - s)) best = r.strike
  return best
}
