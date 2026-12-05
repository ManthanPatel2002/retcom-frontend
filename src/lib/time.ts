// Time display helpers: the API sends UTC ISO strings; the UI always shows IST.
const TZ = 'Asia/Kolkata'

const fmtDate = new Intl.DateTimeFormat('en-IN', {
  timeZone: TZ,
  weekday: 'long',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
})
const fmtTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})
const fmtHm = new Intl.DateTimeFormat('en-IN', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})
const fmtShort = new Intl.DateTimeFormat('en-IN', {
  timeZone: TZ,
  weekday: 'short',
  day: '2-digit',
  month: 'short',
})
const fmtHour = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: 'numeric', hour12: false })

function toDate(v: string | Date): Date | null {
  const d = typeof v === 'string' ? new Date(v) : v
  return Number.isNaN(d.getTime()) ? null : d
}

/** "Saturday · 05 Dec 2026" */
export function istDateLine(v: string | Date): string {
  const d = toDate(v)
  if (!d) return '—'
  const parts = fmtDate.formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('weekday')} · ${get('day')} ${get('month')} ${get('year')}`
}

export const istTime = (v: string | Date): string => {
  const d = toDate(v)
  return d ? fmtTime.format(d) : '—'
}
export const istHm = (v: string | Date): string => {
  const d = toDate(v)
  return d ? fmtHm.format(d) : '—'
}
export const istShort = (v: string | Date): string => {
  const d = toDate(v)
  return d ? fmtShort.format(d) : '—'
}

export function greeting(v: string | Date): string {
  const d = toDate(v)
  if (!d) return 'Hello'
  const h = Number(fmtHour.format(d))
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

/** "0.4s ago", "12s ago", "3m ago", "2h ago", or a date when older than a day. */
export function ago(v: string | null | undefined, now: number = Date.now()): string {
  if (!v) return 'never'
  const d = toDate(v)
  if (!d) return '—'
  const s = Math.max(0, (now - d.getTime()) / 1000)
  if (s < 10) return `${s.toFixed(1)}s ago`
  if (s < 60) return `${Math.round(s)}s ago`
  if (s < 3600) return `${Math.round(s / 60)}m ago`
  if (s < 86_400) return `${Math.round(s / 3600)}h ago`
  return istShort(d)
}

/** Seconds since `v` (Infinity when missing). */
export function ageSeconds(v: string | null | undefined, now: number = Date.now()): number {
  const d = v ? toDate(v) : null
  return d ? Math.max(0, (now - d.getTime()) / 1000) : Number.POSITIVE_INFINITY
}
