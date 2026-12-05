import { describe, expect, it } from 'vitest'
import { dec, fmt } from '../decimal'
import { tradeRisk } from '../risk'

describe('tradeRisk', () => {
  it('computes risk, % of equity and the limit', () => {
    const r = tradeRisk(dec('1000'), '980', 50, '1', '500000', '1')
    expect(r && fmt(r.risk)).toBe('1,000.00')
    expect(r && r.pctOfEquity !== null && fmt(r.pctOfEquity, 2, false)).toBe('0.20')
    expect(r && r.limit !== null && fmt(r.limit)).toBe('5,000.00')
    expect(r?.over).toBe(false)
  })
  it('flags risk over the limit and handles a short stop above entry', () => {
    const r = tradeRisk(dec('100'), '110', 1000, '1', '200000', '1')
    expect(r && fmt(r.risk)).toBe('10,000.00')
    expect(r?.over).toBe(true)
  })
  it('uses the multiplier and handles missing equity', () => {
    const r = tradeRisk(dec('200'), '150', 75, '1', null, '1')
    expect(r && fmt(r.risk)).toBe('3,750.00')
    expect(r?.pctOfEquity).toBeNull()
  })
  it('returns null for bad input', () => {
    expect(tradeRisk(dec('100'), '', 1, '1', '1', '1')).toBeNull()
    expect(tradeRisk(dec('100'), 'abc', 1, '1', '1', '1')).toBeNull()
    expect(tradeRisk(0n, '90', 1, '1', '1', '1')).toBeNull()
    expect(tradeRisk(dec('100'), '0', 1, '1', '1', '1')).toBeNull()
  })
})
