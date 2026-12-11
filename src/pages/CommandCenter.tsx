// 01 · Command Center — indices, market status, capital, agent stats, chart with agent overlays,
// picks, sector heat, strategy leaderboard, agent activity, news, quick actions. All values are live
// API data; each widget shows its own loading / empty / error / stale state.
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PriceChart } from '../components/PriceChart'
import { INDICATOR_LABEL, type IndicatorKey } from '../lib/chart'
import { heatStyle, marketLine } from '../lib/format'
import { AsOf, EmptyState, ErrorState, Loading, QueryView } from '../components/states'
import { ConfidenceBar, IndexCell, Meter, SectionHead, SideBadge, StatCard } from '../components/widgets'
import { useSession } from '../ctx/session'
import { useAdvisorVersion } from '../lib/advisor-hooks'
import { dec, fmt, inr, pct, sign, sub } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { useIndexRows, usePaperFunds, useSystem } from '../lib/hooks'
import type { Tf } from '../lib/schemas'
import { ago, istHm } from '../lib/time'
import { AgentLeaderboardCard } from './Agents'

function IndexStrip() {
  const q = useIndexRows('headline')
  const { data: sys } = useSystem()
  const stale = sys?.market.is_live === true && sys.feed.state === 'stale'
  return (
    <section className="ticker" aria-label="Indices">
      {q.error ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !q.rows ? (
        Array.from({ length: 5 }, (_, i) => <div key={i} className="cell"><Loading rows={2} /></div>)
      ) : (
        q.rows.map((r) => <IndexCell key={r.key} r={r} stale={stale} />)
      )}
      <div className="cell" style={{ borderColor: '#3A2D5C' }}>
        <div className="lbl">Market</div>
        {sys ? (
          <>
            <div style={{ fontWeight: 600, marginTop: 6, color: sys.market.is_live ? 'var(--green)' : 'var(--text-hi)' }}>
              {marketLine(sys.market)}
            </div>
            <div className="asof" style={{ marginTop: 4 }}>
              Pre-open 9:00 IST{!sys.market.holiday_list_verified && ' · holiday list unverified'}
            </div>
          </>
        ) : (
          <Loading rows={2} />
        )}
      </div>
    </section>
  )
}

function LivePortfolioCard() {
  const q = useQuery({ queryKey: ['brokerHoldings'], queryFn: ui.brokerHoldings, refetchInterval: 60_000 })
  if (q.isPending) return <div className="card"><Loading /></div>
  if (q.error) return <div className="card"><ErrorState error={q.error} /></div>
  const d = q.data
  if (d.status !== 'ok')
    return (
      <StatCard
        label="Live portfolio · Angel One"
        value={<span className="muted" style={{ fontSize: 16 }}>Not connected</span>}
        sub={d.reason}
        foot={<Link to="/settings">Broker settings →</Link>}
      />
    )
  return (
    <StatCard
      label="Live portfolio · Angel One (read-only)"
      value={inr(d.value)}
      sub={<>P&amp;L <span className={sign(dec(d.pnl))}>{inr(d.pnl)}{d.pnl_pct ? ` (${d.pnl_pct}%)` : ''}</span> · today <span className={sign(dec(d.day_change))}>{inr(d.day_change)}</span>{d.skipped > 0 && <span className="warn"> · {d.skipped} row(s) unreadable</span>}</>}
      foot={<><AsOf ts={d.as_of} /> · <Link to="/portfolio">Holdings →</Link></>}
    />
  )
}

function PaperCapitalCard() {
  const { account } = useSession()
  const f = usePaperFunds(account?.id ?? null)
  if (!account) return <StatCard label="Paper capital" value="—" sub={<Link to="/paper?section=desk">Create a paper account →</Link>} />
  if (f.isPending) return <div className="card"><Loading /></div>
  if (f.error) return <div className="card"><ErrorState error={f.error} /></div>
  const equity = f.data?.equity ?? f.data?.cash
  const start = dec(account.capital)
  const eq = equity ? dec(equity) : null
  return (
    <StatCard
      label="Paper capital"
      value={eq !== null ? inr(eq) : '—'}
      sub={
        eq !== null ? (
          <>
            Started {inr(start, 0)} · <span className={sign(sub(eq, start))}>{pct(start, eq)}</span>
            {f.data?.stale === '1' && <span className="faint"> · engine offline (ledger cash)</span>}
          </>
        ) : (
          'no data'
        )
      }
    />
  )
}

function WinRateCard() {
  const v = useAdvisorVersion()
  const q = useQuery({ queryKey: ['perf', 30, v], queryFn: () => ui.performance(30) })
  return (
    <QueryView q={q}>
      {(p) => (
        <StatCard
          label="Agent win-rate · 30d paper"
          value={p.overall.win_rate ? `${fmt(dec(p.overall.win_rate), 1, false)}%` : '—'}
          sub={
            p.overall.n === 0
              ? 'No closed paper trades in 30 days'
              : `${p.overall.wins} wins / ${p.overall.n} trades${p.overall.sample_ok ? '' : ' · small sample'}`
          }
          foot={
            p.overall.expectancy_r ? (
              <span className="small-text muted">
                Expectancy <span className={sign(dec(p.overall.expectancy_r))}>{fmt(dec(p.overall.expectancy_r), 2, false)}R</span>
              </span>
            ) : undefined
          }
        />
      )}
    </QueryView>
  )
}

function RiskCard() {
  const v = useAdvisorVersion()
  const q = useQuery({ queryKey: ['riskToday', v], queryFn: ui.riskToday, refetchInterval: 60_000 })
  return (
    <QueryView q={q}>
      {(r) => {
        const used = Number(r.used_pct) // display only
        return (
          <StatCard
            label="Risk used today"
            accent={used >= 80 ? 'red' : undefined}
            value={`${fmt(dec(r.used_pct), 0, false)}%`}
            sub={`Max daily loss cap ${r.daily_cap_inr ? inr(r.daily_cap_inr, 0) : '—'} (${r.daily_cap_pct}%)`}
            foot={
              <div className="col" style={{ gap: 6 }}>
                <Meter pct={used} tone={used >= 80 ? 'red' : 'purple'} />
                <span className="small-text faint">
                  Open risk {r.open_risk_inr ? inr(r.open_risk_inr, 0) : '—'} · realised loss{' '}
                  {r.realised_loss_today_inr ? inr(r.realised_loss_today_inr, 0) : '—'}
                </span>
              </div>
            }
          />
        )
      }}
    </QueryView>
  )
}

const TFS: { key: Tf; label: string }[] = [
  { key: '5m', label: '5m' },
  { key: '15m', label: '15m' },
  { key: '1h', label: '1H' },
  { key: '1d', label: '1D' },
]
const ALL_IND: IndicatorKey[] = ['ema20', 'ema50', 'vwap', 'rsi14']

function ChartCard() {
  const idx = useIndexRows('headline')
  const [key, setKey] = useState('NIFTY')
  const [tf, setTf] = useState<Tf>('15m')
  const [ind, setInd] = useState<IndicatorKey[]>(['ema20', 'vwap'])
  const [showInd, setShowInd] = useState(false)
  const [lastBar, setLastBar] = useState<string | null>(null)
  const v = useAdvisorVersion()
  const row = idx.rows?.find((r) => r.key === key)
  const symbolForAgent = key === 'NIFTY' ? 'NIFTY' : key
  const overlays = useQuery({ queryKey: ['overlays', symbolForAgent, v], queryFn: () => ui.overlays(symbolForAgent) })
  const regime = useQuery({ queryKey: ['regime', v], queryFn: ui.regime })
  const reg = regime.data?.latest
  const indicatorsOn = tf === '1d' ? ind.filter((k) => k !== 'vwap') : ind
  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <div className="grow">
          <div className="row">
            <select aria-label="Chart index" value={key} onChange={(e) => setKey(e.target.value)} style={{ minHeight: 32 }}>
              {(idx.rows ?? []).filter((r) => r.token).map((r) => (
                <option key={r.key} value={r.key}>{r.label}</option>
              ))}
            </select>
            <h3>· {TFS.find((x) => x.key === tf)?.label}</h3>
          </div>
          <div className="small-text muted" style={{ marginTop: 4 }}>Agent overlays: signals, live levels, regime</div>
        </div>
        <div className="tabs" role="tablist" aria-label="Timeframe">
          {TFS.map((x) => (
            <button key={x.key} role="tab" aria-selected={tf === x.key} className={tf === x.key ? 'on' : ''} onClick={() => setTf(x.key)}>
              {x.label}
            </button>
          ))}
        </div>
        <div style={{ position: 'relative' }}>
          <button className="small" onClick={() => setShowInd((s) => !s)} aria-expanded={showInd}>Indicators</button>
          {showInd && (
            <div className="popover" style={{ left: 'auto', right: 0, width: 180 }}>
              {ALL_IND.map((k) => (
                <label key={k} className="item">
                  <input
                    type="checkbox"
                    style={{ minHeight: 0 }}
                    checked={ind.includes(k)}
                    onChange={(e) => setInd((xs) => (e.target.checked ? [...xs, k] : xs.filter((x) => x !== k)))}
                  />
                  {INDICATOR_LABEL[k]}
                  {k === 'vwap' && tf === '1d' && <span className="faint small-text">intraday</span>}
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
      {!row?.token ? (
        idx.rows ? <EmptyState title="Index not in instrument list">Sync the SmartAPI instrument master.</EmptyState> : <Loading rows={6} />
      ) : (
        <PriceChart
          token={row.token}
          tf={tf}
          indicators={indicatorsOn}
          overlays={overlays.data}
          onData={(d) => setLastBar(d.last_ts)}
        />
      )}
      <div className="row" style={{ marginTop: 12, gap: 14 }}>
        {(overlays.data?.markers.length ?? 0) === 0 && <span className="small-text faint">No agent signals on this index yet.</span>}
        <span className="row small-text"><span className="dot" style={{ background: '#3DDC97' }} />Agent BUY</span>
        <span className="row small-text"><span className="dot" style={{ background: '#FF5C7A' }} />Agent SELL</span>
        <span className="row small-text"><span className="dot" style={{ background: '#FFC857' }} />Agent EXIT</span>
        <span className="grow" />
        {reg ? (
          <span className="badge purple" title={`as of ${reg.as_of}`}>
            Regime: {String(reg.regime.trend ?? 'unknown')} · vol {String(reg.regime.vol ?? 'n/a')} · VIX {String(reg.regime.vix ?? 'n/a')}
          </span>
        ) : (
          <span className="badge">Regime: no snapshot yet</span>
        )}
        <AsOf ts={lastBar} prefix="last bar" />
      </div>
    </div>
  )
}

function PicksCard() {
  const v = useAdvisorVersion()
  const q = useQuery({ queryKey: ['recs', 'top', v], queryFn: () => ui.recs(undefined, 'live', 4) })
  const nav = useNavigate()
  return (
    <div className="card">
      <SectionHead title="Agent picks · next session" asOf={q.data?.as_of} right={<Link to="/advisor">View all →</Link>} />
      <QueryView
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState title="No live recommendations">The last advisor run found no setup that passed risk and confidence checks.</EmptyState>}
      >
        {(d) => (
          <div className="list">
            {d.items.map((r) => (
              <button
                key={r.id}
                className="li"
                style={{ background: 'none', border: 0, borderBottom: '1px solid var(--line-3)', borderRadius: 0, textAlign: 'left', minHeight: 0, justifyContent: 'stretch' }}
                onClick={() => nav(`/advisor?rec=${r.id}&style=${r.style}`)}
              >
                <div className="avatar">{r.symbol.slice(0, 2)}</div>
                <div className="grow col" style={{ gap: 2 }}>
                  <div className="row">
                    <strong className="mono">{r.symbol}</strong>
                    <SideBadge side={r.side} />
                    <span className="faint small-text">{r.style.replace('_', '-')}</span>
                  </div>
                  <span className="small-text muted mono">
                    Entry {fmt(dec(r.entry))} · SL {fmt(dec(r.stop_loss))} · T {r.targets.map((t) => fmt(dec(t.price))).join(' / ')}
                  </span>
                </div>
                <div style={{ width: 96 }}>
                  <ConfidenceBar value={r.confidence} band={r.confidence_band} />
                </div>
              </button>
            ))}
          </div>
        )}
      </QueryView>
      <div className="disclaimer" style={{ marginTop: 10 }}>AI suggestions are for research and paper trading. Live orders are disabled.</div>
    </div>
  )
}

function SectorHeat() {
  const q = useIndexRows('sector')
  return (
    <div className="card">
      <SectionHead title="Sector heat" right={<Link to="/explore">Explore →</Link>} />
      {q.error ? (
        <ErrorState error={q.error} />
      ) : !q.rows ? (
        <Loading />
      ) : q.rows.every((r) => !r.ltp) ? (
        <EmptyState title="No sector data yet">Sector indices stream once the SmartAPI feed is connected.</EmptyState>
      ) : (
        <div className="heat">
          {q.rows.map((r) => (
            <div key={r.key} className="tile" style={heatStyle(r.change_pct)} title={r.status}>
              <div className="n">{r.label}</div>
              <div className="v">{r.change_pct ? `${dec(r.change_pct) > 0n ? '+' : ''}${fmt(dec(r.change_pct), 1, false)}%` : '—'}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Leaderboard() {
  const v = useAdvisorVersion()
  const q = useQuery({ queryKey: ['leaderboard', v], queryFn: ui.leaderboard })
  return (
    <div className="card">
      <SectionHead title="Strategy leaderboard" right={<Link to="/paper?section=lab">Lab →</Link>} />
      <QueryView
        q={q}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState title="No strategies tested yet">Strategies appear here after their first backtest or paper trade.</EmptyState>}
      >
        {(d) => (
          <div className="list">
            {d.items.slice(0, 5).map((s) => {
              const pnl = s.paper?.net_pnl_inr
              const pf = s.paper?.profit_factor ?? (s.backtest_oos?.profit_factor as string | undefined)
              return (
                <div key={s.strategy_id} className="li">
                  <div className="grow">
                    <div className="row">
                      <strong>{s.strategy_id}</strong>
                      {s.version !== null && <span className="badge purple">v{s.version}</span>}
                      <span className="badge">{s.status}</span>
                    </div>
                    <div className="small-text faint">{s.paper ? `${s.paper.n} paper trades` : 'backtest only'}</div>
                  </div>
                  <div className="col" style={{ alignItems: 'flex-end', gap: 2 }}>
                    <span className={`mono ${pnl ? sign(dec(pnl)) : 'muted'}`}>{pnl ? inr(pnl, 0) : '—'}</span>
                    <span className="small-text muted mono">PF {pf ? fmt(dec(String(pf)), 2, false) : '—'}</span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </QueryView>
    </div>
  )
}

function ActivityFeed() {
  const v = useAdvisorVersion()
  const q = useQuery({ queryKey: ['activity', v], queryFn: () => ui.activity(8), refetchInterval: 60_000 })
  return (
    <div className="card">
      <SectionHead title="Agent activity" />
      <QueryView q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="No agent activity yet" />}>
        {(d) => (
          <div className="list">
            {d.items.map((a, i) => (
              <div key={i} className="li" style={{ alignItems: 'flex-start' }}>
                <span className="mono small-text faint" style={{ width: 44 }}>{istHm(a.at)}</span>
                <span className="grow small-text">
                  {a.text}
                  {a.symbol && <strong className="mono"> {a.symbol}</strong>}
                  {a.net_pnl && <span className={`mono ${sign(dec(a.net_pnl))}`}> {inr(a.net_pnl, 0)}</span>}
                </span>
              </div>
            ))}
          </div>
        )}
      </QueryView>
    </div>
  )
}

function NewsCard() {
  const q = useQuery({ queryKey: ['news', 'cc'], queryFn: () => ui.news({ limit: 5 }), refetchInterval: 120_000 })
  return (
    <div className="card">
      <SectionHead title="Market news & insights" right={<Link to="/news">View all →</Link>} />
      <QueryView q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="No news stored yet">Start the news-sync service.</EmptyState>}>
        {(d) => (
          <div className="list">
            {d.items.map((n) => (
              <div key={n.id} className="li" style={{ alignItems: 'flex-start' }}>
                <span className={`badge ${n.impact === 'high' ? 'red' : n.impact === 'medium' ? 'warn' : ''}`}>{n.impact}</span>
                <div className="grow">
                  {n.url ? (
                    <a href={n.url} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--text)' }}>{n.title}</a>
                  ) : (
                    <span>{n.title}</span>
                  )}
                  <div className="small-text faint">{n.source} · {ago(n.published_at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </QueryView>
    </div>
  )
}

function QuickActions() {
  const nav = useNavigate()
  const items = [
    { label: 'Ask the advisor', to: '/advisor' },
    { label: 'Add to watchlist', to: '/watchlist' },
    { label: 'Run a backtest', to: '/paper?section=lab&tab=backtests' },
    { label: 'Option chain', to: '/chain' },
    { label: 'Reports', to: '/analytics' },
    { label: 'Paper order', to: '/paper?section=desk' },
  ]
  return (
    <div className="card">
      <SectionHead title="Quick actions" />
      <div className="g-2" style={{ gap: 10 }}>
        {items.map((i) => (
          <button key={i.to} onClick={() => nav(i.to)}>{i.label}</button>
        ))}
      </div>
    </div>
  )
}

export function CommandCenter() {
  return (
    <div className="page">
      <IndexStrip />
      <section className="g-4" aria-label="Account summary">
        <LivePortfolioCard />
        <PaperCapitalCard />
        <WinRateCard />
        <RiskCard />
      </section>
      <section className="g-main">
        <ChartCard />
        <PicksCard />
      </section>
      <section className="g-3">
        <SectorHeat />
        <Leaderboard />
        <ActivityFeed />
      </section>
      <section className="g-main">
        <NewsCard />
        <QuickActions />
      </section>
      <AgentLeaderboardCard compact />
    </div>
  )
}
