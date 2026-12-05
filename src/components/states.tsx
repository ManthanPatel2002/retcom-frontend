// Shared data states: every widget shows loading / empty / error / stale explicitly, never a fake value.
import type { ReactNode } from 'react'
import { ago, istTime } from '../lib/time'

export function Loading({ rows = 3, label = 'Loading…' }: { rows?: number; label?: string }) {
  return (
    <div className="col" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" style={{ height: 18, width: `${90 - i * 12}%` }} />
      ))}
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state">
      <div>
        <div style={{ color: 'var(--text-2)', fontWeight: 600 }}>{title}</div>
        {children && <div className="small-text" style={{ marginTop: 4 }}>{children}</div>}
      </div>
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : 'Something went wrong.'
  return (
    <div className="state error" role="alert">
      <span className="grow">{msg}</span>
      {onRetry && (
        <button className="small" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  )
}

export function StaleNote({ since }: { since: string | null | undefined }) {
  return <div className="state stale small-text">Data is stale — last update {ago(since)}.</div>
}

/** "updated 15:30:02 IST" (+ "· stale" when flagged). */
export function AsOf({ ts, stale = false, prefix = 'updated' }: { ts: string | null | undefined; stale?: boolean; prefix?: string }) {
  if (!ts) return <span className="asof">no data yet</span>
  return (
    <span className="asof" title={ts}>
      {prefix} {istTime(ts)} IST{stale && <span style={{ color: 'var(--warn)' }}> · stale</span>}
    </span>
  )
}

/** Render a query's states with one call. */
export function QueryView<T>({
  q,
  empty,
  isEmpty,
  rows,
  children,
}: {
  q: { data: T | undefined; error: unknown; isPending: boolean; refetch: () => unknown }
  empty?: ReactNode
  isEmpty?: (d: T) => boolean
  rows?: number
  children: (d: T) => ReactNode
}) {
  if (q.isPending) return <Loading rows={rows} />
  if (q.error) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  if (q.data === undefined) return <Loading rows={rows} />
  if (isEmpty?.(q.data)) return <>{empty ?? <EmptyState title="Nothing here yet" />}</>
  return <>{children(q.data)}</>
}

export function ComingLater({ children }: { children: ReactNode }) {
  return <span className="disabled-note">{children}</span>
}
