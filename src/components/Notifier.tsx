// Global notifications (Settings → notifications): new advisor picks (WS `recs`), price alerts that
// fired and paper-engine risk alerts (from /alerts: refetched when the server watcher publishes on
// WS `alerts`, and polled every 30 s as a fallback).
// Only items that appear after the app opened are shown, so a reload does not repeat old pop-ups.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useLiveEvents } from '../ctx/live'
import { useToast } from '../ctx/toast'
import { ui } from '../lib/endpoints'

export function Notifier() {
  const toast = useToast()
  const prefs = useQuery({ queryKey: ['settings'], queryFn: ui.settings, staleTime: 60_000 })
  const alerts = useQuery({ queryKey: ['alerts'], queryFn: ui.alerts, refetchInterval: 30_000 })
  const recs = useLiveEvents('recs')
  const live = useLiveEvents('alerts') // server watcher: refetch at once instead of waiting for the poll
  const qc = useQueryClient()
  const seenRules = useRef<Set<number> | null>(null)
  const seenEngine = useRef<Set<number> | null>(null)
  const seenRecTs = useRef<string | null>(null)
  const n = prefs.data?.notifications

  useEffect(() => {
    if (live.length) void qc.invalidateQueries({ queryKey: ['alerts'] })
  }, [live, qc])

  useEffect(() => {
    const d = alerts.data
    if (!d) return
    const fired = d.rules.filter((r) => r.triggered_at)
    if (seenRules.current === null || seenEngine.current === null) {
      seenRules.current = new Set(fired.map((r) => r.id))
      seenEngine.current = new Set(d.engine.map((a) => a.id))
      return
    }
    for (const r of fired) {
      if (seenRules.current.has(r.id)) continue
      seenRules.current.add(r.id)
      if (n?.toast_price_alerts !== false) toast(`Alert: ${r.symbol} ${r.op} ₹${r.price} hit at ₹${r.triggered_price ?? '?'}`)
    }
    for (const a of d.engine) {
      if (seenEngine.current.has(a.id)) continue
      seenEngine.current.add(a.id)
      if (n?.toast_risk_alerts !== false) toast(`Paper risk alert: ${a.data.type ?? a.kind}`, 'bad')
    }
  }, [alerts.data, n, toast])

  useEffect(() => {
    const last = recs[0] // buffer is newest-first
    if (!last) return
    if (seenRecTs.current === null) {
      seenRecTs.current = last.ts
      return
    }
    const fresh = recs.filter((e) => e.ts > (seenRecTs.current ?? ''))
    seenRecTs.current = last.ts
    if (n?.toast_new_recs === false) return
    for (const e of fresh.reverse()) {
      if (e.data.kind !== 'rec_proposed') continue
      const sym = typeof e.data.symbol === 'string' ? e.data.symbol : 'a stock'
      const side = typeof e.data.side === 'string' ? e.data.side : ''
      toast(`New advisor pick: ${side} ${sym} (paper)`)
    }
  }, [recs, n, toast])

  return null
}
