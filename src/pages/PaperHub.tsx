// Paper Trading area — one place for everything paper: the 5 strategies (cards with backtest,
// walk-forward and the user's own auto paper results), each strategy's report, today's picks for
// manual checking, backtest history, plus the Paper Desk and Strategy Lab as sections.
// Paper only: nothing on these screens can reach a real broker.
import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { EmptyState, Loading, QueryView } from '../components/states'
import { SectionHead, StatCard } from '../components/widgets'
import { ValidationBadge } from '../components/ui'
import { dec, inr } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { ciTxt, pctTxt, reproView, rTxt } from '../lib/hub'
import type { BacktestReport, HubCard, HubPaper, RecCard, ReportSummary } from '../lib/schemas'
import { ago, istShort } from '../lib/time'

const PaperDesk = lazy(() => import('./PaperDesk').then((m) => ({ default: m.PaperDesk })))
const StrategyLab = lazy(() => import('./StrategyLab').then((m) => ({ default: m.StrategyLab })))

type Section = 'overview' | 'picks' | 'backtests' | 'desk' | 'lab'
const SECTIONS: { key: Section; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'picks', label: "Today's picks" },
  { key: 'backtests', label: 'Backtests' },
  { key: 'desk', label: 'Paper desk' },
  { key: 'lab', label: 'Strategy lab' },
]

const money = (v: string | null | undefined): string => (v === null || v === undefined ? '–' : inr(dec(v), 0))

function Verdict({ s }: { s: ReportSummary | null }) {
  if (!s) return <span className="badge">not run yet</span>
  if (s.synthetic) return <span className="badge warn" title="Option prices are modelled (Black-Scholes + India VIX); forward paper trading decides.">synthetic</span>
  return s.verdict === 'pass' ? <span className="badge green">gates passed</span> : <span className="badge red">gates not passed</span>
}

function EquityLine({ points, label }: { points: number[]; label: string }) {
  if (points.length < 2) return <EmptyState title="No equity curve yet" />
  const W = 600
  const H = 160
  const lo = Math.min(...points)
  const hi = Math.max(...points)
  const span = hi - lo || 1
  const xy = points.map((p, i) => `${((i / (points.length - 1)) * W).toFixed(1)},${(H - ((p - lo) / span) * (H - 8) - 4).toFixed(1)}`)
  const up = (points.at(-1) ?? 0) >= (points[0] ?? 0)
  const base = H - ((1 - lo) / span) * (H - 8) - 4
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="none" style={{ height: 160 }}>
      {base > 0 && base < H && <line x1={0} x2={W} y1={base} y2={base} stroke="var(--line-2)" strokeDasharray="4 4" />}
      <polyline fill="none" stroke={up ? 'var(--green-2)' : 'var(--red-soft)'} strokeWidth={2} points={xy.join(' ')} />
    </svg>
  )
}

function PaperLine({ p }: { p: HubPaper }) {
  if (!p.account_id) return <span className="faint small-text">No auto paper account yet — turn on auto paper trading in Settings.</span>
  return (
    <span className="small-text">
      {p.trades} paper trades · win rate {pctTxt(p.win_rate)} <span className="faint">({ciTxt(p.win_rate_ci95)})</span> · net{' '}
      <span className={dec(p.net_pnl_inr ?? '0') >= 0n ? 'pos' : 'neg'}>{money(p.net_pnl_inr)}</span>
    </span>
  )
}

// ── Overview: 5 strategy cards ─────────────────────────────────────────────────────────────────
function StrategyCard({ c }: { c: HubCard }) {
  const best = c.walk_forward ?? c.backtest
  return (
    <article className="card col" style={{ gap: 10 }}>
      <div className="row spread">
        <h3 style={{ margin: 0 }}>{c.name}</h3>
        <Verdict s={best} />
      </div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <span className="badge purple">{c.style.replace('_', ' ')}</span>
        <span className="badge">decides {c.decides_at_ist} IST</span>
        {c.uses.map((u) => <span key={u} className="badge">{u}</span>)}
        {c.picks_24h > 0 && <span className="badge green">{c.picks_24h} pick{c.picks_24h > 1 ? 's' : ''} today</span>}
      </div>
      {best ? (
        <div className="grid cards" style={{ gap: 10 }}>
          <StatCard label={best.kind === 'walk_forward' ? 'Win rate (out of sample)' : 'Win rate (backtest)'} value={pctTxt(best.win_rate)} sub={ciTxt(best.win_rate_ci95)} />
          <StatCard label="Expectancy per trade" value={rTxt(best.expectancy_r)} sub={`${best.trades ?? 0} trades · PF ${best.profit_factor?.toFixed(2) ?? '–'}`} />
          <StatCard label="Max drawdown" value={pctTxt(best.max_dd)} sub={`${best.start} → ${best.end}`} />
        </div>
      ) : (
        <EmptyState title="No backtest yet">The first backtest runs once the price history download finishes.</EmptyState>
      )}
      <PaperLine p={c.paper} />
      <div className="row spread">
        <span className="faint small-text">{Object.entries(c.auto).map(([k, v]) => `${v} ${k}`).join(' · ') || 'no auto trades yet'}</span>
        <Link to={`/paper/strategy/${c.id}`} className="btn ghost">Open report →</Link>
      </div>
    </article>
  )
}

function Overview() {
  const q = useQuery({ queryKey: ['hub-overview'], queryFn: ui.hubOverview, refetchInterval: 60_000 })
  return (
    <QueryView q={q} rows={8}>
      {(d) => (
        <>
          <p className="faint small-text" style={{ margin: '0 0 12px' }}>{d.note}</p>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
            {d.strategies.map((c) => <StrategyCard key={c.id} c={c} />)}
          </div>
        </>
      )}
    </QueryView>
  )
}

// ── Picks (manual checking) ────────────────────────────────────────────────────────────────────
function PicksTable({ items }: { items: RecCard[] }) {
  if (items.length === 0) return <EmptyState title="No picks in this window">Swing, long-term and weekly picks appear after the evening scan; intraday picks at 09:46 IST.</EmptyState>
  return (
    <div className="table-wrap"><table>
      <thead><tr><th>Strategy</th><th>Pick</th><th className="num">Entry</th><th className="num">Stop</th><th className="num">Target</th><th className="num">Risk</th><th>Why</th><th>Status</th><th>When</th></tr></thead>
      <tbody>
        {items.map((r) => (
          <tr key={r.id}>
            <td className="small-text">{r.strategy_id}</td>
            <td>
              <span className={`badge ${r.side === 'BUY' ? 'buy' : 'sell'}`}>{r.side}</span> {r.symbol}
              {r.option?.strike && <span className="faint small-text"> {r.option.strike} {r.option.type} · {r.option.expiry}</span>}
            </td>
            <td className="num mono">{r.entry}</td>
            <td className="num mono">{r.stop_loss}</td>
            <td className="num mono">{r.targets.map((t) => t.price).join(' / ')}</td>
            <td className="num mono">{r.risk_inr ? inr(dec(r.risk_inr), 0) : '–'}</td>
            <td className="small-text" style={{ maxWidth: 320 }}>{r.why}</td>
            <td>{r.live ? <span className="badge green">live</span> : <span className="badge">{r.status}</span>} <ValidationBadge v={r.validation} /></td>
            <td className="faint small-text">{ago(r.created_at)}</td>
          </tr>
        ))}
      </tbody>
    </table></div>
  )
}

function Picks() {
  const [params, setParams] = useSearchParams()
  const hours = Number(params.get('hours') ?? '24') === 168 ? 168 : 24
  const q = useQuery({ queryKey: ['hub-picks', hours], queryFn: () => ui.hubPicks(hours), refetchInterval: 60_000 })
  return (
    <section className="card">
      <SectionHead
        title="Picks from the 5 strategies"
        right={
          <div className="tabs" role="tablist" aria-label="Window">
            {[24, 168].map((h) => (
              <button key={h} role="tab" aria-selected={hours === h} className={hours === h ? 'on' : ''} onClick={() => setParams((p) => { p.set('hours', String(h)); return p }, { replace: true })}>
                {h === 24 ? 'Last 24 h' : 'Last 7 days'}
              </button>
            ))}
          </div>
        }
      />
      <p className="faint small-text">Check each pick your own way before acting. Auto paper trading places these in the strategy's own paper account.</p>
      <QueryView q={q}>{(d) => <PicksTable items={d.items} />}</QueryView>
    </section>
  )
}

// ── Backtests list ─────────────────────────────────────────────────────────────────────────────
function Backtests() {
  const q = useQuery({ queryKey: ['hub-overview'], queryFn: ui.hubOverview })
  const nav = useNavigate()
  return (
    <section className="card">
      <SectionHead title="Latest backtests and walk-forward tests" />
      <p className="faint small-text">Research data ends before the locked holdout (from 1 Dec 2024). Walk-forward = parameters picked on past data, then traded on the next unseen period.</p>
      <QueryView q={q}>
        {(d) => (
          <div className="table-wrap"><table>
            <thead><tr><th>Strategy</th><th>Test</th><th>Period</th><th className="num">Trades</th><th className="num">Win rate</th><th className="num">Expectancy</th><th className="num">PF</th><th className="num">Max DD</th><th>Gates</th></tr></thead>
            <tbody>
              {d.strategies.flatMap((c) =>
                [c.walk_forward, c.backtest].filter((x): x is ReportSummary => x !== null).map((b) => (
                  <tr key={b.id} className="clickable" onClick={() => nav(`/paper/strategy/${c.id}?report=${b.id}`)}>
                    <td>{c.name}</td>
                    <td>{b.kind === 'walk_forward' ? 'walk-forward' : 'backtest'}{b.technical_only ? ' · technical only' : ''}</td>
                    <td className="small-text">{b.start} → {b.end}</td>
                    <td className="num">{b.trades ?? 0}</td>
                    <td className="num" title={ciTxt(b.win_rate_ci95)}>{pctTxt(b.win_rate)}</td>
                    <td className="num">{rTxt(b.expectancy_r)}</td>
                    <td className="num">{b.profit_factor?.toFixed(2) ?? '–'}</td>
                    <td className="num">{pctTxt(b.max_dd)}</td>
                    <td><Verdict s={b} /></td>
                  </tr>
                )),
              )}
            </tbody>
          </table></div>
        )}
      </QueryView>
    </section>
  )
}

// ── Strategy detail page ───────────────────────────────────────────────────────────────────────
function ReproCard({ r }: { r: BacktestReport }) {
  const v = reproView(r.lineage)
  return (
    <section className="card">
      <SectionHead title="Reproducibility" />
      <p className="small-text">
        {v.complete === null ? null : <span className={`badge ${v.complete ? 'green' : 'red'}`}>{v.complete ? 'complete' : 'incomplete'}</span>} {v.headline}
      </p>
      {v.points.length > 0 && (
        <ul className="small-text faint" style={{ margin: 0, paddingLeft: 18 }}>
          {v.points.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
    </section>
  )
}

function ReportView({ r }: { r: BacktestReport }) {
  return (
    <>
      <div className="grid cards">
        <StatCard label="Trades" value={String(r.trades)} sub={r.synthetic ? 'synthetic option prices' : 'real prices'} />
        <StatCard label="Win rate" value={pctTxt(r.gates.win_rate)} sub={ciTxt(r.gates.win_rate_ci95)} />
        <StatCard label="Expectancy" value={rTxt(r.expectancy_r)} sub={`profit factor ${r.profit_factor?.toFixed(2) ?? '–'}`} accent={(r.expectancy_r ?? 0) >= 0 ? 'green' : 'red'} />
        <StatCard label="Max drawdown" value={pctTxt(r.max_dd)} sub="at 0.5% risk per trade" />
        <StatCard label="Net (backtest size)" value={money(r.net_inr)} sub="fixed test size, after charges" />
      </div>
      <section className="card">
        <SectionHead title="Equity curve (0.5% risk per trade)" />
        <EquityLine points={r.equity} label="Equity curve" />
      </section>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))' }}>
        <section className="card">
          <SectionHead title="Robustness gates" />
          <ul className="small-text" style={{ margin: 0, paddingLeft: 18 }}>
            {(['deflated_sharpe', 'pbo', 'monte_carlo', 'anti_fake'] as const).map((k) => (
              <li key={k}>{k.replace('_', ' ')}: <b>{r.gates[k]?.verdict ?? 'not run'}</b></li>
            ))}
            {r.gates.note && <li className="faint">{r.gates.note}</li>}
          </ul>
          <p className="faint small-text">How trades ended: {Object.entries(r.exits).map(([k, v]) => `${k} ${v}`).join(' · ') || '–'}</p>
        </section>
        <ReproCard r={r} />
        <section className="card">
          <SectionHead title="By year" />
          <div className="table-wrap"><table>
            <thead><tr><th>Year</th><th className="num">Trades</th><th className="num">Win rate</th><th className="num">Expectancy</th><th className="num">Net</th></tr></thead>
            <tbody>{r.years.map((y) => (
              <tr key={y.year}><td>{y.year}</td><td className="num">{y.trades}</td><td className="num">{pctTxt(y.win_rate)}</td><td className="num">{rTxt(y.expectancy_r)}</td><td className={`num ${dec(y.net_inr) >= 0n ? 'pos' : 'neg'}`}>{money(y.net_inr)}</td></tr>
            ))}</tbody>
          </table></div>
        </section>
      </div>
      {r.walk_forward && (
        <section className="card">
          <SectionHead title={`Walk-forward windows · efficiency ${r.walk_forward.wfe?.toFixed(2) ?? '–'} · overfitting risk (PBO) ${pctTxt(r.walk_forward.pbo, 0)}`} />
          <div className="table-wrap"><table>
            <thead><tr><th>Trained on</th><th>Tested on</th><th>Chosen parameters</th><th className="num">IS exp.</th><th className="num">OOS trades</th><th className="num">OOS exp.</th></tr></thead>
            <tbody>{r.walk_forward.windows.map((w) => (
              <tr key={w.test_start}>
                <td className="small-text">{w.train_start} → {w.train_end}</td>
                <td className="small-text">{w.test_start} → {w.test_end}</td>
                <td className="small-text mono">{Object.entries(w.params).map(([k, v]) => `${k}=${v}`).join(' ')}</td>
                <td className="num">{rTxt(w.is_expectancy_r)}</td>
                <td className="num">{w.oos_trades}</td>
                <td className="num">{rTxt(w.oos_expectancy_r)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      )}
      {r.recent_trades && r.recent_trades.length > 0 && (
        <section className="card">
          <SectionHead title="Losing and winning trades (latest 200)" />
          <div className="table-wrap" style={{ maxHeight: 420, overflow: 'auto' }}><table>
            <thead><tr><th>Day</th><th>Symbol</th><th>Side</th><th className="num">Entry</th><th className="num">Exit</th><th>Exit</th><th className="num">R</th><th className="num">Net</th></tr></thead>
            <tbody>{[...r.recent_trades].reverse().map((t) => (
              <tr key={`${t.symbol}-${t.entry_at}`}>
                <td className="small-text">{t.day}</td><td>{t.symbol}</td><td>{t.side}</td>
                <td className="num mono">{t.entry}</td><td className="num mono">{t.exit}</td><td className="small-text">{t.exit_reason}</td>
                <td className={`num ${Number(t.r) >= 0 ? 'pos' : 'neg'}`}>{Number(t.r).toFixed(2)}</td>
                <td className={`num ${dec(t.net) >= 0n ? 'pos' : 'neg'}`}>{money(t.net)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      )}
    </>
  )
}

export function StrategyDetail() {
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const q = useQuery({ queryKey: ['hub-strategy', id], queryFn: () => ui.hubStrategy(id), refetchInterval: 60_000 })
  const pick = params.get('report')
  const other = useQuery({
    queryKey: ['hub-backtest', pick],
    queryFn: () => ui.hubBacktest(pick ?? ''),
    enabled: pick !== null && /^bt-\d{14}-[0-9a-f]{6}$/.test(pick),
  })
  return (
    <div className="page">
      <Link to="/paper" className="faint small-text">← Paper Trading</Link>
      <QueryView q={q} rows={10}>
        {(d) => {
          const shown = (pick && other.data) || d.walk_forward || d.backtest
          return (
            <>
              <section className="card col" style={{ gap: 8 }}>
                <div className="row spread"><h2 style={{ margin: 0 }}>{d.name}</h2><Verdict s={shown} /></div>
                <p className="small-text" style={{ margin: 0 }}>{d.rules}</p>
                <div className="row small-text" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {d.params.map((p) => (
                    <span key={p.name} className="badge" title={`${p.note} (range ${p.min}–${p.max})`}>
                      {p.name} = {(shown?.params ?? {})[p.name] ?? p.default}
                    </span>
                  ))}
                </div>
                <PaperLine p={d.paper} />
              </section>
              {d.history.length > 0 && (
                <div className="tabs" role="tablist" aria-label="Report">
                  {d.history.slice(0, 8).map((h) => (
                    <button key={h.id} role="tab" aria-selected={shown?.id === h.id} className={shown?.id === h.id ? 'on' : ''} onClick={() => setParams({ report: h.id }, { replace: true })}>
                      {h.kind === 'walk_forward' ? 'WF' : 'BT'} {istShort(h.created_at)}
                    </button>
                  ))}
                </div>
              )}
              {pick && other.isPending ? <Loading rows={6} /> : shown ? <ReportView r={shown.report} /> : <EmptyState title="No backtest yet">The first backtest runs once the price history download finishes.</EmptyState>}
              <section className="card">
                <SectionHead title="Picks (last 14 days)" />
                <PicksTable items={d.picks} />
              </section>
              <section className="card">
                <SectionHead title="Auto paper trades" />
                {d.auto_trades.length === 0 ? (
                  <EmptyState title="Nothing handled yet">Turn on auto paper trading in Settings; picks are then placed in this strategy's own paper account.</EmptyState>
                ) : (
                  <div className="table-wrap"><table>
                    <thead><tr><th>Pick</th><th className="num">Qty</th><th>Result</th><th>When</th></tr></thead>
                    <tbody>{d.auto_trades.map((t) => (
                      <tr key={t.rec_id}>
                        <td>{t.side} {t.symbol}{t.legs > 0 && <span className="faint small-text"> · {t.legs}-leg basket</span>}</td>
                        <td className="num">{t.qty || '–'}</td>
                        <td>{t.status}{t.reason && <span className="faint small-text"> · {t.reason}</span>}</td>
                        <td className="faint small-text">{ago(t.created_at)}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
              </section>
            </>
          )
        }}
      </QueryView>
    </div>
  )
}

// ── the area ───────────────────────────────────────────────────────────────────────────────────
export function PaperHub() {
  const [params, setParams] = useSearchParams()
  const section = SECTIONS.find((s) => s.key === params.get('section'))?.key ?? 'overview'
  return (
    <div className="page">
      <section className="card">
        <div className="lbl">Paper mode · virtual money · real NSE prices</div>
        <h2 style={{ margin: '6px 0 12px' }}>Paper Trading</h2>
        <div className="tabs" role="tablist" aria-label="Paper trading sections">
          {SECTIONS.map((s) => (
            <button key={s.key} role="tab" aria-selected={section === s.key} className={section === s.key ? 'on' : ''} onClick={() => setParams({ section: s.key }, { replace: true })}>
              {s.label}
            </button>
          ))}
        </div>
      </section>
      {section === 'overview' && <Overview />}
      {section === 'picks' && <Picks />}
      {section === 'backtests' && <Backtests />}
      <Suspense fallback={<Loading rows={6} />}>
        {section === 'desk' && <PaperDesk />}
        {section === 'lab' && <StrategyLab />}
      </Suspense>
    </div>
  )
}
