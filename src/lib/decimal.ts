// Exact decimal math for money/prices in the browser: values are strings from the API, converted to
// BigInt with 6 implied decimals. Never use JS floats for money.
const SCALE = 1_000_000n
const DP = 6

export type Dec = bigint

/** For text that is still being typed ("", ".", "abc"): null instead of an error. */
export function typedDec(v: string): Dec | null {
  return /^\d+(\.\d+)?$/.test(v.trim()) ? dec(v) : null
}

export function dec(v: string | number | null | undefined): Dec {
  if (v === null || v === undefined || v === '') return 0n
  const s = typeof v === 'number' ? v.toFixed(DP) : v.trim()
  // Exponent notation (Python's str(Decimal) gives e.g. "0E-12" or "5E+5") is an exact value:
  // shift the decimal point on the digit string, never through a float (B-05).
  const m = /^([+-])?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d{1,4}))?$/.exec(s)
  if (!m || (m[2] === '' && (m[3] ?? '') === '')) throw new Error(`not a decimal: ${s}`)
  let int = m[2] || '0'
  let frac = m[3] ?? ''
  const exp = m[4] ? Number(m[4]) : 0
  if (exp > 0) {
    const digits = int + frac.padEnd(exp, '0')
    int = digits.slice(0, int.length + exp)
    frac = digits.slice(int.length)
  } else if (exp < 0) {
    const digits = int.padStart(-exp + 1, '0') + frac
    const cut = digits.length - frac.length + exp
    int = digits.slice(0, cut)
    frac = digits.slice(cut)
  }
  const f = frac.padEnd(DP, '0').slice(0, DP)
  const n = BigInt(int || '0') * SCALE + BigInt(f || '0')
  return m[1] === '-' ? -n : n
}

export const add = (a: Dec, b: Dec): Dec => a + b
export const sub = (a: Dec, b: Dec): Dec => a - b
export const mulInt = (a: Dec, n: number | bigint): Dec => a * BigInt(n)

/** a*b with half-up rounding back to 6 dp. */
export function mul(a: Dec, b: Dec): Dec {
  const p = a * b
  const half = SCALE / 2n
  return p >= 0n ? (p + half) / SCALE : -((-p + half) / SCALE)
}

/** a/b (b != 0), half-up to 6 dp. */
export function div(a: Dec, b: Dec): Dec {
  if (b === 0n) return 0n
  const n = a * SCALE
  const q = n / b
  const r = n % b
  const up = 2n * (r < 0n ? -r : r) >= (b < 0n ? -b : b)
  if (!up) return q
  return (n < 0n) !== (b < 0n) ? q - 1n : q + 1n
}

/** Format with fixed decimals (half-up) and Indian digit grouping. */
export function fmt(v: Dec, dp = 2, group = true): string {
  const neg = v < 0n
  let a = neg ? -v : v
  const unit = 10n ** BigInt(DP - dp)
  a = (a + unit / 2n) / unit
  const s = a.toString().padStart(dp + 1, '0')
  let int = s.slice(0, s.length - dp)
  const frac = dp > 0 ? `.${s.slice(s.length - dp)}` : ''
  if (group && int.length > 3) {
    const last3 = int.slice(-3)
    const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')
    int = `${rest},${last3}`
  }
  return `${neg && a !== 0n ? '-' : ''}${int}${frac}`
}

export const inr = (v: Dec | string, dp = 2): string =>
  `₹${fmt(typeof v === 'string' ? dec(v) : v, dp)}`

export const sign = (v: Dec): 'pos' | 'neg' | 'zero' => (v > 0n ? 'pos' : v < 0n ? 'neg' : 'zero')

/** Percentage change a->b as a formatted string. */
export function pct(from: Dec, to: Dec): string {
  if (from === 0n) return '0.00%'
  return `${fmt(div(mulInt(sub(to, from), 100), from), 2, false)}%`
}
