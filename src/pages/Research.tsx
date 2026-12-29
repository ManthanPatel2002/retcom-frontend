// Manual research session: progress, the five specialist agents, decisions, backtests and history.
// Every number is a stored server result. A step that failed says so; nothing is filled in here.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { StartResearch } from '../components/StartResearch'
import { EmptyState, QueryView } from '../components/states'
import { SectionHead } from '../components/widgets'
import { useResearchCurrent } from '../ctx/research'
import { useSession } from '../ctx/session'
import { errText, useToast } from '../ctx/toast'
import { dec, inr } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { isLive, num, pollMs, STATUS_TEXT, summaryLine, tone, winRateText } from '../lib/research'
import type { BacktestBrief, ResearchAgent, ResearchDetail, ResearchHead } from '../lib/schemas'
import { ago, istHm, istShort } from '../lib/time'

const label = (s: string): string => s.replace(/_/g, ' ')
const price = (v: string | null): string => (v === null ? '–' : inr(dec(v)))

function Badge({ s, text }: { s: string; text?: string }) {
  return <span className={`badge ${tone(s)}`}>{text ?? label(s)}</span>
}

function Lines({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div className="small-text">
      <div className="lbl">{title}</div>
      <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </div>
  )
}

function Head({ d }: { d: ResearchDetail }) {
  const { user } = useSession()
  const toast = useToast()
  const qc = useQueryClient()
  const act = useMutation({
    mutationFn: (a: 'cancel' | 'retry') => ui.researchAction(d.id, a),
    onSuccess: (r) => toast(r.status === 'running' ? 'Retrying the steps that did not finish.' : 'Research stopped. Open paper positions are still watched.', 'ok'),
    onError: (e) => toast(errText(e), 'bad'),
    onSettled: () => qc.invalidateQueries({ queryKey: ['researchSessions'] }),
  })
  const admin = user?.role === 'admin'
  return (
    <section className="card">
      <div className="row spread">
        <div>
          <div className="lbl">Started {istShort(d.created_at)} {istHm(d.created_at)} IST · {d.phase_label}</div>
          <h2 style={{ margin: '6px 0' }}><Badge s={d.status} text={STATUS_TEXT[d.status]} /></h2>
          <div className="small-text muted">Daily prices up to {d.session_day}{d.calendar_note && ` · ${d.calendar_note}`} · model requests {d.llm.requests} of {d.llm.limit}</div>
        </div>
        <div className="row">
          {admin && d.can_cancel && <button className="small" disabled={act.isPending} onClick={() => act.mutate('cancel')}>Stop research</button>}
          {admin && d.can_retry && <button className="small primary" disabled={act.isPending} onClick={() => act.mutate('retry')}>Retry unfinished steps</button>}
        </div>
      </div>
      <div className="bar-track" role="progressbar" aria-label="Research progress" aria-valuenow={d.progress} aria-valuemin={0} aria-valuemax={100} style={{ marginTop: 12 }}>
        <div className="bar-fill" style={{ width: `${d.progress}%` }} />
      </div>
      {d.error && <div className="state error" role="alert" style={{ marginTop: 12 }}>{d.error}</div>}
      <ol style={{ listStyle: 'none', padding: 0, margin: '14px 0 0' }} className="col">
        {d.stages.map((s) => (
          <li key={s.key} className="row small-text">
            <Badge s={s.status} />
            <span>{s.title}</span>
            <span className="muted">{s.error || s.note}</span>
            {s.attempt > 1 && <span className="faint">try {s.attempt}</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}

function AgentCard({ a }: { a: ResearchAgent }) {
  const tests = a.backtests_passed + a.backtests_failed
  return (
    <article className="card col">
      <div className="row spread"><h3>{a.name}</h3><Badge s={a.status} /></div>
      <div className="small-text muted">{a.error || a.task || a.about}</div>
      {a.market_view && <p style={{ margin: 0 }}>{a.market_view}</p>}
      {a.views.map((v) => (
        <div key={`${v.symbol}-${v.horizon}`} className="small-text">
          <span className={`badge ${v.bias === 'bull' ? 'buy' : v.bias === 'bear' ? 'sell' : ''}`}>{v.symbol} {v.bias}</span>{' '}
          {v.why} <span className="faint">[{v.evidence_ids.join(', ')}]</span>
        </div>
      ))}
      <div className="small-text muted">
        {a.evidence_count === null ? '–' : a.evidence_count} evidence items · {a.candidates} candidates · {a.ideas} ideas
        {tests > 0 && ` · backtests ${a.backtests_passed} passed, ${a.backtests_failed} failed`}
        {a.confidence && ` · evidence quality ${a.confidence}`}
      </div>
      {a.symbols.length > 0 && <div className="small-text faint">Read: {a.symbols.slice(0, 12).join(', ')}{a.symbols.length > 12 && ` +${a.symbols.length - 12}`}</div>}
      <Lines title="Risks" items={a.risks} />
      <Lines title="Missing data" items={a.missing_data} />
      <Lines title="Checks" items={a.checks} />
      <div className="faint small-text">{a.model || 'no model answer'}{a.finished_at && ` · finished ${istHm(a.finished_at)} IST`}</div>
    </article>
  )
}

function Metrics({ title, b }: { title: string; b: BacktestBrief }) {
  const x = b.extended
  const rows: [string, ReactNode][] = [
    ['Win rate', winRateText(b)],
    ['Average result per trade', num(b.expectancy_r, 3, 'R')],
    ['Profit factor', num(b.profit_factor)],
    ['Max drawdown', num(b.max_drawdown_pct, 1, '%')],
    ['Deflated Sharpe (needed)', `${num(b.deflated_sharpe?.value)} (${num(b.deflated_sharpe?.min)})`],
    ['Sharpe / Sortino (yearly)', `${num(x?.sharpe_annual)} / ${num(x?.sortino_annual)}`],
    ['Reward to risk', num(x?.reward_risk)],
    ['Longest losing streak', num(x?.max_losing_streak, 0)],
    ['Average holding', num(x?.avg_holding_days, 1, ' days')],
    ['Return / NIFTY', `${num(x?.return_pct, 1, '%')} / ${num(x?.benchmark?.return_pct, 1, '%')}`],
  ]
  const regimes = Object.entries(x?.regimes ?? {})
  return (
    <div className="grow" style={{ minWidth: 260 }}>
      <div className="lbl">{title}</div>
      <table className="small-text"><tbody>
        {rows.map(([k, v]) => <tr key={k}><td className="muted">{k}</td><td className="mono">{v}</td></tr>)}
        {regimes.map(([k, r]) => <tr key={k}><td className="muted">Market {label(k)}</td><td className="mono">{r.trades} trades · {num(r.expectancy_r, 3, 'R')}</td></tr>)}
      </tbody></table>
    </div>
  )
}

function Ideas({ d }: { d: ResearchDetail }) {
  return (
    <section className="card">
      <SectionHead title="Strategy ideas and backtests" right={<span className="small-text faint">real price history, after charges and slippage</span>} />
      {d.hypotheses.length === 0 && <EmptyState title="No strategy ideas in this session" />}
      <div className="col" style={{ gap: 14 }}>
        {d.hypotheses.map((h) => {
          const reading = d.review?.findings.find((f) => f.hypothesis_id === h.id)
          return (
            <details key={h.id} open={h.status === 'passed'}>
              <summary><Badge s={h.status} /> {h.strategy_id ? `${label(h.strategy_id)}${h.version ? ` v${h.version}` : ''}` : 'new rule'} · {h.text}</summary>
              <div className="col" style={{ marginTop: 8 }}>
                {h.reason && <div className="small-text muted">{h.reason}</div>}
                {h.result && (
                  <>
                    <div className="small-text faint">{h.trial_no} versions of this strategy tried so far. More tries make a lucky result more likely, and the gates account for that.</div>
                    <div className="row" style={{ alignItems: 'flex-start', gap: 24 }}>
                      <Metrics title="Unseen data (validation)" b={h.result.out_of_sample} />
                      <Metrics title="Development data" b={h.result.in_sample} />
                    </div>
                    <Lines title={h.result.passed ? 'Notes' : 'Why it was rejected'} items={h.result.passed ? h.result.notes : h.result.reasons} />
                  </>
                )}
                {reading && <div className="small-text">{reading.reading}</div>}
                {reading && <Lines title="Concerns" items={reading.concerns} />}
              </div>
            </details>
          )
        })}
      </div>
      {d.awaiting_approval.length > 0 && (
        <div className="state" style={{ marginTop: 14 }}>
          <div>
            Passed the backtest gates and waiting for your approval to start paper trading:{' '}
            {d.awaiting_approval.map((x) => (
              <span key={`${x.strategy_id}-${x.version}`}>
                {x.agent ? <Link to={`/agents/${x.agent}`}>{label(x.strategy_id)} v{x.version}</Link> : `${label(x.strategy_id)} v${x.version}`}{' '}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function Decisions({ d }: { d: ResearchDetail }) {
  return (
    <section className="card">
      <SectionHead title="Decisions after consensus and risk checks" right={<span className="small-text faint">paper only</span>} />
      {d.watchlist_reason && <div className="state small-text">Watchlist only: {d.watchlist_reason}</div>}
      {d.decisions.length === 0 ? <EmptyState title="No candidate reached a decision" /> : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Stock</th><th>Horizon</th><th>Decision</th><th>Score / needed</th><th>Reason</th><th /></tr></thead>
            <tbody>{d.decisions.map((x) => (
              <tr key={x.decision_id}>
                <td>{x.symbol}</td><td>{label(x.horizon)}</td><td>{label(x.final)}</td>
                <td className="mono">{Number(x.score).toFixed(2)} / {Number(x.threshold).toFixed(2)}</td>
                <td className="small-text">{x.reason}</td>
                <td>{x.rec_id && <Link to={`/advisor?rec=${x.rec_id}`}>open</Link>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {d.candidates.length > 0 && (
        <details style={{ marginTop: 12 }}>
          <summary>{d.candidates.length} candidates from the strategy rules</summary>
          <div className="table-wrap"><table>
            <thead><tr><th>Stock</th><th>Strategy</th><th>Side</th><th>Entry</th><th>Stop</th><th>Targets</th></tr></thead>
            <tbody>{d.candidates.map((c) => (
              <tr key={c.candidate_id}>
                <td>{c.symbol}</td><td>{label(c.strategy_id)} v{c.strategy_version} <Badge s={c.version_status} /></td><td>{c.side}</td>
                <td className="mono">{price(c.entry)}</td><td className="mono">{price(c.stop_loss)}</td><td className="mono">{c.targets.map(price).join(', ')}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </details>
      )}
      {d.paper_trades.length > 0 && (
        <details style={{ marginTop: 12 }}>
          <summary>{d.paper_trades.length} paper records from this session</summary>
          <div className="table-wrap"><table>
            <thead><tr><th>Stock</th><th>Strategy</th><th>Status</th><th>Entry</th><th>Exit</th><th>Net result</th></tr></thead>
            <tbody>{d.paper_trades.map((t) => (
              <tr key={t.rec_id}>
                <td>{t.symbol}</td><td>{label(t.strategy_id)}{t.strategy_version && ` v${t.strategy_version}`}</td><td>{label(t.status)}{!t.published && ' (agent book)'}</td>
                <td className="mono">{price(t.entry_price)}</td><td>{t.exit_reason ? label(t.exit_reason) : '–'}</td><td className="mono">{price(t.net_pnl)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </details>
      )}
    </section>
  )
}

function Written({ d }: { d: ResearchDetail }) {
  const a = d.advisor
  const warnings = 'warnings' in d.summary ? d.summary.warnings : []
  if (!a && !d.review && warnings.length === 0) return null
  return (
    <section className="card col">
      <SectionHead title={a ? a.headline : 'Session notes'} />
      {a && <p style={{ margin: 0 }}>{a.summary}</p>}
      {a && <Lines title="Agents agree" items={a.agreements} />}
      {a && <Lines title="Agents disagree" items={a.disagreements} />}
      {a && <Lines title="Risks" items={a.risks} />}
      {d.review && <div className="small-text"><div className="lbl">Backtest review</div>{d.review.overall} {d.review.paper_note}</div>}
      {d.review && <Lines title="Next questions" items={d.review.next_questions} />}
      <Lines title="Warnings" items={warnings} />
      {'note' in d.summary && <div className="faint small-text">{d.summary.note}</div>}
    </section>
  )
}

function Facts({ d }: { d: ResearchDetail }) {
  const log = useQuery({
    queryKey: ['researchSessions', 'events', d.id],
    queryFn: () => ui.researchEvents(d.id),
    refetchInterval: isLive(d.status) ? 5_000 : false,
  })
  return (
    <section className="card">
      <details>
        <summary>System checks, models and activity log</summary>
        <div className="col" style={{ marginTop: 12, gap: 14 }}>
          {d.checks.map((c) => <div key={c.name} className="small-text"><Badge s={c.status} /> {c.name}: <span className="muted">{c.detail}</span></div>)}
          {d.models.length > 0 && (
            <div className="table-wrap"><table>
              <thead><tr><th>Model</th><th>Used by</th><th>Available</th><th>Structured output</th><th>Requests (30 days)</th><th>Errors</th><th>Average time</th></tr></thead>
              <tbody>{d.models.map((m) => (
                <tr key={m.model}>
                  <td>{m.model}</td><td>{m.roles.join(', ')}</td>
                  <td>{m.available === null ? 'unknown' : m.available ? 'yes' : 'no'}</td>
                  <td>{m.structured_output === null ? 'unknown' : m.structured_output ? 'yes' : 'no'}</td>
                  <td className="mono">{m.requests}</td><td className="mono">{m.error_rate === null ? '–' : `${(m.error_rate * 100).toFixed(0)}%`}</td>
                  <td className="mono">{m.avg_latency_ms === null ? '–' : `${(m.avg_latency_ms / 1000).toFixed(1)} s`}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
          <QueryView q={log}>
            {(e) => <div>{e.items.map((x) => <div key={x.id} className="small-text"><span className="faint mono">{istHm(x.at)}</span> {x.level !== 'info' && <Badge s="warn" text={x.level} />} {x.message}</div>)}</div>}
          </QueryView>
        </div>
      </details>
    </section>
  )
}

function Session({ id }: { id: string }) {
  const q = useQuery({
    queryKey: ['researchSessions', 'detail', id],
    queryFn: () => ui.researchSession(id),
    refetchInterval: (x) => (x.state.data && isLive(x.state.data.status) ? pollMs(x.state.data.status) : false),
  })
  return (
    <QueryView q={q} rows={6}>
      {(d) => (
        <>
          <Head d={d} />
          <Written d={d} />
          <section className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }} aria-label="Specialist agents">
            {d.agents.map((a) => <AgentCard key={a.agent} a={a} />)}
          </section>
          <Decisions d={d} />
          <Ideas d={d} />
          <Facts d={d} />
        </>
      )}
    </QueryView>
  )
}

function HistoryRow({ h, on, pick }: { h: ResearchHead; on: boolean; pick: () => void }) {
  return (
    <button className="small" style={{ justifyContent: 'flex-start', textAlign: 'left', width: '100%' }} aria-current={on} onClick={pick}>
      <Badge s={h.status} text={STATUS_TEXT[h.status]} /> {istShort(h.created_at)} {istHm(h.created_at)} · {h.phase_label}
      <span className="faint"> {summaryLine(h)}</span>
    </button>
  )
}

export function ResearchPage() {
  const [params, setParams] = useSearchParams()
  const cur = useResearchCurrent()
  const history = useQuery({ queryKey: ['researchSessions', 'history', cur.data?.session?.id, cur.data?.session?.status], queryFn: ui.researchHistory })
  const id = params.get('id') ?? cur.data?.session?.id
  const pick = (x: string) => setParams({ id: x }, { replace: true })
  const m = cur.data?.market
  return (
    <div className="page">
      <section className="card">
        <div className="row spread" style={{ gap: 16 }}>
          <div>
            <div className="lbl">Manual research</div>
            <h1 style={{ margin: '6px 0 4px', fontSize: 24 }}>Research the market now</h1>
            {m && <div className="small-text muted">{m.label} · last complete session {m.session_day}{m.calendar_note && ` · ${m.calendar_note}`}</div>}
          </div>
          <StartResearch onStarted={pick} />
        </div>
      </section>
      {id ? <Session key={id} id={id} /> : cur.data && (
        <div className="card"><EmptyState title="No research yet">Press Start researching. Five agents read the latest data, code checks risk, and new strategy ideas are backtested.</EmptyState></div>
      )}
      <section className="card">
        <SectionHead title="History" />
        <QueryView q={history} isEmpty={(h) => h.items.length === 0} empty={<EmptyState title="No past sessions" />}>
          {(h) => <div className="col">{h.items.map((x) => <HistoryRow key={x.id} h={x} on={x.id === id} pick={() => pick(x.id)} />)}</div>}
        </QueryView>
        {cur.data?.session && <div className="faint small-text" style={{ marginTop: 8 }}>Updated {ago(new Date(cur.dataUpdatedAt).toISOString())}</div>}
      </section>
    </div>
  )
}
