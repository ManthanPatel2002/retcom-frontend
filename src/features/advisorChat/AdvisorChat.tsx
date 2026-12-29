// The advisor chat, the one place to ask the AI: history, thread, composer. It stays mounted while
// ideas are picked or the view is expanded, so an answer is never cut off. One live turn at a time; its state comes only
// from the server's advisor-event.v1 stream (reducer.ts). Stored answers load their analysis
// (cards, sources, steps) on demand. Paper and research only.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, type KeyboardEvent, useEffect, useReducer, useRef, useState } from 'react'
import { EmptyState, ErrorState } from '../../components/states'
import { errText } from '../../ctx/toast'
import { ago } from '../../lib/time'
import './chat.css'
import { chatApi, MAX_MESSAGE, streamChat } from './client'
import { ideaQuestions, type Incoming, intentLabel, writerNotice } from './format'
import {
  AgentRunList,
  AnswerText,
  CardView,
  ChatErrorBoundary,
  CitationList,
  PartialResultNotice,
  StaleDataBanner,
  VerdictBadge,
} from './parts'
import { abort, newTurn, reduce, type TurnView } from './reducer'
import { type AdvisorEvent, type StoredMessage, Verdict } from './schemas'

const EXAMPLES = [
  'Explain RSI in simple words',
  'Analyze RELIANCE for swing',
  'HDFCBANK vs ICICIBANK',
  'Long-term quality ideas from the screen',
  'NIFTY options for this expiry',
  'Review my paper portfolio',
]

type Act = { kind: 'start'; q: string } | { kind: 'event'; e: AdvisorEvent } | { kind: 'abort'; msg: string } | { kind: 'clear' }

function turnReducer(t: TurnView | null, a: Act): TurnView | null {
  if (a.kind === 'start') return newTurn(a.q)
  if (a.kind === 'clear') return null
  if (!t) return t
  return a.kind === 'event' ? reduce(t, a.e) : abort(t, a.msg)
}

function LiveTurn({ t }: { t: TurnView }) {
  return (
    <div className="chat-msg assistant" aria-live="polite">
      <div className="row small-text faint">
        {t.intent && <span>{intentLabel(t.intent)}</span>}
        {t.symbols.length > 0 && <span className="mono">{t.symbols.join(', ')}</span>}
        <span className="grow" />
        {t.verdict && <VerdictBadge v={t.verdict} />}
      </div>
      <AgentRunList steps={t.steps} />
      {t.reasons.length > 0 && t.verdict !== 'not_applicable' && (
        <ul className="small-text chat-reasons">{t.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      )}
      {t.contradictions.length > 0 && (
        <div className="note small-text">Conflicts: {t.contradictions.join('; ')}</div>
      )}
      <StaleDataBanner cards={t.cards} citations={t.citations} />
      {t.text ? <AnswerText text={t.text} citations={t.citations} /> : t.phase !== 'error' && <span className="faint">Working…</span>}
      {t.cards.map((c, i) => <CardView key={`${c.kind}-${i}`} card={c} />)}
      <CitationList items={t.citations} />
      <PartialResultNotice steps={t.steps} notices={t.notices} degraded={t.degraded} />
      {t.error && <div className="error" role="alert">{t.error}</div>}
    </div>
  )
}

function StoredAnswer({ m }: { m: StoredMessage }) {
  const [open, setOpen] = useState(false)
  const [rated, setRated] = useState<1 | -1 | null>(null)
  const a = useQuery({
    queryKey: ['advisorAnalysis', m.analysis_id],
    queryFn: () => chatApi.analysis(m.analysis_id ?? ''),
    enabled: open && !!m.analysis_id,
    staleTime: Infinity,
  })
  const verdict = Verdict.safeParse(m.verdict)
  const cites = a.data?.evidence ?? []
  async function rate(r: 1 | -1) {
    try {
      await chatApi.feedback(m.id, r)
      setRated(r)
    } catch {
      setRated(null)
    }
  }
  return (
    <div className="chat-msg assistant">
      <div className="row small-text faint">
        {m.intent && <span>{intentLabel(m.intent)}</span>}
        <span className="grow" />
        {m.status === 'degraded' && <span className="badge warn">summary mode</span>}
        {m.status === 'error' && <span className="badge bad">interrupted</span>}
        {verdict.success && <VerdictBadge v={verdict.data} />}
      </div>
      <AnswerText text={m.content} citations={cites} />
      <div className="row small-text">
        {m.analysis_id && (
          <button type="button" className="ghost small" onClick={() => setOpen((o) => !o)}>
            {open ? 'Hide details' : 'Evidence and cards'}
          </button>
        )}
        <span className="grow" />
        {m.status !== 'error' && (
          <>
            <button type="button" className={`ghost small${rated === 1 ? ' on' : ''}`} onClick={() => void rate(1)} aria-pressed={rated === 1}>Helpful</button>
            <button type="button" className={`ghost small${rated === -1 ? ' on' : ''}`} onClick={() => void rate(-1)} aria-pressed={rated === -1}>Not helpful</button>
          </>
        )}
      </div>
      {open && a.isError && <ErrorState error={a.error} onRetry={() => void a.refetch()} />}
      {open && a.data && (
        <>
          <div className="faint small-text">Historical: prices and levels were valid at {new Date(a.data.as_of).toLocaleString('en-IN')} only.</div>
          {a.data.cards.map((c, i) => <CardView key={`${c.kind}-${i}`} card={c} />)}
          <CitationList items={a.data.evidence} />
          <PartialResultNotice steps={[]} notices={a.data.notices} degraded={a.data.degraded} />
        </>
      )}
    </div>
  )
}

function Preferences() {
  const qc = useQueryClient()
  const p = useQuery({ queryKey: ['advisorPrefs'], queryFn: chatApi.preferences })
  if (!p.data?.set) return <div className="faint small-text">No saved preferences. Tell me, e.g. “I am a long-term investor, no F&amp;O”.</div>
  const d = p.data
  return (
    <div className="small-text row" style={{ flexWrap: 'wrap' }}>
      <span>Remembered:</span>
      {d.risk_tolerance && <span className="badge">risk {d.risk_tolerance}</span>}
      {d.horizons.map((h) => <span key={h} className="badge">{h.replace('_', ' ')}</span>)}
      {d.fno_allowed !== null && <span className="badge">F&amp;O {d.fno_allowed ? 'yes' : 'no'}</span>}
      {d.max_position_pct && <span className="badge">max {d.max_position_pct}% / position</span>}
      <button type="button" className="ghost small" onClick={() => void chatApi.deletePreferences().then(() => qc.invalidateQueries({ queryKey: ['advisorPrefs'] }))}>
        Forget
      </button>
    </div>
  )
}

function ConversationList({ current, onPick }: { current: string | null; onPick: (id: string | null) => void }) {
  const qc = useQueryClient()
  const list = useQuery({ queryKey: ['advisorConversations'], queryFn: () => chatApi.conversations() })
  const [confirm, setConfirm] = useState<string | null>(null)
  async function remove(id: string) {
    if (confirm !== id) {
      setConfirm(id)
      return
    }
    setConfirm(null)
    await chatApi.deleteConversation(id).catch(() => undefined)
    if (current === id) onPick(null)
    await qc.invalidateQueries({ queryKey: ['advisorConversations'] })
  }
  return (
    <nav className="chat-list" aria-label="Conversations">
      <button type="button" className="primary small" onClick={() => onPick(null)}>New chat</button>
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.data?.items.map((c) => (
        <div key={c.id} className={`chat-list-item${c.id === current ? ' on' : ''}`}>
          <button type="button" className="ghost grow" onClick={() => onPick(c.id)} title={c.title}>
            <span className="chat-title">{c.title}</span>
            <span className="faint small-text">{ago(c.updated_at)}</span>
          </button>
          <button type="button" className="ghost small" onClick={() => void remove(c.id)} aria-label={`Delete ${c.title}`}>
            {confirm === c.id ? 'Confirm' : 'Delete'}
          </button>
        </div>
      ))}
    </nav>
  )
}

export interface OpenIdea {
  id: string
  symbol: string
  side: string
  sector: string
}

interface Props {
  idea: OpenIdea | null // the idea open on the page
  expanded: boolean
  onExpand: () => void
  incoming: Incoming | null // a question that came with the page
  onTaken: () => void
}

export function AdvisorChat({ idea, expanded, onExpand, incoming, onTaken }: Props) {
  const qc = useQueryClient()
  const [current, setCurrent] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [history, setHistory] = useState(false)
  const [since, setSince] = useState(0) // last stored message when the live turn began
  const [dropped, setDropped] = useState<string | null>(null) // idea the user took off the question
  const about = idea && idea.id !== dropped ? idea : null
  const [live, dispatch] = useReducer(turnReducer, null)
  const ctl = useRef<AbortController | null>(null)
  const box = useRef<HTMLElement | null>(null)
  const opened = useRef(false) // a conversation was just picked: show its last message
  const quota = useQuery({ queryKey: ['advisorChatQuota'], queryFn: chatApi.quota })
  const thread = useQuery({
    queryKey: ['advisorConversation', current],
    queryFn: () => chatApi.conversation(current ?? ''),
    enabled: !!current,
  })
  useEffect(() => () => ctl.current?.abort(), [])
  const toEnd = () => box.current?.scrollTo({ top: box.current.scrollHeight })
  useEffect(() => {
    if (!opened.current || !thread.data) return
    opened.current = false
    toEnd()
  }, [thread.data])
  const busy = live !== null && (live.phase === 'sending' || live.phase === 'working' || live.phase === 'writing')

  function pick(id: string | null) {
    if (busy) return
    dispatch({ kind: 'clear' })
    opened.current = id !== null
    setCurrent(id)
    setHistory(false)
  }

  async function send(q: string) {
    const msg = q.trim().slice(0, MAX_MESSAGE)
    if (!msg || busy) return
    const c = new AbortController()
    ctl.current = c
    setText('')
    setSince(current ? (thread.data?.messages.at(-1)?.id ?? 0) : 0)
    dispatch({ kind: 'start', q: msg })
    requestAnimationFrame(toEnd) // the new question, not the reading position of a long answer
    let conv = current
    try {
      await streamChat(
        { message: msg, ...(current ? { conversation_id: current } : {}), ...(about ? { rec_id: about.id } : {}) },
        (e) => {
          if (e.type === 'meta') conv = e.conversation_id
          dispatch({ kind: 'event', e })
        },
        c.signal,
      )
    } catch (err) {
      dispatch({ kind: 'abort', msg: c.signal.aborted ? 'Stopped.' : errText(err) })
    } finally {
      if (conv && conv !== current) setCurrent(conv)
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['advisorConversations'] }),
        qc.invalidateQueries({ queryKey: ['advisorConversation', conv] }),
        qc.invalidateQueries({ queryKey: ['advisorChatQuota'] }),
        qc.invalidateQueries({ queryKey: ['advisorPrefs'] }),
      ])
    }
  }

  // A timer, so React's development double-mount takes the question only once.
  useEffect(() => {
    if (!incoming) return
    const id = setTimeout(() => {
      onTaken()
      if (incoming.send && !busy) void send(incoming.text)
      else setText(incoming.text.slice(0, MAX_MESSAGE))
    }, 0)
    return () => clearTimeout(id)
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    void send(text)
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void send(text)
    }
  }

  // Stored messages; while a turn is live, its own question/answer render from the live state.
  const stored = thread.data?.messages ?? []
  const showLive = live !== null && !(live.phase === 'done' && live.messageId && stored.some((m) => String(m.id) === live.messageId))
  // While a turn is shown live, its stored copy (question, stopped answer) is not shown again.
  const shown = showLive ? stored.filter((m) => m.id <= since) : stored
  const q = quota.data
  const notice = q ? writerNotice(q) : null
  const list = expanded || history
  return (
    <div className={`card chat${expanded ? '' : ' compact'}`}>
      <div className="row">
        <b className="grow">Ask the advisor</b>
        {!expanded && (
          <>
            <button type="button" className="ghost small" disabled={busy} onClick={() => pick(null)}>New chat</button>
            <button type="button" className="ghost small" aria-expanded={history} onClick={() => setHistory((h) => !h)}>History</button>
          </>
        )}
        <button type="button" className="ghost small" aria-pressed={expanded} onClick={onExpand}>{expanded ? 'Back to ideas' : 'Expand'}</button>
      </div>
      {notice && <div className="state stale small-text" role="status">{notice}</div>}
      {q && !q.budget_left && <div className="error small-text">The monthly advisor budget is used up.</div>}
      <div className="chat-body">
        {list && <ConversationList current={current} onPick={pick} />}
        <ChatErrorBoundary>
          <section ref={box} className="chat-thread" aria-label="Conversation">
            {!current && !live && (
              <EmptyState title="Ask about Indian stocks, F&O or your paper portfolio">
                <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  {EXAMPLES.map((x) => (
                    <button key={x} type="button" className="chip" onClick={() => void send(x)}>{x}</button>
                  ))}
                </div>
              </EmptyState>
            )}
            {thread.isError && <ErrorState error={thread.error} onRetry={() => void thread.refetch()} />}
            {shown.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="chat-msg user">{m.content}</div>
              ) : (
                <StoredAnswer key={m.id} m={m} />
              ),
            )}
            {showLive && live && (
              <>
                <div className="chat-msg user">{live.question}</div>
                <LiveTurn t={live} />
              </>
            )}
          </section>
        </ChatErrorBoundary>
      </div>
      <form onSubmit={submit} className="col chat-composer">
        {about && (
          <div className="row chat-about">
            <span className="badge purple">About: {about.symbol}</span>
            <button type="button" className="ghost small" onClick={() => setDropped(about.id)} aria-label={`Do not ask about ${about.symbol}`}>×</button>
            {ideaQuestions(about.symbol, about.sector, about.side).map((x) => (
              <button key={x.label} type="button" className="chip" disabled={busy} onClick={() => void send(x.q)}>{x.label}</button>
            ))}
          </div>
        )}
        <textarea
          value={text}
          maxLength={MAX_MESSAGE}
          rows={expanded ? 3 : 2}
          aria-label="Message to the advisor"
          placeholder="e.g. Should I look at TCS for a swing trade? (Enter to send, Shift+Enter for a new line)"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
        />
        <div className="row">
          <button className="primary" disabled={busy || !text.trim()}>{busy ? 'Working…' : 'Send'}</button>
          {busy && <button type="button" className="ghost" onClick={() => ctl.current?.abort()}>Stop</button>}
          <span className="grow" />
          {q && <span className="faint small-text" title={`AI requests today, all questions together · ${q.model}`}>AI {q.ai_requests_today}/{q.ai_requests_limit} today</span>}
          <span className="faint small-text">{text.length}/{MAX_MESSAGE}</span>
        </div>
        <Preferences />
        <div className="disclaimer small-text faint">
          Research and paper trading only, not personalised investment advice. Every number links to its source; AI can still be wrong.
        </div>
      </form>
    </div>
  )
}
