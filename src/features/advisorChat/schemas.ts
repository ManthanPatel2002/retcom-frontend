// advisor-event.v1 (consumer side). Authority: backend advisor_chat/events.py; the golden fixture in
// __tests__/fixtures is a byte-identical copy of the backend one (docs/CONTRACTS.md).
// Tolerant consumer: unknown top-level keys are dropped, card `kind` stays an open string.
import { z } from 'zod'

export const VERDICTS = [
  'ok',
  'conditional',
  'no_suitable_setup',
  'conflicting_evidence',
  'insufficient_data',
  'rejected',
  'not_applicable',
] as const
export const Verdict = z.enum(VERDICTS)
export type Verdict = z.infer<typeof Verdict>

export const AGENT_STATUSES = [
  'running',
  'ok',
  'partial',
  'insufficient_data',
  'failed',
  'timeout',
  'cancelled',
  'not_applicable',
] as const
export const AgentStatusValue = z.enum(AGENT_STATUSES)
export type AgentStatusValue = z.infer<typeof AgentStatusValue>

const Meta = z.object({
  type: z.literal('meta'),
  schema_version: z.literal('advisor-event.v1'),
  request_id: z.string(),
  conversation_id: z.string(),
  intent: z.string(),
  symbols: z.array(z.string()),
  horizon: z.string().nullable(),
})
const PlanStep = z.object({
  id: z.string(),
  label: z.string(),
  kind: z.enum(['specialist', 'tool', 'knowledge', 'workflow']),
})
const Plan = z.object({ type: z.literal('plan'), steps: z.array(PlanStep) })
const AgentStatus = z.object({
  type: z.literal('agent_status'),
  step_id: z.string(),
  agent: z.string(),
  status: AgentStatusValue,
  duration_ms: z.number().int().nullable().optional(),
})
const ToolStatus = z.object({
  type: z.literal('tool_status'),
  step_id: z.string(),
  tool: z.string(),
  status: z.enum(['running', 'ok', 'failed']),
  error_code: z.string().nullable().optional(),
  duration_ms: z.number().int().nullable().optional(),
})
const Delta = z.object({ type: z.literal('delta'), text: z.string() })
const ValidationEv = z.object({
  type: z.literal('validation'),
  verdict: Verdict,
  reasons: z.array(z.string()),
  contradictions: z.array(z.string()),
})
export const Card = z.object({
  kind: z.string(),
  title: z.string(),
  data: z.record(z.string(), z.unknown()),
})
export type Card = z.infer<typeof Card>
const Cards = z.object({ type: z.literal('cards'), cards: z.array(Card) })
export const Citation = z.object({
  id: z.string().regex(/^E\d+$/),
  kind: z.string(),
  label: z.string(),
  ref: z.string(),
  as_of: z.string().nullable().optional(),
  stale: z.boolean(),
  url: z.string().nullable().optional(),
})
export type Citation = z.infer<typeof Citation>
const Citations = z.object({ type: z.literal('citations'), items: z.array(Citation) })
const Usage = z.object({
  input_tokens: z.number().int(),
  output_tokens: z.number().int(),
  cache_read_tokens: z.number().int().optional(),
  cost_usd: z.string().regex(/^\d+(\.\d+)?$/),
})
const Done = z.object({
  type: z.literal('done'),
  final_text: z.string(),
  message_id: z.string().nullable(),
  analysis_id: z.string().nullable(),
  notices: z.array(z.string()),
  usage: Usage.partial(),
  degraded: z.boolean(),
})
const ErrorEv = z.object({ type: z.literal('error'), code: z.string(), message: z.string() })

export const AdvisorEvent = z.discriminatedUnion('type', [
  Meta,
  Plan,
  AgentStatus,
  ToolStatus,
  Delta,
  ValidationEv,
  Cards,
  Citations,
  Done,
  ErrorEv,
])
export type AdvisorEvent = z.infer<typeof AdvisorEvent>
export const EVENT_SHAPES = {
  meta: Meta,
  plan: Plan,
  agent_status: AgentStatus,
  tool_status: ToolStatus,
  delta: Delta,
  validation: ValidationEv,
  cards: Cards,
  citations: Citations,
  done: Done,
  error: ErrorEv,
} as const

// Trade plan card data (from the plan_entry tool; decimal strings).
const DecStr = z.string().regex(/^-?\d+(\.\d+)?$/)
export const TradePlan = z.object({
  symbol: z.string(),
  horizon: z.string(),
  verdict: Verdict,
  entry_zone: z.tuple([DecStr, DecStr]),
  stop: DecStr,
  stop_method: z.string().nullable().optional(),
  targets: z.array(DecStr),
  target_r: z.array(z.string()),
  r_multiples: z.array(DecStr),
  reward_risk: DecStr.nullable(),
  risk_per_share: DecStr.nullable().optional(),
  confirmation: z.array(z.string()).default([]),
  invalidation: z.string().nullable().optional(),
  catalysts: z.array(z.string()).default([]),
  downside: z.array(z.string()).default([]),
  quote_live: z.boolean().nullable().optional(),
  atr_pct: DecStr.nullable().optional(),
  evidence: z.array(z.string()).default([]),
  size: z
    .object({ quantity: z.number().int(), risk_inr: DecStr, position_value_inr: DecStr })
    .nullable()
    .optional(),
})
export type TradePlan = z.infer<typeof TradePlan>

// REST shapes
export const Conversation = z.object({
  id: z.string(),
  title: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  active_symbols: z.array(z.string()),
  message_count: z.number().int(),
})
export type Conversation = z.infer<typeof Conversation>
export const ConversationList = z.object({ items: z.array(Conversation), next_before: z.string().nullable() })
export const StoredMessage = z.object({
  id: z.number().int(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  created_at: z.string(),
  status: z.string(),
  intent: z.string().nullable(),
  verdict: z.string().nullable(),
  analysis_id: z.string().nullable(),
})
export type StoredMessage = z.infer<typeof StoredMessage>
export const ConversationDetail = Conversation.extend({
  messages: z.array(StoredMessage),
  next_before_id: z.number().int().nullable(),
})
export type ConversationDetail = z.infer<typeof ConversationDetail>
export const Analysis = z.object({
  id: z.string(),
  verdict: z.string(),
  reasons: z.array(z.string()),
  contradictions: z.array(z.string()),
  evidence: z.array(Citation),
  cards: z.array(Card),
  notices: z.array(z.string()),
  degraded: z.boolean(),
  as_of: z.string(),
  steps: z.array(z.record(z.string(), z.unknown())),
})
export type Analysis = z.infer<typeof Analysis>
export const ChatQuota = z.object({
  configured: z.boolean(),
  model: z.string(),
  writer: z.enum(['ready', 'no_key', 'limit', 'busy']),
  ai_requests_today: z.number().int(),
  ai_requests_limit: z.number().int(),
  ai_resets_at: z.string(),
  used_today: z.number().int(),
  daily_limit: z.number().int(),
  budget_left: z.boolean(),
})
export type ChatQuota = z.infer<typeof ChatQuota>
export const Preferences = z.union([
  z.object({ set: z.literal(false) }),
  z.object({
    set: z.literal(true),
    risk_tolerance: z.string().nullable(),
    horizons: z.array(z.string()),
    fno_allowed: z.boolean().nullable(),
    max_position_pct: z.string().nullable(),
    updated_at: z.string(),
  }),
])
export type Preferences = z.infer<typeof Preferences>
