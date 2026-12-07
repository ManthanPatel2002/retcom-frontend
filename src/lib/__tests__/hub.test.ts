import { describe, expect, it } from 'vitest'
import { ciTxt, pctTxt, rTxt } from '../hub'

describe('paper hub formatting', () => {
  it('formats rates, R multiples and ranges', () => {
    expect(pctTxt(0.4567)).toBe('45.7%')
    expect(pctTxt(0)).toBe('0.0%')
    expect(pctTxt(null)).toBe('–')
    expect(rTxt(0.2)).toBe('+0.20R')
    expect(rTxt(-0.125)).toBe('-0.13R')
    expect(rTxt(undefined)).toBe('–')
    expect(ciTxt([0.36, 0.54])).toBe('95% range 36%–54%')
    expect(ciTxt(null)).toBe('not enough trades for a range')
  })
})
