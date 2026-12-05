import { useQueryClient } from '@tanstack/react-query'
import { useTicket } from '../ctx/ticket'
import { Empty, Pnl, Symbol } from '../components/ui'
import { errText, useToast } from '../ctx/toast'
import { add, dec, fmt, mulInt, sub } from '../lib/decimal'
import { openPnl } from '../lib/pnl'
import { useHoldings, useInstrument, usePositions } from '../lib/queries'
import { api } from '../lib/http'
import { useQuotes } from '../ctx/live'
import type { Holding, Position, Tick } from '../lib/schemas'
import { useAccountId } from '../ctx/session'

function PositionRow({ p, q }: { p: Position; q: Tick | undefined }) {
  const inst = useInstrument(p.token)
  const a = useAccountId()
  const toast = useToast()
  const qc = useQueryClient()
  const ticket = useTicket()
  const unreal = openPnl(p.qty, p.avg_price, q, inst.data?.multiplier ?? '1')
  const total = add(unreal, dec(p.realized))
  return (
    <tr>
      <td><span className="badge">{p.product}</span></td>
      <td><Symbol token={p.token} /></td>
      <td className={`num ${p.qty > 0 ? 'pos' : p.qty < 0 ? 'neg' : ''}`}>{p.qty}</td>
      <td className="num">{fmt(dec(p.avg_price))}</td>
      <td className="num">{q ? fmt(dec(q.p)) : '—'}</td>
      <td><Pnl v={total} /></td>
      <td className="num muted">{fmt(dec(p.charges))}</td>
      <td>
        {p.qty !== 0 && inst.data && (
          <div className="row">
            <button className="small" onClick={() => inst.data && ticket({ inst: inst.data, side: p.qty > 0 ? 'BUY' : 'SELL', product: p.product as 'MIS' | 'NRML' })}>Add</button>
            <button
              className="small danger"
              onClick={() =>
                void api
                  .closePosition(a, p.token, p.product)
                  .then(() => {
                    toast('Exit order sent')
                    void qc.invalidateQueries({ queryKey: ['positions'] })
                  })
                  .catch((e: unknown) => toast(errText(e), 'bad'))
              }
            >
              Exit
            </button>
          </div>
        )}
      </td>
    </tr>
  )
}

export function PositionsTable({ rows }: { rows: Position[] }) {
  const quotes = useQuotes(rows.map((p) => p.token))
  if (rows.length === 0) return <Empty text="No positions today." />
  return (
    <table>
      <thead>
        <tr><th>Product</th><th>Instrument</th><th className="num">Qty</th><th className="num">Avg</th><th className="num">LTP</th><th className="num">P&amp;L</th><th className="num">Charges</th><th /></tr>
      </thead>
      <tbody>
        {rows.map((p) => <PositionRow key={`${p.token}:${p.product}`} p={p} q={quotes.get(p.token)} />)}
      </tbody>
    </table>
  )
}

function HoldingRow({ h, q }: { h: Holding; q: Tick | undefined }) {
  const a = useAccountId()
  const toast = useToast()
  const inst = useInstrument(h.token)
  const invested = mulInt(dec(h.avg_price), h.qty)
  const current = q ? mulInt(dec(q.p), h.qty) : invested
  return (
    <tr>
      <td><Symbol token={h.token} /></td>
      <td className="num">{h.qty}{h.t1_qty ? <span className="muted"> (T1 {h.t1_qty})</span> : null}</td>
      <td className="num">{fmt(dec(h.avg_price))}</td>
      <td className="num">{q ? fmt(dec(q.p)) : '—'}</td>
      <td className="num">{fmt(invested)}</td>
      <td className="num">{fmt(current)}</td>
      <td><Pnl v={sub(current, invested)} /></td>
      <td>
        {h.qty > 0 && inst.data && (
          <button className="small danger" onClick={() => void api.closePosition(a, h.token, 'CNC').then(() => toast('Sell order sent')).catch((e: unknown) => toast(errText(e), 'bad'))}>
            Sell all
          </button>
        )}
      </td>
    </tr>
  )
}

export function HoldingsTable({ rows }: { rows: Holding[] }) {
  const live = rows.filter((h) => h.qty > 0)
  const quotes = useQuotes(live.map((h) => h.token))
  if (live.length === 0) return <Empty text="No holdings." />
  return (
    <table>
      <thead>
        <tr><th>Instrument</th><th className="num">Qty</th><th className="num">Avg</th><th className="num">LTP</th><th className="num">Invested</th><th className="num">Current</th><th className="num">P&amp;L</th><th /></tr>
      </thead>
      <tbody>
        {live.map((h) => <HoldingRow key={h.token} h={h} q={quotes.get(h.token)} />)}
      </tbody>
    </table>
  )
}

export function PositionsPage() {
  const pos = usePositions()
  const hold = useHoldings()
  return (
    <>
      <div className="card">
        <h2>Positions</h2>
        {pos.error ? <div className="error">{errText(pos.error)}</div> : <PositionsTable rows={pos.data ?? []} />}
      </div>
      <div className="card">
        <h2>Holdings</h2>
        {hold.error ? <div className="error">{errText(hold.error)}</div> : <HoldingsTable rows={hold.data ?? []} />}
      </div>
    </>
  )
}
