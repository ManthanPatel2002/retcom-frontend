import { describe, expect, it } from 'vitest'
import { b64urlToBytes } from './push'

describe('b64urlToBytes', () => {
  it('decodes base64url without padding', () => {
    expect(Array.from(b64urlToBytes('AQID_w'))).toEqual([1, 2, 3, 255])
    expect(Array.from(b64urlToBytes(''))).toEqual([])
  })
  it('rejects non-base64url input', () => {
    expect(() => b64urlToBytes('a+b/')).toThrow()
    expect(() => b64urlToBytes('<script>')).toThrow()
  })
})
