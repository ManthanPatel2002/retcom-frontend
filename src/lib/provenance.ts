import type { RecCard } from './schemas'
import { ago } from './time'

const SOURCE: Record<string, string> = {
  'agents.consensus': 'agent consensus',
  'strategies.scan': 'strategy scan',
  'advisor.cli': 'advisor command',
  direct: 'direct entry',
}

/** One line telling the user where an idea came from and how old its market data was.
 * Never invents values: an older record without provenance says so. */
export function provenanceText(r: Pick<RecCard, 'provenance' | 'book' | 'regime_snapshot'>, now: number = Date.now()): string {
  const p = r.provenance
  if (!p || p.source === null) return 'Provenance not recorded (record from before Dec 2026).'
  const parts = [`From ${SOURCE[p.source] ?? p.source}`, r.book === 'leader' ? 'leader book' : 'agent book (paper only)']
  if (p.data_as_of) parts.push(`market data ${ago(p.data_as_of, now)}`)
  if (p.correlation_id) parts.push(`run ${p.correlation_id.slice(0, 8)}`)
  const g = r.regime_snapshot
  if (g) parts.push(`regime ${ago(g.as_of, now)}${g.source === 'other_run' ? ' (from another run)' : ''}`)
  return parts.join(' · ')
}
