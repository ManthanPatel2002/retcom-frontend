// Advisor queries that refresh when the server pushes a new recommendation or agent event.
import { useQuery } from '@tanstack/react-query'
import { useLiveEvents } from '../ctx/live'
import { ui } from './endpoints'

/** Bumps whenever a recs/agent event arrives, so dependent queries refetch. */
export function useAdvisorVersion(): string {
  const recs = useLiveEvents('recs')
  const agent = useLiveEvents('agent')
  return `${recs[0]?.ts ?? ''}|${agent[0]?.ts ?? ''}`
}

export function useRecSummary() {
  const v = useAdvisorVersion()
  return useQuery({ queryKey: ['recSummary', v], queryFn: ui.recSummary, refetchInterval: 60_000, placeholderData: (p) => p })
}

/** Open, still-valid recommendation count for the sidebar badge (0 while loading or on error). */
export function useAdvisorBadge(): number {
  const q = useRecSummary()
  return q.data?.open_total ?? 0
}
