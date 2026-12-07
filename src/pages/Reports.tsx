// Portfolio (read-only Angel One holdings, D3), Analytics & Reports (advisor performance + paper
// account reports) and News & Insights (+ economic calendar). Losses and small samples are shown as-is.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { AsOf, EmptyState, ErrorState, Loading, QueryView } from '../components/states'
import { SectionHead, StatCard } from '../components/widgets'
import { useSession } from '../ctx/session'
import { dec, fmt, inr, sign } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { api } from '../lib/http'
import type { Metrics } from '../lib/schemas'
import { ago, istShort } from '../lib/time'

// ---------------------------------------------------------------- Portfolio
export function Portfolio() {
  const q = useQuery({ queryKey: ['brokerHoldings'], queryFn: ui.brokerHoldings, refetchInterval: 60_000 })
  return (
    <div className="page">
      <div className="note">Read-only view of your Angel One demat holdings. Nothing here can place, change or cancel a real order.</div>
      {q.isPending ? <Loading rows={6} /> : q.error ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.status !== 'ok' ? (
        <div className="card">
          <EmptyState title="Broker holdings not connected">
            {q.data.reason} Start the md-service with <code>--holdings</code> (see HOW-TO-RUN). <Link to="/settings">Settings →</Link>
          </EmptyState>
        </div>
      ) : (
        <>
          <section className="g-4">
            <StatCard label="Current value" value={inr(q.data.value)} sub={<AsOf ts={q.data.as_of} />} />
            <StatCard label="Invested" value={inr(q.data.invested)} />
            <StatCard label="Total P&L" value={<span className={sign(dec(q.data.pnl))}>{inr(q.data.pnl)}</span>} sub={q.data.pnl_pct ? `${q.data.pnl_pct}%` : undefined} />
            <StatCard label="Today" value={<span className={sign(dec(q.data.day_change))}>{inr(q.data.day_change)}</span>} />
          </section>
          {q.data.skipped > 0 && <div className="note small-text warn">{q.data.skipped} holding row(s) could not be read and are not counted.</div>}
          <section className="card">
            <SectionHead title={`Holdings · ${q.data.count}`} />
            {q.data.items.length === 0 ? <EmptyState title="No holdings" /> : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Symbol</th><th className="num">Qty</th><th className="num">Avg</th><th className="num">LTP</th><th className="num">P&amp;L</th><th className="num">Today</th></tr></thead>
                  <tbody>
                    {q.data.items.map((h) => (
                      <tr key={`${h.exchange}:${h.symbol}`}>
                        <td className="mono">{h.symbol} <span className="faint">{h.exchange}</span></td>
                        <td className="num">{h.qty}</td>
                        <td className="num">{fmt(dec(h.avg_price))}</td>
                        <td className="num">{fmt(dec(h.ltp))}</td>
                        <td className={`num ${sign(dec(h.pnl))}`}>{fmt(dec(h.pnl))}</td>
                        <td className={`num ${h.day_change ? sign(dec(h.day_change)) : ''}`}>{h.day_change ? fmt(dec(h.day_change)) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Analytics & Reports
const WINDOWS = [7, 30, 90, 365] as const

function v(x: string | null | undefined, suffix = '', dp = 2): string {
  return x === null || x === undefined ? '—' : `${fmt(dec(x), dp, false)}${suffix}`
}

function MetricRow({ name, m }: { name: string; m: Metrics }) {
  return (
    <tr>
      <td>{name}{!m.sample_ok && <span className="badge wait" style={{ marginLeft: 6 }} title="Fewer trades than needed for a reliable estimate">small sample</span>}</td>
      <td className="num">{m.n}</td>
      <td className="num">{v(m.win_rate, '%', 1)}</td>
      <td className="num">{v(m.expectancy_r, 'R')}</td>
      <td className="num">{v(m.profit_factor)}</td>
      <td className={`num ${m.net_pnl_inr ? sign(dec(m.net_pnl_inr)) : ''}`}>{m.net_pnl_inr ? inr(m.net_pnl_inr, 0) : '—'}</td>
      <td className="num neg">{m.max_drawdown_inr ? inr(m.max_drawdown_inr, 0) : '—'}</td>
    </tr>
  )
}

function PaperReports({ accountId }: { accountId: string }) {
  const days = useQuery({ queryKey: ['daywise', accountId], queryFn: () => api.daywise(accountId) })
  const charges = useQuery({ queryKey: ['charges', accountId], queryFn: () => api.charges(accountId) })
  const journal = useQuery({ queryKey: ['journal', accountId, 365], queryFn: () => ui.journal(accountId, 365) })
  return (
    <section className="g-2">
      <div className="card">
        <SectionHead title="Paper journal · 1 year" right={<Link to="/paper?section=desk">Desk →</Link>} />
        <QueryView q={journal}>
          {(j) => (
            <div className="col" style={{ gap: 6 }}>
              <div className="row"><span className="grow">Closed trades</span><span className="mono">{j.summary.trades}</span></div>
              <div className="row"><span className="grow">Graded (linked to a pick)</span><span className="mono">{j.summary.graded}</span></div>
              <div className="row"><span className="grow">Discipline (A+B share)</span><span className="mono">{v(j.summary.discipline_pct, '%', 0)}</span></div>
              <div className="row"><span className="grow">Grades</span><span className="mono">{['A', 'B', 'C', 'D'].map((g) => `${g}:${j.summary.by_grade[g] ?? 0}`).join('  ')}</span></div>
              <div className="row"><span className="grow">Net P&amp;L after charges</span><span className={`mono ${sign(dec(j.summary.net_pnl))}`}>{inr(j.summary.net_pnl)}</span></div>
            </div>
          )}
        </QueryView>
      </div>
      <div className="card">
        <SectionHead title="Charges · 30 days" />
        <QueryView q={charges} isEmpty={(c) => Object.keys(c).length === 0} empty={<EmptyState title="No charges yet" />}>
          {(c) => (
            <div className="col" style={{ gap: 6 }}>
              {Object.entries(c).map(([k, x]) => <div key={k} className="row"><span className="grow">{k}</span><span className="mono">{inr(x)}</span></div>)}
            </div>
          )}
        </QueryView>
      </div>
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        <SectionHead title="Day-wise cash flows" />
        <QueryView q={days} isEmpty={(d) => d.length === 0} empty={<EmptyState title="No ledger entries yet" />}>
          {(d) => {
            const cols = Object.keys(d[0] ?? {})
            return (
              <div className="table-wrap">
                <table>
                  <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>{d.slice(0, 60).map((r, i) => <tr key={i}>{cols.map((c) => <td key={c} className="mono">{r[c]}</td>)}</tr>)}</tbody>
                </table>
              </div>
            )
          }}
        </QueryView>
      </div>
    </section>
  )
}

export function Analytics() {
  const [w, setW] = useState<(typeof WINDOWS)[number]>(30)
  const perf = useQuery({ queryKey: ['performance', w], queryFn: () => ui.performance(w) })
  const { account } = useSession()
  return (
    <div className="page">
      <section className="card">
        <SectionHead
          title="Advisor performance (closed recommendations)"
          right={
            <div className="tabs" role="tablist">
              {WINDOWS.map((d) => <button key={d} role="tab" aria-selected={w === d} className={w === d ? 'on' : ''} onClick={() => setW(d)}>{d}d</button>)}
            </div>
          }
        />
        <QueryView q={perf} rows={5}>
          {(p) => (
            <>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Strategy</th><th className="num">Trades</th><th className="num">Win rate</th><th className="num">Expectancy</th><th className="num">Profit factor</th><th className="num">Net P&amp;L</th><th className="num">Max DD</th></tr></thead>
                  <tbody>
                    <MetricRow name="All" m={p.overall} />
                    {Object.entries(p.by_strategy).map(([k, m]) => <MetricRow key={k} name={k} m={m} />)}
                  </tbody>
                </table>
              </div>
              <p className="small-text faint">{p.note}</p>
            </>
          )}
        </QueryView>
      </section>
      {account ? <PaperReports accountId={account.id} /> : <div className="card"><EmptyState title="No paper account">Create one on the <Link to="/paper?section=desk">Paper Desk</Link>.</EmptyState></div>}
    </div>
  )
}

// ---------------------------------------------------------------- News & Insights
const IMPACTS = ['', 'high', 'medium', 'low'] as const
const tone = (i: string) => (i === 'high' ? 'red' : i === 'medium' ? 'warn' : '')

export function News() {
  const [impact, setImpact] = useState<(typeof IMPACTS)[number]>('')
  const [symbol, setSymbol] = useState('')
  const sym = /^[A-Za-z0-9&-]{1,20}$/.test(symbol.trim()) ? symbol.trim().toUpperCase() : undefined
  const news = useQuery({
    queryKey: ['news', impact, sym],
    queryFn: () => ui.news({ limit: 50, impact: impact || undefined, symbol: sym }),
    refetchInterval: 120_000,
  })
  const cal = useQuery({ queryKey: ['calendar', 14], queryFn: () => ui.calendar(14), refetchInterval: 300_000 })
  return (
    <div className="page">
      <section className="g-main">
        <div className="card">
          <SectionHead
            title="News & insights"
            right={
              <div className="row" style={{ gap: 6 }}>
                <select aria-label="Impact" value={impact} onChange={(e) => setImpact(e.target.value as (typeof IMPACTS)[number])}>
                  {IMPACTS.map((i) => <option key={i} value={i}>{i ? `${i} impact` : 'All impact'}</option>)}
                </select>
                <input aria-label="Symbol filter" placeholder="Symbol" value={symbol} onChange={(e) => setSymbol(e.target.value)} maxLength={20} style={{ width: 110 }} />
              </div>
            }
          />
          <QueryView q={news} rows={8} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="No news found">The news-sync service stores items here.</EmptyState>}>
            {(d) => (
              <div className="list">
                {d.items.map((n) => (
                  <div key={n.id} className="li" style={{ alignItems: 'flex-start' }}>
                    <span className={`badge ${tone(n.impact)}`}>{n.impact}</span>
                    <div className="grow">
                      {n.url ? <a href={n.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text)' }}>{n.title}</a> : <span>{n.title}</span>}
                      {n.summary && <div className="small-text muted">{n.summary}</div>}
                      <div className="small-text faint">
                        {n.source} · {ago(n.published_at)}{n.published_estimated ? ' (time estimated)' : ''}
                        {n.symbols.length > 0 && ` · ${n.symbols.slice(0, 5).join(', ')}`}
                        {n.impact_reason && ` · ${n.impact_reason}`}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </QueryView>
        </div>
        <div className="card">
          <SectionHead title="Economic calendar · 14 days" />
          <QueryView q={cal} rows={6} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="No scheduled events stored" />}>
            {(d) => (
              <div className="list">
                {d.items.map((e) => (
                  <div key={e.id} className="li" style={{ alignItems: 'flex-start' }}>
                    <span className={`badge ${tone(e.impact)}`}>{e.country}</span>
                    <div className="grow">
                      <div>{e.title}</div>
                      <div className="small-text faint">
                        {istShort(e.scheduled_at)} IST · {e.status}
                        {e.consensus !== null && ` · cons ${e.consensus}${e.unit ?? ''}`}
                        {e.actual !== null && ` · actual ${e.actual}${e.unit ?? ''}`}
                        {e.previous !== null && ` · prev ${e.previous}${e.unit ?? ''}`}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </QueryView>
        </div>
      </section>
    </div>
  )
}
