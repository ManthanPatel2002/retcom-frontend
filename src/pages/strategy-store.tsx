import { type ReactNode, useState } from 'react'
import { type Leg, StrategyCtx, type StrategyStore } from '../ctx/strategy'

export function StrategyProvider({ children }: { children: ReactNode }) {
  const [legs, setLegs] = useState<Leg[]>([])
  const store: StrategyStore = {
    legs,
    add: (c, kind, strike, price, side = 'BUY') =>
      setLegs((xs) =>
        xs.length >= 20
          ? xs
          : [...xs, { token: c.token, symbol: c.symbol, kind, strike, side, lots: 1, lot_size: c.lot_size, price }],
      ),
    update: (i, patch) => setLegs((xs) => xs.map((l, j) => (j === i ? { ...l, ...patch } : l))),
    remove: (i) => setLegs((xs) => xs.filter((_, j) => j !== i)),
    clear: () => setLegs([]),
  }
  return <StrategyCtx.Provider value={store}>{children}</StrategyCtx.Provider>
}
