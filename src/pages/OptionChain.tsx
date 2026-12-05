import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTicket } from '../ctx/ticket'
import { Empty } from '../components/ui'
import { errText, useToast } from '../ctx/toast'
import { dec, fmt } from '../lib/decimal'
import { api } from '../lib/http'
import { useQuotes } from '../ctx/live'
import type { ChainCell } from '../lib/schemas'
import { useStrategy } from '../ctx/strategy'

const UNDERLYINGS = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'SENSEX', 'RELIANCE', 'HDFCBANK', 'CRUDEOIL', 'GOLD', 'USDINR']

export function OptionChainPage() {
  const [und, setUnd] = useState('NIFTY')
  const [expiry, setExpiry] = useState<string | undefined>()
  const [greeks, setGreeks] = useState(false)
  const ticket = useTicket()
  const toast = useToast()
  const strat = useStrategy()
  const chain = useQuery({
    queryKey: ['chain', und, expiry],
    queryFn: () => api.chain(und, expiry),
    refetchInterval: 5_000, // IV/Greeks are recomputed server-side; quotes below stream live
  })
  const tokens = chain.data?.rows.flatMap((r) => [r.CE?.token, r.PE?.token].filter((t): t is string => !!t)) ?? []
  const live = useQuotes(tokens)
  const spot = chain.data?.spot ? dec(chain.data.spot) : null
  const atm = chain.data && spot !== null
    ? chain.data.rows.reduce((best, r) => {
        const d = dec(r.strike) - spot
        const bd = dec(best) - spot
        return (d < 0n ? -d : d) < (bd < 0n ? -bd : bd) ? r.strike : best
      }, chain.data.rows[0]?.strike ?? '0')
    : null

  async function trade(cell: ChainCell, side: 'BUY' | 'SELL') {
    try {
      ticket({ inst: await api.instrument(cell.token), side, product: 'NRML' })
    } catch (e) {
      toast(errText(e), 'bad')
    }
  }

  function cellLtp(c: ChainCell | undefined): string {
    if (!c) return '—'
    const t = live.get(c.token)
    return t ? fmt(dec(t.p)) : c.ltp ? fmt(dec(c.ltp)) : '—'
  }

  const side = (c: ChainCell | undefined, kind: 'CE' | 'PE', strike: string) => {
    const itm = spot !== null && (kind === 'CE' ? dec(strike) < spot : dec(strike) > spot)
    const cls = itm ? 'itm' : ''
    const g = greeks
      ? [c?.iv?.toFixed(1) ?? '—', c?.delta?.toFixed(2) ?? '—', c?.theta?.toFixed(1) ?? '—']
      : [String(c?.oi ?? '—'), String(c?.volume ?? '—'), c?.iv?.toFixed(1) ?? '—']
    const cells = [
      ...g.map((x, i) => <td key={`g${i}`} className={`num ${cls}`}>{x}</td>),
      <td key="ltp" className={`num ${cls}`}><strong>{cellLtp(c)}</strong></td>,
      <td key="act" className={cls}>
        {c && (
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button className="small buy" onClick={() => void trade(c, 'BUY')}>B</button>
            <button className="small sell" onClick={() => void trade(c, 'SELL')}>S</button>
            <button className="small" title="Add to strategy" onClick={() => strat.add(c, kind, strike, live.get(c.token)?.p ?? c.ltp ?? '0')}>+</button>
          </div>
        )}
      </td>,
    ]
    return kind === 'CE' ? cells : [...cells].reverse()
  }

  return (
    <div className="card">
      <div className="row spread" style={{ marginBottom: 10 }}>
        <div className="row">
          <select value={und} onChange={(e) => { setUnd(e.target.value); setExpiry(undefined) }}>
            {UNDERLYINGS.map((u) => <option key={u}>{u}</option>)}
          </select>
          <select value={chain.data?.expiry ?? ''} onChange={(e) => setExpiry(e.target.value)}>
            {chain.data?.expiries.map((x) => <option key={x}>{x}</option>)}
          </select>
          <span>Spot <strong>{spot !== null ? fmt(spot) : '—'}</strong></span>
        </div>
        <label className="row"><input type="checkbox" checked={greeks} onChange={(e) => setGreeks(e.target.checked)} /> Greeks</label>
      </div>
      {chain.error && <div className="error">{errText(chain.error)}</div>}
      {chain.data && chain.data.rows.length === 0 && <Empty text="No strikes." />}
      {chain.data && (
        <table className="chain">
          <thead>
            <tr>
              {(greeks ? ['IV', 'Delta', 'Theta'] : ['OI', 'Volume', 'IV']).map((h) => <th key={`c${h}`} className="num">{h}</th>)}
              <th className="num">CALL LTP</th><th />
              <th className="strike">Strike</th>
              <th /><th className="num">PUT LTP</th>
              {(greeks ? ['IV', 'Delta', 'Theta'] : ['OI', 'Volume', 'IV']).reverse().map((h) => <th key={`p${h}`} className="num">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {chain.data.rows.map((r) => (
              <tr key={r.strike} className={r.strike === atm ? 'atm' : ''}>
                {side(r.CE, 'CE', r.strike)}
                <td className="strike">{fmt(dec(r.strike), 0)}</td>
                {side(r.PE, 'PE', r.strike)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="muted" style={{ fontSize: '0.75rem' }}>
        IV and Greeks: our own Black-76 estimate (risk-free 6.5%), not exchange data.
      </p>
    </div>
  )
}
