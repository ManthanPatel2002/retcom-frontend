import { createContext, useContext } from 'react'
import type { OrderInput } from '../lib/http'
import type { Instrument } from '../lib/schemas'

export interface TicketOpen {
  inst: Instrument
  side: 'BUY' | 'SELL'
  qty?: number
  product?: OrderInput['product']
  /** Pre-fill from an AI recommendation ("Paper trade it"). */
  from?: { recId: string; label: string; price: string; stop: string; target?: string; riskInr?: string | null }
}
export const TicketCtx = createContext<(o: TicketOpen) => void>(() => undefined)
export const useTicket = () => useContext(TicketCtx)
