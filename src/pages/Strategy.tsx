import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Empty } from '../components/ui'
import { errText, useToast } from '../ctx/toast'
import { dec, fmt } from '../lib/decimal'
import { api } from '../lib/http'
import type { Payoff } from '../lib/schemas'
import { useAccountId } from '../ctx/session'
import { useStrategy } from '../ctx/strategy'

// Display-only geometry (floats OK); all money values come from the server as exact strings.
function PayoffChart({ p, spot }: { p: Payoff; spot: string }) {
  const W = 760
  const H = 260
  const pts = p.points.map(([x, y]) => [Number(x), Number(y)] as const)
  if (pts.length < 2) return null
  const xs = pts.map((q) => q[0])
  const ys = pts.map((q) => q[1])
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
  const [y0, y1] = [Math.min(...ys, 0), Math.max(...ys, 0)]
  const sx = (x: number) => 40 + ((x - x0) / (x1 - x0 || 1)) * (W - 50)
  const sy = (y: number) => 10 + (1 - (y - y0) / (y1 - y0 || 1)) * (H - 30)
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(' ')
  const zero = sy(0)
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Payoff at expiry">
      <defs>
        <clipPath id="above"><rect x="0" y="0" width={W} height={zero} /></clipPath>
        <clipPath id="below"><rect x="0" y={zero} width={W} height={H - zero} /></clipPath>
      </defs>
      <line x1={40} x2={W - 10} y1={zero} y2={zero} stroke="#34264d" />
      <path d={path} stroke="#22c55e" strokeWidth={2} fill="none" clipPath="url(#above)" />
      <path d={path} stroke="#f43f5e" strokeWidth={2} fill="none" clipPath="url(#below)" />
      <line x1={sx(Number(spot))} x2={sx(Number(spot))} y1={10} y2={H - 20} stroke="#a78bfa" strokeDasharray="4 4" />
      <text x={sx(Number(spot)) + 4} y={20}>spot {spot}</text>
      {p.breakevens.map((b) => (
        <text key={b} x={sx(Number(b)) - 20} y={H - 4}>BE {Number(b).toFixed(0)}</text>
      ))}
      <text x={2} y={sy(y1) + 4}>{y1.toFixed(0)}</text>
      <text x={2} y={sy(y0)}>{y0.toFixed(0)}</text>
    </svg>
  )
}

export function StrategyPage() {
  const a = useAccountId()
  const toast = useToast()
  const { legs, update, remove, clear } = useStrategy()
  const [spot, setSpot] = useState('')
  const [combined, setCombined] = useState(true)
  const calc = useMutation({
    mutationFn: () => api.payoff(spot, legs.map((l) => ({ token: l.token, side: l.side, qty: l.lots * l.lot_size, price: l.price }))),
  })
  const place = useMutation({
    mutationFn: () =>
      api.basket(a, legs.map((l) => ({
        token: l.token, side: l.side, qty: l.lots * l.lot_size, order_type: 'MARKET' as const,
        product: 'NRML' as const, validity: 'DAY' as const,
      })), combined),
    onSuccess: () => toast('Strategy basket sent'),
    onError: (e) => toast(errText(e), 'bad'),
  })

  if (legs.length === 0) {
    return (
      <div className="card">
        <h2>Strategy builder</h2>
        <Empty text="Add legs with + from the option chain." />
        <Link to="/chain">Open option chain →</Link>
      </div>
    )
  }
  return (
    <div className="card">
      <div className="row spread">
        <h2>Strategy builder</h2>
        <button className="small ghost" onClick={clear}>Clear</button>
      </div>
      <table>
        <thead><tr><th>Side</th><th>Contract</th><th className="num">Lots</th><th className="num">Entry price</th><th /></tr></thead>
        <tbody>
          {legs.map((l, i) => (
            <tr key={`${l.token}-${i}`}>
              <td>
                <button className={`small ${l.side === 'BUY' ? 'buy' : 'sell'}`} onClick={() => update(i, { side: l.side === 'BUY' ? 'SELL' : 'BUY' })}>{l.side}</button>
              </td>
              <td>{l.symbol}</td>
              <td className="num"><input type="number" min={1} max={100} style={{ width: 70 }} value={l.lots} onChange={(e) => update(i, { lots: Math.max(1, Number(e.target.value) || 1) })} /></td>
              <td className="num"><input style={{ width: 100 }} value={l.price} onChange={(e) => update(i, { price: e.target.value })} inputMode="decimal" /></td>
              <td><button className="small ghost" onClick={() => remove(i)}>×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row" style={{ marginTop: 12 }}>
        <input placeholder="Spot for chart" value={spot} onChange={(e) => setSpot(e.target.value)} inputMode="decimal" style={{ width: 140 }} />
        <button className="primary" disabled={!/^\d+(\.\d+)?$/.test(spot) || calc.isPending} onClick={() => calc.mutate()}>Payoff</button>
        <span className="grow" />
        <label className="row"><input type="checkbox" checked={combined} onChange={(e) => setCombined(e.target.checked)} /> All-or-none (hedge margin)</label>
        <button className="buy" disabled={place.isPending} onClick={() => place.mutate()}>Place basket</button>
      </div>
      {calc.error && <div className="error">{errText(calc.error)}</div>}
      {calc.data && (
        <>
          <div className="grid cards" style={{ marginTop: 12 }}>
            <div className="card stat"><div className="label">Net premium</div><div className="value">₹{fmt(dec(calc.data.net_premium))}</div></div>
            <div className="card stat"><div className="label">Max profit</div><div className="value pos">{calc.data.max_profit ? `₹${fmt(dec(calc.data.max_profit))}` : 'Unlimited'}</div></div>
            <div className="card stat"><div className="label">Max loss</div><div className="value neg">{calc.data.max_loss ? `₹${fmt(dec(calc.data.max_loss))}` : 'Unlimited'}</div></div>
            <div className="card stat"><div className="label">Breakeven</div><div className="value">{calc.data.breakevens.map((b) => fmt(dec(b))).join(' / ') || '—'}</div></div>
            <div className="card stat"><div className="label">Reward : risk</div><div className="value">{calc.data.risk_reward ?? '—'}</div></div>
          </div>
          <PayoffChart p={calc.data} spot={spot} />
        </>
      )}
      <p className="muted" style={{ fontSize: '0.75rem' }}>Payoff at expiry, before charges. Paper trading only.</p>
    </div>
  )
}
