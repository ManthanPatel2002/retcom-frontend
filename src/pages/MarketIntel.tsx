// Market-intelligence pages (Phase 7): Scanner (opportunities by state), Data Providers (registry,
// health, terms, coverage) and System (health + job queue, admin). Everything shown comes from
// the API; empty states explain why a section is empty instead of showing sample data.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EmptyState, QueryView } from '../components/states'
import { Stat } from '../components/ui'
import { SectionHead } from '../components/widgets'
import { useSession } from '../ctx/session'
import { errText, useToast } from '../ctx/toast'
import { dec, fmt } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import type { CoverageCategory, Job, JobStatus, Opportunity, OppState, Provider } from '../lib/schemas'
import { ago, istShort } from '../lib/time'

const STATES: OppState[] = ['forming', 'confirmed', 'paper_eligible', 'paper_entered', 'exit_signal', 'invalidated', 'expired']
const STATE_BADGE: Partial<Record<OppState, string>> = {
  forming: 'wait', confirmed: 'purple', paper_eligible: 'purple', paper_entered: 'ok', exit_signal: 'red',
  invalidated: 'bad', expired: '',
}
const label = (s: string) => s.replace(/_/g, ' ')
const price = (v: string | null) => (v ? `₹${fmt(dec(v))}` : '—')

function StateBadge({ s }: { s: OppState }) {
  return <span className={`badge ${STATE_BADGE[s] ?? ''}`}>{label(s)}</span>
}

// ---------------------------------------------------------------- Scanner
export function ScannerPage() {
  const [params, setParams] = useSearchParams()
  const selected = params.get('id')
  const [state, setState] = useState<OppState | ''>('')
  const [active, setActive] = useState(true)
  const q = useQuery({
    queryKey: ['opps', state, active],
    queryFn: () => ui.opportunities({ state: state || undefined, active }),
    refetchInterval: 60_000,
  })
  const runs = useQuery({ queryKey: ['scan-runs'], queryFn: ui.scanRuns, refetchInterval: 120_000 })
  const uni = useQuery({ queryKey: ['universe'], queryFn: ui.universe, refetchInterval: 300_000 })
  const counts = q.data?.active_by_state ?? {}
  return (
    <div className="page">
      <div className="grid cards" style={{ marginBottom: 16 }}>
        {STATES.slice(0, 5).map((s) => (
          <Stat key={s} label={label(s)}>{counts[s] ?? 0}</Stat>
        ))}
        <Stat label="Universe (included)">{uni.data?.day ? `${uni.data.included} · ${uni.data.fno_included} F&O` : '—'}</Stat>
      </div>
      <section className="g-main">
        <div className="card">
          <SectionHead title="Opportunities" right={<span className="small-text faint">paper only · the scanner never trades</span>} />
          <div className="row" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <select value={state} onChange={(e) => setState(e.target.value as OppState | '')} aria-label="Filter by state">
              <option value="">All states</option>
              {STATES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </select>
            <label className="small-text"><input type="checkbox" checked={active} disabled={!!state} onChange={(e) => setActive(e.target.checked)} /> Active only</label>
          </div>
          <QueryView q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="No opportunities">The end-of-day scan records setups here after daily bars arrive (scheduled 21:05 and 23:30 IST on trading days once the job worker runs).</EmptyState>}>
            {(d) => (
              <table>
                <thead><tr><th>Symbol</th><th>Strategy</th><th>State</th><th>Entry</th><th>Stop</th><th>Setup day</th><th>Updated</th></tr></thead>
                <tbody>
                  {d.items.map((o) => (
                    <tr key={o.id} className={o.id === selected ? 'active' : ''} style={{ cursor: 'pointer' }} onClick={() => setParams({ id: o.id })}>
                      <td className="mono">{o.symbol} <span className={`badge ${o.side === 'buy' ? 'buy' : 'sell'}`}>{o.side}</span></td>
                      <td className="small-text">{o.strategy_id} v{o.strategy_version}</td>
                      <td><StateBadge s={o.state} /></td>
                      <td className="mono">{price(o.entry ?? o.trigger_level)}</td>
                      <td className="mono">{price(o.stop)}</td>
                      <td className="small-text">{o.setup_day}</td>
                      <td className="small-text faint" title={o.updated_at}>{ago(o.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </QueryView>
          {q.data && q.data.total > q.data.items.length && <div className="small-text faint" style={{ marginTop: 6 }}>Showing {q.data.items.length} of {q.data.total}.</div>}
        </div>
        <div className="col" style={{ gap: 16 }}>
          {selected ? <OppDetail id={selected} onClose={() => setParams({})} /> : (
            <div className="card"><EmptyState title="Pick an opportunity">Its state history, levels and reasons appear here.</EmptyState></div>
          )}
          <div className="card">
            <SectionHead title="Recent scans" />
            <QueryView q={runs} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={runs.data?.available === false ? 'Scanner tables not migrated' : 'No scans yet'} />}>
              {(d) => (
                <div className="list">
                  {d.items.slice(0, 12).map((r) => (
                    <div key={r.id} className="li small-text">
                      <span className={`badge ${r.status === 'ok' ? 'ok' : r.status === 'skipped' ? 'wait' : 'bad'}`}>{r.status}</span>
                      <span className="grow">{r.strategy_id}{r.status === 'ok' ? ` · ${r.symbols} symbols · ${r.forming} forming · ${r.confirmed} confirmed` : ''}{r.note && <div className="faint">{r.note}</div>}</span>
                      <span className="faint">{r.bar_day ?? ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </QueryView>
          </div>
          <div className="card">
            <SectionHead title={`Universe${uni.data?.day ? ` · ${uni.data.day}` : ''}`} />
            <QueryView q={uni} isEmpty={(d) => !d.day} empty={<EmptyState title="No universe snapshot yet" />}>
              {(d) => <KeyCounts data={d.by_reason} />}
            </QueryView>
          </div>
        </div>
      </section>
    </div>
  )
}

function OppDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useQuery({ queryKey: ['opp', id], queryFn: () => ui.opportunity(id) })
  return (
    <div className="card">
      <SectionHead title="Setup" right={<button className="small ghost" onClick={onClose}>Close</button>} />
      <QueryView q={q}>
        {(o) => (
          <div className="col" style={{ gap: 10 }}>
            <div className="row"><h3 className="mono" style={{ margin: 0 }}>{o.symbol}</h3><StateBadge s={o.state} /><span className="badge purple">{o.style}</span></div>
            <Levels o={o} />
            {o.reasons.length > 0 && <ul className="small-text muted" style={{ margin: 0, paddingLeft: 18 }}>{o.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
            {o.trigger && <div className="small-text">Waiting for: {o.trigger}{o.trigger_level && ` (${price(o.trigger_level)})`}</div>}
            {o.rec_id && <div className="small-text">Recommendation: <Link to={`/advisor?rec=${encodeURIComponent(o.rec_id)}`}>{o.rec_id.slice(0, 8)}</Link></div>}
            <div className="lbl">History</div>
            <div className="list">
              {o.events.map((e, i) => (
                <div key={i} className="li small-text">
                  <StateBadge s={e.to} /><span className="grow">{e.reason}</span><span className="faint" title={e.at}>{istShort(e.at)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </QueryView>
    </div>
  )
}

function Levels({ o }: { o: Opportunity }) {
  return (
    <table className="small-text">
      <tbody>
        <tr><td className="faint">Entry</td><td className="mono">{price(o.entry)}</td><td className="faint">Stop</td><td className="mono">{price(o.stop)}</td></tr>
        <tr><td className="faint">Targets</td><td className="mono" colSpan={3}>{o.targets.length ? o.targets.map((t) => `${price(t.price)} (${t.pct_qty}%)`).join(' · ') : '—'}</td></tr>
        <tr><td className="faint">Valid until</td><td colSpan={3}>{o.valid_until ?? '—'}</td></tr>
      </tbody>
    </table>
  )
}

function KeyCounts({ data }: { data: Record<string, number> }) {
  const rows = Object.entries(data).sort((a, b) => b[1] - a[1])
  if (rows.length === 0) return <span className="faint small-text">none</span>
  return (
    <div className="list">
      {rows.map(([k, n]) => <div key={k} className="li small-text"><span className="grow">{label(k)}</span><span className="mono">{n}</span></div>)}
    </div>
  )
}

// ---------------------------------------------------------------- Providers
const PROVIDER_BADGE: Record<string, string> = { ok: 'ok', degraded: 'warn', down: 'bad', disabled: '', unverified: 'wait', excluded: 'red', unknown: 'wait', no_adapter: '' }

export function ProvidersPage() {
  const q = useQuery({ queryKey: ['providers'], queryFn: ui.providers, refetchInterval: 60_000 })
  const cov = useQuery({ queryKey: ['coverage'], queryFn: ui.coverage, refetchInterval: 300_000 })
  return (
    <div className="page">
      <div className="col" style={{ gap: 16 }}>
        <div className="card">
          <SectionHead title="Data providers" asOf={q.data?.generated_at} />
          <QueryView q={q} isEmpty={(d) => d.providers.length === 0} empty={<EmptyState title="No providers configured" />}>
            {(d) => (
              <>
                {!d.status_available && <div className="note small-text warn" style={{ marginBottom: 8 }}>Health is not recorded yet (provider tables not migrated or no health check has run).</div>}
                <CalendarNote c={d.calendar} />
                <div className="col" style={{ gap: 10 }}>
                  {d.providers.map((p) => <ProviderRow key={p.name} p={p} />)}
                </div>
              </>
            )}
          </QueryView>
        </div>
        <div className="card">
          <SectionHead title="Data coverage" right={<span className="small-text faint">ok = at least 5 years and at most 2% gaps</span>} />
          <QueryView q={cov} isEmpty={(d) => Object.keys(d.categories).length === 0} empty={<EmptyState title={cov.data?.available === false ? 'Coverage table not migrated' : 'Coverage not computed yet'}>Run the coverage refresh job (System page) to fill this in.</EmptyState>}>
            {(d) => (
              <table>
                <thead><tr><th>Category</th><th>Symbols</th><th>ok</th><th>partial</th><th>stale</th><th>missing</th><th>≥ 5 years</th><th>Newest</th></tr></thead>
                <tbody>
                  {Object.entries(d.categories).map(([k, c]) => (
                    <tr key={k}>
                      <td>{label(k)}</td><td className="mono">{c.symbols}</td>
                      {(['ok', 'partial', 'stale', 'missing'] as const).map((s) => <td key={s} className="mono">{c.by_status[s] ?? 0}</td>)}
                      <td className="mono">{c.at_least_5y}</td><td className="small-text">{c.newest ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </QueryView>
        </div>
        <CoverageBrowser />
      </div>
    </div>
  )
}

function CalendarNote({ c }: { c: { years: number[]; verified_years: number[]; consistent: boolean } }) {
  const unverified = c.years.filter((y) => !c.verified_years.includes(y))
  if (c.consistent && unverified.length === 0) return null
  return (
    <div className="note small-text warn" style={{ marginBottom: 8 }}>
      Market holiday calendar: {unverified.length > 0 ? `${unverified.join(', ')} not verified against the official NSE file` : ''}
      {!c.consistent && ' · the two holiday lists in the code disagree'}. Scheduled outputs are labelled "calendar unverified".
    </div>
  )
}

function ProviderRow({ p }: { p: Provider }) {
  const [open, setOpen] = useState(false)
  const h = p.health
  return (
    <div className="li" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 4 }}>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', width: '100%' }}>
        <strong>{p.title}</strong>
        <span className={`badge ${PROVIDER_BADGE[p.state] ?? ''}`}>{label(p.state)}</span>
        <span className="badge">{p.enabled ? 'enabled' : 'off'}</span>
        <span className="badge purple">{p.transport}</span>
        {p.schema_pinned && <span className="badge ok" title="Tool schemas are pinned by hash; a changed server is refused">schema pinned</span>}
        <span className="grow" />
        <button className="small ghost" onClick={() => setOpen((o) => !o)}>{open ? 'Less' : 'Details'}</button>
      </div>
      <div className="small-text muted">{p.categories.map(label).join(' · ')}{h && ` · reliability ${(Number(h.reliability) * 100).toFixed(0)}% · ${h.successes} ok / ${h.failures} failed${h.latency_ms ? ` · ${Number(h.latency_ms).toFixed(0)} ms` : ''}`}</div>
      {open && (
        <div className="small-text col" style={{ gap: 4, width: '100%' }}>
          <Line k="Coverage">{p.coverage}</Line>
          <Line k="Freshness">{Object.entries(p.freshness).map(([k, v]) => `${label(k)}: ${v}`).join(' · ') || '—'}</Line>
          <Line k="Rate limit">{Object.entries(p.rate_limit).map(([k, v]) => `${v} ${label(k)}`).join(' · ') || '—'}{p.daily_quota ? ` · ${p.daily_quota}/day${h?.quota_used != null ? ` (${h.quota_used} used today)` : ''}` : ''}</Line>
          <Line k="Cache">{Object.entries(p.cache_ttl).map(([k, v]) => `${label(k)} ${v}s`).join(' · ') || '—'} · store: {p.store_policy}</Line>
          <Line k="Licence">{p.licence}</Line>
          <Line k="Terms">{p.terms}{p.terms_url && <> · <a href={p.terms_url} target="_blank" rel="noopener noreferrer">source</a></>}</Line>
          {p.tools_allowed.length > 0 && <Line k="Allowed tools">{p.tools_allowed.join(', ')}</Line>}
          {h?.last_error_code && <Line k="Last error">{h.last_error_code}{h.last_failure_at && ` · ${ago(h.last_failure_at)}`}</Line>}
          {h?.schema_drift && <div className="warn">Tool schemas changed since they were pinned: calls are refused until reviewed.</div>}
        </div>
      )}
    </div>
  )
}

function Line({ k, children }: { k: string; children: ReactNode }) {
  return <div><span className="faint">{k}: </span>{children}</div>
}

function CoverageBrowser() {
  const [category, setCategory] = useState<CoverageCategory>('bars_1d')
  const [status, setStatus] = useState('')
  const [text, setText] = useState('')
  const term = /^[A-Za-z0-9&\-_.]{1,40}$/.test(text) ? text : undefined
  const q = useQuery({ queryKey: ['coverage-sym', category, status, term], queryFn: () => ui.coverageSymbols(category, status || undefined, term) })
  return (
    <div className="card">
      <SectionHead title="Coverage by symbol" />
      <div className="row" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <select value={category} onChange={(e) => setCategory(e.target.value as CoverageCategory)} aria-label="Category">
          {(['bars_1d', 'bars_1m', 'fundamentals', 'option_chain'] as const).map((c) => <option key={c} value={c}>{label(c)}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">Any status</option>
          {['ok', 'partial', 'stale', 'missing'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input placeholder="Symbol" value={text} maxLength={40} onChange={(e) => setText(e.target.value)} aria-label="Symbol search" />
      </div>
      <QueryView q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="No rows" />}>
        {(d) => (
          <table>
            <thead><tr><th>Symbol</th><th>Status</th><th>From</th><th>To</th><th>Rows</th><th>Gaps</th><th>Years</th><th>Source</th></tr></thead>
            <tbody>
              {d.items.map((r) => (
                <tr key={`${r.symbol}${r.exchange}`}>
                  <td className="mono">{r.symbol}</td>
                  <td><span className={`badge ${r.status === 'ok' ? 'ok' : r.status === 'missing' ? 'bad' : 'wait'}`}>{r.status}</span></td>
                  <td className="small-text">{r.first_date ?? '—'}</td><td className="small-text">{r.last_date ?? '—'}</td>
                  <td className="mono">{r.rows}</td><td className="mono">{r.gaps ?? '—'}</td><td className="mono">{r.years ?? '—'}</td>
                  <td className="small-text faint">{r.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </QueryView>
    </div>
  )
}

// ---------------------------------------------------------------- System (admin)
const JOB_BADGE: Record<JobStatus, string> = { queued: 'wait', running: 'purple', paused: '', done: 'ok', failed: 'bad', cancelled: '' }

export function SystemPage() {
  const { user } = useSession()
  if (user?.role !== 'admin') {
    return <div className="page"><div className="card"><EmptyState title="Admins only">System health and the job queue are visible to the admin account.</EmptyState></div></div>
  }
  return <SystemAdmin />
}

function SystemAdmin() {
  const qc = useQueryClient()
  const toast = useToast()
  const [status, setStatus] = useState<JobStatus | ''>('')
  const h = useQuery({ queryKey: ['sys-health'], queryFn: ui.systemHealth, refetchInterval: 15_000 })
  const jobs = useQuery({ queryKey: ['jobs', status], queryFn: () => ui.jobs(status || undefined), refetchInterval: 10_000 })
  async function act(f: () => Promise<unknown>, ok: string) {
    try {
      await f()
      toast(ok, 'ok')
      void qc.invalidateQueries({ queryKey: ['jobs'] })
      void qc.invalidateQueries({ queryKey: ['sys-health'] })
    } catch (e) {
      toast(errText(e), 'bad')
    }
  }
  const d = h.data
  return (
    <div className="page">
      <div className="grid cards" style={{ marginBottom: 16 }}>
        <Stat label="Trading mode">{d?.trading_mode ?? '—'}</Stat>
        <Stat label="Load / CPU">{d?.host.available ? `${d.host.load_per_cpu} (${d.host.cpus} CPUs)` : '—'}</Stat>
        <Stat label="Memory free">{d?.host.available ? `${d.host.mem_available_mb} / ${d.host.mem_total_mb} MB` : '—'}</Stat>
        <Stat label="Workers alive">{d?.workers.available ? d.workers.alive ?? 0 : '—'}</Stat>
        <Stat label="Failed jobs (24 h)">{d?.queue.available ? d.queue.failed_24h ?? 0 : '—'}</Stat>
      </div>
      <section className="g-main">
        <div className="card">
          <SectionHead title="Jobs" right={
            <select value={status} onChange={(e) => setStatus(e.target.value as JobStatus | '')} aria-label="Filter jobs">
              <option value="">All</option>
              {(Object.keys(JOB_BADGE) as JobStatus[]).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          } />
          <QueryView q={jobs} isEmpty={(x) => x.items.length === 0} empty={<EmptyState title={jobs.data?.available === false ? 'Job tables not migrated' : 'No jobs'}>Queued work appears here. The worker service is written but not enabled yet.</EmptyState>}>
            {(x) => (
              <table>
                <thead><tr><th>#</th><th>Kind</th><th>Status</th><th>Progress</th><th>Tries</th><th>Created</th><th /></tr></thead>
                <tbody>
                  {x.items.map((j) => <JobRow key={j.id} j={j} act={act} />)}
                </tbody>
              </table>
            )}
          </QueryView>
        </div>
        <div className="col" style={{ gap: 16 }}>
          <Enqueue act={act} />
          <div className="card">
            <SectionHead title="Health" asOf={d?.generated_at} />
            <QueryView q={h}>
              {(s) => (
                <div className="col small-text" style={{ gap: 6 }}>
                  <Line k="Queue">{s.queue.available ? Object.entries(s.queue.depth ?? {}).map(([st, c]) => `${st}: ${Object.values(c).reduce((a, b) => a + b, 0)}`).join(' · ') || 'empty' : 'unavailable'}</Line>
                  <Line k="Scanner">{s.scanner.available ? (s.scanner.last_run ? `${s.scanner.last_run.status} · ${s.scanner.last_run.strategy_id} · bar day ${s.scanner.last_run.bar_day ?? '—'}` : 'no scan yet') : 'unavailable'}{s.scanner.available && ` · ${s.scanner.active_opportunities ?? 0} active setups`}</Line>
                  <Line k="Backtests">{s.backtests.available ? `${s.backtests.running ?? 0} running${s.backtests.last ? ` · last ${s.backtests.last.status}` : ''}` : 'unavailable'}</Line>
                  <Line k="Providers">{s.providers.available ? Object.entries(s.providers.by_state ?? {}).map(([k, n]) => `${k}: ${n}`).join(' · ') || 'no health yet' : 'unavailable'}</Line>
                  <Line k="Coverage">{s.coverage.available ? Object.entries(s.coverage.by_status ?? {}).map(([k, n]) => `${k}: ${n}`).join(' · ') || 'not computed' : 'unavailable'}</Line>
                  {(s.workers.items ?? []).map((w) => (
                    <Line key={w.name + w.started_at} k={`Worker ${w.name}`}>
                      <span className={`badge ${w.alive ? 'ok' : 'bad'}`}>{w.alive ? w.state : 'not responding'}</span> {w.running} running{w.heartbeat_at && ` · seen ${ago(w.heartbeat_at)}`}{w.note && <div className="faint">{w.note}</div>}
                    </Line>
                  ))}
                </div>
              )}
            </QueryView>
          </div>
        </div>
      </section>
    </div>
  )
}

type Act = (f: () => Promise<unknown>, ok: string) => Promise<void>

function JobRow({ j, act }: { j: Job; act: Act }) {
  const can = {
    cancel: j.status === 'queued' || j.status === 'paused' || (j.status === 'running' && !j.cancel_requested),
    pause: j.status === 'queued',
    resume: j.status === 'paused',
    retry: j.status === 'failed' || j.status === 'cancelled',
  }
  return (
    <tr>
      <td className="mono">{j.id}</td>
      <td>{label(j.kind)}<div className="small-text faint">{j.requested_by}</div></td>
      <td><span className={`badge ${JOB_BADGE[j.status]}`}>{j.cancel_requested && j.status === 'running' ? 'stopping' : j.status}</span>{j.error && <div className="small-text bad" title={j.error}>{j.error.slice(0, 60)}</div>}</td>
      <td className="small-text">{j.progress}%{j.progress_note && <div className="faint">{j.progress_note}</div>}</td>
      <td className="mono">{j.attempts}/{j.max_attempts}</td>
      <td className="small-text faint" title={j.created_at ?? ''}>{j.created_at ? ago(j.created_at) : ''}</td>
      <td className="row" style={{ gap: 4 }}>
        {(Object.keys(can) as (keyof typeof can)[]).filter((k) => can[k]).map((k) => (
          <button key={k} className="small ghost" onClick={() => void act(() => ui.jobAction(j.id, k), `Job ${j.id}: ${k}`)}>{k}</button>
        ))}
      </td>
    </tr>
  )
}

const UI_KINDS = ['provider_health', 'coverage_refresh', 'universe', 'scan_eod', 'backtest'] as const

function Enqueue({ act }: { act: Act }) {
  const [kind, setKind] = useState<(typeof UI_KINDS)[number]>('provider_health')
  const [strategy, setStrategy] = useState('')
  const payload: Record<string, unknown> = kind === 'backtest' ? { strategy_id: strategy, walk_forward: true } : {}
  const ready = kind !== 'backtest' || /^[a-z0-9_]{2,40}$/.test(strategy)
  return (
    <div className="card">
      <SectionHead title="Run a job" />
      <div className="col" style={{ gap: 8 }}>
        <select value={kind} onChange={(e) => setKind(e.target.value as (typeof UI_KINDS)[number])} aria-label="Job kind">
          {UI_KINDS.map((k) => <option key={k} value={k}>{label(k)}</option>)}
        </select>
        {kind === 'backtest' && <input placeholder="strategy id, e.g. tech_pullback" value={strategy} maxLength={40} onChange={(e) => setStrategy(e.target.value.trim())} aria-label="Strategy id" />}
        <button disabled={!ready} onClick={() => void act(() => ui.enqueueJob({ kind, payload }), 'Job queued')}>Queue</button>
        <div className="small-text faint">Backtests run walk-forward at low priority with a memory cap, and wait while the machine is busy.</div>
      </div>
    </div>
  )
}
