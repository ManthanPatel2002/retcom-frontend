import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Fragment, useState } from 'react'
import { Empty, StatusBadge, Symbol } from '../components/ui'
import { errText, useToast } from '../ctx/toast'
import { dec, fmt } from '../lib/decimal'
import { api } from '../lib/http'
import { useEventVersion } from '../ctx/live'
import type { Order } from '../lib/schemas'
import { useAccountId } from '../ctx/session'

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false })

function ModifyRow({ o, onDone }: { o: Order; onDone: () => void }) {
  const a = useAccountId()
  const toast = useToast()
  const [price, setPrice] = useState(o.price ?? '')
  const [trigger, setTrigger] = useState(o.trigger ?? '')
  const [qty, setQty] = useState(o.qty)
  return (
    <tr>
      <td colSpan={9}>
        <div className="row">
          <span className="muted">Modify {o.id}</span>
          <input style={{ width: 90 }} type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value) || o.qty)} />
          {o.price !== null && <input style={{ width: 110 }} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="price" />}
          {o.trigger !== null && <input style={{ width: 110 }} value={trigger} onChange={(e) => setTrigger(e.target.value)} placeholder="trigger" />}
          <button
            className="small primary"
            onClick={() =>
              void api
                .modify(a, o.id, {
                  qty,
                  ...(o.price !== null && price ? { price } : {}),
                  ...(o.trigger !== null && trigger ? { trigger } : {}),
                })
                .then(() => {
                  toast('Order modified')
                  onDone()
                })
                .catch((e: unknown) => toast(errText(e), 'bad'))
            }
          >
            Save
          </button>
          <button className="small ghost" onClick={onDone}>Close</button>
        </div>
      </td>
    </tr>
  )
}

export function OrdersPage() {
  const a = useAccountId()
  const v = useEventVersion()
  const qc = useQueryClient()
  const toast = useToast()
  const [tab, setTab] = useState<'open' | 'all' | 'trades'>('open')
  const [editing, setEditing] = useState<string | null>(null)
  const orders = useQuery({
    queryKey: ['orders', a, tab, v],
    queryFn: () => api.orders(a, tab === 'open' ? 'open' : 'all'),
    enabled: tab !== 'trades',
  })
  const trades = useQuery({ queryKey: ['trades', a, v], queryFn: () => api.trades(a), enabled: tab === 'trades' })
  const refresh = () => void qc.invalidateQueries({ queryKey: ['orders'] })

  return (
    <div className="card">
      <div className="row spread">
        <div className="seg">
          {(['open', 'all', 'trades'] as const).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {t === 'open' ? 'Open' : t === 'all' ? 'Order book' : 'Trade book'}
            </button>
          ))}
        </div>
        {tab === 'open' && (
          <button className="small danger" onClick={() => void api.cancelAll(a).then(refresh).catch((e: unknown) => toast(errText(e), 'bad'))}>
            Cancel all
          </button>
        )}
      </div>
      {tab !== 'trades' && (
        <table style={{ marginTop: 12 }}>
          <thead>
            <tr><th>Time</th><th>Side</th><th>Instrument</th><th>Type</th><th>Product</th><th className="num">Qty</th><th className="num">Price</th><th>Status</th><th /></tr>
          </thead>
          <tbody>
            {(orders.data ?? []).map((o) => (
              <Fragment key={o.id}>
                <tr>
                  <td className="muted">{time(o.created_at)}</td>
                  <td><span className={`badge ${o.side === 'BUY' ? 'buy' : 'sell'}`}>{o.side}</span></td>
                  <td>{o.symbol}{o.tag && <span className="muted"> · {o.tag}</span>}</td>
                  <td>{o.order_type}</td>
                  <td>{o.product}</td>
                  <td className="num">{o.filled_qty}/{o.qty}</td>
                  <td className="num">
                    {o.filled_qty > 0 ? fmt(dec(o.avg_price)) : o.price ? fmt(dec(o.price)) : 'MKT'}
                    {o.trigger && <span className="muted"> trg {fmt(dec(o.trigger))}</span>}
                  </td>
                  <td title={o.reject_reason}><StatusBadge s={o.status} />{o.reject_reason && <span className="muted"> {o.reject_reason}</span>}</td>
                  <td>
                    {['OPEN', 'PARTIAL', 'TRIGGER_PENDING', 'AMO'].includes(o.status) && (
                      <div className="row">
                        <button className="small" onClick={() => setEditing(o.id)}>Modify</button>
                        <button className="small danger" onClick={() => void api.cancel(a, o.id).then(refresh).catch((e: unknown) => toast(errText(e), 'bad'))}>Cancel</button>
                      </div>
                    )}
                  </td>
                </tr>
                {editing === o.id && <ModifyRow o={o} onDone={() => { setEditing(null); refresh() }} />}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
      {tab !== 'trades' && orders.data?.length === 0 && <Empty text={tab === 'open' ? 'No open orders.' : 'No orders yet.'} />}
      {tab === 'trades' && (
        <table style={{ marginTop: 12 }}>
          <thead>
            <tr><th>Time</th><th>Side</th><th>Instrument</th><th>Product</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Charges</th></tr>
          </thead>
          <tbody>
            {(trades.data ?? []).map((t) => (
              <tr key={t.id}>
                <td className="muted">{time(t.ts)}</td>
                <td><span className={`badge ${t.side === 'BUY' ? 'buy' : 'sell'}`}>{t.side}</span></td>
                <td><Symbol token={t.token} /></td>
                <td>{t.product}</td>
                <td className="num">{t.qty}</td>
                <td className="num">{fmt(dec(t.price))}</td>
                <td className="num" title={Object.entries(t.charges).map(([k, v]) => `${k} ${v}`).join(', ')}>{fmt(dec(t.charges_total))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(orders.error || trades.error) && <div className="error">{errText(orders.error ?? trades.error)}</div>}
    </div>
  )
}
