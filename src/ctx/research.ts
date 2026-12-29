import { useQuery } from '@tanstack/react-query'
import { ui } from '../lib/endpoints'
import { pollMs } from '../lib/research'

/** The running research session, or the last one. Polls often only while one runs. */
export function useResearchCurrent() {
  return useQuery({
    queryKey: ['researchSessions', 'current'],
    queryFn: ui.researchCurrent,
    refetchInterval: (q) => pollMs(q.state.data?.session?.status),
  })
}
