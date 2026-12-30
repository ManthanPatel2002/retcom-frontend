// 02 · AI Advisor — "What should I trade next?": style tabs with live counts, recommendation cards,
// details under the picked card (why, factor scores, risk check, missing inputs, lifecycle), Paper
// trade it, Re-scan, and the advisor chat, which knows the picked idea. Live orders stay disabled.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { AsOf, ComingLater, EmptyState, ErrorState, QueryView } from '../components/states'
import { ConfidenceBar, Meter, SideBadge } from '../components/widgets'
import { ValidationBadge } from '../components/ui'
import { useLiveEvents } from '../ctx/live'
import { useSession } from '../ctx/session'
import { useTicket } from '../ctx/ticket'
import { StartResearch } from '../components/StartResearch'
import { errText, useToast } from '../ctx/toast'
import { useAdvisorVersion, useRecSummary } from '../lib/advisor-hooks'
import { AdvisorChat } from '../features/advisorChat/AdvisorChat'
import { incomingQuestion } from '../features/advisorChat/format'
import { dec, fmt, inr, sign } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { api } from '../lib/http'
import { shareOf } from '../lib/instruments'
import { AGENT_IDS, AgentId, type DataQuality, type RecCard, type RecDetail, RecStyle, ScanResult } from '../lib/schemas'
import { provenanceText } from '../lib/provenance'
import { ago, istHm, istShort } from '../lib/time'

const STYLE_ORDER: RecStyle[] = ['intraday', 'swing', 'long_term', 'options']

function Levels({ r }: { r: RecCard }) {
  const t = r.targets[0]
  return (
    <div className="levels">
      <div>
        <div className="lbl">Entry</div>
        <div className="v">{fmt(dec(r.entry))}</div>
      </div>
      <div>
        <div className="lbl">Stop-loss</div>
        <div className="v neg">{fmt(dec(r.stop_loss))}</div>
      </div>
      <div>
        <div className="lbl">Target{r.targets.length > 1 ? 's' : ''}</div>
        <div className="v pos">{t ? r.targets.map((x) => fmt(dec(x.price))).join(' / ') : '—'}</div>
      </div>
    </div>
  )
}

function Card({ r, on, onPick }: { r: RecCard; on: boolean; onPick: () => void }) {
  return (
    <button className={`card rec-card${on ? ' on' : ''}`} onClick={onPick} aria-expanded={on}>
      <div className="row" style={{ width: '100%' }}>
        <div className="avatar">{r.symbol.slice(0, 2)}</div>
        <div className="grow">
          <div className="row">
            <strong className="mono">{r.symbol}</strong>
            <SideBadge side={r.side} />
            <ValidationBadge v={r.validation} />
            {!r.live && <span className="badge">{r.status}</span>}
          </div>
          <div className="small-text faint">
            {r.exchange} · {r.sector} · {r.strategy_id} v{r.strategy_version}{r.agent ? ` · ${r.agent.replace('-trader', '')}` : ''}{r.book === 'agent' ? ' · agent book' : ''}
          </div>
        </div>
        <div style={{ width: 120 }}>
          <ConfidenceBar value={r.confidence} band={r.confidence_band} />
        </div>
      </div>
      <Levels r={r} />
      <div className="row small-text" style={{ gap: 14 }}>
        <span className="muted">
          Risk : Reward <span className="mono" style={{ color: 'var(--text-hi)' }}>{r.reward_risk ? `1 : ${fmt(dec(r.reward_risk), 1, false)}` : '—'}</span>
        </span>
        <span className="muted">
          Risk <span className="mono" style={{ color: 'var(--text-hi)' }}>{r.risk_inr ? inr(r.risk_inr, 0) : '—'}</span> ({r.risk_pct}%)
        </span>
        <span className="grow" />
        <span className="faint">valid till {istShort(r.valid_until)}</span>
      </div>
      <div className="small-text muted">{r.why}</div>
    </button>
  )
}

function Factors({ d }: { d: RecDetail }) {
  return (
    <div className="col" style={{ gap: 8 }}>
      {d.factors.map((f) => (
        <div key={f.label} className="factor" title={f.agents.join(', ')}>
          <span className="muted">{f.label}</span>
          {f.status === 'missing' ? (
            <span className="faint small-text">no view from this agent</span>
          ) : (
            <Meter pct={f.score ?? 0} tone={(f.score ?? 0) >= 60 ? 'green' : (f.score ?? 0) > 0 ? 'purple' : 'red'} />
          )}
          <span className="mono small-text" style={{ textAlign: 'right' }}>{f.score === null ? '—' : f.score}</span>
        </div>
      ))}
      <span className="faint small-text">Score = the agent's strength when it agrees with the trade side; 0 when it disagrees.</span>
    </div>
  )
}

function SimilarSetups({ strategy }: { strategy: string }) {
  const q = useQuery({ queryKey: ['perf', 'all'], queryFn: () => ui.performance() })
  const m = q.data?.by_strategy[strategy]
  if (q.isPending) return <span className="faint small-text">Loading past setups…</span>
  if (q.error) return <ErrorState error={q.error} />
  if (!m || m.n === 0) return <span className="small-text muted">No closed paper trades from {strategy} yet.</span>
  return (
    <div className="small-text muted">
      {strategy}: {m.n} closed paper trades · win rate {m.win_rate ? `${fmt(dec(m.win_rate), 1, false)}%` : '—'} · expectancy{' '}
      <span className={m.expectancy_r ? sign(dec(m.expectancy_r)) : ''}>{m.expectancy_r ? `${fmt(dec(m.expectancy_r), 2, false)}R` : '—'}</span> · net{' '}
      <span className={m.net_pnl_inr ? sign(dec(m.net_pnl_inr)) : ''}>{m.net_pnl_inr ? inr(m.net_pnl_inr, 0) : '—'}</span>
      {!m.sample_ok && ' · small sample, treat with caution'}
    </div>
  )
}

function useRec(id: string | null) {
  const v = useAdvisorVersion()
  return useQuery({ queryKey: ['rec', id, v], queryFn: () => ui.rec(id ?? ''), enabled: id !== null, placeholderData: (p) => (p?.id === id ? p : undefined) })
}

function Detail({ id }: { id: string }) {
  const q = useRec(id)
  const ticket = useTicket()
  const toast = useToast()
  const nav = useNavigate()
  const { account } = useSession()
  const [showSimilar, setShowSimilar] = useState(false)

  async function paperTrade(d: RecDetail) {
    try {
      const found = await api.search(d.symbol)
      const inst = shareOf(d, found)
      if (!inst) {
        const share = d.segment === 'delivery' || d.segment === 'intraday'
        toast(share ? `${d.symbol} is not in the instrument list.` : 'Open the option chain to paper trade this idea.', 'bad')
        return
      }
      const t = d.targets[0]
      ticket({
        inst,
        side: d.side,
        qty: d.quantity,
        product: d.style === 'intraday' ? 'MIS' : d.segment === 'delivery' ? 'CNC' : 'NRML',
        from: {
          recId: d.id,
          label: `${d.strategy_id} · confidence ${d.confidence}%`,
          price: d.entry,
          stop: d.stop_loss,
          ...(t ? { target: t.price } : {}),
          riskInr: d.risk_inr,
        },
      })
    } catch (e) {
      toast(errText(e), 'bad')
    }
  }

  return (
    <div className="card rec-detail">
        <QueryView q={q} rows={8}>
          {(d) => (
            <div className="col" style={{ gap: 14 }}>
              <div>
                <div className="row">
                  <h3 className="mono" style={{ margin: 0 }}>{d.symbol}</h3>
                  <SideBadge side={d.side} />
                  <span className="badge purple">{d.timeframe}</span>
                </div>
                <p style={{ margin: '8px 0 0' }}>{d.headline}</p>
                <p className="small-text faint" style={{ margin: '4px 0 0' }}>{d.confidence_note}</p>
                {d.evidence_note && <p className="small-text warn" style={{ margin: '4px 0 0' }}>{d.evidence_note}</p>}
              </div>
              <Evidence d={d} />
              <div>
                <div className="lbl" style={{ marginBottom: 8 }}>Why the agent likes it</div>
                <Factors d={d} />
              </div>
              {Object.entries(d.reasons).length > 0 && (
                <ul className="small-text muted" style={{ margin: 0, paddingLeft: 18 }}>
                  {Object.entries(d.reasons).flatMap(([k, xs]) => xs.slice(0, 3).map((x, i) => <li key={`${k}${i}`}><span className="faint">{k}:</span> {x}</li>))}
                </ul>
              )}
              <div className="note small-text">
                <strong>Risk check · {d.risk_check.verdict ?? 'n/a'}</strong>
                {' '}· risk {d.risk_check.risk_inr ? inr(d.risk_check.risk_inr, 0) : '—'} ({d.risk_check.risk_pct}% of capital)
                {d.risk_check.event_mode && ` · event mode ${d.risk_check.event_mode}`}
                {d.risk_check.reasons.length > 0 && <div style={{ marginTop: 4 }}>{d.risk_check.reasons.join(' · ')}</div>}
              </div>
              {d.invalidation && <div className="small-text muted">Invalid if: {d.invalidation.text}</div>}
              {d.news_check && <div className="small-text muted">News check: {d.news_check}</div>}
              {d.events_in_window.length > 0 && <div className="small-text warn">Events in window: {d.events_in_window.join(', ')}</div>}
              {d.missing_inputs.length > 0 && (
                <div className="small-text warn">Missing inputs: {d.missing_inputs.join(', ')}. Confidence was capped where data was missing.</div>
              )}
              {d.data_quality && <DataQualityNote dq={d.data_quality} />}
              {d.outcome && (
                <div className="small-text">
                  Outcome: <span className={d.outcome.net_pnl ? sign(dec(d.outcome.net_pnl)) : ''}>{d.outcome.net_pnl ? inr(d.outcome.net_pnl) : '—'}</span>
                  {d.outcome.r_multiple && ` (${d.outcome.r_multiple}R)`} · {d.outcome.exit_reason ?? ''}
                </div>
              )}
              {d.lifecycle.length > 0 && (
                <div className="list">
                  {d.lifecycle.map((e, i) => (
                    <div key={i} className="li small-text">
                      <span className="mono faint" style={{ width: 90 }}>{istShort(e.at)}</span>
                      <span className="grow">{e.event.replace('_', ' ')} {e.note}</span>
                      {e.price && <span className="mono">{fmt(dec(e.price))}</span>}
                    </div>
                  ))}
                </div>
              )}
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <button className="primary" disabled={!d.live || !account} onClick={() => void paperTrade(d)} title={!account ? 'Create a paper account first' : undefined}>
                  Paper trade it
                </button>
                <button disabled title="Live trading is coming later.">Review live order</button>
                <ComingLater>Live orders: coming later</ComingLater>
              </div>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <button className="small" onClick={() => setShowSimilar((s) => !s)} aria-expanded={showSimilar}>Show past similar setups</button>
                <button className="small" onClick={() => nav(`/chain?symbol=${encodeURIComponent(d.symbol)}`)}>Hedge with options</button>
              </div>
              {showSimilar && <SimilarSetups strategy={d.strategy_id} />}
              {d.knowledge_used.length > 0 && <div className="faint small-text">Knowledge used: {d.knowledge_used.join(', ')}</div>}
              <div className="faint small-text">{provenanceText(d)}</div>
            </div>
          )}
        </QueryView>
    </div>
  )
}

function ScanButton() {
  const toast = useToast()
  const jobs = useLiveEvents('jobs')
  const state = useQuery({ queryKey: ['scanState'], queryFn: ui.scanState, refetchInterval: 60_000 })
  const [startedAt, setStartedAt] = useState<string | null>(null)
  const lastJob = jobs.find((e) => e.data.type === 'scan')
  const parsed = lastJob ? ScanResult.safeParse(lastJob.data) : null
  const last = parsed?.success ? parsed.data : state.data?.last ?? null
  const busy = startedAt !== null && !(lastJob && lastJob.ts >= startedAt)

  async function go() {
    setStartedAt(new Date().toISOString())
    try {
      await ui.scan('swing')
      toast('Scan started. Results arrive in a few minutes.')
    } catch (e) {
      setStartedAt(null)
      toast(errText(e), 'bad')
    }
  }
  return (
    <div className="col" style={{ alignItems: 'flex-end', gap: 4 }}>
      <button className="small" onClick={() => void go()} title="Runs the swing scanner only: no agents, no backtests" disabled={busy || (state.data?.retry_after_s ?? 0) > 0}>
        {busy ? 'Scanning…' : 'Quick re-scan'}
      </button>
      {last && (
        <span className="faint small-text" title={last.reason ?? ''}>
          Last scan {ago(last.finished ?? last.at)}:{' '}
          {last.status === 'failed' ? `failed (${last.reason ?? 'error'})` : `${last.n_candidates ?? 0} candidates of ${last.universe_size ?? '?'}`}
          {' '}· agents review them on the next run
        </span>
      )}
    </div>
  )
}

// Calibration (closed paper trades in this confidence band), the scanner setup it came from, and
// the trader agents' consensus votes. All from the API; nothing here is estimated in the browser.
function Evidence({ d }: { d: Pick<RecCard, 'calibration' | 'opportunity' | 'votes'> }) {
  const cal = d.calibration
  const votes = d.votes ?? []
  if (!cal && !d.opportunity && votes.length === 0) return null
  return (
    <div className="col" style={{ gap: 6 }}>
      {cal && (
        <div className="small-text">
          <span className={`badge ${cal.status === 'calibrated' ? 'ok' : 'warn'}`}>{cal.status === 'none' ? 'no calibration yet' : cal.status}</span>{' '}
          <span className="muted">{cal.note}</span>
        </div>
      )}
      {d.opportunity && (
        <div className="small-text muted">Scanner setup: <span className="badge purple">{d.opportunity.state.replace(/_/g, ' ')}</span></div>
      )}
      {votes.length > 0 && (
        <div className="small-text muted">
          Agent votes:{' '}
          {votes.map((v) => (
            <span key={v.agent} className={`badge ${Number(v.signed) > 0 ? 'buy' : Number(v.signed) < 0 ? 'sell' : ''}`} title={`weight ${v.weight} · ${v.source}`} style={{ marginRight: 4 }}>
              {v.agent} {Number(v.signed) > 0 ? '+' : ''}{v.signed}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export function Advisor() {
  const [params, setParams] = useSearchParams()
  const summary = useRecSummary()
  const v = useAdvisorVersion()
  const style = RecStyle.catch('swing').parse(params.get('style') ?? 'swing')
  const [scope, setScope] = useState<'live' | 'all'>('live')
  const agentP = AgentId.safeParse(params.get('agent'))
  const agent = agentP.success ? agentP.data : undefined
  const book = params.get('book') === 'agent' ? 'agent' : 'leader'
  const list = useQuery({ queryKey: ['recs', style, scope, v, agent, book], queryFn: () => ui.recs(style, scope, 30, agent, book), placeholderData: (p) => p })
  const { account } = useSession()
  const items = list.data?.items ?? []
  const picked = params.get('rec') || null
  const rec = useRec(picked).data
  const expanded = params.get('view') === 'chat'
  const loc = useLocation()
  const nav = useNavigate()
  const tabs = summary.data?.by_style ?? STYLE_ORDER.map((k) => ({ key: k, label: k, blurb: '', count: 0 }))
  const blurb = tabs.find((t) => t.key === style)?.blurb

  function set(k: string, val: string | null) {
    const p = new URLSearchParams(params)
    if (val === null) p.delete(k)
    else p.set(k, val)
    setParams(p, { replace: true })
  }

  function taken() {
    const p = new URLSearchParams(params)
    p.delete('ask')
    void nav({ search: p.toString() }, { replace: true, state: null })
  }

  return (
    <div className="page">
      <section className="card">
        <div className="row spread" style={{ flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div className="lbl">AI Advisor · recommendation engine</div>
            <h2 style={{ margin: '6px 0 4px' }}>What should I trade next?</h2>
            <div className="small-text muted">
              Paper capital {account ? inr(account.capital, 0) : '—'} · {summary.data?.vetoed_24h ?? 0} ideas vetoed by risk in 24h
              {summary.data?.last_run && <> · last run {summary.data.last_run.type} {summary.data.last_run.status} at {istHm(summary.data.last_run.started_at)}</>}
            </div>
          </div>
          <div className="col" style={{ alignItems: 'flex-end', gap: 10 }}>
            <button type="button" className="small advisor-open-chat" onClick={() => set('view', expanded ? null : 'chat')}>{expanded ? 'Back to ideas' : 'Ask the advisor'}</button>
            <StartResearch />
            <ScanButton />
          </div>
        </div>
        <div className="row" style={{ marginTop: 16, flexWrap: 'wrap' }} hidden={expanded}>
          <div className="tabs" role="tablist" aria-label="Trading style">
            {tabs.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={style === t.key}
                className={style === t.key ? 'on' : ''}
                onClick={() => {
                  const p = new URLSearchParams(params)
                  p.set('style', t.key)
                  p.delete('rec')
                  setParams(p, { replace: true })
                }}
              >
                {t.label} <span className="badge">{t.count}</span>
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Scope">
            <button className={scope === 'live' ? 'on' : ''} onClick={() => setScope('live')}>Open</button>
            <button className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>History</button>
          </div>
          <select aria-label="Agent" value={agent ?? ''} onChange={(e) => set('agent', e.target.value || null)}>
            <option value="">All agents</option>
            {AGENT_IDS.map((a) => <option key={a} value={a}>{a.replace('-trader', '').replace('fundtech', 'fund+tech')}</option>)}
          </select>
          <div className="seg" role="group" aria-label="Book">
            <button className={book === 'leader' ? 'on' : ''} onClick={() => set('book', null)} title="Published by the leader after consensus">Leader book</button>
            <button className={book === 'agent' ? 'on' : ''} onClick={() => set('book', 'agent')} title="Every risk-passed idea of the agents, paper only">Agent books</button>
          </div>
          <span className="grow" />
          {blurb && <span className="small-text muted">{blurb}</span>}
          <AsOf ts={list.data?.as_of} />
        </div>
      </section>
      <section className={expanded ? '' : 'g-main'}>
        <div className="col" style={{ gap: 12 }} hidden={expanded}>
          {picked && !items.some((r) => r.id === picked) && <Detail id={picked} />}
          <QueryView
            q={list}
            rows={6}
            isEmpty={(d) => d.items.length === 0}
            empty={
              <div className="card">
                <EmptyState title={scope === 'live' ? 'No live ideas for this style' : 'No ideas yet for this style'}>
                  {style === 'intraday' || style === 'options'
                    ? 'This style needs intraday bars or the option chain from the broker feed.'
                    : 'The last run found nothing that passed the risk and confidence checks. That is a valid outcome.'}
                </EmptyState>
              </div>
            }
          >
            {(d) => (
              <>
                {d.items.map((r) => (
                  <div key={r.id} className="col" style={{ gap: 8 }}>
                    <Card r={r} on={r.id === picked} onPick={() => set('rec', r.id === picked ? null : r.id)} />
                    {r.id === picked && <Detail id={r.id} />}
                  </div>
                ))}
                <div className="disclaimer">Confidence ranks ideas; it is not a probability of profit. Research and paper trading only.</div>
              </>
            )}
          </QueryView>
        </div>
        <div className={expanded ? '' : 'advisor-chat-col'}>
          <AdvisorChat
            idea={rec ? { id: rec.id, symbol: rec.symbol, side: rec.side, sector: rec.sector } : null}
            expanded={expanded}
            onExpand={() => set('view', expanded ? null : 'chat')}
            incoming={incomingQuestion(loc.state, params)}
            onTaken={taken}
          />
        </div>
      </section>
    </div>
  )
}

function covText(label: string, c: DataQuality['coverage']['bars_1d']): string {
  if (!c) return `${label}: not measured`
  const yrs = c.years !== null ? `${c.years} y` : 'depth unknown'
  return `${label}: ${c.status} · ${yrs}${c.last_date ? ` to ${c.last_date}` : ''}`
}

function DataQualityNote({ dq }: { dq: DataQuality }) {
  const weak = [dq.coverage.bars_1d, dq.coverage.fundamentals].some((c) => !c || c.status !== 'ok') || dq.stale_inputs.length > 0
  return (
    <div className={`small-text ${weak ? 'warn' : 'muted'}`}>
      Data quality: {covText('price history', dq.coverage.bars_1d)} · {covText('fundamentals', dq.coverage.fundamentals)}
      {dq.stale_inputs.length > 0 && ` · stale at decision: ${dq.stale_inputs.join(', ')}`}
    </div>
  )
}
