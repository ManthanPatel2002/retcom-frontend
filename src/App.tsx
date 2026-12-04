import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { api, type Exchange, type Health, type Instrument, type Quote } from './api'
import { formatDateTime, formatMoney } from './format'

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong'
}

function HealthBadge() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    const check = () =>
      api
        .health()
        .then((h) => {
          setHealth(h)
          setError(false)
        })
        .catch(() => setError(true))
    check()
    const id = setInterval(check, 10_000)
    return () => clearInterval(id)
  }, [])

  const ok = !error && health?.status === 'ok'
  return (
    <span className={`badge ${ok ? 'ok' : 'bad'}`}>
      API {error ? 'down' : health ? 'up' : '…'} · DB {health?.database ?? '?'}
    </span>
  )
}

function Instruments() {
  const [items, setItems] = useState<Instrument[]>([])
  const [form, setForm] = useState({ symbol: '', name: '', exchange: 'NSE' as Exchange })
  const [error, setError] = useState('')

  const load = useCallback(() => {
    api.listInstruments().then(setItems).catch((e) => setError(errorText(e)))
  }, [])

  useEffect(load, [load])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      await api.createInstrument(form)
      setForm({ ...form, symbol: '', name: '' })
      load()
    } catch (err) {
      setError(errorText(err))
    }
  }

  return (
    <section className="card">
      <h2>Watchlist instruments</h2>
      <form onSubmit={submit} className="row">
        <input
          placeholder="Symbol (e.g. TCS)"
          value={form.symbol}
          onChange={(e) => setForm({ ...form, symbol: e.target.value })}
          required
        />
        <input
          placeholder="Company name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />
        <select
          value={form.exchange}
          onChange={(e) => setForm({ ...form, exchange: e.target.value as Exchange })}
        >
          <option>NSE</option>
          <option>BSE</option>
        </select>
        <button type="submit">Add</button>
      </form>
      {error && <p className="error">{error}</p>}
      {items.length === 0 ? (
        <p className="muted">No instruments yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Name</th>
              <th>Exchange</th>
              <th>Currency</th>
              <th>Added</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td>{i.symbol}</td>
                <td>{i.name}</td>
                <td>{i.exchange}</td>
                <td>{i.currency}</td>
                <td>{formatDateTime(i.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function QuoteLookup() {
  const [symbol, setSymbol] = useState('')
  const [exchange, setExchange] = useState<Exchange>('NSE')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setQuote(null)
    setLoading(true)
    try {
      setQuote(await api.getQuote(symbol.trim(), exchange))
    } catch (err) {
      setError(errorText(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="card">
      <h2>Quote lookup</h2>
      <form onSubmit={submit} className="row">
        <input
          placeholder="Symbol (e.g. RELIANCE)"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value)}
          required
        />
        <select value={exchange} onChange={(e) => setExchange(e.target.value as Exchange)}>
          <option>NSE</option>
          <option>BSE</option>
        </select>
        <button type="submit" disabled={loading}>
          {loading ? 'Loading…' : 'Get quote'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
      {quote && (
        <p className="quote">
          <strong>
            {quote.symbol} ({quote.exchange})
          </strong>{' '}
          {formatMoney(quote.price, quote.currency)}{' '}
          <span className="muted">as of {formatDateTime(quote.as_of)} · ~15 min delayed</span>
        </p>
      )}
    </section>
  )
}

export default function App() {
  return (
    <main>
      <header className="row between">
        <h1>Retcom</h1>
        <HealthBadge />
      </header>
      <QuoteLookup />
      <Instruments />
    </main>
  )
}
