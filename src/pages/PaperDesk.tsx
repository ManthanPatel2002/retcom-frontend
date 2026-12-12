// 05 · Paper Trading Desk — virtual equity, positions, order entry (ticket), Exit all, graded journal
// with CSV export, "reset" (start a fresh paper account; history is kept) and the Gate-6 promotion
// gate (Promote to live is always disabled). Old Orders / Positions / Funds pages are sub-tabs.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { useSearchParams } from 'react-router'
import { EmptyState, ErrorState, Loading, QueryView } from '../components/states'
import { SectionHead, StatCard } from '../components/widgets'
import { useEventVersion, useQuotes } from '../ctx/live'
import { useSession } from '../ctx/session'
import { useTicket } from '../ctx/ticket'
import { errText, useToast } from '../ctx/toast'
import { download, toCsv } from '../lib/csv'
import { add, dec, fmt, inr, sign } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { usePaperFunds } from '../lib/hooks'
import { api } from '../lib/http'
import { openPnl } from '../lib/pnl'
import { useHoldings, useInstrument, usePositions } from '../lib/queries'
import type { Journal, Leaderboard } from '../lib/schemas'
import { istShort } from '../lib/time'
import { FundsPage } from './Funds'
import { OrdersPage } from './Orders'
import { PositionsPage } from './positions'

type Tab = 'desk' | 'orders' | 'positions' | 'funds'
const TABS: { key: Tab; label: string }[] = [
  { key: 'desk', label: 'Desk' },
  { key: 'orders', label: 'Orders' },
  { key: 'positions', label: 'Positions & holdings' },
  { key: 'funds', label: 'Funds & reports' },
]
const GATE_MIN_TRADES = 30 // Gate 6 (17-quant/strategy-evaluation-metrics.md)

function NewAccount({ onDone, title }: { onDone: () => void; title: string }) {
  const { refreshAccounts, setAccountId } = useSession()
  const toast = useToast()
  const [name, setName] = useState('Main')
  const [capital, setCapital] = useState('500000')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const a = await api.createAccount(name, capital)
      setAccountId(a.id)
      refreshAccounts()
      toast('Paper account created')
      onDone()
    } catch (e2) {
      toast(errText(e2), 'bad')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="card" onSubmit={submit} style={{ maxWidth: 480 }}>
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      <p className="muted small-text">Virtual money only. A new account starts clean; older accounts and their history stay available.</p>
      <div className="row">
        <input aria-label="Account name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
        <input aria-label="Starting capital" value={capital} onChange={(e) => setCapital(e.target.value)} inputMode="decimal" pattern="\d+(\.\d{1,2})?" required />
        <button className="primary" disabled={busy}>Create</button>
      </div>
    </form>
  )
}

/** Open intraday/F&O positions plus CNC holdings (delivery buys settle straight into holdings). */
type OpenRow = { token: string; product: string; qty: number; avg_price: string; realized: string }

function PosRow({ p, ltp }: { p: OpenRow; ltp: ReturnType<typeof useQuotes> }) {
  const inst = useInstrument(p.token)
  const q = ltp.get(p.token)
  const pnl = add(openPnl(p.qty, p.avg_price, q, inst.data?.multiplier ?? '1'), dec(p.realized))
  return (
    <tr>
      <td><span className="mono">{inst.data?.symbol ?? p.token}</span> <span className="badge">{p.product}</span></td>
      <td className={`num ${p.qty > 0 ? 'pos' : 'neg'}`}>{p.qty}</td>
      <td className="num">{fmt(dec(p.avg_price))}</td>
      <td className="num">{q ? fmt(dec(q.p)) : '—'}</td>
      <td className={`num ${sign(pnl)}`}>{fmt(pnl)}</td>
    </tr>
  )
}

function OpenPositions({ accountId }: { accountId: string }) {
  const pos = usePositions()
  const hold = useHoldings()
  const toast = useToast()
  const qc = useQueryClient()
  const [busy, setBusy] = useState(false)
  const open: OpenRow[] = [
    ...(pos.data ?? []).filter((p) => p.qty !== 0),
    ...(hold.data ?? []).filter((h) => h.qty > 0).map((h) => ({ token: h.token, product: 'CNC', qty: h.qty, avg_price: h.avg_price, realized: '0' })),
  ]
  const ltp = useQuotes(open.map((p) => p.token))

  async function exitAll() {
    setBusy(true)
    try {
      await api.cancelAll(accountId)
      for (const p of open) await api.closePosition(accountId, p.token, p.product)
      toast(`Exit orders sent for ${open.length} position(s)`)
      void qc.invalidateQueries({ queryKey: ['positions'] })
      void qc.invalidateQueries({ queryKey: ['holdings'] })
    } catch (e) {
      toast(errText(e), 'bad')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="card">
      <SectionHead
        title={`Open positions · ${open.length}`}
        right={<button className="small danger" disabled={busy || open.length === 0} onClick={() => void exitAll()}>{busy ? 'Exiting…' : 'Exit all'}</button>}
      />
      {pos.error || hold.error ? (
        <ErrorState error={pos.error ?? hold.error} />
      ) : pos.isPending || hold.isPending ? (
        <Loading />
      ) : open.length === 0 ? (
        <EmptyState title="No open positions" />
      ) : (
        <table>
          <thead><tr><th>Instrument</th><th className="num">Qty</th><th className="num">Avg</th><th className="num">LTP</th><th className="num">P&amp;L</th></tr></thead>
          <tbody>{open.map((p) => <PosRow key={`${p.token}${p.product}`} p={p} ltp={ltp} />)}</tbody>
        </table>
      )}
    </div>
  )
}

function OrderEntry() {
  const ticket = useTicket()
  const toast = useToast()
  const [q, setQ] = useState('')
  const valid = /^[A-Za-z0-9 &.-]{1,40}$/.test(q.trim())
  const res = useQuery({ queryKey: ['search', q.trim()], queryFn: () => api.search(q.trim()), enabled: valid, staleTime: 60_000 })
  return (
    <div className="card">
      <SectionHead title={<>Order ticket <span className="paper-flag">PAPER</span></>} />
      <input aria-label="Instrument" placeholder="Search instrument (e.g. INFY, NIFTY 24500 CE)…" value={q} onChange={(e) => setQ(e.target.value)} maxLength={40} />
      {valid && (
        <div className="list" style={{ marginTop: 8 }}>
          {res.isFetching && !res.data && <span className="faint small-text">Searching…</span>}
          {(res.data ?? []).slice(0, 6).map((i) => (
            <div key={i.token} className="li">
              <span className="mono grow">{i.symbol} <span className="faint">{i.exchange}</span></span>
              <button className="small buy" onClick={() => ticket({ inst: i, side: 'BUY' })}>Buy</button>
              <button className="small sell" onClick={() => ticket({ inst: i, side: 'SELL' })}>Sell</button>
            </div>
          ))}
          {res.data?.length === 0 && <span className="faint small-text">No match.</span>}
          {res.error && <span className="error small-text" onClick={() => toast(errText(res.error), 'bad')}>Search failed.</span>}
        </div>
      )}
      <p className="small-text faint">The ticket shows margin, charges and risk before you place. To trade an agent pick with its plan, use “Paper trade it” in AI Advisor.</p>
    </div>
  )
}

const GRADE_TONE: Record<string, string> = { A: 'ok', B: 'buy', C: 'wait', D: 'bad', '-': '' }

function exportJournal(j: Journal) {
  const rows = j.items.map((r) => [
    r.closed_at ?? '', r.symbol, r.product, r.side, r.qty, r.avg_entry, r.avg_exit, r.charges, r.net_pnl, r.currency, r.r_multiple ?? '', r.grade, r.source, r.note,
  ])
  download(
    `paper-journal-${new Date().toISOString().slice(0, 10)}.csv`,
    toCsv(['closed_at_utc', 'symbol', 'product', 'side', 'qty', 'avg_entry', 'avg_exit', 'charges', 'net_pnl', 'currency', 'r_multiple', 'grade', 'source', 'note'], rows),
  )
}

function JournalCard({ j }: { j: Journal }) {
  const s = j.summary
  return (
    <div className="card">
      <SectionHead
        title="Trade journal · graded on process"
        right={<span className="small-text faint">{s.graded}/{s.trades} graded · discipline {s.discipline_pct ? `${fmt(dec(s.discipline_pct), 0, false)}%` : '—'}</span>}
      />
      {j.items.length === 0 ? (
        <EmptyState title="No closed trades yet">Round trips appear here once a position is fully closed.</EmptyState>
      ) : (
        <div className="list">
          {j.items.slice(0, 30).map((r, i) => (
            <div key={i} className="li" style={{ alignItems: 'flex-start' }}>
              <span className={`badge ${GRADE_TONE[r.grade] ?? ''}`} style={{ minWidth: 22, justifyContent: 'center' }} title={r.grade === '-' ? 'Not graded' : `Grade ${r.grade}`}>{r.grade}</span>
              <div className="grow">
                <div className="row">
                  <strong className="mono">{r.symbol}</strong>
                  <span className="faint small-text">{r.side} {r.qty} · {r.source}</span>
                </div>
                <div className="small-text muted">{r.note}</div>
              </div>
              <div className="col" style={{ alignItems: 'flex-end', gap: 2 }}>
                <span className={`mono ${sign(dec(r.net_pnl))}`}>{inr(r.net_pnl, 0)}</span>
                <span className="faint small-text">{r.r_multiple ? `${r.r_multiple}R · ` : ''}{r.closed_at ? istShort(r.closed_at) : ''}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="small-text faint">Grades judge rule-following, not luck: a stopped-out trade that followed the plan is a B. Manual trades without a plan are not graded.</p>
    </div>
  )
}

function PromotionGate({ lb }: { lb: Leaderboard | undefined }) {
  const rows = (lb?.items ?? []).filter((x) => x.version !== null || x.paper)
  return (
    <div className="card">
      <SectionHead title="Promotion gate · paper → live" />
      {rows.length === 0 ? (
        <EmptyState title="No strategies to promote yet" />
      ) : (
        <div className="col" style={{ gap: 14 }}>
          {rows.slice(0, 3).map((s) => {
            const n = s.paper?.n ?? 0
            const exp = s.paper?.expectancy_r ? dec(s.paper.expectancy_r) : null
            const ciLow = typeof s.backtest_oos?.ci90_low_r === 'string' ? dec(s.backtest_oos.ci90_low_r) : null
            const checks = [
              { t: 'Backtest gates 2-3 passed', ok: s.passed_backtest_gates, v: s.passed_backtest_gates ? 'yes' : 'no' },
              { t: `${GATE_MIN_TRADES}+ paper trades`, ok: n >= GATE_MIN_TRADES, v: String(n) },
              {
                t: 'Paper expectancy inside backtest 90% CI',
                ok: exp !== null && ciLow !== null && exp >= ciLow,
                v: exp === null ? 'no data' : ciLow === null ? 'no CI' : `${fmt(exp, 2, false)}R vs ≥ ${fmt(ciLow, 2, false)}R`,
              },
            ]
            return (
              <div key={s.strategy_id}>
                <div className="row" style={{ marginBottom: 6 }}><strong>{s.strategy_id}</strong>{s.version !== null && <span className="badge purple">v{s.version}</span>}</div>
                {checks.map((c) => (
                  <div key={c.t} className="row small-text" style={{ gap: 8 }}>
                    <span className={c.ok ? 'pos' : 'faint'}>{c.ok ? '✓' : '○'}</span>
                    <span className="grow">{c.t}</span>
                    <span className="mono">{c.v}</span>
                  </div>
                ))}
              </div>
            )
          })}
          <button disabled title="Live trading is coming later.">Promote to live · coming later</button>
        </div>
      )}
    </div>
  )
}

function Desk({ accountId, capital }: { accountId: string; capital: string }) {
  const funds = usePaperFunds(accountId)
  const v = useEventVersion() // engine pushes (fills) bump this, so the journal refreshes on exits
  const journal = useQuery({ queryKey: ['journal', accountId, 90, v], queryFn: () => ui.journal(accountId, 90), refetchInterval: 60_000 })
  const month = useQuery({ queryKey: ['journal', accountId, 30, v], queryFn: () => ui.journal(accountId, 30), refetchInterval: 60_000 })
  const lb = useQuery({ queryKey: ['leaderboard', 'desk'], queryFn: ui.leaderboard })
  const f = funds.data
  const val = (k: 'equity' | 'available') => {
    const v = f?.[k]
    return v ? inr(v) : '—'
  }
  return (
    <>
      <section className="g-4">
        <StatCard label="Virtual equity" value={val('equity')} sub={`started ${inr(capital, 0)}${f?.stale === '1' ? ' · engine offline' : ''}`} />
        <StatCard label="Available margin" value={val('available')} sub={f?.margin_used ? `used ${inr(f.margin_used, 0)}` : undefined} />
        <StatCard label="Today's P&L" value={f?.day_pnl ? <span className={sign(dec(f.day_pnl))}>{inr(f.day_pnl)}</span> : '—'} sub={f?.kill_switch === '1' ? 'kill switch ON: new orders blocked' : undefined} accent={f?.kill_switch === '1' ? 'red' : undefined} />
        <StatCard
          label="Realised · 30 days"
          value={month.data ? <span className={sign(dec(month.data.summary.net_pnl))}>{inr(month.data.summary.net_pnl)}</span> : '—'}
          sub={month.data ? `${month.data.summary.trades} closed trades` : undefined}
        />
      </section>
      <section className="g-main">
        <div className="col" style={{ gap: 16 }}>
          <OpenPositions accountId={accountId} />
          <QueryView q={journal} rows={5}>{(j) => <JournalCard j={j} />}</QueryView>
        </div>
        <div className="col" style={{ gap: 16 }}>
          <OrderEntry />
          <PromotionGate lb={lb.data} />
        </div>
      </section>
    </>
  )
}

export function PaperDesk() {
  const { account, accounts, setAccountId } = useSession()
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.key === params.get('tab'))?.key ?? 'desk'
  const [resetting, setResetting] = useState(false)
  const journal = useQuery({ queryKey: ['journal', account?.id ?? ''], queryFn: () => ui.journal(account?.id ?? '', 90), enabled: !!account })

  if (!account) {
    return (
      <div className="page">
        <NewAccount title="Create a paper account" onDone={() => undefined} />
      </div>
    )
  }
  return (
    <div className="page">
      <section className="card">
        <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div className="grow">
            <div className="lbl">Paper mode · real-time NSE prices, virtual money</div>
            <div className="row" style={{ marginTop: 6 }}>
              <h2 style={{ margin: 0 }}>Paper Trading Desk</h2>
              {accounts.length > 1 && (
                <select aria-label="Paper account" value={account.id} onChange={(e) => setAccountId(e.target.value)}>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              )}
            </div>
          </div>
          <button disabled={!journal.data || journal.data.items.length === 0} onClick={() => journal.data && exportJournal(journal.data)}>Export journal</button>
          <button className="ghost" onClick={() => setResetting((r) => !r)} aria-expanded={resetting}>Reset account</button>
        </div>
        <div className="tabs" role="tablist" style={{ marginTop: 14 }}>
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'on' : ''} onClick={() => setParams((p) => { p.set('tab', t.key); return p }, { replace: true })}>
              {t.label}
            </button>
          ))}
        </div>
      </section>
      {resetting && <NewAccount title="Reset: start a fresh paper account" onDone={() => setResetting(false)} />}
      {tab === 'desk' && <Desk accountId={account.id} capital={account.capital} />}
      {tab === 'orders' && <OrdersPage />}
      {tab === 'positions' && <PositionsPage />}
      {tab === 'funds' && <FundsPage />}
    </div>
  )
}
