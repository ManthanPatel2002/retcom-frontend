// Presentational parts of the advisor chat. Everything shown comes from server data: statuses from
// real events, cards from tool data, citations from the evidence registry. No level is ever typed
// by the model into a card.
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { inr } from '../../lib/decimal'
import { istShort } from '../../lib/time'
import { ladder, segments, STATUS_META, type Tone, VERDICT_META } from './format'
import type { StepView } from './reducer'
import { type Card, type Citation, TradePlan, type Verdict } from './schemas'

const BADGE: Record<Tone, string> = { pos: 'ok', neg: 'bad', warn: 'warn', muted: '' }

export function VerdictBadge({ v }: { v: Verdict }) {
  const m = VERDICT_META[v]
  return (
    <span className={`badge ${BADGE[m.tone]}`} title={m.hint}>
      {m.label}
    </span>
  )
}

export function AgentRunList({ steps }: { steps: StepView[] }) {
  if (!steps.length) return null
  return (
    <ul className="chat-steps" aria-label="Analysis steps">
      {steps.map((s) => {
        const m = STATUS_META[s.status]
        return (
          <li key={s.id} className="row">
            <span className={`dot ${s.status === 'running' ? 'wait' : ''}`} aria-hidden />
            <span className="grow">{s.label}</span>
            <span className={`badge ${BADGE[m.tone]}`}>{m.label}</span>
            {s.durationMs !== null && s.status !== 'running' && (
              <span className="faint small-text mono">{(s.durationMs / 1000).toFixed(1)}s</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function AnswerText({ text, citations }: { text: string; citations: Citation[] }) {
  const known = new Set(citations.map((c) => c.id))
  return (
    <div className="chat-answer">
      {segments(text, known).map((s, i) =>
        s.type === 'text' ? (
          <span key={i}>{s.text}</span>
        ) : (
          <a key={i} className="chat-cite" href={`#cite-${s.id}`} title="Source">
            {s.id}
          </a>
        ),
      )}
    </div>
  )
}

export function CitationList({ items }: { items: Citation[] }) {
  if (!items.length) return null
  return (
    <details className="chat-sources">
      <summary>Sources ({items.length})</summary>
      <ol>
        {items.map((c) => (
          <li key={c.id} id={`cite-${c.id}`}>
            <b className="mono">{c.id}</b> {c.label}
            {c.as_of && <span className="faint small-text"> · as of {istShort(c.as_of)}</span>}
            {c.stale && <span className="badge warn"> stale</span>}
            <div className="faint small-text mono chat-ref">{c.ref}</div>
          </li>
        ))}
      </ol>
    </details>
  )
}

/** Shown when a price is the last close or any source is stale; a price is live only when the
 * server says so. */
export function StaleDataBanner({ cards, citations }: { cards: Card[]; citations: Citation[] }) {
  const notLive = cards.some((c) => c.kind === 'trade_plan' && c.data.quote_live === false)
  const stale = citations.filter((c) => c.stale).length
  if (!notLive && !stale) return null
  return (
    <div className="state stale" role="status">
      {notLive && 'Prices are the last close, not live. Recheck before acting. '}
      {stale > 0 && `${stale} source${stale > 1 ? 's are' : ' is'} older than its freshness limit.`}
    </div>
  )
}

export function PartialResultNotice({ steps, notices, degraded }: { steps: StepView[]; notices: string[]; degraded: boolean }) {
  const failed = steps.filter((s) => s.status === 'failed' || s.status === 'timeout')
  if (!failed.length && !notices.length && !degraded) return null
  return (
    <div className="note chat-notices" role="status">
      {degraded && <div><b>Summary mode:</b> the AI writer was unavailable, so this is a plain summary of the checked data.</div>}
      {failed.length > 0 && <div>Partial result: {failed.map((s) => s.label).join(', ')} did not finish.</div>}
      {notices.map((n) => (
        <div key={n}>{n}</div>
      ))}
    </div>
  )
}

function RRBar({ p }: { p: TradePlan }) {
  const l = ladder(p.stop, p.entry_zone[0], p.entry_zone[1], p.targets)
  if (!l) return null
  return (
    <div className="chat-rr" aria-label="Stop, entry zone and targets on one price scale">
      <div className="chat-rr-risk" style={{ left: '0%', width: `${l.entryLow}%` }} />
      <div className="chat-rr-zone" style={{ left: `${l.entryLow}%`, width: `${Math.max(1, l.entryHigh - l.entryLow)}%` }} />
      {l.targets.map((t, i) => (
        <div key={i} className="chat-rr-target" style={{ left: `${t}%` }} title={`Target ${i + 1}`} />
      ))}
    </div>
  )
}

export function TradePlanCard({ card }: { card: Card }) {
  const parsed = TradePlan.safeParse(card.data)
  if (!parsed.success) return null
  const p = parsed.data
  return (
    <div className="card chat-card">
      <div className="row">
        <b className="grow">{card.title}</b>
        <VerdictBadge v={p.verdict} />
      </div>
      <RRBar p={p} />
      <div className="g-3 grid chat-levels">
        <div><span className="lbl">Entry zone</span><div className="num">{inr(p.entry_zone[0])} – {inr(p.entry_zone[1])}</div></div>
        <div><span className="lbl">Stop</span><div className="num neg">{inr(p.stop)}</div></div>
        <div>
          <span className="lbl">Targets</span>
          <div className="num pos">
            {p.targets.map((t, i) => `${inr(t)} (${p.r_multiples[i] ?? p.target_r[i] ?? '?'}R)`).join(' · ')}
          </div>
        </div>
      </div>
      <div className="faint small-text">
        R:R {p.reward_risk ?? '—'}
        {p.atr_pct && ` · ATR ${p.atr_pct}%`}
        {p.stop_method && ` · stop: ${p.stop_method}`}
        {p.size && ` · paper size ${p.size.quantity} sh, risk ${inr(p.size.risk_inr)}`}
      </div>
      {p.invalidation && <div className="small-text">Invalidation: {p.invalidation}</div>}
      {p.confirmation.length > 0 && (
        <ul className="small-text">
          {p.confirmation.map((c) => <li key={c}>{c}</li>)}
        </ul>
      )}
      {p.downside.length > 0 && (
        <details className="small-text">
          <summary>Downside</summary>
          <ul>{p.downside.map((c) => <li key={c}>{c}</li>)}</ul>
        </details>
      )}
    </div>
  )
}

function Value({ v }: { v: unknown }) {
  if (v === null || v === undefined) return <span className="faint">—</span>
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return <>{String(v)}</>
  if (Array.isArray(v)) return <>{v.length} items</>
  return <span className="faint">…</span>
}

/** Generic key/value view for metrics, screen, options, portfolio, strategy and unknown kinds. */
export function DataCard({ card }: { card: Card }) {
  const rows = Object.entries(card.data).filter(([, v]) => v !== null && typeof v !== 'object')
  const lists = Object.entries(card.data).filter(([, v]) => Array.isArray(v) && v.length > 0)
  const nested = Object.entries(card.data).filter(([, v]) => v !== null && typeof v === 'object' && !Array.isArray(v))
  return (
    <div className="card chat-card">
      <b>{card.title}</b>
      {rows.length > 0 && (
        <table className="chat-kv">
          <tbody>
            {rows.slice(0, 16).map(([k, v]) => (
              <tr key={k}><th>{k.replace(/_/g, ' ')}</th><td className="num"><Value v={v} /></td></tr>
            ))}
          </tbody>
        </table>
      )}
      {nested.slice(0, 4).map(([k, v]) => (
        <details key={k} className="small-text">
          <summary>{k.replace(/_/g, ' ')}</summary>
          <table className="chat-kv"><tbody>
            {Object.entries(v as Record<string, unknown>).slice(0, 12).map(([k2, v2]) => (
              <tr key={k2}><th>{k2.replace(/_/g, ' ')}</th><td className="num"><Value v={v2} /></td></tr>
            ))}
          </tbody></table>
        </details>
      ))}
      {lists.slice(0, 3).map(([k, v]) => (
        <details key={k} className="small-text">
          <summary>{k.replace(/_/g, ' ')} ({(v as unknown[]).length})</summary>
          <ul>
            {(v as unknown[]).slice(0, 10).map((it, i) => (
              <li key={i}>{typeof it === 'object' && it !== null
                ? Object.entries(it as Record<string, unknown>).filter(([, x]) => typeof x !== 'object').slice(0, 5).map(([a, b]) => `${a}: ${String(b)}`).join(' · ')
                : String(it)}</li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  )
}

export function CardView({ card }: { card: Card }) {
  return card.kind === 'trade_plan' ? <TradePlanCard card={card} /> : <DataCard card={card} />
}

export class ChatErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }
  override componentDidCatch(_e: Error, _info: ErrorInfo): void {
    // nothing is sent anywhere; the boundary only keeps the rest of the page usable
  }
  override render(): ReactNode {
    return this.state.failed ? (
      <div className="error" role="alert">
        This answer could not be shown. Reload the page or open the conversation again.
      </div>
    ) : (
      this.props.children
    )
  }
}
