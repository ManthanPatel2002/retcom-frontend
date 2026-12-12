// Display formatting for the Paper Trading area (statistics only; money uses lib/decimal).
import type { BtLineage } from './schemas'
export const pctTxt = (x: number | null | undefined, dp = 1): string =>
  x === null || x === undefined ? '–' : `${(x * 100).toFixed(dp)}%`
export const rTxt = (x: number | null | undefined): string =>
  x === null || x === undefined ? '–' : `${x >= 0 ? '+' : ''}${x.toFixed(2)}R`
export const ciTxt = (ci: readonly [number, number] | null | undefined): string =>
  ci ? `95% range ${pctTxt(ci[0], 0)}–${pctTxt(ci[1], 0)}` : 'not enough trades for a range'

// What a backtest can and cannot be trusted for (backtest-lineage.v2, Milestone E). Plain
// facts from the manifest, never a judgement the manifest does not make.
export interface ReproView {
  complete: boolean | null
  headline: string
  points: string[]
}
export function reproView(l: BtLineage | undefined): ReproView {
  if (!l) return { complete: null, headline: 'No reproducibility record (report from before Milestone D).', points: [] }
  const r = l.reproducibility
  const points: string[] = []
  const u = l.universe
  if (u) {
    const pit = u.point_in_time
    points.push(
      pit
        ? `Universe: point-in-time on ${pit.days_point_in_time} of ${pit.days} sessions${pit.days_static_fallback ? ` (${pit.days_static_fallback} used today's list)` : ''}.`
        : "Universe: today's list for every past date (survivorship bias).",
    )
  }
  const snap = l.bars?.snapshot
  points.push(snap ? `Bars pinned to dataset snapshot ${snap.id.replace('sha256:', '').slice(0, 12)}.` : 'Bars not pinned to a dataset snapshot.')
  const cap = l.execution?.volume_cap
  if (l.execution) points.push(cap ? `Fills capped at ${pctTxt(Number(cap.max_participation), 1)} of bar volume.` : 'No volume cap: every fill assumed possible.')
  for (const m of r.missing) points.push(`Missing: ${m}.`)
  for (const c of r.caveats) points.push(`Caveat: ${c}.`)
  return {
    complete: r.complete,
    headline: r.complete ? 'Every input is pinned: this run can be repeated exactly.' : `Not fully reproducible (${r.missing.length} input${r.missing.length === 1 ? '' : 's'} not pinned).`,
    points,
  }
}
