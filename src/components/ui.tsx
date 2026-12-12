import { type ReactNode, useCallback, useState } from 'react'
import { ToastCtx } from '../ctx/toast'
import { useInstrument } from '../lib/queries'
import { type Dec, fmt, sign } from '../lib/decimal'

interface Toast {
  id: number
  text: string
  kind: 'ok' | 'bad'
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((text: string, kind: 'ok' | 'bad' = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((xs) => [...xs, { id, text, kind }])
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4000)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div>
        {items.map((t, i) => (
          <div key={t.id} className={`toast ${t.kind}`} style={{ bottom: 16 + i * 52 }}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export function Pnl({ v, dp = 2 }: { v: Dec; dp?: number }) {
  return <span className={`num ${sign(v)}`}>{fmt(v, dp)}</span>
}

export function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="card stat">
      <div className="label">{label}</div>
      <div className="value">{children}</div>
    </div>
  )
}

export function StatusBadge({ s }: { s: string }) {
  const kind =
    s === 'FILLED' ? 'ok' : s === 'REJECTED' || s === 'CANCELLED' || s === 'EXPIRED' ? 'bad' : 'wait'
  return <span className={`badge ${kind}`}>{s.replace('_', ' ')}</span>
}

/** Results of strategies that have not passed the promotion gates are never shown as validated. */
export function ValidationBadge({ v }: { v: 'validated' | 'unvalidated' | undefined }) {
  return v === 'validated'
    ? <span className="badge green" title="Strategy version passed the backtest gates and Gate 6, then was approved">Validated</span>
    : <span className="badge warn" title="Strategy version has not passed the promotion gates. Paper data only: not evidence of an edge.">Paper · unvalidated</span>
}

export function Symbol({ token }: { token: string }) {
  const q = useInstrument(token)
  return <span title={token}>{q.data?.symbol ?? token}</span>
}

export function Empty({ text }: { text: string }) {
  return <div className="muted" style={{ padding: 12 }}>{text}</div>
}
