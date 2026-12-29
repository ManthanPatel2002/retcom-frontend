// Alerts (price rules + paper-engine risk alerts) and Settings & Broker (connection status only —
// never secret values; secrets live in .env and are not reachable from the browser).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { AsOf, EmptyState, ErrorState, Loading, QueryView } from '../components/states'
import { SectionHead } from '../components/widgets'
import { errText, useToast } from '../ctx/toast'
import { dec, fmt } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { api } from '../lib/http'
import { disablePush, enablePush, type PushState, pushState } from '../lib/push'
import type { AutoTradeRow, Instrument, NotificationKind, NotifyPrefs, RiskPrefs, UserSettings } from '../lib/schemas'
import { ago, istShort } from '../lib/time'

// ---------------------------------------------------------------- Alerts
function NewRule() {
  const toast = useToast()
  const qc = useQueryClient()
  const [term, setTerm] = useState('')
  const [inst, setInst] = useState<Instrument | null>(null)
  const [op, setOp] = useState<'above' | 'below'>('above')
  const [price, setPrice] = useState('')
  const [note, setNote] = useState('')
  const valid = !inst && /^[A-Za-z0-9 &.-]{2,40}$/.test(term.trim())
  const res = useQuery({ queryKey: ['search', term.trim()], queryFn: () => api.search(term.trim()), enabled: valid, staleTime: 60_000 })
  const add = useMutation({
    mutationFn: () => {
      if (!inst) throw new Error('Pick an instrument.')
      return ui.addAlert({ token: inst.token, op, price, note: note.trim() })
    },
    onSuccess: () => {
      toast('Alert saved')
      setInst(null)
      setTerm('')
      setPrice('')
      setNote('')
      void qc.invalidateQueries({ queryKey: ['alerts'] })
    },
    onError: (e) => toast(errText(e), 'bad'),
  })
  function submit(e: FormEvent) {
    e.preventDefault()
    add.mutate()
  }
  return (
    <form className="card" onSubmit={submit}>
      <SectionHead title="New price alert" />
      {inst ? (
        <div className="row"><strong className="mono grow">{inst.symbol} <span className="faint">{inst.exchange}</span></strong><button type="button" className="small ghost" onClick={() => setInst(null)}>Change</button></div>
      ) : (
        <>
          <input aria-label="Instrument" placeholder="Search instrument…" value={term} onChange={(e) => setTerm(e.target.value)} maxLength={40} />
          {valid && (
            <div className="list" style={{ marginTop: 6 }}>
              {(res.data ?? []).slice(0, 6).map((i) => (
                <button type="button" key={i.token} className="li ghost" onClick={() => setInst(i)} style={{ textAlign: 'left' }}>
                  <span className="mono">{i.symbol}</span> <span className="faint">{i.exchange}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <div className="row" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
        <select aria-label="Condition" value={op} onChange={(e) => setOp(e.target.value as 'above' | 'below')}>
          <option value="above">Price at or above</option><option value="below">Price at or below</option>
        </select>
        <input aria-label="Price" placeholder="Price ₹" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" pattern="\d+(\.\d{1,2})?" required style={{ width: 120 }} />
        <input aria-label="Note" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} className="grow" />
        <button className="primary" disabled={!inst || add.isPending}>Save</button>
      </div>
    </form>
  )
}

function engineText(kind: string, data: Record<string, string>): string {
  if (data.type === 'daily_loss_limit') return `Daily loss limit hit (loss ₹${data.loss ?? '?'} incl. open MTM and charges): new entries blocked today${data.cancelled ? ', pending entries cancelled' : ''}. Exits still work; nothing was squared off.`
  if (data.type === 'rms_squareoff') return `Risk square-off: positions closed (loss ₹${data.loss ?? '?'}).`
  return `${kind}: ${Object.entries(data).map(([k, x]) => `${k}=${x}`).join(', ')}`
}

const SEVERITY_BADGE = { info: 'purple', warning: 'warn', critical: 'solid-red' } as const
const KIND_LABEL: Record<NotificationKind, string> = { opportunity: 'Scanner', risk: 'Risk', provider: 'Data', job: 'Jobs' }

// In-app inbox: scanner state changes, paper risk alerts, data-provider and job failures.
// Entries are created by the backend watcher with dedup + cooldown; nothing here is sample data.
function Inbox() {
  const qc = useQueryClient()
  const toast = useToast()
  const [kind, setKind] = useState<NotificationKind | ''>('')
  const [unread, setUnread] = useState(false)
  const q = useQuery({
    queryKey: ['notifications', kind, unread],
    queryFn: () => ui.notifications(kind || undefined, unread),
    refetchInterval: 30_000,
  })
  async function act(f: () => Promise<unknown>) {
    try {
      await f()
      void qc.invalidateQueries({ queryKey: ['notifications'] })
    } catch (e) {
      toast(errText(e), 'bad')
    }
  }
  return (
    <div className="card">
      <SectionHead title={`Inbox${q.data && q.data.unread > 0 ? ` (${q.data.unread} unread)` : ''}`} />
      <div className="row" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <select value={kind} onChange={(e) => setKind(e.target.value as NotificationKind | '')} aria-label="Filter by kind">
          <option value="">All kinds</option>
          {(Object.keys(KIND_LABEL) as NotificationKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <label className="small-text"><input type="checkbox" checked={unread} onChange={(e) => setUnread(e.target.checked)} /> Unread only</label>
        <button className="small ghost" disabled={!q.data?.unread} onClick={() => void act(() => ui.markNotificationsRead({ all: true }))}>Mark all read</button>
      </div>
      <QueryView q={q} isEmpty={(d) => d.items.length === 0} empty={<EmptyState title="Inbox is empty">Scanner setups (confirmed, entered, exit, invalidated), paper risk alerts and data-provider failures appear here.</EmptyState>}>
        {(d) => (
          <div className="list">
            {d.items.map((n) => (
              <div key={n.id} className="li" style={{ opacity: n.read_at ? 0.65 : 1 }}>
                <span className={`badge ${SEVERITY_BADGE[n.severity]}`}>{KIND_LABEL[n.kind]}</span>
                <span className="grow">
                  {n.link ? <Link to={n.link}>{n.title}</Link> : n.title}
                  {n.body && <div className="small-text faint">{n.body}</div>}
                </span>
                <span className="faint small-text" title={n.created_at}>{ago(n.created_at)}</span>
                {!n.read_at && <button className="small ghost" onClick={() => void act(() => ui.markNotificationsRead({ ids: [n.id] }))} aria-label={`Mark read: ${n.title}`}>Read</button>}
                <button className="small ghost" onClick={() => void act(() => ui.deleteNotification(n.id))} aria-label={`Delete: ${n.title}`}>Delete</button>
              </div>
            ))}
          </div>
        )}
      </QueryView>
    </div>
  )
}

export function AlertsPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const q = useQuery({ queryKey: ['alerts'], queryFn: ui.alerts, refetchInterval: 15_000 })
  async function remove(id: number) {
    try {
      await ui.deleteAlert(id)
      void qc.invalidateQueries({ queryKey: ['alerts'] })
    } catch (e) {
      toast(errText(e), 'bad')
    }
  }
  return (
    <div className="page">
      <section className="g-main">
        <div className="col" style={{ gap: 16 }}>
          <Inbox />
          <div className="card">
            <SectionHead title="Price alerts" asOf={q.data?.checked_at} />
            <QueryView q={q} isEmpty={(d) => d.rules.length === 0} empty={<EmptyState title="No price alerts">Add one on the right. Alerts are checked against live quotes every 15 seconds while this page is open.</EmptyState>}>
              {(d) => (
                <table>
                  <thead><tr><th>Instrument</th><th>Condition</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {d.rules.map((r) => (
                      <tr key={r.id}>
                        <td className="mono">{r.symbol}{r.note && <div className="small-text faint">{r.note}</div>}</td>
                        <td className="mono">{r.op === 'above' ? '≥' : '≤'} {fmt(dec(r.price))}</td>
                        <td>{r.active ? <span className="badge buy">watching</span> : <span className="badge ok" title={r.triggered_at ?? ''}>hit {r.triggered_price ? `₹${r.triggered_price}` : ''} · {r.triggered_at ? istShort(r.triggered_at) : ''}</span>}</td>
                        <td><button className="small ghost" onClick={() => void remove(r.id)} aria-label={`Delete alert ${r.symbol}`}>Delete</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </QueryView>
          </div>
          <div className="card">
            <SectionHead title="Paper risk alerts" />
            <QueryView q={q} isEmpty={(d) => d.engine.length === 0} empty={<EmptyState title="No risk alerts" />}>
              {(d) => (
                <div className="list">
                  {d.engine.map((a) => (
                    <div key={a.id} className="li"><span className="badge bad">{a.kind}</span><span className="grow">{engineText(a.kind, a.data)}</span><span className="faint small-text">{ago(a.ts)}</span></div>
                  ))}
                </div>
              )}
            </QueryView>
          </div>
        </div>
        <NewRule />
      </section>
    </div>
  )
}

// ---------------------------------------------------------------- Settings & Broker
function Dot({ ok, warn }: { ok: boolean; warn?: boolean }) {
  return <span className={`dot ${ok ? 'live' : warn ? 'stale' : 'down'}`} />
}

function Status() {
  const sys = useQuery({ queryKey: ['system'], queryFn: ui.system, refetchInterval: 15_000 })
  const h = useQuery({ queryKey: ['brokerHoldings'], queryFn: ui.brokerHoldings, refetchInterval: 60_000 })
  if (sys.isPending) return <div className="card"><Loading rows={5} /></div>
  if (sys.error) return <div className="card"><ErrorState error={sys.error} /></div>
  const s = sys.data
  const rows: { k: string; ok: boolean; warn?: boolean; v: string }[] = [
    { k: 'Angel One SmartAPI session', ok: s.broker.session_ok, v: s.broker.session_ok ? 'connected (read-only market data)' : 'not connected — set ANGEL_* in stock-market/.env and start md-service' },
    { k: 'Market-data feed', ok: s.feed.state === 'live' || s.feed.state === 'replay', warn: s.feed.state === 'idle' || s.feed.state === 'stale', v: `${s.feed.state} · ${s.feed.subscribed} subscribed · last tick ${s.feed.last_tick ? ago(s.feed.last_tick) : 'never'}` },
    { k: 'Broker holdings sync', ok: h.data?.status === 'ok', warn: true, v: h.data?.status === 'ok' ? `${h.data.count} holdings · ${ago(h.data.as_of)}` : 'not running (md-service --holdings)' },
    { k: 'Advisor runs', ok: !!s.advisor.last_run, warn: s.advisor.available, v: s.advisor.last_run ? `${s.advisor.last_run.type} ${s.advisor.last_run.status} · ${ago(s.advisor.last_run.started_at)}` : s.advisor.available ? 'no runs yet' : 'advisor schema not migrated' },
    { k: 'News sync', ok: !!s.news.last_fetch, warn: s.news.available, v: s.news.last_fetch ? `last fetch ${ago(s.news.last_fetch)}` : 'no fetch yet' },
    { k: 'AI writer (OpenRouter)', ok: s.ai.configured, v: s.ai.configured ? `configured · ${s.ai.model}` : 'not configured — set OPENROUTER_API_KEY in stock-market/.env and restart the API' },
    { k: 'Trading mode', ok: true, v: 'Paper only. Live orders are not available (coming later).' },
  ]
  return (
    <div className="card">
      <SectionHead title="Connections" right={<AsOf ts={s.feed.updated} />} />
      <div className="list">
        {rows.map((r) => (
          <div key={r.k} className="li"><Dot ok={r.ok} warn={r.warn} /><span className="grow">{r.k}</span><span className="small-text muted" style={{ textAlign: 'right' }}>{r.v}</span></div>
        ))}
      </div>
      <p className="small-text faint">Credentials are read from <code>.env</code> files on the server only. This page never shows or accepts keys, passwords or TOTP secrets.</p>
    </div>
  )
}

function PrefsForm({ s }: { s: UserSettings }) {
  const toast = useToast()
  const qc = useQueryClient()
  const [risk, setRisk] = useState<RiskPrefs>(s.risk)
  const [note, setNote] = useState<NotifyPrefs>(s.notifications)
  const save = useMutation({
    mutationFn: () => ui.saveSettings({ risk, notifications: note }),
    onSuccess: (d) => {
      qc.setQueryData(['settings'], d)
      toast('Settings saved')
    },
    onError: (e) => toast(errText(e), 'bad'),
  })
  const num = (k: 'risk_per_trade_pct' | 'daily_loss_cap_pct', label: string, min: string, max: string, hint: string) => (
    <label className="col" style={{ gap: 4 }}>
      <span className="lbl">{label}</span>
      <input value={risk[k]} onChange={(e) => setRisk({ ...risk, [k]: e.target.value })} inputMode="decimal" pattern="\d+(\.\d{1,2})?" aria-label={label} />
      <span className="small-text faint">{min}–{max}% · {hint}</span>
    </label>
  )
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
      <SectionHead title="Risk & notifications" right={<AsOf ts={s.updated_at} prefix="saved" />} />
      <div className="g-2">
        {num('risk_per_trade_pct', 'Risk per trade %', '0.1', '2', 'knowledge: 0.5–1% (beginners 0.25–0.5%)')}
        {num('daily_loss_cap_pct', 'Daily loss cap %', '0.5', '5', 'knowledge: stop for the day at −2 to −3%')}
        <label className="col" style={{ gap: 4 }}>
          <span className="lbl">Max open positions</span>
          <input type="number" min={1} max={20} value={risk.max_open_positions} onChange={(e) => setRisk({ ...risk, max_open_positions: Number(e.target.value) })} aria-label="Max open positions" />
        </label>
        <label className="col" style={{ gap: 4 }}>
          <span className="lbl">Risk profile</span>
          <select value={risk.profile} onChange={(e) => setRisk({ ...risk, profile: e.target.value as RiskPrefs['profile'] })} aria-label="Risk profile">
            <option value="conservative">Conservative</option><option value="moderate">Moderate</option><option value="aggressive">Aggressive</option>
          </select>
        </label>
      </div>
      <label className="row" style={{ gap: 8, marginTop: 14 }}>
        <input type="checkbox" checked={risk.auto_paper} onChange={(e) => setRisk({ ...risk, auto_paper: e.target.checked })} />
        <span><b>Auto paper trading</b> <span className="faint small-text">— place every new advisor pick in the “Nakshatra Auto” paper account (₹5,00,000 virtual). Paper only.</span></span>
      </label>
      <div className="col" style={{ gap: 6, marginTop: 14 }}>
        {([
          ['toast_new_recs', 'Pop-up for new advisor picks'],
          ['toast_price_alerts', 'Pop-up when a price alert hits'],
          ['toast_risk_alerts', 'Pop-up for paper risk alerts'],
          ['push_new_recs', 'Push notification for new advisor picks'],
          ['push_price_alerts', 'Push notification when a price alert hits'],
          ['push_risk_alerts', 'Push notification for paper risk alerts'],
        ] as const).map(([k, l]) => (
          <label key={k} className="row" style={{ gap: 8 }}>
            <input type="checkbox" checked={note[k]} onChange={(e) => setNote({ ...note, [k]: e.target.checked })} />{l}
          </label>
        ))}
      </div>
      <p className="small-text faint">These preferences size the order ticket's risk hint. The paper engine's hard daily kill switch is set per account on Paper Desk → Funds.</p>
      <button className="primary" disabled={save.isPending}>Save settings</button>
    </form>
  )
}

const AUTO_LABEL: Record<AutoTradeRow['status'], string> = {
  placed: 'Entry waiting', done: 'Entered', skipped: 'Skipped', failed: 'Not placed', expired: 'Expired',
}

function AutoPaperCard() {
  const q = useQuery({ queryKey: ['auto-paper'], queryFn: ui.autoPaper, refetchInterval: 30_000 })
  return (
    <div className="card">
      <SectionHead title="Auto paper trading" />
      <QueryView q={q}>
        {(d) => (
          <div className="col" style={{ gap: 8 }}>
            <span>
              {d.enabled ? 'On' : 'Off'}
              {d.account && <span className="faint small-text"> · account “{d.account.name}”, start ₹{fmt(dec(d.account.capital))} · open it on Paper Desk</span>}
            </span>
            {d.recent.length === 0 ? (
              <EmptyState title="No picks handled yet">New advisor picks appear here once auto paper trading is on.</EmptyState>
            ) : (
              <div className="table-wrap"><table>
                <thead><tr><th>Pick</th><th className="num">Qty</th><th>Result</th><th>When</th></tr></thead>
                <tbody>
                  {d.recent.map((r) => (
                    <tr key={r.rec_id}>
                      <td>{r.side} {r.symbol}</td>
                      <td className="num">{r.qty || '–'}</td>
                      <td>{AUTO_LABEL[r.status]}{r.reason && <span className="faint small-text"> · {r.reason}</span>}</td>
                      <td className="faint small-text">{ago(r.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </div>
        )}
      </QueryView>
    </div>
  )
}

function PushCard() {
  const toast = useToast()
  const qc = useQueryClient()
  const key = useQuery({ queryKey: ['push-key'], queryFn: ui.pushKey })
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void pushState().then(setState, () => setState('unsupported'))
  }, [])
  const run = async (fn: () => Promise<PushState>, ok: string) => {
    setBusy(true)
    try {
      const st = await fn()
      setState(st)
      if (st === 'denied') toast('Notifications are blocked for this site in the browser settings.', 'bad')
      else toast(ok)
      void qc.invalidateQueries({ queryKey: ['push-key'] })
    } catch (e) {
      toast(errText(e), 'bad')
    } finally {
      setBusy(false)
    }
  }
  const test = useMutation({
    mutationFn: ui.pushTest,
    onSuccess: (d) => toast(d.sent ? `Test sent to ${d.sent} device(s)` : 'No device received it. Enable push on this device first.', d.sent ? 'ok' : 'bad'),
    onError: (e) => toast(errText(e), 'bad'),
  })
  const k = key.data
  const label: Record<PushState, string> = {
    unsupported: 'This browser does not support push notifications.',
    denied: 'Blocked in this browser. Allow notifications for this site, then reload.',
    off: 'Off on this device.',
    on: 'On for this device.',
  }
  return (
    <div className="card">
      <SectionHead title="Push notifications" />
      <p className="small-text muted">Get price alerts, paper risk alerts and new advisor picks even when this tab is closed. Paper trading only. Notifications never include balances or account details.</p>
      {key.isLoading || state === null ? (
        <Loading />
      ) : !k?.configured ? (
        <EmptyState title="Not configured on the server">Run <code>python -m retcom.devenv</code> in backend/ (it creates the VAPID keys), then restart the API.</EmptyState>
      ) : (
        <div className="col" style={{ gap: 8 }}>
          <span>{label[state]} <span className="faint small-text">· {k.devices} device(s) registered</span></span>
          <div className="row" style={{ gap: 8 }}>
            {state === 'on' ? (
              <button className="ghost" disabled={busy} onClick={() => void run(disablePush, 'Push turned off on this device')}>Turn off on this device</button>
            ) : (
              <button className="primary" disabled={busy || state === 'unsupported' || state === 'denied' || !k.public_key} onClick={() => k.public_key && void run(() => enablePush(k.public_key ?? ''), 'Push turned on for this device')}>Enable on this device</button>
            )}
            <button className="ghost" disabled={test.isPending || k.devices === 0} onClick={() => test.mutate()}>Send test</button>
          </div>
        </div>
      )}
    </div>
  )
}

export function SettingsPage() {
  const q = useQuery({ queryKey: ['settings'], queryFn: ui.settings })
  return (
    <div className="page">
      <section className="g-2">
        <Status />
        <QueryView q={q}>{(s) => <PrefsForm key={s.updated_at ?? 'default'} s={s} />}</QueryView>
      </section>
      <section className="g-2">
        <PushCard />
        <AutoPaperCard />
      </section>
    </div>
  )
}
