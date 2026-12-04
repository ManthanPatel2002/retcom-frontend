const BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export type Exchange = 'NSE' | 'BSE'

export interface Health {
  status: string
  database: string
}

export interface Instrument {
  id: number
  symbol: string
  exchange: Exchange
  name: string
  currency: string
  created_at: string
}

export interface NewInstrument {
  symbol: string
  exchange: Exchange
  name: string
}

export interface Quote {
  symbol: string
  exchange: Exchange
  price: string // exact decimal as string — never do money math on floats
  currency: string
  as_of: string // UTC ISO timestamp
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    const detail = body?.detail
    const message = typeof detail === 'string' ? detail : `Request failed (${res.status})`
    throw new ApiError(res.status, message)
  }
  return body as T
}

export const api = {
  health: () => request<Health>('/health'),
  listInstruments: () => request<Instrument[]>('/instruments'),
  createInstrument: (data: NewInstrument) =>
    request<Instrument>('/instruments', { method: 'POST', body: JSON.stringify(data) }),
  getQuote: (symbol: string, exchange: Exchange) =>
    request<Quote>(`/quotes/${encodeURIComponent(symbol)}?exchange=${exchange}`),
}
