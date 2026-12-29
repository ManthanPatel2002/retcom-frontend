// ⌘K / Ctrl+K search: instruments (opens the chart) or the advisor chat with the typed question.
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../lib/http'
import { Icon } from './icons'

const SAFE_QUERY = /^[A-Za-z0-9 &.-]{1,40}$/

export function GlobalSearch() {
  const [text, setText] = useState('')
  const [debounced, setDebounced] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const ref = useRef<HTMLInputElement>(null)
  const nav = useNavigate()

  useEffect(() => {
    const id = setTimeout(() => setDebounced(text.trim()), 250)
    return () => clearTimeout(id)
  }, [text])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        ref.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const canSearch = SAFE_QUERY.test(debounced)
  const q = useQuery({
    queryKey: ['search', debounced],
    queryFn: () => api.search(debounced),
    enabled: canSearch,
    staleTime: 60_000,
  })
  const results = canSearch ? (q.data ?? []).slice(0, 8) : []
  const total = results.length + (text.trim() ? 1 : 0)

  function choose(i: number) {
    setOpen(false)
    if (i < results.length) {
      const r = results[i]
      if (r) nav(`/chart/${r.token}`)
    } else if (text.trim()) {
      nav('/advisor', { state: { ask: text.trim().slice(0, 500) } }) // sent by the advisor chat
    }
    setText('')
  }

  return (
    <div className="search">
      <label>
        <Icon name="search" />
        <input
          ref={ref}
          value={text}
          maxLength={500}
          aria-label="Search stocks or ask the agent"
          placeholder="Search stock, F&O, or ask the agent…"
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
            setActive(0)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, total - 1))
            else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0))
            else if (e.key === 'Enter') choose(active)
            else if (e.key === 'Escape') setOpen(false)
          }}
        />
        <kbd>⌘K</kbd>
      </label>
      {open && text.trim() && (
        <div className="popover" role="listbox">
          {results.map((r, i) => (
            <div
              key={r.token}
              role="option"
              aria-selected={i === active}
              className={`item${i === active ? ' on' : ''}`}
              onMouseDown={() => choose(i)}
            >
              <span className="mono" style={{ fontWeight: 600 }}>{r.symbol}</span>
              <span className="grow muted small-text">{r.name}</span>
              <span className="badge">{r.exchange}</span>
            </div>
          ))}
          {canSearch && q.isFetching && results.length === 0 && <div className="item muted">Searching…</div>}
          <div
            role="option"
            aria-selected={active === results.length}
            className={`item${active === results.length ? ' on' : ''}`}
            onMouseDown={() => choose(results.length)}
          >
            <Icon name="spark" />
            <span className="grow">Ask the advisor: “{text.trim().slice(0, 80)}”</span>
          </div>
        </div>
      )}
    </div>
  )
}
