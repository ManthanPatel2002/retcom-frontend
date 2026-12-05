import { useQuery } from '@tanstack/react-query'
import { useAccountId } from '../ctx/session'
import { useEventVersion } from '../ctx/live'
import { api } from './http'

/** Instrument metadata (symbol, lot, tick, multiplier) cached per token. */
export function useInstrument(token: string | null) {
  return useQuery({
    queryKey: ['inst', token],
    queryFn: () => api.instrument(token ?? ''),
    enabled: !!token,
    staleTime: 3_600_000,
  })
}

export function usePositions() {
  const a = useAccountId()
  const v = useEventVersion()
  return useQuery({ queryKey: ['positions', a, v], queryFn: () => api.positions(a) })
}

export function useHoldings() {
  const a = useAccountId()
  const v = useEventVersion()
  return useQuery({ queryKey: ['holdings', a, v], queryFn: () => api.holdings(a) })
}
