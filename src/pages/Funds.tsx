import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Empty, Pnl } from '../components/ui'
import { errText, useToast } from '../ctx/toast'
import { dec, fmt, inr } from '../lib/decimal'
import { api } from '../lib/http'
import { useEventVersion, useLiveFunds } from '../ctx/live'
import { useAccountId } from '../ctx/session'

const day = (iso: string) => new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false })
const MONEY = /^\d+(\.\d{1,2})?$/

export function FundsPage() {
  const a = useAccountId()
  const v = useEventVersion()
  const qc = useQueryClient()
  const toast = useToast()
  const funds = useLiveFunds(a)
  const ledger = useQuery({ queryKey: ['ledger', a, v], queryFn: () => api.ledger(a) })
  const daywise = useQuery({ queryKey: ['daywise', a, v], queryFn: () => api.daywise(a) })
  const charges = useQuery({ queryKey: ['charges', a, v], queryFn: () => api.charges(a) })
  const [amount, setAmount] = useState('')
  const [loss, setLoss] = useState('')

  async function addFunds(e: FormEvent) {
    e.preventDefault()
    try {
      await api.addFunds(a, amount)
      setAmount('')
      toast('Virtual funds added')
      void qc.invalidateQueries({ queryKey: ['ledger'] })
    } catch (e2) {
      toast(errText(e2), 'bad')
    }
  }

  async function setLimit(e: FormEvent) {
    e.preventDefault()
    try {
      await api.setLimits(a, { daily_loss_limit: loss || null }) // null removes it; other limits stay
      toast(loss ? `Daily loss limit set to ₹${loss}` : 'Daily loss limit removed')
    } catch (e2) {
      toast(errText(e2), 'bad')
    }
  }

  return (
    <>
      <div className="grid cards">
        <div className="card stat"><div className="label">Cash</div><div className="value">{funds ? inr(funds.cash ?? '0') : '—'}</div></div>
        <div className="card stat"><div className="label">Available</div><div className="value">{funds ? inr(funds.available ?? '0') : '—'}</div></div>
        <div className="card stat"><div className="label">Margin used</div><div className="value">{funds ? inr(funds.margin_used ?? '0') : '—'}</div></div>
        <div className="card stat"><div className="label">Charges (30 days)</div><div className="value">{charges.data ? inr(charges.data.total ?? '0') : '—'}</div></div>
      </div>
      <div className="row" style={{ alignItems: 'stretch' }}>
        <form className="card grow" onSubmit={addFunds}>
          <h2>Add virtual funds</h2>
          <div className="row">
            <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount (₹)" inputMode="decimal" pattern={MONEY.source} required />
            <button className="primary">Add</button>
          </div>
        </form>
        <form className="card grow" onSubmit={setLimit}>
          <h2>Daily loss limit (kill switch)</h2>
          <div className="row">
            <input value={loss} onChange={(e) => setLoss(e.target.value)} placeholder="₹ e.g. 5000 (empty = off)" inputMode="decimal" pattern={MONEY.source} />
            <button className="danger">Save</button>
          </div>
        </form>
      </div>
      <div className="card">
        <h2>Day-wise P&amp;L (cash flows)</h2>
        {daywise.data?.length === 0 && <Empty text="No trading days yet." />}
        <table>
          <thead><tr><th>Day</th><th className="num">Realized</th><th className="num">MTM</th><th className="num">Settlement</th><th className="num">Charges</th><th className="num">Net</th></tr></thead>
          <tbody>
            {(daywise.data ?? []).map((r) => (
              <tr key={r.day}>
                <td>{r.day}</td>
                <td><Pnl v={dec(r.realized ?? '0')} /></td>
                <td><Pnl v={dec(r.mtm ?? '0')} /></td>
                <td><Pnl v={dec(r.settlement ?? '0')} /></td>
                <td><Pnl v={dec(r.charges ?? '0')} /></td>
                <td><Pnl v={dec(r.net ?? '0')} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2>Charges breakdown (30 days)</h2>
        <div className="row">
          {Object.entries(charges.data ?? {}).map(([k, val]) => (
            <span key={k} className="badge">{k}: ₹{fmt(dec(val))}</span>
          ))}
        </div>
      </div>
      <div className="card">
        <h2>Ledger</h2>
        {ledger.error && <div className="error">{errText(ledger.error)}</div>}
        <table>
          <thead><tr><th>Time (IST)</th><th>Type</th><th>Note</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {(ledger.data ?? []).map((e) => (
              <tr key={e.seq}>
                <td className="muted">{day(e.ts)}</td>
                <td>{e.kind}</td>
                <td className="muted">{e.note}</td>
                <td><Pnl v={dec(e.amount)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
