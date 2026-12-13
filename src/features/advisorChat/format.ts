// Display helpers for the advisor chat (pure, tested). Money and prices stay decimal strings;
// arithmetic goes through lib/decimal (bigint fixed-point), never floats.
import { dec, div, sub } from '../../lib/decimal'
import type { StepStatus } from './reducer'
import type { Verdict } from './schemas'

export type Tone = 'pos' | 'neg' | 'warn' | 'muted'

export const VERDICT_META: Record<Verdict, { label: string; tone: Tone; hint: string }> = {
  ok: { label: 'All checks passed', tone: 'pos', hint: 'Every rule passed for this plan. Still research, not advice.' },
  conditional: { label: 'Conditional', tone: 'warn', hint: 'Usable only if the listed conditions hold.' },
  no_suitable_setup: { label: 'No setup now', tone: 'muted', hint: 'Nothing passes the rules right now.' },
  conflicting_evidence: { label: 'Evidence conflicts', tone: 'warn', hint: 'Specialists disagree; there is no clear setup.' },
  insufficient_data: { label: 'Not enough data', tone: 'muted', hint: 'Key data is missing or stale.' },
  rejected: { label: 'Rejected', tone: 'neg', hint: 'A hard risk rule failed; no levels are shown.' },
  not_applicable: { label: 'Research answer', tone: 'muted', hint: 'No trade plan was asked for.' },
}

export const STATUS_META: Record<StepStatus, { label: string; tone: Tone }> = {
  queued: { label: 'queued', tone: 'muted' },
  running: { label: 'running', tone: 'muted' },
  ok: { label: 'done', tone: 'pos' },
  partial: { label: 'partial', tone: 'warn' },
  insufficient_data: { label: 'not enough data', tone: 'warn' },
  failed: { label: 'failed', tone: 'neg' },
  timeout: { label: 'timed out', tone: 'neg' },
  cancelled: { label: 'stopped', tone: 'muted' },
  not_applicable: { label: 'not needed', tone: 'muted' },
}

export type Segment = { type: 'text'; text: string } | { type: 'cite'; id: string }

/** Split answer text into plain text and [E#] citation markers (only known ids become links). */
export function segments(text: string, known: ReadonlySet<string>): Segment[] {
  const out: Segment[] = []
  const rx = /\[(E\d+)\]/g
  let last = 0
  for (let m = rx.exec(text); m; m = rx.exec(text)) {
    const id = m[1]!
    if (!known.has(id)) continue
    if (m.index > last) out.push({ type: 'text', text: text.slice(last, m.index) })
    out.push({ type: 'cite', id })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) })
  return out
}

/** Positions (0–100 %) of stop, entry zone and targets on one price axis, for the R:R bar. */
export function ladder(stop: string, entryLow: string, entryHigh: string, targets: string[]):
  { stop: number; entryLow: number; entryHigh: number; targets: number[] } | null {
  const lo = dec(stop)
  const top = targets.length ? dec(targets[targets.length - 1]!) : dec(entryHigh)
  const span = sub(top, lo)
  if (span <= 0n) return null
  const pct = (v: string): number => {
    const p = div(sub(dec(v), lo) * 100n, span) // percent, 6 implied decimals (display only)
    return Math.max(0, Math.min(100, Number(p) / 1e6))
  }
  return { stop: 0, entryLow: pct(entryLow), entryHigh: pct(entryHigh), targets: targets.map(pct) }
}

export function intentLabel(intent: string | null): string {
  return intent ? intent.replace(/_/g, ' ') : ''
}
