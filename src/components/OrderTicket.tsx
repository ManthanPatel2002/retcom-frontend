import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, type ReactNode, useState } from 'react'
import { TicketCtx, type TicketOpen } from '../ctx/ticket'
import { dec, fmt, mulInt, typedDec } from '../lib/decimal'
import { ui } from '../lib/endpoints'
import { usePaperFunds } from '../lib/hooks'
import { tradeRisk } from '../lib/risk'
import { api, type OrderInput } from '../lib/http'
import { useQuotes } from '../ctx/live'
import type { Instrument } from '../lib/schemas'
import { useSession } from '../ctx/session'
import { errText, useToast } from '../ctx/toast'
import { Boundary } from './ErrorBoundary'

type Side = 'BUY' | 'SELL'

export function TicketProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<TicketOpen | null>(null)
  return (
    <TicketCtx.Provider value={setOpen}>
      {children}
      {open && (
        <Boundary key={open.inst.token}>
          <Ticket {...open} onClose={() => setOpen(null)} />
        </Boundary>
      )}
    </TicketCtx.Provider>
  )
}

const isDeriv = (i: Instrument) => ['FUT', 'CE', 'PE'].includes(i.kind)

function Ticket({ inst, side: side0, qty: qty0, product: p0, from, onClose }: TicketOpen & { onClose: () => void }) {
  const { account } = useSession()
  const toast = useToast()
  const qc = useQueryClient()
  const deriv = isDeriv(inst)
  const [side, setSide] = useState<Side>(side0)
  const [product, setProduct] = useState<OrderInput['product']>(p0 ?? (deriv ? 'NRML' : 'CNC'))
  const [type, setType] = useState<OrderInput['order_type']>(from ? 'LIMIT' : 'MARKET')
  const [lots, setLots] = useState(Math.max(1, Math.round((qty0 ?? inst.lot_size) / inst.lot_size)))
  const [price, setPrice] = useState(from?.price ?? '')
  const [trigger, setTrigger] = useState('')
  const [target, setTarget] = useState(from?.target ?? '')
  const [stop, setStop] = useState(from?.stop ?? '')
  const [trail, setTrail] = useState('')
  const [ioc, setIoc] = useState(false)
  const [amo, setAmo] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const q = useQuotes([inst.token]).get(inst.token)
  const qty = lots * inst.lot_size
  const ref = type === 'LIMIT' || type === 'SL' ? typedDec(price) ?? 0n : dec(q?.p ?? '0')
  const value = mulInt(ref, qty)
  const funds = usePaperFunds(account?.id ?? null)
  const prefs = useQuery({ queryKey: ['settings'], queryFn: ui.settings, staleTime: 60_000 })
  const risk = tradeRisk(ref, stop, qty, inst.multiplier, funds.data?.equity, prefs.data?.risk.risk_per_trade_pct)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!account) return
    setBusy(true)
    setErr('')
    const order: OrderInput = {
      token: inst.token, side, qty, order_type: type, product, validity: ioc ? 'IOC' : 'DAY', amo,
    }
    if (from) order.tag = `rec:${from.recId}`
    if (type === 'LIMIT' || type === 'SL') order.price = price
    if (type === 'SL' || type === 'SL_M') order.trigger = trigger
    if (target || stop || trail) {
      order.exits = {
        ...(target ? { target } : {}), ...(stop ? { stop } : {}), ...(trail ? { trail } : {}),
      }
    }
    try {
      const r = await api.place(account.id, order, crypto.randomUUID())
      if (r.status === 'REJECTED') setErr(r.reject_reason || 'Rejected.')
      else {
        toast(`${side} ${qty} ${inst.symbol}: ${r.status}`)
        void qc.invalidateQueries({ queryKey: ['orders'] })
        onClose()
      }
    } catch (e2) {
      setErr(errText(e2))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <form className="ticket" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <header className={side}>
          <div className="row spread">
            <strong>{inst.symbol}</strong>
            <span className="paper-flag">PAPER</span>
          </div>
          <div className="row">
            <span>{inst.exchange}</span>
            <span>LTP {q ? fmt(dec(q.p)) : '—'}</span>
            <span className="grow" />
            <div className="seg">
              {(['BUY', 'SELL'] as const).map((s) => (
                <button type="button" key={s} className={side === s ? 'on' : ''} onClick={() => setSide(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        </header>
        <div className="body">
          {from && (
            <div className="note small-text" role="note">
              From AI advice: {from.label}. Entry, stop and target are pre-filled; check them before you
              submit.{from.riskInr ? ` Planned risk ₹${from.riskInr}.` : ''} Paper order only.
            </div>
          )}
          <div className="seg">
            {(deriv ? (['NRML', 'MIS'] as const) : (['CNC', 'MIS'] as const)).map((p) => (
              <button type="button" key={p} className={product === p ? 'on' : ''} onClick={() => setProduct(p)}>
                {p === 'CNC' ? 'Delivery' : p === 'MIS' ? 'Intraday' : 'Carry (NRML)'}
              </button>
            ))}
          </div>
          <div className="row">
            <label className="grow">
              {deriv ? `Lots (lot ${inst.lot_size})` : 'Quantity'}
              <input type="number" min={1} value={lots} onChange={(e) => setLots(Math.max(1, Number(e.target.value) || 1))} />
            </label>
            <label className="grow">
              Type
              <select value={type} onChange={(e) => setType(e.target.value as OrderInput['order_type'])}>
                <option value="MARKET">Market</option>
                <option value="LIMIT">Limit</option>
                <option value="SL">Stop-limit</option>
                <option value="SL_M">Stop-market</option>
              </select>
            </label>
          </div>
          <div className="row">
            {(type === 'LIMIT' || type === 'SL') && (
              <label className="grow">
                Price (tick {inst.tick_size})
                <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-invalid={price !== '' && typedDec(price) === null} required pattern="\d+(\.\d+)?" />
              </label>
            )}
            {(type === 'SL' || type === 'SL_M') && (
              <label className="grow">
                Trigger
                <input inputMode="decimal" value={trigger} onChange={(e) => setTrigger(e.target.value)} required pattern="\d+(\.\d+)?" />
              </label>
            )}
          </div>
          <details>
            <summary className="muted">Target / stop-loss / trailing (optional)</summary>
            <div className="row" style={{ marginTop: 8 }}>
              <label className="grow">Target<input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} pattern="\d+(\.\d+)?" /></label>
              <label className="grow">Stop-loss<input inputMode="decimal" value={stop} onChange={(e) => setStop(e.target.value)} pattern="\d+(\.\d+)?" /></label>
              <label className="grow">Trail pts<input inputMode="decimal" value={trail} onChange={(e) => setTrail(e.target.value)} pattern="\d+(\.\d+)?" /></label>
            </div>
          </details>
          <div className="row">
            <label className="row"><input type="checkbox" checked={ioc} onChange={(e) => setIoc(e.target.checked)} /> IOC</label>
            <label className="row"><input type="checkbox" checked={amo} onChange={(e) => setAmo(e.target.checked)} /> After-market order</label>
          </div>
          <div className="row spread muted">
            <span>Qty {qty}</span>
            <span>Approx. value ₹{fmt(value)}</span>
          </div>
          <div className={`row spread small-text ${risk?.over ? 'neg' : 'muted'}`} role="status">
            <span>Risk on trade</span>
            <span>
              {risk
                ? `₹${fmt(risk.risk)}${risk.pctOfEquity !== null ? ` · ${fmt(risk.pctOfEquity, 2, false)}% of equity` : ''}${risk.limit !== null ? ` · limit ₹${fmt(risk.limit, 0)}` : ''}`
                : 'set a stop-loss to see it'}
            </span>
          </div>
          {risk?.over && <div className="small-text warn">Risk is above your per-trade limit (Settings). Reduce quantity or tighten the stop.</div>}
          {err && <div className="error">{err}</div>}
          <div className="row">
            <button type="button" className="ghost grow" onClick={onClose}>Cancel</button>
            <button type="submit" className={`${side === 'BUY' ? 'buy' : 'sell'} grow`} disabled={busy || !account}>
              {side} {inst.symbol}
            </button>
          </div>
          <div className="muted" style={{ fontSize: '0.75rem' }}>
            Paper trade only. No real order is sent to any broker.
          </div>
        </div>
      </form>
    </div>
  )
}
