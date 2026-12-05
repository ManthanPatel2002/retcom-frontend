// Small shared widgets: change text, index cells, metric tiles, factor bars, confidence ring.
import type { ReactNode } from 'react'
import { dec, fmt, sign } from '../lib/decimal'
import type { IndexRow } from '../lib/schemas'
import { AsOf } from './states'

export function Change({ abs, pct, prefix = '' }: { abs?: string | null; pct?: string | null; prefix?: string }) {
  if (pct === null || pct === undefined) return <span className="muted">—</span>
  const s = sign(dec(pct))
  const arrow = s === 'pos' ? '▲' : s === 'neg' ? '▼' : '•'
  return (
    <span className={`mono ${s}`}>
      {arrow} {prefix}
      {abs ? `${fmt(dec(abs))} ` : ''}({s === 'pos' ? '+' : ''}
      {fmt(dec(pct), 2, false)}%)
    </span>
  )
}

const ROW_NOTE: Record<IndexRow['status'], string> = {
  ok: '',
  last_close: 'last close',
  no_data: 'no data yet',
  missing: 'not in instrument list',
}

export function IndexCell({ r, stale }: { r: IndexRow; stale?: boolean }) {
  return (
    <div className={`cell${stale ? ' stale-val' : ''}`} title={r.ts ?? ''}>
      <div className="lbl">{r.label}</div>
      <div className="px">{r.ltp ? fmt(dec(r.ltp)) : '—'}</div>
      <div className="chg">
        {r.ltp ? <Change pct={r.change_pct} /> : <span className="faint">{ROW_NOTE[r.status]}</span>}
        {r.status === 'last_close' && <span className="faint"> · last close</span>}
      </div>
    </div>
  )
}

export function StatCard({
  label,
  value,
  sub,
  foot,
  accent,
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  foot?: ReactNode
  accent?: 'purple' | 'red' | 'green'
}) {
  return (
    <div className="card stat" style={accent ? { borderColor: accent === 'red' ? '#4A1427' : accent === 'green' ? '#123D2D' : '#3A2D5C' } : undefined}>
      <div className="lbl">{label}</div>
      <div className="value">{value}</div>
      {sub && <div className="sub">{sub}</div>}
      {foot && <div style={{ marginTop: 10 }}>{foot}</div>}
    </div>
  )
}

export function Meter({ pct, tone = 'purple' }: { pct: number; tone?: 'purple' | 'red' | 'green' }) {
  const w = Math.max(0, Math.min(100, pct))
  return (
    <div className="bar-track" role="meter" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`bar-fill ${tone === 'purple' ? '' : tone}`} style={{ width: `${w}%` }} />
    </div>
  )
}

export function SectionHead({ title, right, asOf }: { title: ReactNode; right?: ReactNode; asOf?: string | null }) {
  return (
    <div className="card-head">
      <h3>{title}</h3>
      {asOf !== undefined && <AsOf ts={asOf} />}
      {right}
    </div>
  )
}

export function SideBadge({ side }: { side: string }) {
  return <span className={`badge ${side === 'BUY' ? 'green' : 'red'}`}>{side}</span>
}

export function ConfidenceBar({ value, band }: { value: string; band: string }) {
  const n = Number(value) // display only
  return (
    <div className="col" style={{ gap: 4 }} title="Confidence ranks ideas; it is NOT a probability of profit.">
      <div className="row spread small-text">
        <span className="muted">Confidence</span>
        <span className="mono" style={{ color: '#fff' }}>
          {value}% <span className="faint">· {band}</span>
        </span>
      </div>
      <Meter pct={n} tone={n >= 70 ? 'green' : n >= 55 ? 'purple' : 'red'} />
    </div>
  )
}
