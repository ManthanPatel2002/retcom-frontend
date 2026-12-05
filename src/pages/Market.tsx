// Market Explorer, Screener and Watchlist (Phase 7). Real quotes only: rows without a live quote are
// shown as missing, never filled in. Clicking a symbol opens its chart.
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { EmptyState, ErrorState, Loading, QueryView } from '../components/states'
import { Watchlist } from '../components/Watchlist'
import { Change, IndexCell, SectionHead } from '../components/widgets'
import { dec, fmt } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { heatStyle } from '../lib/format'
import { useIndexRows } from '../lib/hooks'
import type { IndexRow } from '../lib/schemas'

function SymbolLink({ r }: { r: IndexRow }) {
  return r.token ? <Link to={`/chart/${r.token}`} className="mono">{r.key}</Link> : <span className="mono">{r.key}</span>
}

function MoversTable({ rows }: { rows: IndexRow[] }) {
  if (rows.length === 0) return <EmptyState title="None right now" />
  return (
    <table>
      <thead><tr><th>Symbol</th><th>Sector</th><th className="num">LTP</th><th className="num">Change</th></tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <td><SymbolLink r={r} /></td>
            <td className="faint">{r.sector ?? '—'}</td>
            <td className="num">{r.ltp ? fmt(dec(r.ltp)) : '—'}</td>
            <td className="num"><Change abs={r.change} pct={r.change_pct} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function Explore() {
  const idx = useIndexRows('headline')
  const sec = useIndexRows('sector')
  const movers = useQuery({ queryKey: ['movers', 10], queryFn: () => ui.movers(10), refetchInterval: 30_000 })
  return (
    <div className="page">
      <section className="card">
        <SectionHead title="Indices" />
        {idx.error ? <ErrorState error={idx.error} /> : !idx.rows ? <Loading /> : (
          <div className="ticker">{idx.rows.map((r) => <IndexCell key={r.key} r={r} />)}</div>
        )}
      </section>
      <section className="card">
        <SectionHead title="Sectors" />
        {sec.error ? <ErrorState error={sec.error} /> : !sec.rows ? <Loading /> : (
          <div className="heat">
            {sec.rows.map((r) => (
              <div key={r.key} className="tile" style={heatStyle(r.change_pct)} title={r.status}>
                <div className="n">{r.label}</div>
                <div className="v">{r.change_pct ? `${dec(r.change_pct) > 0n ? '+' : ''}${fmt(dec(r.change_pct), 2, false)}%` : '—'}</div>
              </div>
            ))}
          </div>
        )}
      </section>
      <QueryView q={movers} rows={6}>
        {(m) => (
          <section className="g-2">
            <div className="card">
              <SectionHead title="Top gainers" right={<span className="faint small-text">{m.with_quotes}/{m.universe_size} with quotes</span>} />
              <MoversTable rows={m.gainers} />
            </div>
            <div className="card">
              <SectionHead title="Top losers" />
              <MoversTable rows={m.losers} />
            </div>
          </section>
        )}
      </QueryView>
    </div>
  )
}

type SortKey = 'change' | 'symbol' | 'ltp'

export function Screener() {
  const q = useQuery({ queryKey: ['screener'], queryFn: ui.screener, refetchInterval: 30_000 })
  const [sector, setSector] = useState('')
  const [dir, setDir] = useState<'all' | 'up' | 'down'>('all')
  const [minAbs, setMinAbs] = useState('0')
  const [sort, setSort] = useState<SortKey>('change')
  const sectors = useMemo(() => [...new Set((q.data?.rows ?? []).map((r) => r.sector ?? ''))].filter(Boolean).sort(), [q.data])
  const rows = useMemo(() => {
    const min = /^\d+(\.\d+)?$/.test(minAbs) ? dec(minAbs) : 0n
    const out = (q.data?.rows ?? []).filter((r) => {
      const c = dec(r.change_pct ?? '0')
      if (sector && r.sector !== sector) return false
      if (dir === 'up' && c <= 0n) return false
      if (dir === 'down' && c >= 0n) return false
      return (c < 0n ? -c : c) >= min
    })
    out.sort((a, b) => {
      if (sort === 'symbol') return a.key.localeCompare(b.key)
      const k = sort === 'ltp' ? 'ltp' : 'change_pct'
      const d = dec(b[k] ?? '0') - dec(a[k] ?? '0')
      return d > 0n ? 1 : d < 0n ? -1 : 0
    })
    return out
  }, [q.data, sector, dir, minAbs, sort])
  return (
    <div className="page">
      <section className="card">
        <SectionHead title="Screener" right={q.data && <span className="faint small-text">{q.data.rows.length}/{q.data.universe_size} with live quotes · {q.data.universe}</span>} />
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <select aria-label="Sector" value={sector} onChange={(e) => setSector(e.target.value)}>
            <option value="">All sectors</option>
            {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select aria-label="Direction" value={dir} onChange={(e) => setDir(e.target.value as 'all' | 'up' | 'down')}>
            <option value="all">Up and down</option><option value="up">Gainers</option><option value="down">Losers</option>
          </select>
          <label className="small-text">Min |change| %
            <input aria-label="Minimum change" value={minAbs} onChange={(e) => setMinAbs(e.target.value)} inputMode="decimal" style={{ width: 70, marginLeft: 6 }} />
          </label>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="change">Sort: change %</option><option value="ltp">Sort: price</option><option value="symbol">Sort: symbol</option>
          </select>
        </div>
        <p className="small-text faint">Technical setups with entry, stop and target come from the scanner in AI Advisor → Re-scan.</p>
      </section>
      <section className="card">
        <QueryView q={q} rows={8} isEmpty={(d) => d.rows.length === 0} empty={<EmptyState title="No live quotes">Quotes appear once the market-data feed runs.</EmptyState>}>
          {() => <MoversTable rows={rows} />}
        </QueryView>
      </section>
    </div>
  )
}

export function WatchlistPage() {
  return (
    <div className="page">
      <section className="card">
        <Watchlist />
      </section>
      <p className="small-text faint">Set price alerts for any instrument on the <Link to="/alerts">Alerts</Link> page.</p>
    </div>
  )
}
