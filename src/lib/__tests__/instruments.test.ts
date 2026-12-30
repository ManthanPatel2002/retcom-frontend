import { describe, expect, it } from 'vitest'
import { shareOf } from '../instruments'
import type { Instrument } from '../schemas'

const inst = (symbol: string, exchange = 'NSE', kind = 'EQ'): Instrument => ({
  token: `${exchange}:${symbol}`, exchange, kind, symbol, underlying: symbol, name: symbol,
  lot_size: 1, tick_size: '0.05', expiry: null, strike: null, multiplier: '1',
})
const idea = (symbol: string, segment = 'delivery', exchange = 'NSE') => ({ symbol, segment, exchange })

describe('shareOf', () => {
  const list = [inst('RELIANCE', 'BSE'), inst('RELIANCE-BL'), inst('RELIANCE-EQ'), inst('RELIANCE29DEC26FUT', 'NFO', 'FUT')]
  it('finds the NSE share, which is listed with -EQ', () => {
    expect(shareOf(idea('RELIANCE'), list)?.symbol).toBe('RELIANCE-EQ')
    expect(shareOf(idea('RELIANCE', 'intraday'), list)?.exchange).toBe('NSE')
  })
  it('stays on the exchange of the idea', () => {
    expect(shareOf(idea('RELIANCE', 'delivery', 'BSE'), list)?.exchange).toBe('BSE')
    expect(shareOf(idea('RELIANCE'), [inst('RELIANCE', 'BSE')])).toBeUndefined()
  })
  it('never matches an option or futures idea, or the index itself', () => {
    expect(shareOf(idea('NIFTY', 'options'), [inst('NIFTY', 'NSE', 'IDX')])).toBeUndefined()
    expect(shareOf(idea('NIFTY'), [inst('NIFTY', 'NSE', 'IDX')])).toBeUndefined()
  })
})
