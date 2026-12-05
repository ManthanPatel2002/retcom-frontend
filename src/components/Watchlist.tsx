import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { dec, fmt, pct, sign } from '../lib/decimal'
import { api } from '../lib/http'
import { useQuotes } from '../ctx/live'
import type { Instrument } from '../lib/schemas'
import { useTicket } from '../ctx/ticket'
import { Empty } from './ui'
import { errText, useToast } from '../ctx/toast'

const validTerm = (t: string) => t.length >= 2 && /^[A-Za-z0-9 &.-]+$/.test(t)

export function Watchlist() {
  const qc = useQueryClient()
  const toast = useToast()
  const lists = useQuery({ queryKey: ['watchlists'], queryFn: api.watchlists })
  const [active, setActive] = useState(0)
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Instrument[]>([])
  const openTicket = useTicket()
  const nav = useNavigate()
  const wl = lists.data?.[active] ?? lists.data?.[0]
  const tokens = wl?.items.map((i) => i.token) ?? []
  const quotes = useQuotes(tokens)
  const shown = validTerm(q.trim()) ? results : []

  useEffect(() => {
    if (lists.data && lists.data.length === 0) {
      void api.createWatchlist('Watchlist 1').then(() => qc.invalidateQueries({ queryKey: ['watchlists'] }))
    }
  }, [lists.data, qc])

  useEffect(() => {
    const term = q.trim()
    if (!validTerm(term)) return
    const t = setTimeout(() => {
      api.search(term).then(setResults).catch(() => setResults([]))
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  async function add(inst: Instrument) {
    if (!wl) return
    try {
      await api.addItem(wl.id, inst.token)
      setQ('')
      void qc.invalidateQueries({ queryKey: ['watchlists'] })
    } catch (e) {
      toast(errText(e), 'bad')
    }
  }

  async function remove(token: string) {
    if (!wl) return
    await api.removeItem(wl.id, token).catch(() => undefined)
    void qc.invalidateQueries({ queryKey: ['watchlists'] })
  }

  async function trade(token: string, side: 'BUY' | 'SELL') {
    try {
      openTicket({ inst: await api.instrument(token), side })
    } catch (e) {
      toast(errText(e), 'bad')
    }
  }

  return (
    <div>
      <div style={{ position: 'relative', padding: 10 }}>
        <input
          placeholder="Search & add: RELIANCE, NIFTY, GOLD…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ width: '100%' }}
          maxLength={40}
        />
        {shown.length > 0 && (
          <div className="search-results">
            {shown.map((r) => (
              <div key={`${r.exchange}:${r.token}`} onClick={() => void add(r)}>
                <strong>{r.symbol}</strong> <span className="muted">{r.exchange} {r.kind}{r.expiry ? ` · ${r.expiry}` : ''}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="row" style={{ padding: '0 10px 8px' }}>
        {lists.data?.map((l, i) => (
          <button key={l.id} className={`small ${i === active ? 'primary' : 'ghost'}`} onClick={() => setActive(i)}>
            {i + 1}
          </button>
        ))}
        <button
          className="small ghost"
          title="New watchlist"
          onClick={() =>
            void api
              .createWatchlist(`Watchlist ${(lists.data?.length ?? 0) + 1}`)
              .then(() => qc.invalidateQueries({ queryKey: ['watchlists'] }))
              .catch((e: unknown) => toast(errText(e), 'bad'))
          }
        >
          +
        </button>
      </div>
      {wl && wl.items.length === 0 && <Empty text="Search above to add instruments." />}
      {wl?.items.map((it) => {
        const t = quotes.get(it.token)
        const ltp = t ? dec(t.p) : null
        const chg = t && t.c ? pct(dec(t.c), dec(t.p)) : ''
        const dir = t && t.c ? sign(dec(t.p) - dec(t.c)) : 'zero'
        return (
          <div className="wl-item" key={it.token}>
            <div>
              <div>{it.symbol ?? it.token}</div>
              <div className="muted" style={{ fontSize: '0.75rem' }}>{it.exchange}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className={`num ${dir}`}>{ltp !== null ? fmt(ltp) : '—'}</div>
              <div className={`num ${dir}`} style={{ fontSize: '0.75rem' }}>{chg}</div>
              <div className="actions">
                <button className="small buy" onClick={() => void trade(it.token, 'BUY')}>B</button>
                <button className="small sell" onClick={() => void trade(it.token, 'SELL')}>S</button>
                <button className="small" onClick={() => void nav(`/chart/${it.token}`)}>Chart</button>
                <button className="small ghost" title="Remove" onClick={() => void remove(it.token)}>×</button>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
