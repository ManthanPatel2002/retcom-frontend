// API client: same-origin cookies (HttpOnly session; nothing in localStorage), CSRF header on
// unsafe methods, one silent refresh on 401, zod validation of every response.
import { z } from 'zod'
import * as S from './schemas'

export const BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function csrf(): string {
  const m = /(?:^|;\s*)rc_csrf=([^;]+)/.exec(document.cookie)
  return m?.[1] ? decodeURIComponent(m[1]) : ''
}

let refreshing: Promise<boolean> | null = null

async function tryRefresh(): Promise<boolean> {
  refreshing ??= fetch(`${BASE}/api/v1/auth/refresh`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': csrf() },
  })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

function message(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return 'Please check the highlighted values.'
  return status >= 500 ? 'Server problem. Try again.' : `Request failed (${status})`
}

export async function call<T>(
  schema: z.ZodType<T>,
  path: string,
  init: RequestInit = {},
  retry = true,
): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase()
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (method !== 'GET') headers['X-CSRF-Token'] = csrf()
  const res = await fetch(`${BASE}/api/v1${path}`, {
    ...init,
    method,
    credentials: 'same-origin',
    headers,
  })
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await tryRefresh()) return call(schema, path, init, false)
  }
  if (res.status === 204) return schema.parse(undefined)
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, message(res.status, body))
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new ApiError(502, 'Unexpected response from server.')
  return parsed.data
}

export const json = (b: unknown): RequestInit => ({ body: JSON.stringify(b) })
const Any = z.record(z.string(), z.unknown())
const None = z.undefined()

export interface OrderInput {
  token: string
  side: 'BUY' | 'SELL'
  qty: number
  order_type: 'MARKET' | 'LIMIT' | 'SL' | 'SL_M'
  product: 'CNC' | 'MIS' | 'NRML'
  validity: 'DAY' | 'IOC'
  price?: string
  trigger?: string
  exits?: { target?: string; stop?: string; trail?: string }
  amo?: boolean
  tag?: string
}

export const api = {
  login: (email: string, password: string) =>
    call(S.User, '/auth/login', { method: 'POST', ...json({ email, password }) }),
  logout: () => call(None, '/auth/logout', { method: 'POST' }),
  me: () => call(S.User, '/auth/me'),

  accounts: () => call(z.array(S.Account), '/accounts'),
  createAccount: (name: string, capital: string) =>
    call(S.Account, '/accounts', { method: 'POST', ...json({ name, capital }) }),
  funds: (a: string) => call(S.Funds, `/accounts/${a}/funds`),
  addFunds: (a: string, amount: string) =>
    call(Any, `/accounts/${a}/funds`, { method: 'POST', ...json({ amount }) }),
  setLimits: (a: string, body: Record<string, unknown>) =>
    call(Any, `/accounts/${a}/limits`, { method: 'POST', ...json(body) }),
  ledger: (a: string) => call(z.array(S.LedgerRow), `/accounts/${a}/ledger?limit=200`),

  orders: (a: string, state: 'open' | 'all') =>
    call(z.array(S.Order), `/accounts/${a}/orders?state=${state}`),
  place: (a: string, order: OrderInput, clientKey: string) =>
    call(S.OrderReply, `/accounts/${a}/orders`, {
      method: 'POST',
      ...json({ order, client_key: clientKey }),
    }),
  modify: (a: string, id: string, body: { price?: string; trigger?: string; qty?: number }) =>
    call(S.OrderReply, `/accounts/${a}/orders/${id}`, { method: 'PATCH', ...json(body) }),
  cancel: (a: string, id: string) =>
    call(S.OrderReply, `/accounts/${a}/orders/${id}`, { method: 'DELETE' }),
  cancelAll: (a: string) => call(Any, `/accounts/${a}/orders/cancel-all`, { method: 'POST' }),
  basket: (a: string, orders: OrderInput[], combined: boolean) =>
    call(Any, `/accounts/${a}/baskets`, { method: 'POST', ...json({ orders, combined }) }),
  closePosition: (a: string, token: string, product: string) =>
    call(Any, `/accounts/${a}/positions/close`, { method: 'POST', ...json({ token, product }) }),
  gtt: (a: string, token: string, legs: { trigger: string; order: OrderInput }[]) =>
    call(Any, `/accounts/${a}/gtt`, { method: 'POST', ...json({ token, legs }) }),

  positions: (a: string) => call(z.array(S.Position), `/accounts/${a}/positions`),
  holdings: (a: string) => call(z.array(S.Holding), `/accounts/${a}/holdings`),
  trades: (a: string) => call(z.array(S.Trade), `/accounts/${a}/trades`),
  daywise: (a: string) => call(z.array(S.DayRow), `/accounts/${a}/reports/daywise`),
  charges: (a: string) => call(z.record(z.string(), z.string()), `/accounts/${a}/reports/charges`),

  search: (q: string) =>
    call(z.array(S.Instrument), `/instruments/search?q=${encodeURIComponent(q)}`),
  instrument: (token: string) => call(S.Instrument, `/instruments/${token}`),
  quotes: (tokens: string[]) =>
    call(z.record(z.string(), S.Tick.nullable()), `/quotes?tokens=${tokens.join(',')}`),
  candles: (token: string, interval: '1m' | '1d', days: number) =>
    call(z.array(S.Candle), `/candles/${token}?interval=${interval}&days=${days}`),
  chain: (underlying: string, expiry?: string) =>
    call(
      S.Chain,
      `/option-chain/${encodeURIComponent(underlying)}${expiry ? `?expiry=${expiry}` : ''}`,
    ),
  payoff: (spot: string, legs: { token: string; side: string; qty: number; price: string }[]) =>
    call(S.Payoff, '/payoff', { method: 'POST', ...json({ spot, legs }) }),

  watchlists: () => call(z.array(S.Watchlist), '/watchlists'),
  createWatchlist: (name: string) =>
    call(S.Watchlist, '/watchlists', { method: 'POST', ...json({ name }) }),
  addItem: (w: number, token: string) =>
    call(Any, `/watchlists/${w}/items`, { method: 'POST', ...json({ token }) }),
  removeItem: (w: number, token: string) =>
    call(None, `/watchlists/${w}/items/${token}`, { method: 'DELETE' }),
}

export { tryRefresh }
