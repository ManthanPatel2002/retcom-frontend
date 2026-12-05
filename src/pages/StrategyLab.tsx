// 04 · Strategy Lab — registry, the 5-step loop (build → backtest → paper → review → improve) with
// real status, walk-forward backtest (read-only dry run), version history and agent proposals.
// Building new strategies needs the strategy engine (strategies PLAN Task 0): shown as coming later.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { AsOf, ComingLater, EmptyState, QueryView } from '../components/states'
import { SectionHead } from '../components/widgets'
import { useLiveEvents } from '../ctx/live'
import { errText, useToast } from '../ctx/toast'
import { dec, fmt, inr, sign } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { BacktestResult, type GateMetrics, type Leaderboard, type Registry, SetupGates } from '../lib/schemas'
import { ago, istShort } from '../lib/time'

type Version = Registry['items'][number]

const pctTxt = (v: string | null | undefined) => (v ? `${fmt(dec(v), 1, false)}%` : '—')
const num2 = (v: string | null | undefined) => (v ? fmt(dec(v), 2, false) : '—')

function MetricRow({ m, label }: { m: GateMetrics | undefined; label: string }) {
  return (
    <tr>
      <td className="muted">{label}</td>
      <td className="num">{m?.n ?? '—'}</td>
      <td className="num">{pctTxt(m?.win_rate)}</td>
      <td className={`num ${m?.expectancy_r ? sign(dec(m.expectancy_r)) : ''}`}>{m?.expectancy_r ? `${num2(m.expectancy_r)}R` : '—'}</td>
      <td className="num">{num2(m?.profit_factor)}</td>
      <td className={`num ${m?.net_pnl_inr ? sign(dec(m.net_pnl_inr)) : ''}`}>{m?.net_pnl_inr ? inr(m.net_pnl_inr, 0) : '—'}</td>
    </tr>
  )
}

function GatesTable({ g }: { g: SetupGates }) {
  return (
    <>
      <table>
        <thead>
          <tr><th /><th className="num">Trades</th><th className="num">Win rate</th><th className="num">Expectancy</th><th className="num">PF</th><th className="num">Net</th></tr>
        </thead>
        <tbody>
          <MetricRow label="In-sample (70%)" m={g.in_sample} />
          <MetricRow label="Out-of-sample (30%)" m={g.out_of_sample} />
        </tbody>
      </table>
      <div className="row small-text" style={{ marginTop: 8, flexWrap: 'wrap' }}>
        <span className={`badge ${g.gate2_in_sample ? 'green' : 'red'}`}>Gate 2 in-sample {g.gate2_in_sample ? 'pass' : 'fail'}</span>
        <span className={`badge ${g.gate3_out_of_sample ? 'green' : 'red'}`}>Gate 3 out-of-sample {g.gate3_out_of_sample ? 'pass' : 'fail'}</span>
        {g.gates_not_run.map((x) => <span key={x} className="badge">{x.replace(/_/g, ' ')}: not run</span>)}
      </div>
    </>
  )
}

function Pipeline({ v, lb, proposals }: { v: Version | undefined; lb: Leaderboard['items'][number] | undefined; proposals: number }) {
  const gates = v ? SetupGates.safeParse(v.metrics) : null
  const bt = gates?.success ? gates.data : null
  const paperN = lb?.paper?.n ?? 0
  const steps = [
    { t: '1 · Build', s: v ? `v${v.version} params registered` : 'no version yet', ok: !!v },
    { t: '2 · Backtest', s: bt ? `${(bt.in_sample.n ?? 0) + (bt.out_of_sample.n ?? 0)} trades · ${bt.passed_backtest_gates ? 'gates 2-3 pass' : 'gates fail'}` : 'not run', ok: !!bt?.passed_backtest_gates },
    { t: '3 · Paper trade', s: paperN ? `${paperN} closed paper trades` : 'no closed paper trades', ok: paperN >= 20 },
    { t: '4 · Review', s: lb?.paper?.sample_ok ? 'sample large enough to judge' : 'sample too small to judge', ok: !!lb?.paper?.sample_ok },
    { t: '5 · Improve', s: proposals ? `${proposals} proposal(s)` : 'no proposals yet', ok: false },
  ]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
      {steps.map((x, i) => (
        <div key={x.t} className="cell" style={x.ok ? { borderColor: '#123D2D' } : undefined}>
          <div className="row"><span className={`badge ${x.ok ? 'green' : ''}`}>{x.ok ? '✓' : i + 1}</span><strong className="small-text">{x.t}</strong></div>
          <div className="small-text muted" style={{ marginTop: 6 }}>{x.s}</div>
        </div>
      ))}
    </div>
  )
}

function Params({ p }: { p: Record<string, unknown> }) {
  const rows = Object.entries(p)
  if (rows.length === 0) return <span className="faint small-text">No parameters stored.</span>
  return (
    <table>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <td className="muted">{k.replace(/_/g, ' ')}</td>
            <td className="mono">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function BacktestPanel() {
  const toast = useToast()
  const jobs = useLiveEvents('jobs')
  const state = useQuery({ queryKey: ['backtestState'], queryFn: ui.backtestState, refetchInterval: 60_000 })
  const [startedAt, setStartedAt] = useState<string | null>(null)
  const [step, setStep] = useState(5)
  const ev = jobs.find((e) => e.data.type === 'backtest')
  const parsed = ev ? BacktestResult.safeParse(ev.data) : null
  const last = parsed?.success ? parsed.data : state.data?.last ?? null
  const busy = startedAt !== null && !(ev && ev.ts >= startedAt)

  async function run() {
    setStartedAt(new Date().toISOString())
    try {
      await ui.backtest(step)
      toast('Backtest started. It can take several minutes.')
    } catch (e) {
      setStartedAt(null)
      toast(errText(e), 'bad')
    }
  }

  return (
    <div className="card">
      <SectionHead
        title="Walk-forward backtest · swing setups"
        right={
          <div className="row">
            <label className="small-text muted">
              Step{' '}
              <select value={step} onChange={(e) => setStep(Number(e.target.value))} aria-label="Signal step in days">
                {[1, 3, 5, 10].map((x) => <option key={x} value={x}>{x}d</option>)}
              </select>
            </label>
            <button className="primary" disabled={busy || (state.data?.retry_after_s ?? 0) > 0} onClick={() => void run()}>
              {busy ? 'Running…' : 'Run backtest'}
            </button>
          </div>
        }
      />
      <p className="small-text faint" style={{ marginTop: 0 }}>
        Read-only run: evidence only, the strategy registry is not changed. Daily bars, real charges, conservative fills; per-signal (no portfolio limits).
      </p>
      {!last ? (
        <EmptyState title="No backtest run yet">Run one to see in-sample vs out-of-sample results per setup.</EmptyState>
      ) : last.status === 'failed' ? (
        <div className="error">Last backtest failed ({last.reason ?? 'error'}) {ago(last.finished ?? last.at)}.</div>
      ) : (
        <div className="col" style={{ gap: 16 }}>
          <div className="small-text muted">
            Finished {ago(last.finished ?? last.at)} · {last.universe ?? '?'} symbols · {last.total_trades ?? 0} trades · step {last.step ?? '?'}d
          </div>
          {Object.entries(last.setups ?? {}).map(([sid, g]) => (
            <div key={sid}>
              <div className="row" style={{ marginBottom: 6 }}>
                <strong>{sid}</strong>
                <span className={`badge ${g.passed_backtest_gates ? 'green' : 'red'}`}>{g.passed_backtest_gates ? 'passed gates 2-3' : 'did not pass'}</span>
              </div>
              <GatesTable g={g} />
            </div>
          ))}
          {last.note && <div className="disclaimer">{last.note}</div>}
        </div>
      )}
    </div>
  )
}

function Proposals() {
  const q = useQuery({ queryKey: ['changes'], queryFn: () => ui.changes(30) })
  return (
    <div className="card">
      <SectionHead title="Agent proposals & change history" />
      <QueryView q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="No proposals yet">The performance reviewer proposes changes only when the evidence supports them.</EmptyState>}>
        {(d) => (
          <div className="list">
            {d.items.map((c) => (
              <div key={c.id} className="li" style={{ alignItems: 'flex-start' }}>
                <span className={`badge ${c.status === 'adopted' ? 'green' : c.status === 'rejected' || c.status.startsWith('rolled') ? 'red' : 'purple'}`}>{c.status}</span>
                <div className="grow">
                  <div>{c.hypothesis}</div>
                  <div className="small-text faint">{c.kind} · {c.target} · {istShort(c.created_at)}{c.rollback_of ? ` · rollback of #${c.rollback_of}` : ''}</div>
                </div>
                {c.status === 'proposed' && (
                  <div className="row">
                    <button className="small" disabled title="Adoption goes through the reviewed advisor change flow">Accept → paper test</button>
                    <button className="small ghost" disabled>Reject</button>
                  </div>
                )}
              </div>
            ))}
            <ComingLater>Accept / reject from the UI: coming later (use the advisor change flow).</ComingLater>
          </div>
        )}
      </QueryView>
    </div>
  )
}

export function StrategyLab() {
  const [params, setParams] = useSearchParams()
  const tab = (['overview', 'backtests', 'proposals'] as const).find((t) => t === params.get('tab')) ?? 'overview'
  const reg = useQuery({ queryKey: ['registry'], queryFn: ui.registry })
  const lb = useQuery({ queryKey: ['leaderboard', 'lab'], queryFn: ui.leaderboard })
  const changes = useQuery({ queryKey: ['changes'], queryFn: () => ui.changes(30) })
  const ids = [...new Set([...(reg.data?.items.map((v) => v.strategy_id) ?? []), ...(lb.data?.items.map((x) => x.strategy_id) ?? [])])]
  const sel = params.get('strategy') && ids.includes(params.get('strategy') ?? '') ? (params.get('strategy') as string) : ids[0]
  const versions = reg.data?.items.filter((v) => v.strategy_id === sel) ?? []
  const current = versions.find((v) => v.status === 'active') ?? versions[0]
  const lbRow = lb.data?.items.find((x) => x.strategy_id === sel)
  const proposals = changes.data?.items.filter((c) => c.status === 'proposed' && sel && c.target.startsWith(sel.split('_')[0] ?? sel)).length ?? 0
  const gates = current ? SetupGates.safeParse(current.metrics) : null

  function set(k: string, v: string) {
    const p = new URLSearchParams(params)
    p.set(k, v)
    setParams(p, { replace: true })
  }

  return (
    <div className="page">
      <section className="card">
        <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div className="grow">
            <div className="lbl">Strategy Lab · self-improving agent</div>
            <div className="row" style={{ marginTop: 6 }}>
              {ids.length > 0 ? (
                <select aria-label="Strategy" value={sel} onChange={(e) => set('strategy', e.target.value)}>
                  {ids.map((i) => <option key={i}>{i}</option>)}
                </select>
              ) : (
                <span className="muted">No strategies registered yet</span>
              )}
              {current && <span className="badge purple">v{current.version}</span>}
              {current && <span className="badge">{current.status}</span>}
            </div>
          </div>
          <button disabled title="Needs the strategy engine (strategies PLAN Task 0)">Clone</button>
          <button disabled title="Needs the strategy engine (strategies PLAN Task 0)">+ New strategy</button>
          <ComingLater>Strategy builder: coming with the strategy engine</ComingLater>
        </div>
        <div className="tabs" role="tablist" style={{ marginTop: 14 }}>
          {(['overview', 'backtests', 'proposals'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => set('tab', t)}>
              {t === 'overview' ? 'Overview' : t === 'backtests' ? 'Backtesting' : 'Proposals'}
            </button>
          ))}
        </div>
      </section>

      {tab === 'backtests' && <BacktestPanel />}
      {tab === 'proposals' && <Proposals />}
      {tab === 'overview' && (
        <QueryView q={reg} rows={6}>
          {() =>
            !sel ? (
              <div className="card">
                <EmptyState title="No strategies yet">Run a backtest in the Backtesting tab, or let the advisor record paper trades. Strategies appear here with real results only.</EmptyState>
              </div>
            ) : (
              <>
                <section className="card">
                  <Pipeline v={current} lb={lbRow} proposals={proposals} />
                </section>
                <section className="g-main">
                  <div className="card">
                    <SectionHead title="Stored backtest evidence" asOf={current?.created_at ?? null} />
                    {gates?.success ? <GatesTable g={gates.data} /> : <EmptyState title="No backtest evidence on this version" />}
                    <div className="lbl" style={{ margin: '16px 0 8px' }}>Paper results</div>
                    {lbRow?.paper ? (
                      <table><tbody><MetricRow label="Paper (closed)" m={lbRow.paper} /></tbody></table>
                    ) : (
                      <span className="small-text muted">No closed paper trades yet.</span>
                    )}
                    <div className="small-text faint" style={{ marginTop: 8 }}>Equity curve: not stored by the current backtest yet (comes with the strategy engine).</div>
                  </div>
                  <div className="col" style={{ gap: 16 }}>
                    <div className="card">
                      <SectionHead title="Rules & parameters" />
                      {current ? <Params p={current.params} /> : <span className="muted small-text">Paper-only strategy: no registered parameters.</span>}
                    </div>
                    <div className="card">
                      <SectionHead title="Version history" />
                      {versions.length === 0 ? (
                        <span className="muted small-text">No versions.</span>
                      ) : (
                        <div className="list">
                          {versions.map((v) => {
                            const g = SetupGates.safeParse(v.metrics)
                            const pf = g.success ? g.data.out_of_sample.profit_factor : null
                            return (
                              <div key={v.version} className="li">
                                <span className="badge purple">v{v.version}</span>
                                <span className="grow small-text">{v.status} · {istShort(v.created_at)}</span>
                                <span className="mono small-text">PF {num2(pf)}</span>
                              </div>
                            )
                          })}
                        </div>
                      )}
                      <AsOf ts={reg.dataUpdatedAt ? new Date(reg.dataUpdatedAt).toISOString() : null} />
                    </div>
                  </div>
                </section>
              </>
            )
          }
        </QueryView>
      )}
    </div>
  )
}
