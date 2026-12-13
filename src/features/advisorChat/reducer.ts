// One assistant turn as UI state, built only from server events (pure, tested).
// Rules: a finished step never goes back to "running"; when the turn ends early (error or Stop),
// steps still running become "cancelled", never "ok"; done.final_text replaces the streamed text.
import type { AdvisorEvent, Card, Citation, Verdict } from './schemas'

export type StepStatus =
  | 'queued'
  | 'running'
  | 'ok'
  | 'partial'
  | 'insufficient_data'
  | 'failed'
  | 'timeout'
  | 'cancelled'
  | 'not_applicable'

export interface StepView {
  id: string
  label: string
  kind: 'specialist' | 'tool' | 'knowledge' | 'workflow'
  who: string | null
  status: StepStatus
  durationMs: number | null
  errorCode: string | null
}

export interface TurnView {
  phase: 'sending' | 'working' | 'writing' | 'done' | 'error'
  question: string
  conversationId: string | null
  intent: string | null
  symbols: string[]
  horizon: string | null
  steps: StepView[]
  verdict: Verdict | null
  reasons: string[]
  contradictions: string[]
  text: string
  final: boolean
  cards: Card[]
  citations: Citation[]
  notices: string[]
  degraded: boolean
  messageId: string | null
  analysisId: string | null
  error: string | null
  costUsd: string | null
}

export function newTurn(question: string): TurnView {
  return {
    phase: 'sending',
    question,
    conversationId: null,
    intent: null,
    symbols: [],
    horizon: null,
    steps: [],
    verdict: null,
    reasons: [],
    contradictions: [],
    text: '',
    final: false,
    cards: [],
    citations: [],
    notices: [],
    degraded: false,
    messageId: null,
    analysisId: null,
    error: null,
    costUsd: null,
  }
}

const FINISHED = new Set<StepStatus>(['ok', 'partial', 'insufficient_data', 'failed', 'timeout', 'cancelled', 'not_applicable'])

function setStep(steps: StepView[], id: string, patch: Partial<StepView>): StepView[] {
  const i = steps.findIndex((s) => s.id === id)
  if (i < 0) {
    return [...steps, { id, label: patch.who ?? id, kind: 'tool', who: null, status: 'queued', durationMs: null, errorCode: null, ...patch }]
  }
  const cur = steps[i]!
  if (patch.status === 'running' && FINISHED.has(cur.status)) return steps // never go back
  const out = steps.slice()
  out[i] = { ...cur, ...patch }
  return out
}

function stopRunning(steps: StepView[]): StepView[] {
  return steps.map((s) => (s.status === 'running' || s.status === 'queued' ? { ...s, status: 'cancelled' } : s))
}

export function reduce(t: TurnView, e: AdvisorEvent): TurnView {
  if (t.phase === 'done' || (t.phase === 'error' && e.type !== 'error')) return t
  switch (e.type) {
    case 'meta':
      return { ...t, phase: 'working', conversationId: e.conversation_id, intent: e.intent, symbols: e.symbols, horizon: e.horizon }
    case 'plan': {
      let steps = t.steps
      for (const p of e.steps) {
        const i = steps.findIndex((s) => s.id === p.id)
        steps =
          i < 0
            ? [...steps, { id: p.id, label: p.label, kind: p.kind, who: null, status: 'queued', durationMs: null, errorCode: null }]
            : setStep(steps, p.id, { label: p.label, kind: p.kind })
      }
      return { ...t, steps }
    }
    case 'agent_status':
      return { ...t, steps: setStep(t.steps, e.step_id, { who: e.agent, status: e.status, durationMs: e.duration_ms ?? null }) }
    case 'tool_status':
      return {
        ...t,
        steps: setStep(t.steps, e.step_id, {
          who: e.tool,
          status: e.status,
          durationMs: e.duration_ms ?? null,
          errorCode: e.error_code ?? null,
        }),
      }
    case 'validation':
      return { ...t, verdict: e.verdict, reasons: e.reasons, contradictions: e.contradictions }
    case 'delta':
      return { ...t, phase: 'writing', text: t.text + e.text }
    case 'cards':
      return { ...t, cards: e.cards }
    case 'citations':
      return { ...t, citations: e.items }
    case 'done':
      return {
        ...t,
        phase: 'done',
        text: e.final_text,
        final: true,
        notices: e.notices,
        degraded: e.degraded,
        messageId: e.message_id,
        analysisId: e.analysis_id,
        costUsd: e.usage.cost_usd ?? null,
        steps: stopRunning(t.steps),
      }
    case 'error':
      return { ...t, phase: 'error', error: e.message, steps: stopRunning(t.steps) }
  }
}

/** The user pressed Stop or the connection failed before ``done``. */
export function abort(t: TurnView, message: string): TurnView {
  if (t.phase === 'done') return t
  return { ...t, phase: 'error', error: message, steps: stopRunning(t.steps) }
}
