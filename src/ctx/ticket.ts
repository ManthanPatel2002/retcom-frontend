import { createContext, useContext } from 'react'
import type { OrderInput } from '../lib/http'
import type { Instrument } from '../lib/schemas'

export interface TicketOpen {
  inst: Instrument
  side: 'BUY' | 'SELL'
  qty?: number
  product?: OrderInput['product']
}
export const TicketCtx = createContext<(o: TicketOpen) => void>(() => undefined)
export const useTicket = () => useContext(TicketCtx)
