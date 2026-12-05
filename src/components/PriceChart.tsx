// Candle chart with server-computed indicators, agent markers and live levels (lightweight-charts v5).
// Chart coordinates are display-only, so Number() here is fine (no money maths happens on them).
import { useQuery } from '@tanstack/react-query'
import {
  CandlestickSeries,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  LineSeries,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'
import { useQuotes } from '../ctx/live'
import { ui } from '../lib/endpoints'
import { bucket, COLORS, type IndicatorKey, n, t, TF_DAYS } from '../lib/chart'
import type { CandleSeries, Overlays, Tf } from '../lib/schemas'
import { EmptyState, ErrorState } from './states'

export function PriceChart({
  token,
  tf,
  indicators,
  overlays,
  height = 360,
  onData,
}: {
  token: string
  tf: Tf
  indicators: IndicatorKey[]
  overlays?: Overlays
  height?: number
  onData?: (d: CandleSeries) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<IChartApi | null>(null)
  const candles = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volume = useRef<ISeriesApi<'Histogram'> | null>(null)
  const lines = useRef<Partial<Record<IndicatorKey, ISeriesApi<'Line'>>>>({})
  const markers = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const priceLines = useRef<IPriceLine[]>([])
  const q = useQuery({
    queryKey: ['candles', token, tf],
    queryFn: () => ui.candles(token, tf, TF_DAYS[tf]),
    enabled: /^\d+$/.test(token),
    refetchInterval: tf === '1d' ? 300_000 : 60_000,
  })
  const tick = useQuotes(token ? [token] : []).get(token)
  const indKey = indicators.join(',')

  useEffect(() => {
    if (!box.current) return
    const c = createChart(box.current, {
      layout: { background: { color: 'transparent' }, textColor: '#A89BC2', fontFamily: 'JetBrains Mono, monospace', panes: { separatorColor: '#2A2140' } },
      grid: { vertLines: { color: '#1E1631' }, horzLines: { color: '#1E1631' } },
      rightPriceScale: { borderColor: '#2A2140' },
      timeScale: { borderColor: '#2A2140', timeVisible: tf !== '1d', secondsVisible: false },
      crosshair: { horzLine: { labelBackgroundColor: '#4A2E8A' }, vertLine: { labelBackgroundColor: '#4A2E8A' } },
      autoSize: true,
    })
    candles.current = c.addSeries(CandlestickSeries, {
      upColor: '#3DDC97', downColor: '#FF5C7A', borderVisible: false, wickUpColor: '#3DDC97', wickDownColor: '#FF5C7A',
    })
    volume.current = c.addSeries(HistogramSeries, { priceScaleId: '', priceFormat: { type: 'volume' } })
    volume.current.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })
    markers.current = createSeriesMarkers(candles.current, [])
    lines.current = {}
    for (const k of indKey ? (indKey.split(',') as IndicatorKey[]) : []) {
      lines.current[k] = c.addSeries(
        LineSeries,
        { color: COLORS[k], lineWidth: k === 'rsi14' ? 1 : 2, priceLineVisible: false, lastValueVisible: k === 'rsi14' },
        k === 'rsi14' ? 1 : 0,
      )
    }
    chart.current = c
    return () => {
      c.remove()
      chart.current = null
      candles.current = null
      priceLines.current = []
    }
  }, [tf, indKey])

  useEffect(() => {
    const d = q.data
    if (!d || !candles.current || !volume.current) return
    onData?.(d)
    candles.current.setData(d.bars.map(([ts, o, h, l, c]) => ({ time: t(ts), open: n(o), high: n(h), low: n(l), close: n(c) })))
    volume.current.setData(
      d.bars.map(([ts, o, , , c, v]) => ({ time: t(ts), value: v, color: n(c) >= n(o) ? '#3DDC9744' : '#FF5C7A44' })),
    )
    for (const [k, s] of Object.entries(lines.current) as [IndicatorKey, ISeriesApi<'Line'>][]) {
      const vals = d.indicators[k] ?? []
      s.setData(
        d.bars.flatMap(([ts], i) => {
          const v = vals[i]
          return v === null || v === undefined ? [] : [{ time: t(ts), value: n(v) }]
        }),
      )
    }
    chart.current?.timeScale().fitContent()
  }, [q.data, indKey, onData])

  useEffect(() => {
    const s = candles.current
    if (!s) return
    for (const pl of priceLines.current) s.removePriceLine(pl)
    priceLines.current = []
    const ms: SeriesMarker<Time>[] = []
    for (const m of overlays?.markers ?? []) {
      const buy = m.side === 'BUY'
      const exit = m.event !== 'proposed' && m.event !== 'filled'
      ms.push({
        time: bucket(m.at, tf),
        position: exit ? 'aboveBar' : buy ? 'belowBar' : 'aboveBar',
        shape: exit ? 'square' : buy ? 'arrowUp' : 'arrowDown',
        color: exit ? '#FFC857' : buy ? '#3DDC97' : '#FF5C7A',
        text: exit ? `Agent ${m.event.replace('_', ' ')}` : `Agent ${m.side} · conf ${m.confidence}%`,
      })
    }
    ms.sort((a, b) => Number(a.time) - Number(b.time))
    markers.current?.setMarkers(ms)
    for (const lv of overlays?.levels ?? []) {
      priceLines.current.push(s.createPriceLine({ price: n(lv.entry), color: '#C4A6FF', lineStyle: 2, title: `entry ${lv.side}` }))
      priceLines.current.push(s.createPriceLine({ price: n(lv.stop_loss), color: '#FF5C7A', lineStyle: 2, title: 'SL' }))
      lv.targets.forEach((tg, i) =>
        priceLines.current.push(s.createPriceLine({ price: n(tg), color: '#3DDC97', lineStyle: 2, title: `T${i + 1}` })),
      )
    }
  }, [overlays, tf, q.data])

  useEffect(() => {
    // Live: extend/update the last bar of the current tf bucket from ticks.
    const d = q.data
    if (!tick || !candles.current || !d?.bars.length) return
    const last = d.bars[d.bars.length - 1]
    if (!last) return
    const b = bucket(tick.ts, tf)
    const lastT = t(last[0])
    if (b < lastT) return
    const px = n(tick.p)
    if (b === lastT) {
      candles.current.update({ time: b, open: n(last[1]), high: Math.max(n(last[2]), px), low: Math.min(n(last[3]), px), close: px })
    } else {
      candles.current.update({ time: b, open: px, high: px, low: px, close: px })
    }
  }, [tick, tf, q.data])

  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  return (
    <div style={{ position: 'relative' }}>
      {q.data && q.data.bars.length === 0 && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', zIndex: 2 }}>
          <EmptyState title="No candles stored yet">
            Run the history backfill or wait for live bars from the SmartAPI feed.
          </EmptyState>
        </div>
      )}
      <div ref={box} style={{ height }} aria-label="Price chart" />
    </div>
  )
}
