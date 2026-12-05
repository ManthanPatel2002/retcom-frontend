import { describe, expect, it } from 'vitest'
import type { Chain } from '../schemas'
import { atmOf, templateLegs } from '../strategies'

const cell = (k: number, t: 'CE' | 'PE') => ({ token: `${t}${k}`, symbol: `N${k}${t}`, lot_size: 65, ltp: '10' })
const rows: Chain['rows'] = [100, 110, 120, 130, 140, 150, 160, 170, 180].map((k) => ({
  strike: String(k),
  CE: cell(k, 'CE'),
  PE: cell(k, 'PE'),
}))

describe('strategy templates', () => {
  it('finds ATM by spot', () => {
    expect(atmOf(rows, '141')).toBe('140')
    expect(atmOf(rows, null)).toBeNull()
    expect(atmOf([], '100')).toBeNull()
  })
  it('builds an iron condor around ATM', () => {
    const legs = templateLegs('iron_condor', rows, '140')
    expect(legs?.map((l) => `${l.side} ${l.strike}${l.kind}`)).toEqual(['BUY 100PE', 'SELL 120PE', 'SELL 160CE', 'BUY 180CE'])
  })
  it('returns null when a strike is missing', () => {
    expect(templateLegs('iron_condor', rows, '110')).toBeNull()
    expect(templateLegs('straddle', rows, '999')).toBeNull()
    const noPut = rows.map((r) => ({ strike: r.strike, CE: r.CE }))
    expect(templateLegs('straddle', noPut, '140')).toBeNull()
  })
})
