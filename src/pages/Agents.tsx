// Multi-agent advisor screens (design boards 07-11): Agent Command, Agent Workspace, Skills Library,
// Strategy Factory and Architecture. PAPER ONLY: every number is a paper or backtest result after
// charges and slippage; approvals (pause, promote) are admin-only and enforced by the server.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { EmptyState, QueryView } from '../components/states'
import { SectionHead, StatCard } from '../components/widgets'
import { errText, useToast } from '../ctx/toast'
import { dec, inr } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { pctTxt, rTxt } from '../lib/hub'
import { AGENT_IDS, AgentId, type AgentCard, type AgentStrategy, type BookMetrics, type DecisionRow } from '../lib/schemas'
import { ago, istShort } from '../lib/time'

const HORIZONS = ['intraday', 'swing', 'long_term'] as const
const money = (v: string | null | undefined): string => (v === null || v === undefined ? '–' : inr(dec(v), 0))
const n = (v: string | number | null | undefined): number | null => (v === null || v === undefined || v === '' ? null : Number(v))
const label = (s: string): string => s.replace(/_/g, ' ')
const short = (a: string): string => a.replace('-trader', '').replace('fundtech', 'fund+tech')

const STAGE_TONE: Record<string, string> = {
  approved: 'green',
  paper: 'purple',
  backtested: 'warn',
  candidate: '',
  suspended: 'red',
  retired: '',
}
// 'paper' is the unvalidated stage: it has not passed the promotion gates (M1 lifecycle policy)
const STAGE_TEXT: Record<string, string> = { paper: 'paper · unvalidated' }
function Stage({ s }: { s: string | null }) {
  return <span className={`badge ${STAGE_TONE[s ?? ''] ?? ''}`}>{s ? (STAGE_TEXT[s] ?? label(s)) : 'none'}</span>
}

function Dot({ color }: { color: string }) {
  return <span aria-hidden style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: color, marginRight: 6 }} />
}

function BookLine({ m }: { m: BookMetrics }) {
  if (m.n === 0) return <span className="faint small-text">No closed paper trades yet.</span>
  return (
    <span className="small-text">
      {m.n} trades · win {pctTxt(n(m.win_rate))} · {rTxt(n(m.expectancy_r))} · PF {n(m.profit_factor)?.toFixed(2) ?? '–'} · net{' '}
      <span className={dec(m.net_pnl_inr ?? '0') >= 0n ? 'pos' : 'neg'}>{money(m.net_pnl_inr)}</span>
      {!m.sample_ok && <span className="faint"> · fewer than 30 trades: not enough to judge</span>}
    </span>
  )
}

// ── 07 Agent Command ─────────────────────────────────────────────────────────────────────────
function AllocationBar({ items }: { items: AgentCard[] }) {
  return (
    <div>
      <div className="row" role="img" aria-label="Capital allocation by agent" style={{ height: 14, borderRadius: 7, overflow: 'hidden', gap: 0 }}>
        {items.map((a) => (
          <div
            key={a.agent}
            title={`${a.name}: ${(Number(a.weight) * 100).toFixed(0)}% · ${money(a.capital_inr)}${a.status === 'paused' ? ' (paused)' : ''}`}
            style={{ width: `${Number(a.weight) * 100}%`, background: a.color, opacity: a.status === 'paused' ? 0.3 : 1 }}
          />
        ))}
      </div>
      <div className="row small-text" style={{ gap: 14, flexWrap: 'wrap', marginTop: 8 }}>
        {items.map((a) => (
          <span key={a.agent}>
            <Dot color={a.color} />
            {a.name} {(Number(a.weight) * 100).toFixed(0)}% · {money(a.capital_inr)}
          </span>
        ))}
      </div>
    </div>
  )
}

function PauseButton({ a }: { a: AgentCard }) {
  const toast = useToast()
  const qc = useQueryClient()
  const m = useMutation({
    mutationFn: () => ui.setAgentStatus(a.agent, a.status === 'paused' ? 'active' : 'paused', a.status === 'paused' ? 'resumed from Agent Command' : 'paused from Agent Command'),
    onSuccess: () => {
      toast(a.status === 'paused' ? `${a.name} resumed` : `${a.name} paused: no new paper trades`)
      void qc.invalidateQueries({ queryKey: ['agents'] })
    },
    onError: (e) => toast(errText(e), 'bad'),
  })
  return (
    <button className="small ghost" disabled={m.isPending} onClick={() => m.mutate()} title="Admin only. Open paper trades still run to their stop or target.">
      {a.status === 'paused' ? 'Resume' : 'Pause'}
    </button>
  )
}

function AgentTile({ a }: { a: AgentCard }) {
  return (
    <article className="card col" style={{ gap: 8, borderTop: `3px solid ${a.color}` }}>
      <div className="row spread">
        <h3 style={{ margin: 0 }}>{a.name}</h3>
        <span className={`badge ${a.status === 'paused' ? 'red' : 'green'}`} title={a.status_reason}>{a.status}</span>
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {a.horizons.map((h) => <span key={h} className="badge purple">{label(h)}</span>)}
        <span className="badge">{a.instrument}</span>
      </div>
      <p className="faint small-text" style={{ margin: 0 }}>{a.about}</p>
      <div className="grid cards" style={{ gap: 8 }}>
        <StatCard label="Weight · capital" value={`${(Number(a.weight) * 100).toFixed(0)}%`} sub={money(a.capital_inr)} />
        <StatCard label="Expectancy (30d paper)" value={rTxt(n(a.paper_30d.expectancy_r))} sub={`${a.paper_30d.n} trades · rank ${a.rank_score ?? '–'}`} />
        <StatCard label="Today" value={`${a.signals_today} ideas`} sub={`${a.rejected_today} vetoed by risk`} />
      </div>
      <BookLine m={a.paper_30d} />
      <div className="row spread">
        <span className="faint small-text">
          {a.skills_own} own + {a.skills_shared} shared skills · {a.strategies} strategies{a.best_strategy ? ` · best: ${a.best_strategy}` : ''}
        </span>
        <div className="row" style={{ gap: 6 }}>
          <PauseButton a={a} />
          <Link to={`/agents/${a.agent}`} className="btn ghost">Workspace →</Link>
        </div>
      </div>
    </article>
  )
}

function VoteChips({ d }: { d: DecisionRow }) {
  return (
    <span className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
      {d.votes.map((v, i) => {
        const s = Number(v.signed)
        return (
          <span key={`${v.agent}-${i}`} className={`badge ${s > 0 ? 'green' : s < 0 ? 'red' : ''}`} title={`weight ${v.weight}${v.source ? ` · ${v.source}` : ''}`}>
            {short(v.agent)} {s > 0 ? '+' : ''}{s.toFixed(2)}
          </span>
        )
      })}
    </span>
  )
}

function ConsensusBoard() {
  const q = useQuery({ queryKey: ['consensus'], queryFn: ui.consensus, refetchInterval: 60_000 })
  return (
    <div className="card">
      <SectionHead title="Consensus board" right={<span className="faint small-text">weighted votes, never a plain majority</span>} />
      <QueryView q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="No decisions yet">The leader decides after the next agent run.</EmptyState>}>
        {(d) => (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Symbol</th><th>Horizon</th><th>Votes</th><th>Score / bar</th><th>Decision</th><th>Why</th></tr>
              </thead>
              <tbody>
                {d.items.map((x) => (
                  <tr key={x.decision_id}>
                    <td className="mono">{x.symbol}</td>
                    <td>{label(x.horizon)}</td>
                    <td><VoteChips d={x} /></td>
                    <td className="mono">{Number(x.score).toFixed(2)} / {Number(x.threshold).toFixed(2)}</td>
                    <td>
                      <span className={`badge ${x.final === 'buy' ? 'green' : x.final === 'sell' ? 'red' : ''}`}>{label(x.final)}</span>
                      {x.tranches > 1 && <span className="faint small-text"> · {x.tranches} tranches</span>}
                      {x.status !== 'proposed' && <span className="faint small-text"> · {x.status}</span>}
                    </td>
                    <td className="small-text"><span className="badge">{x.rule}</span> {x.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryView>
    </div>
  )
}

export function AgentLeaderboardCard({ compact = false }: { compact?: boolean }) {
  const q = useQuery({ queryKey: ['agent-leaderboard'], queryFn: () => ui.agentLeaderboard(30), refetchInterval: 120_000 })
  return (
    <div className="card">
      <SectionHead title="Agent leaderboard (30 days, paper)" right={compact ? <Link to="/agents" className="small-text">All agents →</Link> : undefined} />
      <QueryView q={q}>
        {(d) => (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>#</th><th>Agent</th><th>Agent book</th>{!compact && <th>Leader book</th>}<th>Rank</th></tr>
                </thead>
                <tbody>
                  {d.items.map((x, i) => (
                    <tr key={x.agent}>
                      <td>{i + 1}</td>
                      <td>{x.name}</td>
                      <td><BookLine m={x.agent_book} /></td>
                      {!compact && <td><BookLine m={x.leader_book} /></td>}
                      <td className="mono">{x.rank_score ?? '–'}{!x.enough_trades && <span className="faint"> *</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="faint small-text" style={{ margin: '8px 0 0' }}>{d.note} * fewer than 30 trades.</p>
          </>
        )}
      </QueryView>
    </div>
  )
}

export function AgentCommand() {
  const q = useQuery({ queryKey: ['agents'], queryFn: ui.agents, refetchInterval: 60_000 })
  return (
    <div className="col" style={{ gap: 16 }}>
      <QueryView q={q} rows={8}>
        {(d) => (
          <>
            <div className="card col" style={{ gap: 10 }}>
              <div className="row spread">
                <h2 style={{ margin: 0 }}>{d.leader.name}</h2>
                <span className="badge purple">{d.leader.decisions_today} decisions today</span>
              </div>
              <p className="faint small-text" style={{ margin: 0 }}>{d.leader.about}</p>
              <AllocationBar items={d.items} />
              <p className="faint small-text" style={{ margin: 0 }}>{d.note} Paper trading only.</p>
            </div>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
              {d.items.map((a) => <AgentTile key={a.agent} a={a} />)}
            </div>
          </>
        )}
      </QueryView>
      <ConsensusBoard />
      <AgentLeaderboardCard />
      <CalibrationCard />
    </div>
  )
}

// Confidence calibration from closed paper trades (weekly job). A band shows a rate only with
// enough trades; the score itself ranks ideas and is never a probability of profit.
function CalibrationCard() {
  const q = useQuery({ queryKey: ['calibration'], queryFn: ui.calibration, refetchInterval: 600_000 })
  const scopeName = (s: string) => (s === 'all' ? 'All agents' : s.replace(/^agent:/, '').replace(/^strategy:/, 'strategy '))
  return (
    <div className="card">
      <SectionHead title="Confidence calibration" right={<span className="small-text faint">closed paper trades only{q.data ? ` · rate shown from ${q.data.min_n} trades per band` : ''}</span>} />
      <QueryView q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title={q.data?.available === false ? 'Calibration table not migrated' : 'No calibration report yet'}>The weekly calibration job compares confidence bands with closed paper results. Until enough trades close, every band reads "uncalibrated".</EmptyState>}>
        {(d) => (
          <table>
            <thead><tr><th>Scope</th><th>Trades</th>{(['low', 'medium', 'high'] as const).map((b) => <th key={b}>{b} band</th>)}<th>As of</th></tr></thead>
            <tbody>
              {d.items.filter((r) => !r.scope.startsWith('strategy:')).map((r) => (
                <tr key={r.scope}>
                  <td>{scopeName(r.scope)}</td>
                  <td className="mono">{r.n}</td>
                  {(['low', 'medium', 'high'] as const).map((b) => {
                    const x = r.bands.find((y) => y.band === b)
                    return (
                      <td key={b} className="small-text">
                        {x && x.status === 'calibrated' && x.win_rate
                          ? <span title={`95% interval ${x.ci_low}–${x.ci_high}`}>{(Number(x.win_rate) * 100).toFixed(0)}% of {x.n}</span>
                          : <span className="faint">uncalibrated ({x?.n ?? 0})</span>}
                      </td>
                    )
                  })}
                  <td className="small-text faint" title={r.created_at}>{ago(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </QueryView>
    </div>
  )
}

// ── 08 Agent Workspace ───────────────────────────────────────────────────────────────────────
function PromoteButtons({ sid, v, status }: { sid: string; v: number; status: string }) {
  const toast = useToast()
  const qc = useQueryClient()
  const m = useMutation({
    mutationFn: (to: 'paper' | 'approved' | 'retired') => ui.promote(sid, v, to, `set to ${to} from the Agent Workspace`),
    onSuccess: (r) => {
      toast(`${r.strategy_id} v${r.version}: ${r.status}`)
      void qc.invalidateQueries({ queryKey: ['workspace'] })
      void qc.invalidateQueries({ queryKey: ['factory'] })
    },
    onError: (e) => toast(errText(e), 'bad'),
  })
  const moves: { to: 'paper' | 'approved' | 'retired'; text: string }[] = []
  if (status === 'backtested') moves.push({ to: 'paper', text: 'Start paper' })
  if (status === 'paper') moves.push({ to: 'approved', text: 'Approve (needs backtest gates + Gate 6)' })
  if (status !== 'retired') moves.push({ to: 'retired', text: 'Retire' })
  return (
    <span className="row" style={{ gap: 4 }}>
      {moves.map((x) => (
        <button key={x.to} className="small ghost" disabled={m.isPending} onClick={() => m.mutate(x.to)} title="Admin only. Approval needs Gate 6 (paper results) to pass.">
          {x.text}
        </button>
      ))}
    </span>
  )
}

function StrategyTable({ rows }: { rows: AgentStrategy[] }) {
  if (rows.length === 0) return <EmptyState title="No strategies for this horizon" />
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr><th>Strategy</th><th>Version</th><th>Stage</th><th>Backtest PF</th><th>OOS PF</th><th>Max DD</th><th>Gate 6</th><th>Paper (90d)</th><th /></tr>
        </thead>
        <tbody>
          {rows.flatMap((s) =>
            (s.versions.length ? s.versions : [null]).map((v, i) => (
              <tr key={`${s.strategy_id}-${v?.version ?? 0}`}>
                <td className="mono">{i === 0 ? s.strategy_id : ''}{i === 0 && <span className="faint small-text"> · {s.timeframe} · {s.instrument}</span>}</td>
                <td>{v ? `v${v.version}` : '–'}</td>
                <td><Stage s={v?.status ?? 'candidate'} /></td>
                <td className="mono">{v?.backtest_pf ?? '–'}</td>
                <td className="mono">{v?.oos_pf ?? '–'}</td>
                <td className="mono">{v?.max_dd_pct !== null && v?.max_dd_pct !== undefined ? `${v.max_dd_pct}%` : '–'}</td>
                <td>{v?.gate6 ? <span className={`badge ${v.gate6.passed ? 'green' : 'red'}`} title={v.gate6.reasons.join('; ')}>{v.gate6.passed ? 'passed' : 'not yet'}</span> : '–'}</td>
                <td>{i === 0 && s.paper ? <BookLine m={s.paper} /> : ''}</td>
                <td>{v && <PromoteButtons sid={s.strategy_id} v={v.version} status={v.status} />}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
  )
}

function ResearchForm({ agent }: { agent: AgentId }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const m = useMutation({
    mutationFn: () => ui.addResearch(agent, text.trim()),
    onSuccess: () => {
      toast('Idea queued for the next weekly improvement run')
      setText('')
      void qc.invalidateQueries({ queryKey: ['research'] })
    },
    onError: (e) => toast(errText(e), 'bad'),
  })
  return (
    <form
      className="col"
      style={{ gap: 8 }}
      onSubmit={(e) => {
        e.preventDefault()
        m.mutate()
      }}
    >
      <textarea value={text} maxLength={1000} rows={3} onChange={(e) => setText(e.target.value)} placeholder="A strategy idea for this agent (it goes through backtest → paper → your approval)" />
      <button className="primary" disabled={m.isPending || text.trim().length < 10}>Queue research idea</button>
    </form>
  )
}

export function AgentWorkspace() {
  const { id = '' } = useParams()
  const parsed = AgentId.safeParse(id)
  if (!parsed.success) return <Navigate to="/agents" replace />
  return <WorkspaceView agent={parsed.data} />
}

function WorkspaceView({ agent }: { agent: AgentId }) {
  const q = useQuery({ queryKey: ['workspace', agent], queryFn: () => ui.workspace(agent), refetchInterval: 60_000 })
  return (
    <QueryView q={q} rows={10}>
      {(d) => (
        <div className="col" style={{ gap: 16 }}>
          <div className="card col" style={{ gap: 8, borderTop: `3px solid ${d.color}` }}>
            <div className="row spread">
              <h2 style={{ margin: 0 }}>{d.name}</h2>
              <span className="row" style={{ gap: 6 }}>
                <span className={`badge ${d.status === 'paused' ? 'red' : 'green'}`}>{d.status}</span>
                <span className="badge">{(Number(d.weight) * 100).toFixed(0)}% · {money(d.capital_inr)}</span>
              </span>
            </div>
            <p className="faint small-text" style={{ margin: 0 }}>{d.about}</p>
            <span className="small-text">{d.signals_today} ideas today · {d.rejected_today} vetoed by the risk manager{d.status_reason ? ` · ${d.status_reason}` : ''}</span>
          </div>
          {d.horizons.map((h) => (
            <div key={h} className="card">
              <SectionHead title={`Strategies · ${label(h)}`} />
              <StrategyTable rows={d.strategies.filter((s) => s.horizon === h)} />
            </div>
          ))}
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
            <div className="card">
              <SectionHead title={`Skills (${d.skills_own.length} own + ${d.skills_shared.length} shared)`} />
              <div className="list">
                {d.skills_own.map((s) => (
                  <div key={s.id} className="li"><span className="badge purple">{s.id}</span><span className="small-text faint grow">{s.summary}</span><span className="faint small-text">v{s.version}</span></div>
                ))}
                <div className="li small-text faint">Shared: {d.skills_shared.map((s) => s.id).join(', ')}</div>
              </div>
            </div>
            <div className="card">
              <SectionHead title="Knowledge cited" />
              <ul className="small-text" style={{ margin: 0, paddingLeft: 18 }}>
                {d.knowledge.map((k) => <li key={k} className="mono">{k}</li>)}
              </ul>
            </div>
          </div>
          <div className="card">
            <SectionHead title="Improvement log" right={<span className="faint small-text">every change is logged, backtested and reversible</span>} />
            {d.improvement_log.length === 0 ? (
              <EmptyState title="No changes yet" />
            ) : (
              <div className="list">
                {d.improvement_log.map((c, i) => (
                  <div key={`${c.at}-${i}`} className="li">
                    <span className="badge">{c.status}</span>
                    <div className="grow"><div>{c.target}: {c.text}</div><div className="faint small-text">{c.kind} · {istShort(c.at)}</div></div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="card">
            <SectionHead title="Ask this agent to research an idea" />
            <ResearchForm agent={agent} />
          </div>
        </div>
      )}
    </QueryView>
  )
}

// ── 09 Skills Library ────────────────────────────────────────────────────────────────────────
export function SkillsLibrary() {
  const q = useQuery({ queryKey: ['skills'], queryFn: ui.skills, staleTime: 300_000 })
  const [group, setGroup] = useState<string>('all')
  return (
    <QueryView q={q} rows={10}>
      {(d) => (
        <div className="col" style={{ gap: 16 }}>
          <div className="card col" style={{ gap: 8 }}>
            <SectionHead title={`Skills library (${d.total})`} right={<span className="faint small-text">read-only here</span>} />
            <div className="tabs" role="tablist">
              {['all', ...Object.keys(d.groups)].map((g) => (
                <button key={g} role="tab" aria-selected={group === g} className={group === g ? 'on' : ''} onClick={() => setGroup(g)}>
                  {label(g)} {g !== 'all' && <span className="count">{d.groups[g]}</span>}
                </button>
              ))}
            </div>
            <ul className="small-text faint" style={{ margin: 0, paddingLeft: 18 }}>{d.rules.map((r) => <li key={r}>{r}</li>)}</ul>
          </div>
          <div className="card table-wrap">
            <table>
              <thead><tr><th>Skill</th><th>Group</th><th>What it does</th><th>Used by</th><th>Knowledge</th></tr></thead>
              <tbody>
                {d.items.filter((s) => group === 'all' || s.group === group).map((s) => (
                  <tr key={s.id}>
                    <td className="mono">{s.id} <span className="faint">v{s.version}</span></td>
                    <td><span className="badge">{label(s.group)}</span></td>
                    <td className="small-text">{s.summary}</td>
                    <td className="small-text">{s.used_by.map(short).join(', ') || '–'}</td>
                    <td className="small-text faint">{s.knowledge.length} file{s.knowledge.length === 1 ? '' : 's'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </QueryView>
  )
}

// ── 10 Strategy Factory ──────────────────────────────────────────────────────────────────────
function ResearchQueue() {
  const q = useQuery({ queryKey: ['research'], queryFn: ui.research })
  return (
    <div className="card">
      <SectionHead title="Research queue" />
      <QueryView q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="No ideas queued">Add one from an agent's workspace.</EmptyState>}>
        {(d) => (
          <div className="list">
            {d.items.map((r) => (
              <div key={r.id} className="li">
                <span className="badge">{r.status}</span>
                <div className="grow"><div>{r.text}</div><div className="faint small-text">{short(r.agent)} · {ago(r.created_at)}{r.result ? ` · ${r.result}` : ''}</div></div>
              </div>
            ))}
          </div>
        )}
      </QueryView>
    </div>
  )
}

export function StrategyFactory() {
  const q = useQuery({ queryKey: ['factory'], queryFn: ui.agentFactory, refetchInterval: 120_000 })
  return (
    <QueryView q={q} rows={10}>
      {(d) => (
        <div className="col" style={{ gap: 16 }}>
          <div className="card">
            <SectionHead title={`Agent × horizon (${d.registry_size} strategies)`} />
            <div className="table-wrap">
              <table>
                <thead><tr><th>Agent</th>{HORIZONS.map((h) => <th key={h}>{label(h)}</th>)}</tr></thead>
                <tbody>
                  {d.matrix.map((m) => (
                    <tr key={m.agent}>
                      <td><Link to={`/agents/${m.agent}`}>{m.name}</Link></td>
                      {HORIZONS.map((h) => {
                        const c = m.cells[h]
                        return (
                          <td key={h}>
                            {c ? (
                              <span className="col" style={{ gap: 2 }}>
                                <span><Stage s={c.best_stage} /> <span className="faint small-text">{c.n} strateg{c.n === 1 ? 'y' : 'ies'}</span></span>
                                <span className="faint small-text mono">{c.best_oos_pf ? `OOS PF ${c.best_oos_pf}` : 'not backtested'}</span>
                              </span>
                            ) : (
                              <span className="faint small-text">not offered</span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
            <div className="card">
              <SectionHead title="Fixed data split" />
              <div className="list">
                {Object.entries(d.split).map(([k, [a, b]]) => (
                  <div key={k} className="li"><span className="badge">{k}</span><span className="mono small-text">{a} → {b}</span></div>
                ))}
              </div>
              <p className="faint small-text">The test window is the locked holdout: one read per strategy family. Reads in the last 90 days: {d.test_window_reads_quarter}.</p>
            </div>
            <div className="card">
              <SectionHead title="Promotion gates" />
              <ol className="small-text" style={{ margin: 0, paddingLeft: 18 }}>
                {d.gates.map((g) => <li key={g.gate}><b>{g.gate}</b>: {g.rule}</li>)}
              </ol>
            </div>
          </div>
          <div className="card">
            <SectionHead title="Promotion queue (paper versions)" />
            {d.promotion_queue.length === 0 ? (
              <EmptyState title="Nothing in paper testing" />
            ) : (
              <div className="list">
                {d.promotion_queue.map((p) => (
                  <div key={`${p.strategy_id}-${p.version}`} className="li">
                    <span className="mono">{p.strategy_id} v{p.version}</span>
                    <span className="grow small-text faint">{short(p.agent)} · {p.paper ? `${p.paper.n} paper trades` : 'no paper trades yet'}</span>
                    {p.gate6 ? <span className={`badge ${p.gate6.passed ? 'green' : 'warn'}`} title={p.gate6.reasons.join('; ')}>Gate 6 {p.gate6.passed ? 'passed' : 'pending'}</span> : <span className="badge">Gate 6 not scored</span>}
                    <PromoteButtons sid={p.strategy_id} v={p.version} status="paper" />
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="card">
            <SectionHead title="Drift monitor" />
            {d.drift.length === 0 ? (
              <EmptyState title="No suspended versions">A version is suspended (and rolled back) when its paper results fall clearly below its backtest.</EmptyState>
            ) : (
              <div className="list">
                {d.drift.map((x) => (
                  <div key={`${x.strategy_id}-${x.version}`} className="li">
                    <span className="badge red">suspended</span>
                    <div className="grow"><div className="mono">{x.strategy_id} v{x.version}</div><div className="faint small-text">{x.note}{x.at ? ` · ${istShort(x.at)}` : ''}</div></div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <ResearchQueue />
        </div>
      )}
    </QueryView>
  )
}

// ── 11 Architecture (static) ─────────────────────────────────────────────────────────────────
const FLOW: { title: string; text: string }[] = [
  { title: '1 · Data', text: 'Prices, fundamentals (with filing dates), news, option chains. Every input has a snapshot id.' },
  { title: '2 · Context', text: 'Regime, global cues, flows, news-check. Event mode can block all new trades.' },
  { title: '3 · Five trader agents', text: 'News, Fundamental, Technical, Fund+Tech, Options. Code finds candidates; the agent keeps or drops them with evidence.' },
  { title: '4 · Leader consensus', text: 'Weighted votes with a correlation discount, per-horizon thresholds and hard rules. Never a plain majority.' },
  { title: '5 · Risk manager', text: 'Position size, stop, target, daily and per-agent limits. It can veto anything.' },
  { title: '6 · Paper books', text: 'Leader book = published ideas. Agent books = every risk-passed idea of that agent, losers included.' },
  { title: '7 · Daily review', text: 'Gate 6 on paper versions, drift → suspend and roll back, weekly weights (you apply).' },
]

export function Architecture() {
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="card">
        <SectionHead title="How the multi-agent advisor works" right={<span className="badge warn">paper only</span>} />
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
          {FLOW.map((f) => (
            <div key={f.title} className="card" style={{ background: 'var(--card-3)' }}>
              <b>{f.title}</b>
              <p className="small-text faint" style={{ margin: '6px 0 0' }}>{f.text}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="card small-text">
        <SectionHead title="Strategy lifecycle" />
        <p style={{ margin: 0 }}>
          <Stage s="candidate" /> → backtest gates 2–5 → <Stage s="backtested" /> → you start paper → <Stage s="paper" /> → backtest gates + Gate 6 + your approval → <Stage s="approved" />. New templates start at paper · unvalidated; only approved results count as validated.
          Drift moves a version to <Stage s="suspended" /> and restores the previous approved one. Nothing changes silently: every move is in the change log.
        </p>
        <p className="faint" style={{ marginBottom: 0 }}>Agents: {AGENT_IDS.map(short).join(' · ')}. Future models or data APIs plug in as another voter with its own weight and paper book.</p>
      </div>
    </div>
  )
}
