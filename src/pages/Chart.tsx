import { useQuery } from '@tanstack/react-query'
import {
  CandlestickSeries,
  createChart,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { useTicket } from '../ctx/ticket'
import { errText } from '../ctx/toast'
import { useInstrument } from '../lib/queries'
import { dec, fmt } from '../lib/decimal'
import { api } from '../lib/http'
import { useQuotes } from '../ctx/live'

// Chart coordinates are display-only, so float conversion here is fine (no money math).
const n = (s: string) => Number(s)
const IST_OFFSET = 19_800 // show IST wall-clock on the time axis

export function ChartPage() {
  const { token = '' } = useParams()
  const [interval, setInterval] = useState<'1m' | '1d'>('1m')
  const inst = useInstrument(token)
  const ticket = useTicket()
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<IChartApi | null>(null)
  const candles = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volume = useRef<ISeriesApi<'Histogram'> | null>(null)
  const data = useQuery({
    queryKey: ['candles', token, interval],
    queryFn: () => api.candles(token, interval, interval === '1m' ? 5 : 365),
    enabled: /^\d+$/.test(token),
  })
  const q = useQuotes([token]).get(token)

  useEffect(() => {
    if (!box.current) return
    const c = createChart(box.current, {
      layout: { background: { color: '#1b1229' }, textColor: '#a596c2' },
      grid: { vertLines: { color: '#2a1d40' }, horzLines: { color: '#2a1d40' } },
      timeScale: { timeVisible: interval === '1m', secondsVisible: false },
      autoSize: true,
    })
    candles.current = c.addSeries(CandlestickSeries, {
      upColor: '#22c55e', downColor: '#f43f5e', borderVisible: false,
      wickUpColor: '#22c55e', wickDownColor: '#f43f5e',
    })
    volume.current = c.addSeries(HistogramSeries, { color: '#7c3aed55', priceScaleId: '', priceFormat: { type: 'volume' } })
    volume.current.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } })
    chart.current = c
    return () => c.remove()
  }, [interval])

  useEffect(() => {
    if (!data.data || !candles.current || !volume.current) return
    const t = (iso: string) => (Math.floor(Date.parse(iso) / 1000) + IST_OFFSET) as UTCTimestamp
    candles.current.setData(data.data.map(([ts, o, h, l, c]) => ({ time: t(ts), open: n(o), high: n(h), low: n(l), close: n(c) })))
    volume.current.setData(data.data.map(([ts, o, , , c, v]) => ({ time: t(ts), value: v, color: n(c) >= n(o) ? '#22c55e55' : '#f43f5e55' })))
    chart.current?.timeScale().fitContent()
  }, [data.data])

  useEffect(() => {
    // Live: extend/update the last 1m bar from ticks.
    if (!q || interval !== '1m' || !candles.current || !data.data?.length) return
    const minute = (Math.floor(Date.parse(q.ts) / 60_000) * 60 + IST_OFFSET) as UTCTimestamp
    const last = data.data[data.data.length - 1]
    const lastT = last ? ((Math.floor(Date.parse(last[0]) / 1000) + IST_OFFSET) as UTCTimestamp) : 0
    if (minute < lastT) return
    const px = n(q.p)
    candles.current.update({ time: minute, open: minute === lastT && last ? n(last[1]) : px, high: px, low: px, close: px })
  }, [q, interval, data.data])

  return (
    <div className="card">
      <div className="row spread" style={{ marginBottom: 8 }}>
        <div className="row">
          <h2 style={{ margin: 0 }}>{inst.data?.symbol ?? token}</h2>
          <span className="muted">{inst.data?.exchange}</span>
          <strong>{q ? fmt(dec(q.p)) : ''}</strong>
        </div>
        <div className="row">
          <div className="seg">
            {(['1m', '1d'] as const).map((iv) => (
              <button key={iv} className={interval === iv ? 'on' : ''} onClick={() => setInterval(iv)}>{iv === '1m' ? '1 min' : 'Daily'}</button>
            ))}
          </div>
          {inst.data && (
            <>
              <button className="buy" onClick={() => inst.data && ticket({ inst: inst.data, side: 'BUY' })}>Buy</button>
              <button className="sell" onClick={() => inst.data && ticket({ inst: inst.data, side: 'SELL' })}>Sell</button>
            </>
          )}
        </div>
      </div>
      {data.error && <div className="error">{errText(data.error)}</div>}
      {data.data?.length === 0 && <div className="muted">No candles stored yet for this instrument (run the backfill or wait for live bars).</div>}
      <div ref={box} style={{ height: 480 }} />
    </div>
  )
}
