// Shared data hooks: REST snapshot first, then live WebSocket updates merged on top.
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useLiveFunds, useLiveIndices, useLiveSystem } from '../ctx/live'
import { ui } from './endpoints'
import { api } from './http'
import type { IndexRow, SystemStatus } from './schemas'

export function useSystem(): { data: SystemStatus | undefined; at: string | undefined; error: unknown } {
  const live = useLiveSystem()
  const q = useQuery({ queryKey: ['system'], queryFn: ui.system, refetchInterval: 30_000 })
  if (live.data && live.at) return { data: live.data, at: live.at, error: null }
  return { data: q.data, at: q.data?.market.server_time, error: q.error }
}

/** Ticks every `ms` so "x seconds ago" labels and stale checks stay current. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** Index rows for a group: REST snapshot overlaid with live pushes. */
export function useIndexRows(group: 'headline' | 'sector') {
  const live = useLiveIndices()
  const q = useQuery({
    queryKey: ['indices', group],
    queryFn: group === 'headline' ? ui.indices : ui.sectors,
    refetchInterval: 60_000,
  })
  const rows: IndexRow[] | undefined = q.data?.rows.map((r) => live.get(`${group}:${r.key}`) ?? r)
  return { ...q, rows }
}

/** Paper account funds: REST snapshot, then live pushes from the engine. */
export function usePaperFunds(accountId: string | null) {
  const live = useLiveFunds(accountId)
  const q = useQuery({
    queryKey: ['funds', accountId],
    queryFn: () => api.funds(accountId ?? ''),
    enabled: !!accountId,
    refetchInterval: 30_000,
  })
  return { data: live ?? q.data, error: q.error, isPending: q.isPending && !live, refetch: q.refetch }
}
