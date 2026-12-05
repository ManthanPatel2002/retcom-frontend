import { type Dec, dec, mul, mulInt, sub } from './decimal'
import type { Tick } from './schemas'

/** Open P&L for one position: qty x (ltp - avg) x multiplier; realized is added separately. */
export function openPnl(qty: number, avg: string, ltp: Tick | undefined, multiplier: string): Dec {
  if (!ltp || qty === 0) return 0n
  return mul(mulInt(sub(dec(ltp.p), dec(avg)), qty), dec(multiplier))
}
