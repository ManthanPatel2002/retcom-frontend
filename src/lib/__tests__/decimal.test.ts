import { describe, expect, it } from 'vitest'
import { add, dec, div, fmt, inr, mul, mulInt, pct, sign, sub, typedDec } from '../decimal'
import { openPnl } from '../pnl'

describe('dec', () => {
  it('parses strings exactly', () => {
    expect(dec('0.1') + dec('0.2')).toBe(dec('0.3'))
    expect(dec('-12.5')).toBe(-12_500_000n)
    expect(dec('')).toBe(0n)
    expect(dec(null)).toBe(0n)
  })
  it('truncates beyond 6 dp and rejects junk', () => {
    expect(dec('1.1234567')).toBe(1_123_456n)
    expect(() => dec('abc')).toThrow()
    expect(() => dec('.')).toThrow()
    expect(() => dec('1e')).toThrow()
  })
  it('reads exponent notation exactly (B-05: Python Decimal "0E-12")', () => {
    expect(dec('0E-12')).toBe(0n)
    expect(dec('-0E-12')).toBe(0n)
    expect(dec('1e5')).toBe(dec('100000'))
    expect(dec('5E+5')).toBe(dec('500000'))
    expect(dec('1.25E+1')).toBe(dec('12.5'))
    expect(dec('1.5E-3')).toBe(dec('0.0015'))
    expect(dec('-2.5e-7')).toBe(0n)
    expect(dec('123.456E-2')).toBe(dec('1.23456'))
  })
})

describe('arithmetic', () => {
  it('adds, subtracts, multiplies', () => {
    expect(add(dec('1.5'), dec('2.25'))).toBe(dec('3.75'))
    expect(sub(dec('1'), dec('2.5'))).toBe(dec('-1.5'))
    expect(mulInt(dec('2450.05'), 75)).toBe(dec('183753.75'))
    expect(mul(dec('0.000001'), dec('0.5'))).toBe(dec('0.000001')) // half-up
    expect(mul(dec('-0.000001'), dec('0.5'))).toBe(dec('-0.000001'))
  })
  it('divides with half-up rounding and guards zero', () => {
    expect(div(dec('1'), dec('3'))).toBe(dec('0.333333'))
    expect(div(dec('2'), dec('3'))).toBe(dec('0.666667'))
    expect(div(dec('-2'), dec('3'))).toBe(dec('-0.666667'))
    expect(div(dec('5'), 0n)).toBe(0n)
  })
})

describe('formatting', () => {
  it('uses Indian grouping and half-up', () => {
    expect(fmt(dec('1234567.005'))).toBe('12,34,567.01')
    expect(fmt(dec('999'))).toBe('999.00')
    expect(fmt(dec('-0.004'))).toBe('0.00')
    expect(fmt(dec('-1500'), 0)).toBe('-1,500')
    expect(inr('100000')).toBe('₹1,00,000.00')
  })
  it('signs and percentages', () => {
    expect(sign(dec('-1'))).toBe('neg')
    expect(sign(0n)).toBe('zero')
    expect(pct(dec('200'), dec('210'))).toBe('5.00%')
    expect(pct(0n, dec('1'))).toBe('0.00%')
  })
})

describe('openPnl', () => {
  const t = (p: string) => ({ token: '1', p, ts: '2026-12-04T05:00:00Z' }) as never
  it('long and short with multiplier', () => {
    expect(openPnl(75, '100', t('110'), '1')).toBe(dec('750'))
    expect(openPnl(-75, '100', t('110'), '1')).toBe(dec('-750'))
    expect(openPnl(1, '6000', t('6010'), '100')).toBe(dec('1000')) // MCX-style multiplier
  })
  it('is zero without a quote or quantity', () => {
    expect(openPnl(10, '100', undefined, '1')).toBe(0n)
    expect(openPnl(0, '100', t('110'), '1')).toBe(0n)
  })
})

describe('typedDec', () => {
  it('reads a finished price', () => {
    expect(typedDec('990.5')).toBe(dec('990.5'))
    expect(typedDec(' 990 ')).toBe(dec('990'))
  })
  it.each(['', '.', 'abc', '1.', '.5', '-5', '1e5', '1,000'])('gives null for %j and never throws', (v) => {
    expect(typedDec(v)).toBeNull()
  })
})
