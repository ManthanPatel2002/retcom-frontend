// Scoreboard: is each strategy really working? Its backtest beside its real paper result, and the
// new versions that wait for your decision. PAPER ONLY; every change is admin-only on the server.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EmptyState, QueryView } from '../components/states'
import { SectionHead, StatCard } from '../components/widgets'
import { useSession } from '../ctx/session'
import { errText, useToast } from '../ctx/toast'
import { dec, inr } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import type { BoardDecision, BoardVersion, Scoreboard } from '../lib/schemas'
import { ago, istShort } from '../lib/time'

const LIGHT: Record<BoardVersion['light'], { tone: string; word: string }> = {
  good: { tone: 'green', word: 'Working' },
  warn: { tone: 'warn', word: 'Weaker' },
  bad: { tone: 'red', word: 'Not working' },
  wait: { tone: 'purple', word: 'Too early' },
  idle: { tone: '', word: 'Not trading' },
}
const HORIZON: Record<string, string> = { intraday: 'same day', swing: 'days to weeks', long_term: 'months' }
const name = (s: string): string => s.replace(/_/g, ' ')
const r = (v: string | null | undefined): string => (v === null || v === undefined ? '–' : `${Number(v) > 0 ? '+' : ''}${v}R`)

function second(v: BoardVersion) {
  const t = v.wide ?? v.real_options
  if (t === null) return '–'
  return <span className={`badge ${t.holds ? 'green' : 'red'}`}>{t.holds ? 'holds' : 'fails'} {r(t.backtest?.avg_r)}</span>
}

function MoveButton({ d, to, version, text }: { d: BoardDecision; to: 'paper' | 'retired'; version: number; text: string }) {
  const toast = useToast()
  const qc = useQueryClient()
  const m = useMutation({
    mutationFn: () => ui.promote(d.strategy_id, version, to, `Scoreboard: ${d.text}`.slice(0, 300)),
    onSuccess: (x) => {
      toast(`${name(x.strategy_id)} v${x.version}: ${x.status}`)
      void qc.invalidateQueries({ queryKey: ['scoreboard'] })
    },
    onError: (e) => toast(errText(e), 'bad'),
  })
  return <button className="small ghost" disabled={m.isPending} onClick={() => m.mutate()}>{text}</button>
}

function Actions({ d }: { d: BoardDecision }) {
  if (d.code === 'try_on_paper') return <MoveButton d={d} to="paper" version={d.version} text="Start paper trial" />
  if (d.code === 'new_better') return <MoveButton d={d} to="retired" version={d.current} text={`Retire v${d.current}`} />
  if (d.code === 'old_better' || d.code === 'worse') return <MoveButton d={d} to="retired" version={d.version} text={`Retire v${d.version}`} />
  return null
}

function Loop({ d }: { d: Scoreboard }) {
  const { scans, option_chain: chain } = d.loop
  const scan = (x: Scoreboard['loop']['scans']['daily']) =>
    `${x.ideas} ideas, ${x.taken} taken on paper${x.without_data > 0 ? `, ${x.without_data} strategies got no prices` : ''}`
  const rows: { title: string; at: string | null; text: string }[] = [
    { title: 'Morning scan (09:46)', at: scans.intraday.at, text: scan(scans.intraday) },
    { title: 'Evening scan (21:20)', at: scans.daily.at, text: scan(scans.daily) },
    { title: 'Option chains (every minute)', at: chain.last_at, text: `${chain.rows_today.toLocaleString('en-IN')} prices saved today` },
  ]
  return (
    <div className="card">
      <SectionHead title="Daily jobs" />
      <div className="list">
        {rows.map((x) => (
          <div key={x.title} className="li">
            <span className="grow">{x.title}</span>
            <span className="small-text muted">{x.at ? `${x.text} · ${ago(x.at)}` : 'has not run yet'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ScoreboardPage() {
  const { user } = useSession()
  const admin = user?.role === 'admin'
  const q = useQuery({ queryKey: ['scoreboard'], queryFn: ui.scoreboard, refetchInterval: 60_000 })
  return (
    <QueryView q={q} rows={8}>
      {(d) => (
        <div className="stack">
          <div>
            <h1 style={{ margin: 0 }}>Scoreboard</h1>
            <p className="muted" style={{ margin: '4px 0 0' }}>
              Paper money only. A strategy is judged after {d.rules.min_trades} closed trades and {d.rules.min_days} days; before that a result can be luck.
            </p>
          </div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
            <StatCard label="Strategies on paper" value={d.totals.strategies_on_paper} />
            <StatCard label="Open trades" value={d.totals.open_trades} />
            <StatCard label="Closed trades" value={d.totals.closed_trades} />
            <StatCard label="Result after costs" value={d.totals.net_inr === null ? '–' : inr(dec(d.totals.net_inr), 0)} />
          </div>
          <div className="card">
            <SectionHead title="New versions" />
            {d.decisions.length === 0 ? (
              <EmptyState title="No new versions yet">Every Saturday night weak strategies get a few new versions, and each is backtested before it is shown here.</EmptyState>
            ) : (
              <div className="list">
                {d.decisions.map((x) => (
                  <div key={`${x.strategy_id}-${x.version}`} className="li">
                    <span>{name(x.strategy_id)} v{x.version}</span>
                    <span className="grow small-text muted">{x.text}</span>
                    {admin && <Actions d={x} />}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="card">
            <SectionHead title="Backtest and paper, side by side" />
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Strategy</th><th>Reading</th><th>Paper trades</th><th>Paper wins</th><th>Paper average</th><th>Paper result</th><th>Backtest average</th><th>Backtest trades</th><th>Second test</th>
                  </tr>
                </thead>
                <tbody>
                  {d.items.flatMap((s) =>
                    s.versions.map((v) => (
                      <tr key={`${s.strategy_id}-${v.version}`} title={v.note}>
                        <td>
                          {name(s.strategy_id)} v{v.version}
                          <div className="faint small-text">{s.agent_name} · {HORIZON[s.horizon] ?? s.horizon}{v.since ? ` · since ${istShort(v.since)}` : ''}</div>
                        </td>
                        <td>
                          <span className={`badge ${LIGHT[v.light].tone}`}>{LIGHT[v.light].word}</span>{' '}
                          {v.validation === 'unvalidated' && <span className="badge warn">unproven</span>}
                          <div className="faint small-text">{v.reading}</div>
                        </td>
                        <td className="mono">{v.paper.closed}{v.paper.open > 0 ? ` + ${v.paper.open} open` : ''}</td>
                        <td className="mono">{v.paper.win_rate_pct === null ? '–' : `${v.paper.win_rate_pct}%`}</td>
                        <td className="mono">{r(v.paper.avg_r)}</td>
                        <td className="mono">{v.paper.closed === 0 || v.paper.net_inr === null ? '–' : inr(dec(v.paper.net_inr), 0)}</td>
                        <td className="mono">{r(v.backtest?.avg_r)}{v.synthetic ? ' *' : ''}</td>
                        <td className="mono">{v.backtest?.trades ?? '–'}</td>
                        <td>{second(v)}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
            <p className="faint small-text">
              R is the money risked on one trade: +0.50R means half of the risked money was won. Backtest: July 2023 to November 2024, after costs. Second test: the same rules on the 300 most traded shares of each past month, or for options on real past option prices. * The option backtest average uses calculated prices.
            </p>
          </div>
          <Loop d={d} />
        </div>
      )}
    </QueryView>
  )
}
