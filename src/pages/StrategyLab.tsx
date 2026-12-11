// 04 · Strategy Lab — registry, the 5-step loop (build → backtest → paper → review → improve) with
// real status, walk-forward backtest (read-only dry run), version history and agent proposals.
// Clone / New create a swing-parameter proposal (admin only) that is backtested before vs after with
// the robustness gates; Accept moves a passed proposal to paper testing (never straight to live).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { AsOf, EmptyState, QueryView } from '../components/states'
import { SectionHead } from '../components/widgets'
import { useLiveEvents } from '../ctx/live'
import { errText, useToast } from '../ctx/toast'
import { dec, fmt, inr, sign } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { BacktestResult, type ChangeBrief, ChangeBacktest, type GateMetrics, type GateVerdict, type Leaderboard, type Registry, SetupGates, SwingParamKeys } from '../lib/schemas'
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

const PARAM_LABEL: Record<(typeof SwingParamKeys)[number], string> = {
  rsi_lo: 'RSI low (20–60)',
  rsi_hi: 'RSI high (30–80)',
  vol_mult: 'Volume × average (1–3)',
  t1_r: 'Target 1 in R (1–4)',
  t2_r: 'Target 2 in R (1.5–6)',
  hold: 'Max hold days (5–40)',
  rs_min: 'Min RS rank (0–99)',
}

function ProposalForm({ mode, onClose }: { mode: 'clone' | 'new'; onClose: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const sp = useQuery({ queryKey: ['swingParams'], queryFn: ui.swingParams })
  const defaults: Record<string, string> = { rsi_lo: '40', rsi_hi: '55', vol_mult: '1.5', t1_r: '2', t2_r: '3', hold: '20', rs_min: '70' }
  const [vals, setVals] = useState<Record<string, string> | null>(null)
  const [hyp, setHyp] = useState('')
  const base = mode === 'clone' ? sp.data?.active : defaults
  const v = vals ?? base ?? null
  const save = useMutation({
    mutationFn: () =>
      ui.propose({
        hypothesis: hyp,
        params: Object.fromEntries(SwingParamKeys.map((k) => [k, k === 'hold' ? Number(v?.[k]) : String(v?.[k] ?? '')])),
      }),
    onSuccess: (d) => {
      toast(d.backtest.started ? `Proposal #${d.change_id} saved. Backtest started (several minutes).` : `Proposal #${d.change_id} saved. A backtest ran recently: run it from Proposals later.`)
      void qc.invalidateQueries({ queryKey: ['changes'] })
      onClose()
    },
    onError: (e) => toast(errText(e), 'bad'),
  })
  if (!v) return <div className="card"><EmptyState title="Loading parameters…" /></div>
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
      <SectionHead title={mode === 'clone' ? 'Clone the active swing strategy' : 'New swing strategy (from the template defaults)'} />
      <p className="small-text muted">Only the swing template exists so far. Your version is backtested against the active one (walk-forward, costs included, robustness gates). If it passes, you can accept it for paper testing. It only goes live after ≥ 30 paper trades (Gate 6).</p>
      <div className="g-2">
        {SwingParamKeys.map((k) => (
          <label key={k} className="col" style={{ gap: 4 }}>
            <span className="lbl">{PARAM_LABEL[k]}</span>
            <input value={v[k] ?? ''} inputMode="decimal" aria-label={PARAM_LABEL[k]} onChange={(e) => setVals({ ...v, [k]: e.target.value })} />
          </label>
        ))}
      </div>
      <label className="col" style={{ gap: 4, marginTop: 10 }}>
        <span className="lbl">Why should this be better? (hypothesis)</span>
        <input value={hyp} maxLength={500} onChange={(e) => setHyp(e.target.value)} placeholder="e.g. a tighter RSI band avoids weak pullbacks" />
      </label>
      <div className="row" style={{ gap: 8, marginTop: 12 }}>
        <button className="primary" disabled={save.isPending || hyp.trim().length < 5 || !sp.data?.can_edit}>Save & backtest</button>
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        {sp.data && !sp.data.can_edit && <span className="small-text faint">Only an admin can change strategies.</span>}
      </div>
    </form>
  )
}

function Verdict({ label, g }: { label: string; g: GateVerdict | null | undefined }) {
  const v = g?.verdict ?? 'not_run'
  const cls = v === 'pass' ? 'green' : v === 'fail' ? 'red' : ''
  const extra = g?.value !== undefined ? ` ${g.value}` : ''
  return <span className={`badge ${cls}`} title={g?.reason ?? ''}>{label}: {v.replace('_', ' ')}{extra}</span>
}

function BriefRow({ label, b }: { label: string; b: ChangeBrief | undefined }) {
  const rob = b?.robustness
  const ci = rob?.win_rate_ci95
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="row" style={{ gap: 8 }}>
        <strong>{label}</strong>
        <span className={`badge ${b?.passed_backtest_gates ? 'green' : 'red'}`}>{b?.passed_backtest_gates ? 'passed all backtest gates' : 'did not pass'}</span>
      </div>
      <table><tbody><MetricRow label="Out of sample" m={b?.out_of_sample ?? undefined} /></tbody></table>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <Verdict label="Deflated Sharpe" g={rob?.deflated_sharpe} />
        <Verdict label="PBO" g={rob?.pbo} />
        <Verdict label="Monte Carlo" g={rob?.monte_carlo} />
        <Verdict label="Anti-fake" g={rob?.anti_fake} />
        {ci?.[0] !== undefined && ci[1] !== undefined && <span className="small-text faint">win rate 95% CI {(ci[0] * 100).toFixed(0)}–{(ci[1] * 100).toFixed(0)}%</span>}
      </div>
      {b?.gates_not_run && b.gates_not_run.length > 0 && <span className="small-text faint">Not run: {b.gates_not_run.join(', ')}</span>}
    </div>
  )
}

function ChangeBacktestCard() {
  const jobs = useLiveEvents('jobs')
  const state = useQuery({ queryKey: ['changeBacktest'], queryFn: ui.changeBacktestState, refetchInterval: 60_000 })
  const ev = jobs.find((e) => e.data.type === 'change_backtest')
  const parsed = ev ? ChangeBacktest.safeParse(ev.data) : null
  const last = parsed?.success ? parsed.data : state.data?.last ?? null
  if (!last) return null
  return (
    <div className="card">
      <SectionHead title={`Latest proposal backtest${last.change_id ? ` · #${last.change_id}` : ''}`} />
      {last.status === 'failed' ? (
        <div className="error">Backtest failed ({last.reason ?? 'error'}) {ago(last.finished ?? last.at)}.</div>
      ) : (
        <div className="col" style={{ gap: 14 }}>
          <div className="small-text muted">Finished {ago(last.finished ?? last.at)} · result: <strong>{last.result ?? '—'}</strong></div>
          <BriefRow label="Current (before)" b={last.before} />
          <BriefRow label="Proposal (after)" b={last.after} />
        </div>
      )}
    </div>
  )
}

function Proposals() {
  const toast = useToast()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['changes'], queryFn: () => ui.changes(30) })
  const sp = useQuery({ queryKey: ['swingParams'], queryFn: ui.swingParams })
  const canEdit = sp.data?.can_edit === true
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['changes'] })
    void qc.invalidateQueries({ queryKey: ['registry'] })
  }
  const decide = useMutation({
    mutationFn: ({ id, d }: { id: number; d: 'accept' | 'reject' }) => ui.decideChange(id, d),
    onSuccess: (r) => {
      toast(r.status === 'paper_testing' ? `Accepted: paper testing as v${r.version ?? '?'} (not live until Gate 6)` : 'Rejected')
      refresh()
    },
    onError: (e) => toast(errText(e), 'bad'),
  })
  const rerun = useMutation({
    mutationFn: (id: number) => ui.backtestChange(id),
    onSuccess: () => toast('Backtest started. It can take several minutes.'),
    onError: (e) => toast(errText(e), 'bad'),
  })
  const badge = (st: string) => (st === 'paper_testing' || st === 'shadow' || st === 'applied' ? 'green' : st === 'rejected' || st === 'backtest_failed' || st.startsWith('rolled') ? 'red' : 'purple')
  return (
    <div className="col" style={{ gap: 16 }}>
      <ChangeBacktestCard />
      <div className="card">
        <SectionHead title="Proposals & change history" />
        <QueryView q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="No proposals yet">Use Clone or + New strategy, or wait for the performance reviewer (it proposes changes only when the evidence supports them).</EmptyState>}>
          {(d) => (
            <div className="list">
              {d.items.map((c) => (
                <div key={c.id} className="li" style={{ alignItems: 'flex-start' }}>
                  <span className={`badge ${badge(c.status)}`}>{c.status.replace('_', ' ')}</span>
                  <div className="grow">
                    <div>#{c.id} · {c.hypothesis}</div>
                    <div className="small-text faint">{c.kind} · {c.target} · {istShort(c.created_at)}{c.rollback_of ? ` · rollback of #${c.rollback_of}` : ''}</div>
                    {c.status === 'shadow' && <div className="small-text muted">Passed the backtest gates. Accept to paper-test it.</div>}
                  </div>
                  {canEdit && (c.status === 'proposed' || c.status === 'backtest_failed' || c.status === 'shadow') && (
                    <div className="row" style={{ gap: 6 }}>
                      {c.status === 'shadow' && <button className="small" disabled={decide.isPending} onClick={() => decide.mutate({ id: c.id, d: 'accept' })}>Accept → paper test</button>}
                      {c.status !== 'shadow' && <button className="small ghost" disabled={rerun.isPending} onClick={() => rerun.mutate(c.id)}>Run backtest</button>}
                      <button className="small ghost" disabled={decide.isPending} onClick={() => decide.mutate({ id: c.id, d: 'reject' })}>Reject</button>
                    </div>
                  )}
                </div>
              ))}
              {!canEdit && <span className="small-text faint">Only an admin can accept or reject proposals.</span>}
            </div>
          )}
        </QueryView>
      </div>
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
  const current = versions.find((v) => v.status === 'approved' || v.status === 'active') ?? versions[0]
  const lbRow = lb.data?.items.find((x) => x.strategy_id === sel)
  const proposals = changes.data?.items.filter((c) => c.status === 'proposed' && sel && c.target.startsWith(sel.split('_')[0] ?? sel)).length ?? 0
  const gates = current ? SetupGates.safeParse(current.metrics) : null
  const [form, setForm] = useState<'clone' | 'new' | null>(null)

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
          <button onClick={() => { setForm('clone'); set('tab', 'proposals') }}>Clone</button>
          <button onClick={() => { setForm('new'); set('tab', 'proposals') }}>+ New strategy</button>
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
      {tab === 'proposals' && form && <ProposalForm key={form} mode={form} onClose={() => setForm(null)} />}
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
