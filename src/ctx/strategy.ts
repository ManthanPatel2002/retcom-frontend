import { createContext, useContext } from 'react'
import type { ChainCell } from '../lib/schemas'

export interface Leg {
  token: string
  symbol: string
  kind: 'CE' | 'PE'
  strike: string
  side: 'BUY' | 'SELL'
  lots: number
  lot_size: number
  price: string
}

export interface StrategyStore {
  legs: Leg[]
  add: (c: ChainCell, kind: 'CE' | 'PE', strike: string, price: string, side?: 'BUY' | 'SELL') => void
  update: (i: number, patch: Partial<Leg>) => void
  remove: (i: number) => void
  clear: () => void
}

export const StrategyCtx = createContext<StrategyStore | null>(null)

export function useStrategy(): StrategyStore {
  const s = useContext(StrategyCtx)
  if (!s) throw new Error('StrategyProvider missing')
  return s
}
