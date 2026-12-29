// zod schemas for every API and WebSocket payload. Money/prices stay strings (exact decimals).
import { z } from 'zod'

const num = z.string().regex(/^-?\d+(\.\d+)?$/)
const numOrNull = num.nullable()

export const User = z.object({
  id: z.number(),
  email: z.string(),
  display_name: z.string(),
  role: z.string(),
})
export type User = z.infer<typeof User>

export const Account = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.string(),
  capital: z.union([num, z.number()]).transform(String),
  currency: z.string(),
})
export type Account = z.infer<typeof Account>

// paper-funds.v1 (backend retcom/paper/contracts.py, fixture fixtures/paper_funds.v1.json).
// Live view: every field; stale view (engine offline): only the ledger cash. A view from before
// the contract has no schema_version / stale.
const flag = z.enum(['0', '1'])
export const Funds = z.object({
  schema_version: z.literal('paper-funds.v1').optional(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  cash: num,
  stale: flag.optional(),
  margin_used: num.optional(),
  available: num.optional(),
  equity: num.optional(),
  day_pnl: num.optional(),
  kill_switch: flag.optional(),
  daily_loss_breached: flag.optional(),
})
export type Funds = z.infer<typeof Funds>
export const FUNDS_FIELDS = Object.keys(Funds.shape)

export const Instrument = z.object({
  token: z.string(),
  exchange: z.string(),
  kind: z.string(),
  symbol: z.string(),
  underlying: z.string(),
  name: z.string(),
  lot_size: z.number(),
  tick_size: num,
  expiry: z.string().nullable(),
  strike: numOrNull,
  multiplier: num,
})
export type Instrument = z.infer<typeof Instrument>

export const Tick = z.object({
  m: z.number(),
  x: z.number(),
  k: z.string(),
  s: z.number(),
  ts: z.string(),
  p: num,
  v: z.number(),
  oi: z.number(),
  o: numOrNull,
  h: numOrNull,
  l: numOrNull,
  c: numOrNull,
  uc: numOrNull.optional(),
  lc: numOrNull.optional(),
  b: z.array(z.tuple([num, z.number()])),
  a: z.array(z.tuple([num, z.number()])),
})
export type Tick = z.infer<typeof Tick>

export const Order = z.object({
  id: z.string(),
  token: z.string(),
  symbol: z.string(),
  exchange: z.string(),
  side: z.enum(['BUY', 'SELL']),
  qty: z.number(),
  filled_qty: z.number(),
  avg_price: num,
  order_type: z.string(),
  product: z.string(),
  validity: z.string(),
  price: numOrNull,
  trigger: numOrNull,
  status: z.string(),
  reject_reason: z.string(),
  tag: z.string(),
  parent_id: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
})
export type Order = z.infer<typeof Order>

export const OrderReply = z
  .object({
    order_id: z.string(),
    status: z.string(),
    filled_qty: z.number(),
    avg_price: num,
    reject_reason: z.string(),
  })
  .partial()
export type OrderReply = z.infer<typeof OrderReply>

export const Position = z.object({
  token: z.string(),
  product: z.string(),
  qty: z.number(),
  avg_price: num,
  realized: num,
  charges: num,
  buy_qty: z.number(),
  sell_qty: z.number(),
  buy_value: num,
  sell_value: num,
})
export type Position = z.infer<typeof Position>

export const Holding = z.object({
  token: z.string(),
  qty: z.number(),
  t1_qty: z.number(),
  avg_price: num,
  realized: num,
})
export type Holding = z.infer<typeof Holding>

export const Trade = z.object({
  id: z.string(),
  order_id: z.string(),
  token: z.string(),
  side: z.string(),
  qty: z.number(),
  price: num,
  product: z.string(),
  tag: z.string(),
  charges: z.record(z.string(), z.string()),
  charges_total: num,
  currency: z.string(),
  ts: z.string(),
})
export type Trade = z.infer<typeof Trade>

export const LedgerRow = z.object({
  seq: z.number(),
  ts: z.string(),
  kind: z.string(),
  amount: num,
  currency: z.string(),
  note: z.string(),
})
export type LedgerRow = z.infer<typeof LedgerRow>

export const DayRow = z.record(z.string(), z.string())

export const ChainCell = z.object({
  token: z.string(),
  symbol: z.string(),
  lot_size: z.number(),
  ltp: num.optional(),
  oi: z.number().optional(),
  volume: z.number().optional(),
  bid: numOrNull.optional(),
  ask: numOrNull.optional(),
  close: numOrNull.optional(),
  iv: z.number().optional(),
  delta: z.number().optional(),
  gamma: z.number().optional(),
  theta: z.number().optional(),
  vega: z.number().optional(),
})
export type ChainCell = z.infer<typeof ChainCell>

export const Chain = z.object({
  underlying: z.string(),
  expiry: z.string(),
  expiries: z.array(z.string()),
  spot: numOrNull,
  rows: z.array(z.object({ strike: num, CE: ChainCell.optional(), PE: ChainCell.optional() })),
  summary: z
    .object({
      strikes_used: z.number(),
      total_ce_oi: z.number(),
      total_pe_oi: z.number(),
      pcr_oi: numOrNull,
      pcr_volume: numOrNull,
      max_pain: numOrNull,
      max_pain_distance_pct: numOrNull,
      max_pain_near: z.boolean(),
      atm_strike: numOrNull,
      atm_iv: z.number().nullable(),
      call_wall: numOrNull,
      put_wall: numOrNull,
      iv: z.union([
        z.object({ status: z.literal('ok'), days: z.number(), rank: z.number(), percentile: z.number() }),
        z.object({ status: z.literal('insufficient_history'), days: z.number(), needed: z.number() }),
        z.object({ status: z.literal('no_atm_iv') }),
      ]),
    })
    .optional(),
})
export type Chain = z.infer<typeof Chain>

export const Payoff = z.object({
  net_premium: num,
  max_profit: numOrNull,
  max_loss: numOrNull,
  breakevens: z.array(num),
  risk_reward: numOrNull,
  points: z.array(z.tuple([num, num])),
  net_greeks: z.object({ delta: z.number(), gamma: z.number(), theta: z.number(), vega: z.number() }).nullable().optional(),
  pop_pct: z.number().nullable().optional(),
  iv_used: z.number().nullable().optional(),
  margin_est: numOrNull.optional(),
  margin_note: z.string().optional(),
})
export type Payoff = z.infer<typeof Payoff>

export const Watchlist = z.object({
  id: z.number(),
  name: z.string(),
  items: z.array(
    z.object({ token: z.string(), symbol: z.string().nullable(), exchange: z.string().nullable() }),
  ),
})
export type Watchlist = z.infer<typeof Watchlist>

export const Candle = z.tuple([z.string(), num, num, num, num, z.number(), z.number()])

// contract paper-event.v1: paper engine account events (stock-market sim/events.py; fixture
// __tests__/fixtures/paper_event.v1.json). The app only uses them as a "refresh" signal, so
// kind stays an open string: a kind added later still triggers the refresh. schema_version is
// optional so events published before Milestone D still parse.
export const PAPER_EVENT_KINDS = ['order', 'fill', 'ledger', 'position', 'gtt', 'alert', 'settlement'] as const
export const EngineEvent = z.object({
  schema_version: z.literal('paper-event.v1').optional(),
  kind: z.string(),
  ts: z.string(),
  account_id: z.string().min(1),
  data: z.record(z.string(), z.unknown()),
})

// ---------------------------------------------------------------- system + market (Nakshatra UI)
export const MarketStatus = z.object({
  phase: z.enum([
    'weekend', 'holiday', 'closed', 'pre_open', 'pre_open_match', 'open', 'closing_auction', 'post_close',
  ]),
  is_live: z.boolean(),
  trading_day: z.boolean(),
  next_open: z.string(),
  last_close: z.string(),
  holiday_list_verified: z.boolean(),
  server_time: z.string(),
})
export type MarketStatus = z.infer<typeof MarketStatus>

export const SystemStatus = z.object({
  market: MarketStatus,
  feed: z.object({
    state: z.enum(['live', 'replay', 'stale', 'idle', 'down']),
    source: z.string(),
    connected: z.number(),
    subscribed: z.number(),
    last_tick: z.string().nullable(),
    updated: z.string().nullable(),
  }),
  broker: z.object({ provider: z.string(), session_ok: z.boolean(), mode: z.literal('paper_only') }),
  trading_mode: z.literal('paper').optional(),
  advisor: z.object({
    available: z.boolean(),
    last_run: z
      .object({
        id: z.string(),
        type: z.string(),
        status: z.string(),
        started_at: z.string(),
        finished_at: z.string().nullable(),
      })
      .nullable()
      .optional(),
  }),
  news: z.object({ available: z.boolean(), last_fetch: z.string().nullable().optional() }),
  ask: z.object({ configured: z.boolean(), model: z.string() }),
})
export type SystemStatus = z.infer<typeof SystemStatus>

export const IndexRow = z.object({
  key: z.string(),
  label: z.string(),
  token: z.string().nullable(),
  status: z.enum(['ok', 'last_close', 'no_data', 'missing']),
  ltp: numOrNull.optional(),
  prev_close: numOrNull.optional(),
  change: numOrNull.optional(),
  change_pct: numOrNull.optional(),
  ts: z.string().nullable().optional(),
  group: z.enum(['headline', 'sector']).optional(),
  sector: z.string().optional(),
})
export type IndexRow = z.infer<typeof IndexRow>

export const IndexPayload = z.object({ market_phase: z.string(), rows: z.array(IndexRow) })
export type IndexPayload = z.infer<typeof IndexPayload>

export const Movers = z.object({
  universe: z.string(),
  universe_size: z.number(),
  with_quotes: z.number(),
  gainers: z.array(IndexRow),
  losers: z.array(IndexRow),
})
export type Movers = z.infer<typeof Movers>

/** Generic UI event (agent activity, recs, alerts, jobs): validated loosely, rendered defensively. */
export const UiEvent = z.record(z.string(), z.unknown())
export type UiEvent = z.infer<typeof UiEvent>

// contract ui-event.v1: advisor live events on the 'agent' and 'recs' channels (stock-market
// advisor/notify.py::UiEventV1; fixture __tests__/fixtures/ui_event.v1.json). schema_version is
// optional so events sent before Milestone C still parse; absent ids are left out, never null.
export const AdvisorUiEvent = z.object({
  schema_version: z.literal('ui-event.v1').optional(),
  at: z.string(),
  type: z.enum(['run', 'veto', 'rec']),
  kind: z.string(),
  text: z.string().optional(),
  run_id: z.string().optional(),
  symbol: z.string().optional(),
  rec_id: z.string().optional(),
  side: z.enum(['BUY', 'SELL']).optional(),
  confidence: z.string().optional(),
})
export type AdvisorUiEvent = z.infer<typeof AdvisorUiEvent>

export const WsMessage = z.union([
  z.object({ ch: z.literal('quotes'), data: z.record(z.string(), Tick) }),
  z.object({ ch: z.literal('funds'), account_id: z.string(), data: Funds }),
  z.object({ ch: z.literal('account'), data: EngineEvent }),
  z.object({ ch: z.literal('system'), ts: z.string(), data: SystemStatus }),
  z.object({ ch: z.literal('indices'), ts: z.string(), data: z.array(IndexRow) }),
  z.object({ ch: z.enum(['agent', 'recs']), ts: z.string(), data: AdvisorUiEvent }),
  // alerts and jobs are backend-owned payloads (no pinned contract yet: docs/CONTRACTS.md §6)
  z.object({ ch: z.enum(['alerts', 'jobs']), ts: z.string(), data: UiEvent }),
  z.object({ error: z.string() }),
])
export type WsMessage = z.infer<typeof WsMessage>

// ---------------------------------------------------------------- advisor
const dec = num
export const RunInfo = z.object({
  id: z.string(),
  type: z.string(),
  status: z.string(),
  started_at: z.string(),
  finished_at: z.string().nullable(),
  notes: z.string().optional(),
})
export type RunInfo = z.infer<typeof RunInfo>

export const RecStyle = z.enum(['intraday', 'swing', 'long_term', 'options'])
export type RecStyle = z.infer<typeof RecStyle>

// opportunity states (stock-market scanner/states.py)
export const OppState = z.enum([
  'research_idea', 'watchlist', 'forming', 'confirmed', 'paper_eligible', 'paper_entered',
  'exit_signal', 'invalidated', 'expired',
])
export type OppState = z.infer<typeof OppState>

export const RecCard = z.object({
  agent: z.string().nullable().optional(),
  book: z.enum(['leader', 'agent']).optional(),
  id: z.string(),
  run_id: z.string(),
  created_at: z.string(),
  valid_until: z.string(),
  live: z.boolean(),
  status: z.string(),
  style: RecStyle,
  timeframe: z.string(),
  strategy_id: z.string(),
  strategy_version: z.number(),
  validation: z.enum(['validated', 'unvalidated']).optional(),
  symbol: z.string(),
  exchange: z.string(),
  segment: z.string(),
  sector: z.string(),
  option: z
    .object({ expiry: z.string().nullable().optional(), strike: z.string().nullable().optional(), type: z.string().nullable().optional() })
    .nullable(),
  side: z.enum(['BUY', 'SELL']),
  entry_type: z.string(),
  entry: dec,
  stop_loss: dec,
  targets: z.array(z.object({ price: dec, pct_qty: z.number() })),
  quantity: z.number(),
  lots: z.number(),
  lot_size: z.number(),
  risk_inr: numOrNull,
  risk_pct: dec,
  reward_risk: numOrNull,
  costs_est_inr: numOrNull,
  confidence: dec,
  confidence_band: z.string(),
  confidence_note: z.string(),
  why: z.string(),
  phase: z.string(),
  currency: z.literal('INR'),
  // contract rec-card.v1 (backend advisor_api/contracts.py; fixture __tests__/fixtures/rec_card.v1.json).
  // Optional so an older API still parses; inside the blocks null = "not known for this record".
  horizon: z.string().nullable().optional(),
  decision_id: z.string().nullable().optional(),
  schema_version: z.literal('rec-card.v1').optional(),
  record_schema_version: z.string().nullable().optional(),
  instrument_id: z.string().nullable().optional(),
  lifecycle: z.object({ status: z.string().nullable(), validation: z.enum(['validated', 'unvalidated']) }).optional(),
  risk: z.object({ verdict: z.enum(['approved', 'reduced']).nullable(), reasons: z.array(z.string()) }).optional(),
  provenance: z
    .object({
      pipeline: z.enum(['leader', 'agent', 'direct']).nullable(),
      source: z.string().nullable(),
      correlation_id: z.string().nullable(),
      decision_id: z.string().nullable(),
      data_as_of: z.string().nullable(),
      sim_version: z.string().nullable(),
      rules_version: z.string().nullable(),
    })
    .optional(),
  // the regime snapshot the record was judged on (Milestone C); null before C
  regime_snapshot: z
    .object({
      snapshot_id: z.string(),
      source: z.enum(['same_run', 'other_run']),
      as_of: z.string(),
      age_s: z.number().int().nonnegative(),
    })
    .nullable()
    .optional(),
  // market-intelligence Phase 6 (additive, optional so an older API still parses)
  opportunity: z.object({ id: z.string(), state: OppState }).nullable().optional(),
  votes: z
    .array(z.object({ agent: z.string(), signed: dec, weight: dec, source: z.string() }))
    .optional(),
  calibration: z
    .object({
      status: z.enum(['calibrated', 'uncalibrated', 'none']),
      band: z.enum(['low', 'medium', 'high']),
      n: z.number().int().nonnegative(),
      win_rate: dec.nullable(),
      ci_low: dec.nullable(),
      ci_high: dec.nullable(),
      as_of: z.string().nullable(),
      note: z.string(),
    })
    .nullable()
    .optional(),
  evidence_note: z.string().nullable().optional(),
})
export type RecCard = z.infer<typeof RecCard>

export const RecList = z.object({ as_of: z.string(), items: z.array(RecCard) })

export const RecSummary = z.object({
  open_total: z.number(),
  by_style: z.array(z.object({ key: RecStyle, label: z.string(), blurb: z.string(), count: z.number() })),
  vetoed_24h: z.number(),
  last_run: RunInfo.nullable(),
})
export type RecSummary = z.infer<typeof RecSummary>

export const Factor = z.object({
  label: z.string(),
  status: z.enum(['ok', 'missing']),
  score: z.number().nullable(),
  agents: z.array(z.string()),
  biases: z.array(z.string().nullable()).optional(),
})
export type Factor = z.infer<typeof Factor>

// Data behind a record (rec detail): stored coverage for the symbol and inputs the run's agents marked stale.
const RecCoverage = z
  .object({
    status: z.enum(['ok', 'partial', 'stale', 'missing']),
    years: dec.nullable(),
    first_date: z.string().nullable(),
    last_date: z.string().nullable(),
    gaps: z.number().int().nullable(),
    source: z.string(),
    refreshed_at: z.string(),
  })
  .nullable()
export const DataQuality = z.object({
  coverage: z.object({ bars_1d: RecCoverage, fundamentals: RecCoverage }),
  stale_inputs: z.array(z.string()),
})
export type DataQuality = z.infer<typeof DataQuality>

export const RecDetail = RecCard.extend({
  headline: z.string(),
  reasons: z.record(z.string(), z.array(z.string())),
  factors: z.array(Factor),
  risk_check: z.object({
    verdict: z.string().nullable().optional(),
    reasons: z.array(z.string()),
    risk_inr: numOrNull,
    risk_pct: dec,
    event_mode: z.string().nullable().optional(),
  }),
  confidence_parts: z.record(z.string(), z.unknown()),
  evidence: z.record(z.string(), z.unknown()),
  invalidation: z.object({ text: z.string(), rule: z.string() }).nullable().optional(),
  news_check: z.string().nullable().optional(),
  events_in_window: z.array(z.string()),
  regime: z.record(z.string(), z.unknown()),
  knowledge_used: z.array(z.string()),
  missing_inputs: z.array(z.string()),
  data_quality: DataQuality.optional(),
  lifecycle: z.array(
    z.object({ at: z.string(), event: z.string(), price: numOrNull, quantity: z.number().nullable(), note: z.string() }),
  ),
  outcome: z
    .object({ net_pnl: numOrNull, r_multiple: numOrNull, exit_reason: z.string().nullable(), exit_at: z.string().nullable() })
    .nullable(),
})
export type RecDetail = z.infer<typeof RecDetail>

export const Activity = z.object({
  items: z.array(
    z.object({ at: z.string(), kind: z.string(), text: z.string(), symbol: z.string().optional(), net_pnl: numOrNull.optional(), rec_id: z.string().optional() }).passthrough(),
  ),
})
export type Activity = z.infer<typeof Activity>

const MetricsZ = z.object({
  n: z.number(),
  wins: z.number(),
  win_rate: numOrNull,
  expectancy_r: numOrNull,
  avg_win_r: numOrNull,
  avg_loss_r: numOrNull,
  profit_factor: numOrNull,
  net_pnl_inr: numOrNull,
  max_drawdown_inr: numOrNull,
  sample_ok: z.boolean(),
  ci90_low_r: numOrNull,
})
export type Metrics = z.infer<typeof MetricsZ>
export const Performance = z.object({
  window_days: z.number().nullable(),
  overall: MetricsZ,
  by_strategy: z.record(z.string(), MetricsZ),
  note: z.string(),
})
export type Performance = z.infer<typeof Performance>

export const RiskToday = z.object({
  currency: z.literal('INR'),
  daily_cap_inr: numOrNull,
  daily_cap_pct: dec,
  realised_loss_today_inr: numOrNull,
  open_risk_inr: numOrNull,
  used_pct: dec,
  equity_inr: numOrNull,
  capital_inr: numOrNull,
  open_positions: z.number(),
  phase: z.string(),
  risk_per_trade_pct: dec,
})
export type RiskToday = z.infer<typeof RiskToday>

export const Overlays = z.object({
  symbol: z.string(),
  markers: z.array(z.object({ at: z.string(), event: z.string(), side: z.string(), price: numOrNull, confidence: dec, rec_id: z.string() })),
  levels: z.array(z.object({ rec_id: z.string(), side: z.string(), entry: dec, stop_loss: dec, targets: z.array(dec), live: z.boolean() })),
})
export type Overlays = z.infer<typeof Overlays>

export const Regime = z.object({
  latest: z
    .object({ as_of: z.string(), source: z.string(), run_id: z.string().nullable(), regime: z.record(z.string(), z.unknown()) })
    .nullable(),
})
export type Regime = z.infer<typeof Regime>

export const Vetoes = z.object({
  items: z.array(z.object({ at: z.string(), symbol: z.string(), strategy_id: z.string(), reasons: z.array(z.string()), run_id: z.string() })),
})

// ---------------------------------------------------------------- charts, strategies, news, broker
export const Tf = z.enum(['1m', '5m', '15m', '1h', '1d'])
export type Tf = z.infer<typeof Tf>
const serie = z.array(numOrNull)
export const CandleSeries = z.object({
  token: z.string(),
  tf: Tf,
  bars: z.array(z.tuple([z.string(), num, num, num, num, z.number()])),
  indicators: z.object({ ema20: serie, ema50: serie, rsi14: serie, adx14: serie, vwap: serie.optional() }),
  last_ts: z.string().nullable(),
})
export type CandleSeries = z.infer<typeof CandleSeries>

export const Leaderboard = z.object({
  as_of: z.string(),
  items: z.array(
    z.object({
      strategy_id: z.string(),
      version: z.number().nullable(),
      status: z.string(),
      paper: MetricsZ.nullable(),
      backtest_oos: z.record(z.string(), z.unknown()).nullable(),
      passed_backtest_gates: z.boolean(),
    }),
  ),
})
export type Leaderboard = z.infer<typeof Leaderboard>

export const NewsItem = z.object({
  id: z.number(),
  title: z.string(),
  summary: z.string(),
  url: z.string().url().startsWith('https://').nullable(),
  source: z.string(),
  published_at: z.string(),
  published_estimated: z.boolean(),
  region: z.string(),
  impact: z.string(),
  impact_reason: z.string(),
  categories: z.array(z.string()),
  sectors: z.array(z.string()),
  symbols: z.array(z.string()),
})
export type NewsItem = z.infer<typeof NewsItem>
export const NewsList = z.object({ items: z.array(NewsItem) })
export const CalendarList = z.object({
  items: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      country: z.string(),
      category: z.string(),
      impact: z.string(),
      scheduled_at: z.string(),
      status: z.string(),
      period: z.string().nullable(),
      unit: z.string().nullable(),
      consensus: numOrNull,
      actual: numOrNull,
      previous: numOrNull,
      source: z.string(),
    }),
  ),
})
export type CalendarList = z.infer<typeof CalendarList>

export const BrokerHolding = z.object({
  symbol: z.string(),
  exchange: z.string(),
  qty: z.number(),
  avg_price: num,
  ltp: num,
  pnl: num,
  day_change: numOrNull,
})
export type BrokerHolding = z.infer<typeof BrokerHolding>
export const BrokerHoldings = z.union([
  z.object({ status: z.literal('not_available'), reason: z.string() }),
  z.object({
    status: z.literal('ok'),
    as_of: z.string(),
    currency: z.literal('INR'),
    count: z.number(),
    skipped: z.number(),
    invested: num,
    value: num,
    pnl: num,
    pnl_pct: numOrNull,
    day_change: num,
    items: z.array(BrokerHolding),
  }),
])
export type BrokerHoldings = z.infer<typeof BrokerHoldings>

// ---------------------------------------------------------------- ask + scan
export const AskQuota = z.object({
  configured: z.boolean(),
  model: z.string(),
  used_today: z.number(),
  daily_limit: z.number(),
  budget_left: z.boolean(),
})
export type AskQuota = z.infer<typeof AskQuota>
export const AskEvent = z.discriminatedUnion('type', [
  z.object({ type: z.literal('meta'), model: z.string(), context: z.array(z.string()) }),
  z.object({ type: z.literal('text'), text: z.string() }),
  z.object({ type: z.literal('error'), message: z.string() }),
  z.object({ type: z.literal('done'), status: z.string(), served_by: z.string().nullable() }),
])
export type AskEvent = z.infer<typeof AskEvent>
const ScanCand = z.object({
  symbol: z.string().nullable().optional(),
  side: z.string().nullable().optional(),
  setup: z.string().nullable().optional(),
  entry: z.unknown().optional(),
  stop_loss: z.unknown().optional(),
  targets: z.unknown().optional(),
})
export const ScanResult = z.object({
  status: z.enum(['done', 'failed']),
  style: z.string(),
  at: z.string(),
  finished: z.string().optional(),
  reason: z.string().optional(),
  as_of: z.string().nullable().optional(),
  universe_size: z.number().nullable().optional(),
  n_candidates: z.number().optional(),
  candidates: z.array(ScanCand).optional(),
  rejected_counts: z.record(z.string(), z.number()).optional(),
  disabled: z.string().nullable().optional(),
})
export type ScanResult = z.infer<typeof ScanResult>
export const ScanState = z.object({ last: ScanResult.nullable(), retry_after_s: z.number() })
export const ScanStart = z.object({ started: z.boolean(), style: z.string().optional(), at: z.string().optional() })

// ---------------------------------------------------------------- strategy lab
const Json = z.record(z.string(), z.unknown())
export const Registry = z.object({
  items: z.array(
    z.object({ strategy_id: z.string(), version: z.number(), status: z.string(), created_at: z.string(), params: Json, metrics: Json }),
  ),
})
export type Registry = z.infer<typeof Registry>
export const Changes = z.object({
  items: z.array(
    z.object({
      id: z.number(),
      created_at: z.string(),
      kind: z.string(),
      target: z.string(),
      hypothesis: z.string(),
      before: Json,
      after: Json,
      before_metrics: Json,
      after_metrics: Json,
      status: z.string(),
      evidence: Json,
      rollback_of: z.number().nullable(),
    }),
  ),
})
export type Changes = z.infer<typeof Changes>
export const GateMetrics = z
  .object({
    n: z.number().optional(),
    win_rate: numOrNull.optional(),
    expectancy_r: numOrNull.optional(),
    profit_factor: numOrNull.optional(),
    net_pnl_inr: numOrNull.optional(),
    max_drawdown_inr: numOrNull.optional(),
  })
  .passthrough()
export type GateMetrics = z.infer<typeof GateMetrics>
export const SetupGates = z
  .object({
    in_sample: GateMetrics,
    out_of_sample: GateMetrics,
    gate2_in_sample: z.boolean(),
    gate3_out_of_sample: z.boolean(),
    gates_not_run: z.array(z.string()),
    passed_backtest_gates: z.boolean(),
  })
  .passthrough()
export type SetupGates = z.infer<typeof SetupGates>
export const BacktestResult = z.object({
  status: z.enum(['done', 'failed']),
  at: z.string(),
  finished: z.string().optional(),
  reason: z.string().optional(),
  step: z.number().optional(),
  universe: z.number().nullable().optional(),
  total_trades: z.number().nullable().optional(),
  setups: z.record(z.string(), SetupGates).optional(),
  note: z.string().nullable().optional(),
  dry_run: z.boolean().nullable().optional(),
})
export type BacktestResult = z.infer<typeof BacktestResult>
export const BacktestState = z.object({ last: BacktestResult.nullable(), retry_after_s: z.number() })
export const JobStart = z.object({ started: z.boolean(), at: z.string().optional() }).passthrough()

// Strategy Lab: Clone / New proposals and decisions (admin only on the server)
export const SwingParamKeys = ['rsi_lo', 'rsi_hi', 'vol_mult', 't1_r', 't2_r', 'hold', 'rs_min'] as const
export const SwingParamsState = z.object({ active: z.record(z.string(), z.string()), can_edit: z.boolean() })
export const ProposalOut = z.object({ change_id: z.number(), status: z.string(), backtest: JobStart })
export const DecisionOut = z.object({ change_id: z.number(), status: z.string().nullable(), version: z.number().nullable() })
export const GateVerdict = z
  .object({ verdict: z.enum(['pass', 'fail', 'not_run']), reason: z.string().optional(), value: z.number().optional() })
  .passthrough()
export type GateVerdict = z.infer<typeof GateVerdict>
const Brief = z.object({
  out_of_sample: GateMetrics.nullable().optional(),
  passed_backtest_gates: z.boolean(),
  gates_not_run: z.array(z.string()).nullable().optional(),
  robustness: z
    .object({
      trades: z.number().nullable().optional(),
      win_rate: z.number().nullable().optional(),
      win_rate_ci95: z.array(z.number()).nullable().optional(),
      deflated_sharpe: GateVerdict.nullable().optional(),
      pbo: GateVerdict.nullable().optional(),
      monte_carlo: GateVerdict.nullable().optional(),
      anti_fake: GateVerdict.nullable().optional(),
      passed: z.boolean().nullable().optional(),
    })
    .nullable()
    .optional(),
})
export type ChangeBrief = z.infer<typeof Brief>
export const ChangeBacktest = z.object({
  status: z.enum(['done', 'failed']),
  at: z.string(),
  finished: z.string().optional(),
  reason: z.string().optional(),
  change_id: z.number().optional(),
  result: z.string().nullable().optional(),
  before: Brief.optional(),
  after: Brief.optional(),
})
export type ChangeBacktest = z.infer<typeof ChangeBacktest>
export const ChangeBacktestState = z.object({ last: ChangeBacktest.nullable(), retry_after_s: z.number() })

// ---------------------------------------------------------------- paper journal
export const JournalRow = z.object({
  token: z.string(),
  symbol: z.string(),
  product: z.string(),
  side: z.string(),
  qty: z.number(),
  opened_at: z.string().nullable(),
  closed_at: z.string().nullable(),
  source: z.string(),
  rec_id: z.string().nullable(),
  currency: z.literal('INR'),
  avg_entry: num,
  avg_exit: num,
  net_pnl: num,
  charges: num,
  r_multiple: numOrNull,
  grade: z.enum(['A', 'B', 'C', 'D', '-']),
  note: z.string(),
})
export type JournalRow = z.infer<typeof JournalRow>
export const Journal = z.object({
  days: z.number(),
  summary: z.object({
    trades: z.number(),
    graded: z.number(),
    by_grade: z.record(z.string(), z.number()),
    discipline_pct: numOrNull,
    net_pnl: num,
  }),
  items: z.array(JournalRow),
})
export type Journal = z.infer<typeof Journal>

// ---------------------------------------------------------------- phase 7: screener, settings, alerts
export const Screener = z.object({ universe: z.string(), universe_size: z.number(), rows: z.array(IndexRow) })
export type Screener = z.infer<typeof Screener>

export const RiskPrefs = z.object({
  risk_per_trade_pct: num,
  daily_loss_cap_pct: num,
  max_open_positions: z.number().int(),
  profile: z.enum(['conservative', 'moderate', 'aggressive']),
  auto_paper: z.boolean(),
})
export type RiskPrefs = z.infer<typeof RiskPrefs>
export const NotifyPrefs = z.object({
  toast_new_recs: z.boolean(),
  toast_price_alerts: z.boolean(),
  toast_risk_alerts: z.boolean(),
  push_price_alerts: z.boolean(),
  push_risk_alerts: z.boolean(),
  push_new_recs: z.boolean(),
})
export type NotifyPrefs = z.infer<typeof NotifyPrefs>
export const PushKey = z.object({ configured: z.boolean(), public_key: z.string().nullable(), devices: z.number().int() })
export type PushKey = z.infer<typeof PushKey>
export const AutoTradeRow = z.object({
  rec_id: z.string(),
  symbol: z.string(),
  side: z.string(),
  qty: z.number().int(),
  status: z.enum(['placed', 'skipped', 'failed', 'done', 'expired']),
  reason: z.string(),
  order_id: z.string().nullable(),
  attempts: z.number().int(),
  created_at: z.string(),
  updated_at: z.string(),
})
export type AutoTradeRow = z.infer<typeof AutoTradeRow>
export const AutoPaper = z.object({
  enabled: z.boolean(),
  account: z.object({ id: z.string(), name: z.string(), capital: z.string() }).nullable(),
  counts: z.record(z.string(), z.number().int()),
  recent: z.array(AutoTradeRow),
})
export type AutoPaper = z.infer<typeof AutoPaper>
export const UserSettings = z.object({ risk: RiskPrefs, notifications: NotifyPrefs, updated_at: z.string().nullable() })
export type UserSettings = z.infer<typeof UserSettings>

export const AlertRule = z.object({
  id: z.number(),
  token: z.string(),
  symbol: z.string(),
  op: z.enum(['above', 'below']),
  price: num,
  note: z.string(),
  active: z.boolean(),
  created_at: z.string(),
  triggered_at: z.string().nullable(),
  triggered_price: numOrNull,
  currency: z.literal('INR'),
})
export type AlertRule = z.infer<typeof AlertRule>
export const Alerts = z.object({
  rules: z.array(AlertRule),
  engine: z.array(
    z.object({ id: z.number(), account_id: z.string(), ts: z.string(), kind: z.string(), data: z.record(z.string(), z.string()) }),
  ),
  checked_at: z.string(),
})
export type Alerts = z.infer<typeof Alerts>

// contract opportunity-event.v1: scanner state changes on Redis ui:opps (stock-market
// scanner/events.py::OpportunityEventV1 is the authority; fixture
// __tests__/fixtures/opportunity_event.v1.json is a byte-identical copy). Strict: unknown keys fail.
const PlainNum = z.string().regex(/^\d+(\.\d+)?$/)
export const OpportunityEvent = z.strictObject({
  schema_version: z.literal('opportunity-event.v1'),
  at: z.string(),
  opportunity_id: z.string().regex(/^[0-9a-f-]{36}$/),
  strategy_id: z.string().regex(/^[a-z0-9_]{2,40}$/),
  strategy_version: z.number().int().min(1),
  symbol: z.string().regex(/^[A-Za-z0-9_.:&-]{1,64}$/),
  side: z.enum(['buy', 'sell']),
  from_state: OppState.nullish(),
  to_state: OppState,
  reason: z.string().max(200).optional(),
  entry: PlainNum.optional(),
  stop: PlainNum.optional(),
})
export type OpportunityEvent = z.infer<typeof OpportunityEvent>

// market-intelligence pages: /api/v1/scanner, /providers, /coverage, /system, /advisor/calibration
const iso = z.string()
const counts = z.record(z.string(), z.number().int())
export const Opportunity = z.object({
  id: z.string(),
  strategy_id: z.string(),
  strategy_version: z.number().int(),
  agent: z.string(),
  style: z.string(),
  symbol: z.string(),
  side: z.enum(['buy', 'sell']),
  state: OppState,
  setup_day: iso,
  last_seen_day: iso,
  trigger: z.string().nullable(),
  trigger_level: numOrNull,
  entry: numOrNull,
  stop: numOrNull,
  targets: z.array(z.object({ price: num, pct_qty: z.number().int() })),
  valid_until: iso.nullable(),
  reasons: z.array(z.string()),
  rec_id: z.string().nullable(),
  updated_at: iso,
  closed_at: iso.nullable(),
})
export type Opportunity = z.infer<typeof Opportunity>
export const Opportunities = z.object({ total: z.number().int(), items: z.array(Opportunity), active_by_state: counts })
export const OpportunityDetail = Opportunity.extend({
  events: z.array(z.object({ at: iso, from: OppState.nullable(), to: OppState, reason: z.string() })),
})
export const ScanRuns = z.object({
  available: z.boolean(),
  items: z.array(z.object({
    id: z.number().int(), mode: z.string(), strategy_id: z.string(), strategy_version: z.number().int().nullable(),
    bar_day: iso.nullable(), started_at: iso, finished_at: iso.nullable(), status: z.string(),
    symbols: z.number().int(), forming: z.number().int(), confirmed: z.number().int(), note: z.string(),
  })),
})
export const UniverseSnapshot = z.object({
  day: iso.nullable(), by_reason: counts, included: z.number().int(), fno_included: z.number().int(),
})

export const Provider = z.object({
  name: z.string(),
  title: z.string(),
  kind: z.string(),
  transport: z.string(),
  endpoint: z.string().nullable(),
  enabled: z.boolean(),
  verification: z.string(),
  state: z.string(),
  priority: z.number().int(),
  categories: z.array(z.string()),
  freshness: z.record(z.string(), z.string()),
  history: z.record(z.string(), z.unknown()),
  coverage: z.string(),
  rate_limit: z.record(z.string(), z.number()),
  daily_quota: z.number().int().nullable(),
  cache_ttl: z.record(z.string(), z.number()),
  store_policy: z.string(),
  licence: z.string(),
  terms: z.string(),
  terms_url: z.string().nullable(),
  tools_allowed: z.array(z.string()),
  schema_pinned: z.boolean(),
  health: z.object({
    successes: z.number().int(), failures: z.number().int(), reliability: num, latency_ms: numOrNull,
    breaker: z.string(), last_success_at: iso.nullable(), last_failure_at: iso.nullable(),
    last_error_code: z.string().nullable(), quota_used: z.number().int().nullable(),
    schema_drift: z.boolean(), updated_at: iso.nullable(),
  }).nullable(),
})
export type Provider = z.infer<typeof Provider>
export const Providers = z.object({
  providers: z.array(Provider),
  status_available: z.boolean(),
  calendar: z.object({
    years: z.array(z.number().int()), verified_years: z.array(z.number().int()), consistent: z.boolean(),
    only_in_sim: z.array(iso), only_in_advisor: z.array(iso),
  }),
  generated_at: iso,
})
export const CoverageSummary = z.object({
  available: z.boolean(),
  categories: z.record(z.string(), z.object({
    symbols: z.number().int(), by_status: counts, at_least_5y: z.number().int(),
    refreshed_at: iso.nullable(), newest: iso.nullable(),
  })),
})
export const CoverageCategory = z.enum(['bars_1d', 'bars_1m', 'fundamentals', 'option_chain'])
export type CoverageCategory = z.infer<typeof CoverageCategory>
export const CoverageStatus = z.enum(['ok', 'partial', 'stale', 'missing'])
export const CoverageSymbols = z.object({
  total: z.number().int(),
  items: z.array(z.object({
    symbol: z.string(), category: z.string(), source: z.string(), exchange: z.string(),
    first_date: iso.nullable(), last_date: iso.nullable(), rows: z.number().int(),
    expected: z.number().int().nullable(), gaps: z.number().int().nullable(), years: numOrNull,
    status: z.string(), refreshed_at: iso,
  })),
})

const Section = z.object({ available: z.boolean() }).passthrough()
export const SystemHealth = z.object({
  generated_at: iso,
  trading_mode: z.literal('paper'),
  host: z.object({
    available: z.boolean(), load1: z.number().optional(), cpus: z.number().int().optional(),
    load_per_cpu: z.number().optional(), mem_total_mb: z.number().int().optional(), mem_available_mb: z.number().int().optional(),
  }),
  queue: Section.extend({ depth: z.record(z.string(), counts).optional(), failed_24h: z.number().int().optional() }),
  workers: Section.extend({
    alive: z.number().int().optional(),
    items: z.array(z.object({
      name: z.string(), state: z.string(), running: z.number().int(), note: z.string(),
      heartbeat_at: iso.nullable(), started_at: iso.nullable(), alive: z.boolean(),
    })).optional(),
  }),
  scanner: Section.extend({
    last_run: z.object({ strategy_id: z.string(), status: z.string(), bar_day: iso.nullable(), started_at: iso.nullable(), note: z.string() }).nullable().optional(),
    active_opportunities: z.number().int().optional(),
  }),
  backtests: Section.extend({
    running: z.number().int().optional(),
    last: z.object({ status: z.string(), finished_at: iso.nullable() }).nullable().optional(),
  }),
  providers: Section.extend({ by_state: counts.optional() }),
  coverage: Section.extend({ by_status: counts.optional(), refreshed_at: iso.nullable().optional() }),
})
export type SystemHealth = z.infer<typeof SystemHealth>
export const JobStatus = z.enum(['queued', 'running', 'paused', 'done', 'failed', 'cancelled'])
export type JobStatus = z.infer<typeof JobStatus>
export const Job = z.object({
  id: z.number().int(), kind: z.string(), klass: z.string(), priority: z.number().int(), status: JobStatus,
  progress: z.number().int(), progress_note: z.string(), attempts: z.number().int(), max_attempts: z.number().int(),
  payload: z.record(z.string(), z.unknown()), result: z.record(z.string(), z.unknown()), error: z.string().nullable(),
  requested_by: z.string(), cancel_requested: z.boolean(), created_at: iso.nullable(), run_after: iso.nullable(),
  started_at: iso.nullable(), finished_at: iso.nullable(),
})
export type Job = z.infer<typeof Job>
export const Jobs = z.object({ available: z.boolean(), items: z.array(Job) })

export const CalibrationBand = z.object({
  band: z.enum(['low', 'medium', 'high']), n: z.number().int(), wins: z.number().int(),
  status: z.enum(['calibrated', 'uncalibrated']), win_rate: numOrNull, ci_low: numOrNull, ci_high: numOrNull,
  mean_score: numOrNull,
})
export const Calibration = z.object({
  available: z.boolean(),
  min_n: z.number().int(),
  items: z.array(z.object({
    scope: z.string(), created_at: iso, source: z.string(), n: z.number().int(), wins: z.number().int(),
    status: z.enum(['calibrated', 'uncalibrated']), bands: z.array(CalibrationBand), note: z.string(),
  })),
})
export type Calibration = z.infer<typeof Calibration>

// in-app inbox (/api/v1/notifications)
export const NotificationKind = z.enum(['opportunity', 'risk', 'provider', 'job'])
export type NotificationKind = z.infer<typeof NotificationKind>
export const Notification = z.object({
  id: z.number().int(),
  kind: NotificationKind,
  severity: z.enum(['info', 'warning', 'critical']),
  title: z.string(),
  body: z.string(),
  link: z.string().nullable(),
  entity_type: z.string().nullable(),
  entity_id: z.string().nullable(),
  created_at: z.string(),
  read_at: z.string().nullable(),
})
export type Notification = z.infer<typeof Notification>
export const Notifications = z.object({ items: z.array(Notification), unread: z.number().int() })
export type Notifications = z.infer<typeof Notifications>

// ── Paper Trading area (/paper-hub): 5-style strategy library ─────────────────────────────────
const ratio = z.number().nullable() // display-only statistics (R multiples, rates); money stays string
export const HubParam = z.object({ name: z.string(), default: num, min: num, max: num, note: z.string() })
export const ReportSummary = z.object({
  id: z.string(),
  kind: z.enum(['backtest', 'walk_forward']),
  created_at: z.string(),
  start: z.string(),
  end: z.string(),
  params: z.record(z.string(), z.string()),
  trades: z.number().int().nullable(),
  synthetic: z.boolean().nullable(),
  expectancy_r: ratio,
  profit_factor: ratio,
  net_inr: numOrNull,
  max_dd: ratio,
  avg_win_r: ratio,
  avg_loss_r: ratio,
  technical_only: z.boolean().nullable(),
  win_rate: ratio,
  win_rate_ci95: z.tuple([z.number(), z.number()]).nullable(),
  verdict: z.enum(['pass', 'fail']).nullable(),
  gate_note: z.string().nullable().optional(),
  wfe: ratio,
  pbo: ratio,
})
export type ReportSummary = z.infer<typeof ReportSummary>
export const HubPaper = z.object({
  account_id: z.string().nullable(),
  account_name: z.string().optional(),
  capital_inr: num.optional(),
  trades: z.number().int(),
  wins: z.number().int().optional(),
  win_rate: ratio.optional(),
  win_rate_ci95: z.tuple([z.number(), z.number()]).nullable().optional(),
  net_pnl_inr: num.optional(),
  best_inr: numOrNull.optional(),
  worst_inr: numOrNull.optional(),
})
export type HubPaper = z.infer<typeof HubPaper>
const HubMeta = {
  id: z.string(),
  name: z.string(),
  style: z.string(),
  timeframe: z.string(),
  decides_at_ist: z.string(),
  uses: z.array(z.string()),
  rules: z.string(),
  params: z.array(HubParam),
  paper: HubPaper,
  auto: z.record(z.string(), z.number().int()),
}
export const HubCard = z.object({
  ...HubMeta,
  backtest: ReportSummary.nullable(),
  walk_forward: ReportSummary.nullable(),
  picks_24h: z.number().int(),
})
export type HubCard = z.infer<typeof HubCard>
export const HubOverview = z.object({ as_of: z.string(), strategies: z.array(HubCard), note: z.string() })

const GateRow = z.object({ verdict: z.string() })
export const BtYear = z.object({ year: z.number().int(), trades: z.number().int(), win_rate: z.number(), expectancy_r: z.number(), net_inr: num })
export const BtTrade = z.object({
  symbol: z.string(),
  day: z.string(),
  side: z.string(),
  entry_at: z.string(),
  exit_at: z.string(),
  exit_reason: z.string(),
  entry: num,
  exit: num,
  r: num,
  net: num,
  synthetic: z.boolean(),
  reasons: z.array(z.string()),
})
export type BtTrade = z.infer<typeof BtTrade>
export const BtWindow = z.object({
  train_start: z.string(),
  train_end: z.string(),
  test_start: z.string(),
  test_end: z.string(),
  params: z.record(z.string(), z.string()),
  is_expectancy_r: ratio,
  is_trades: z.number().int(),
  oos_trades: z.number().int(),
  oos_expectancy_r: ratio,
})
export const BtLineage = z.object({
  reproducibility: z.object({
    complete: z.boolean(),
    missing: z.array(z.string()),
    caveats: z.array(z.string()),
  }),
  universe: z
    .object({
      source: z.string().optional(),
      survivorship_biased: z.boolean(),
      point_in_time: z
        .object({ days: z.number().int(), days_point_in_time: z.number().int(), days_static_fallback: z.number().int(), sha256: z.string() })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
  bars: z.object({ snapshot: z.object({ id: z.string() }).nullable().optional() }).optional(),
  execution: z
    .object({
      volume_cap: z.object({ max_participation: num, on_short: z.string(), missing_volume: z.string() }).nullable(),
      position_value: numOrNull,
      liquidity_events: z.record(z.string(), z.number().int()),
    })
    .optional(),
})
export type BtLineage = z.infer<typeof BtLineage>
export const BacktestReport = z.object({
  trades: z.number().int(),
  synthetic: z.boolean(),
  expectancy_r: ratio,
  profit_factor: ratio,
  net_inr: num,
  max_dd: z.number(),
  exits: z.record(z.string(), z.number().int()),
  years: z.array(BtYear),
  equity: z.array(z.number()),
  gates: z.object({
    passed: z.boolean().optional(),
    note: z.string().optional(),
    win_rate: ratio.optional(),
    win_rate_ci95: z.tuple([z.number(), z.number()]).nullable().optional(),
    deflated_sharpe: GateRow.optional(),
    pbo: GateRow.optional(),
    monte_carlo: GateRow.optional(),
    anti_fake: GateRow.optional(),
  }),
  walk_forward: z
    .object({ windows: z.array(BtWindow), wfe: ratio, pbo: ratio, chosen_params: z.record(z.string(), z.string()) })
    .optional(),
  coverage: z.record(z.string(), z.unknown()).optional(),
  recent_trades: z.array(BtTrade).optional(),
  // backtest-lineage.v2 (stock-market strategies/evaluate.py): only the parts the hub shows.
  // Older reports have no lineage; Milestone E adds the snapshot, point-in-time universe and
  // execution blocks (all optional here).
  lineage: BtLineage.optional(),
})
export type BacktestReport = z.infer<typeof BacktestReport>
const WithReport = ReportSummary.extend({ report: BacktestReport })
export const HubAutoTrade = z.object({
  rec_id: z.string(),
  symbol: z.string(),
  side: z.string(),
  qty: z.number().int(),
  status: z.string(),
  reason: z.string(),
  legs: z.number().int(),
  created_at: z.string(),
})
export const HubStrategy = z.object({
  ...HubMeta,
  backtest: WithReport.nullable(),
  walk_forward: WithReport.nullable(),
  history: z.array(ReportSummary),
  auto_trades: z.array(HubAutoTrade),
  picks: z.array(RecCard.extend({ strategy_id: z.string() })),
})
export type HubStrategy = z.infer<typeof HubStrategy>
export const HubBacktest = WithReport.extend({ strategy_id: z.string() })
export const HubPicks = z.object({ as_of: z.string(), items: z.array(RecCard) })

// ── Multi-agent advisor (design boards 07-11; backend /agents, /skills) ─────────────────────────
export const AGENT_IDS = ['news-trader', 'fundamental-trader', 'technical-trader', 'fundtech-trader', 'option-trader'] as const
export const AgentId = z.enum(AGENT_IDS)
export type AgentId = z.infer<typeof AgentId>
const numOrNullOpt = numOrNull.optional()
export const BookMetrics = z.object({
  n: z.number().int(),
  wins: z.number().int(),
  win_rate: numOrNull,
  expectancy_r: numOrNull,
  avg_win_r: numOrNullOpt,
  avg_loss_r: numOrNullOpt,
  profit_factor: numOrNull,
  net_pnl_inr: numOrNull,
  max_drawdown_inr: numOrNullOpt,
  sample_ok: z.boolean(),
  ci90_low_r: numOrNullOpt,
})
export type BookMetrics = z.infer<typeof BookMetrics>
const AgentStatusTxt = z.enum(['active', 'paused'])
export const AgentCard = z.object({
  agent: AgentId,
  name: z.string(),
  color: z.string(),
  about: z.string(),
  horizons: z.array(z.string()),
  instrument: z.string(),
  weight: num,
  capital_inr: num,
  status: AgentStatusTxt,
  status_reason: z.string(),
  skills_own: z.number().int(),
  skills_shared: z.number().int(),
  strategies: z.number().int(),
  paper_30d: BookMetrics,
  rank_score: numOrNull,
  signals_today: z.number().int(),
  rejected_today: z.number().int(),
  best_strategy: z.string().nullable(),
})
export type AgentCard = z.infer<typeof AgentCard>
export const Agents = z.object({
  as_of: z.string(),
  leader: z.object({ agent: z.string(), name: z.string(), about: z.string(), decisions_today: z.number().int() }),
  items: z.array(AgentCard),
  note: z.string(),
})
export const Vote = z.object({ agent: z.string(), signed: num, weight: num, source: z.string().optional() })
export const DecisionRow = z.object({
  decision_id: z.string(),
  symbol: z.string(),
  horizon: z.string(),
  votes: z.array(Vote),
  score: num,
  threshold: num,
  final: z.string(),
  size_mult: num,
  tranches: z.number().int(),
  rule: z.string(),
  reason: z.string(),
  candidate_id: z.string().nullable(),
  status: z.string(),
  rec_id: z.string().nullable(),
})
export type DecisionRow = z.infer<typeof DecisionRow>
export const Consensus = z.object({ run_id: z.string().nullable(), items: z.array(DecisionRow) })
export const AgentLeader = z.object({
  agent: AgentId,
  name: z.string(),
  agent_book: BookMetrics,
  leader_book: BookMetrics,
  by_horizon: z.record(z.string(), BookMetrics),
  rank_score: numOrNull,
  enough_trades: z.boolean(),
})
export const AgentLeaderboard = z.object({
  as_of: z.string(),
  window_days: z.number().int(),
  items: z.array(AgentLeader),
  note: z.string(),
})
const BoardBacktest = z.object({
  trades: z.number().int(),
  avg_r: z.string().nullable(),
  profit_factor: z.string().nullable(),
  max_drawdown_pct: z.string().nullable(),
  win_rate_pct: z.string().nullable(),
})
export const BoardVersion = z.object({
  version: z.number().int(),
  status: z.string(),
  validation: z.enum(['validated', 'unvalidated', 'not_trading']),
  since: z.string().nullable(),
  note: z.string(),
  params: z.record(z.string(), z.string()),
  gates_passed: z.boolean(),
  synthetic: z.boolean(),
  backtest: BoardBacktest.nullable(),
  wide: z.object({ backtest: BoardBacktest.nullable(), holds: z.boolean() }).nullable(),
  paper: z.object({
    closed: z.number().int(),
    open: z.number().int(),
    wins: z.number().int(),
    win_rate_pct: z.string().nullable(),
    avg_r: z.string().nullable(),
    net_inr: z.string().nullable(),
    last_exit_at: z.string().nullable(),
  }),
  light: z.enum(['good', 'warn', 'bad', 'wait', 'idle']),
  reading: z.string(),
})
export type BoardVersion = z.infer<typeof BoardVersion>
const BoardScan = z.object({ at: z.string().nullable(), ideas: z.number().int(), taken: z.number().int() })
export const BoardDecision = z.object({
  strategy_id: z.string(),
  current: z.number().int(),
  version: z.number().int(),
  status: z.string(),
  code: z.string(),
  text: z.string(),
})
export type BoardDecision = z.infer<typeof BoardDecision>
export const Scoreboard = z.object({
  as_of: z.string(),
  items: z.array(
    z.object({
      strategy_id: z.string(),
      agent: z.string(),
      agent_name: z.string(),
      horizon: z.string(),
      instrument: z.string(),
      timeframe: z.string(),
      versions: z.array(BoardVersion),
    }),
  ),
  decisions: z.array(BoardDecision),
  loop: z.object({
    scans: z.object({ intraday: BoardScan, daily: BoardScan }),
    option_chain: z.object({ last_at: z.string().nullable(), rows_today: z.number().int() }),
  }),
  totals: z.object({
    strategies_on_paper: z.number().int(),
    closed_trades: z.number().int(),
    open_trades: z.number().int(),
    net_inr: z.string().nullable(),
  }),
  rules: z.object({ min_trades: z.number().int(), min_days: z.number().int() }),
})
export type Scoreboard = z.infer<typeof Scoreboard>
export const VersionRow = z.object({
  version: z.number().int(),
  status: z.string(),
  status_note: z.string(),
  status_at: z.string().nullable(),
  params: z.record(z.string(), z.union([z.string(), z.number()])),
  backtest_pf: z.union([z.number(), z.string()]).nullable().optional(),
  oos_pf: z.union([z.number(), z.string()]).nullable().optional(),
  max_dd_pct: z.union([z.number(), z.string()]).nullable().optional(),
  gate6: z.object({ passed: z.boolean(), reasons: z.array(z.string()) }).passthrough().nullable().optional(),
  passed_backtest_gates: z.boolean(),
})
export const AgentStrategy = z.object({
  strategy_id: z.string(),
  horizon: z.string(),
  instrument: z.string(),
  timeframe: z.string(),
  versions: z.array(VersionRow),
  stage: z.string(),
  paper: BookMetrics.nullable(),
})
export type AgentStrategy = z.infer<typeof AgentStrategy>
export const Workspace = z.object({
  agent: AgentId,
  name: z.string(),
  about: z.string(),
  color: z.string(),
  horizons: z.array(z.string()),
  instrument: z.string(),
  weight: num,
  capital_inr: num,
  status: AgentStatusTxt,
  status_reason: z.string(),
  skills_own: z.array(z.object({ id: z.string(), version: z.number().int(), summary: z.string() })),
  skills_shared: z.array(z.object({ id: z.string(), version: z.number().int() })),
  knowledge: z.array(z.string()),
  strategies: z.array(AgentStrategy),
  signals_today: z.number().int(),
  rejected_today: z.number().int(),
  last_candidate: z.record(z.string(), z.unknown()).nullable(),
  improvement_log: z.array(z.object({ at: z.string(), kind: z.string(), target: z.string(), text: z.string(), status: z.string() })),
})
export type Workspace = z.infer<typeof Workspace>
export const Skills = z.object({
  total: z.number().int(),
  groups: z.record(z.string(), z.number().int()),
  items: z.array(
    z.object({
      id: z.string(),
      group: z.string(),
      version: z.number().int(),
      summary: z.string(),
      knowledge: z.array(z.string()),
      used_by: z.array(z.string()),
    }),
  ),
  rules: z.array(z.string()),
})
export const Factory = z.object({
  as_of: z.string(),
  split: z.record(z.string(), z.tuple([z.string(), z.string()])),
  test_window_reads_quarter: z.number().int(),
  matrix: z.array(
    z.object({
      agent: AgentId,
      name: z.string(),
      cells: z.record(
        z.string(),
        z.object({ n: z.number().int(), best_stage: z.string().nullable(), best_oos_pf: numOrNull, strategies: z.array(z.string()) }),
      ),
    }),
  ),
  promotion_queue: z.array(
    z.object({
      strategy_id: z.string(),
      agent: z.string(),
      version: z.number().int(),
      gate6: z.object({ passed: z.boolean(), reasons: z.array(z.string()) }).passthrough().nullable().optional(),
      paper: BookMetrics.nullable(),
    }),
  ),
  gates: z.array(z.object({ gate: z.string(), rule: z.string() })),
  drift: z.array(z.object({ strategy_id: z.string(), agent: z.string(), version: z.number().int(), note: z.string(), at: z.string().nullable() })),
  registry_size: z.number().int(),
})
export type Factory = z.infer<typeof Factory>
export const Research = z.object({
  items: z.array(
    z.object({
      id: z.number().int(),
      agent: z.string(),
      horizon: z.string().nullable(),
      text: z.string(),
      status: z.string(),
      result: z.string(),
      created_at: z.string(),
    }),
  ),
})

// ── Manual research sessions (GET/POST /research/sessions) ───────────────────────────────────
export const ResearchStatus = z.enum(['queued', 'running', 'cancelling', 'completed', 'partial', 'failed', 'cancelled'])
export type ResearchStatus = z.infer<typeof ResearchStatus>
export const StageStatus = z.enum(['pending', 'queued', 'running', 'completed', 'failed', 'skipped', 'cancelled'])
export type StageStatus = z.infer<typeof StageStatus>
const ResearchSummary = z.object({
  data_day: z.string(),
  agents_completed: z.number().int(),
  agents_total: z.number().int(),
  candidates: z.number().int(),
  decisions: z.number().int(),
  published: z.number().int(),
  vetoed: z.number().int(),
  agent_book: z.number().int(),
  ideas: z.number().int(),
  ideas_by_status: z.record(z.string(), z.number().int()),
  warnings: z.array(z.string()),
  note: z.string(),
})
export const ResearchHead = z.object({
  id: z.uuid(),
  status: ResearchStatus,
  trigger: z.string(),
  phase: z.string(),
  phase_label: z.string(),
  session_day: z.string(),
  calendar_note: z.string(),
  progress: z.number().int().min(0).max(100),
  run_id: z.string().nullable(),
  created_at: z.string(),
  started_at: z.string().nullable(),
  finished_at: z.string().nullable(),
  error: z.string(),
  summary: z.union([ResearchSummary, z.strictObject({})]), // empty until the session closes
  can_cancel: z.boolean(),
  can_retry: z.boolean(),
})
export type ResearchHead = z.infer<typeof ResearchHead>
export const ResearchCurrent = z.object({
  session: ResearchHead.nullable(),
  worker_alive: z.boolean(),
  market: z.object({
    phase: z.string(),
    label: z.string(),
    session_day: z.string(),
    calendar_note: z.string(),
    watchlist_reason: z.string(),
  }),
})
export type ResearchCurrent = z.infer<typeof ResearchCurrent>
export const ResearchHistory = z.object({ items: z.array(ResearchHead) })
export const ResearchStarted = z.object({ id: z.uuid(), created: z.boolean(), worker_alive: z.boolean() })

const Num = z.number().nullable().optional()
const RegimeStats = z.looseObject({ trades: z.number().int(), win_rate: Num, expectancy_r: Num })
export const ExtendedMetrics = z.looseObject({
  return_pct: Num,
  sharpe_annual: Num,
  sortino_annual: Num,
  recovery_factor: Num,
  reward_risk: Num,
  max_losing_streak: Num,
  avg_holding_days: Num,
  exposure_pct: Num,
  regimes: z.record(z.string(), RegimeStats).optional(),
  benchmark: z.looseObject({ return_pct: Num, max_drawdown_pct: Num }).nullable().optional(),
})
export const BacktestBrief = z.looseObject({
  trades: z.number().int().optional(),
  win_rate: Num,
  win_rate_ci95: z.tuple([z.number(), z.number()]).nullable().optional(),
  expectancy_r: Num,
  profit_factor: Num,
  max_drawdown_pct: Num,
  deflated_sharpe: z.looseObject({ verdict: z.string(), value: Num, min: Num }).nullable().optional(),
  extended: ExtendedMetrics.nullable().optional(),
})
export type BacktestBrief = z.infer<typeof BacktestBrief>
export const ResearchTest = z.object({
  strategy_id: z.string(),
  version: z.number().int(),
  params: z.record(z.string(), z.unknown()),
  version_status: z.string(),
  passed: z.boolean(),
  reasons: z.array(z.string()),
  notes: z.array(z.string()),
  in_sample: BacktestBrief,
  out_of_sample: BacktestBrief,
  periods: z.record(z.string(), z.unknown()),
  walk_forward: z.record(z.string(), z.unknown()),
  evaluated_at: z.string().nullable(),
})
const Bias = z.enum(['bull', 'bear', 'neutral'])
export const ResearchAgent = z.object({
  agent: z.string(),
  name: z.string(),
  about: z.string(),
  status: StageStatus,
  task: z.string(),
  error: z.string(),
  model: z.string(),
  symbols: z.array(z.string()),
  sources: z.array(z.string()),
  candidates: z.number().int(),
  evidence_count: z.number().int().nullable(),
  confidence: z.enum(['low', 'medium', 'high']).nullable(),
  market_view: z.string(),
  views: z.array(
    z.object({ symbol: z.string(), bias: Bias, strength: z.string(), horizon: z.string(), evidence_ids: z.array(z.string()), why: z.string() }),
  ),
  reviews: z.array(z.object({ candidate_id: z.string(), keep: z.boolean(), bias: Bias, strength: z.string(), why: z.string() })),
  risks: z.array(z.string()),
  missing_data: z.array(z.string()),
  checks: z.array(z.string()),
  ideas: z.number().int(),
  backtests_passed: z.number().int(),
  backtests_failed: z.number().int(),
  started_at: z.string().nullable(),
  finished_at: z.string().nullable(),
})
export type ResearchAgent = z.infer<typeof ResearchAgent>
export const ResearchModel = z.object({
  provider: z.string(),
  model: z.string(),
  roles: z.array(z.string()),
  available: z.boolean().nullable(),
  free: z.boolean().nullable(),
  context_length: z.number().int().nullable(),
  structured_output: z.boolean().nullable(),
  tool_calls: z.boolean().nullable(),
  requests: z.number().int(),
  error_rate: z.number().nullable(),
  avg_latency_ms: z.number().nullable(),
  tokens: z.number().int(),
})
const Written = { model: z.string(), requests: z.number().int(), tokens: z.number().int(), checks: z.array(z.string()) }
export const ResearchDetail = ResearchHead.extend({
  stages: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      agent: z.string(),
      status: StageStatus,
      note: z.string(),
      error: z.string(),
      attempt: z.number().int(),
      started_at: z.string().nullable(),
      finished_at: z.string().nullable(),
    }),
  ),
  checks: z.array(z.object({ name: z.string(), status: z.enum(['ok', 'warn', 'fail']), detail: z.string() })),
  agents: z.array(ResearchAgent),
  candidates: z.array(
    z.object({
      candidate_id: z.string(),
      agent: z.string(),
      symbol: z.string(),
      strategy_id: z.string(),
      strategy_version: z.number().int(),
      version_status: z.string(),
      horizon: z.string(),
      side: z.string(),
      entry: z.string().nullable(),
      stop_loss: z.string().nullable(),
      targets: z.array(z.string().nullable()),
      reasons: z.array(z.string()),
    }),
  ),
  decisions: z.array(
    z.object({
      decision_id: z.string(),
      symbol: z.string(),
      horizon: z.string(),
      final: z.string(),
      status: z.string(),
      score: z.string(),
      threshold: z.string(),
      reason: z.string(),
      rec_id: z.string().nullable(),
      votes: z.array(z.looseObject({ agent: z.string(), signed: z.string() })),
    }),
  ),
  paper_trades: z.array(
    z.object({
      rec_id: z.string(),
      symbol: z.string(),
      strategy_id: z.string(),
      strategy_version: z.number().int().nullable(),
      agent: z.string().nullable(),
      published: z.boolean(),
      status: z.string(),
      entry_price: z.string().nullable(),
      exit_reason: z.string().nullable(),
      net_pnl: z.string().nullable(),
    }),
  ),
  watchlist_reason: z.string(),
  hypotheses: z.array(
    z.object({
      id: z.number().int(),
      agent: z.string(),
      kind: z.string(),
      strategy_id: z.string(),
      version: z.number().int().nullable(),
      params: z.record(z.string(), z.unknown()),
      text: z.string(),
      status: z.string(),
      reason: z.string(),
      trial_no: z.number().int(),
      result: ResearchTest.nullable(),
    }),
  ),
  review: z
    .object({
      overall: z.string(),
      findings: z.array(z.object({ hypothesis_id: z.number().int(), reading: z.string(), concerns: z.array(z.string()) })),
      paper_note: z.string(),
      next_questions: z.array(z.string()),
      ...Written,
    })
    .nullable(),
  advisor: z
    .object({
      headline: z.string(),
      summary: z.string(),
      agreements: z.array(z.string()),
      disagreements: z.array(z.string()),
      risks: z.array(z.string()),
      ...Written,
    })
    .nullable(),
  awaiting_approval: z.array(z.object({ strategy_id: z.string(), version: z.number().int(), agent: z.string().nullable() })),
  llm: z.object({ requests: z.number().int(), limit: z.number().int(), failed: z.number().int(), tokens: z.number().int(), models: z.array(z.string()) }),
  models: z.array(ResearchModel),
})
export type ResearchDetail = z.infer<typeof ResearchDetail>
export const ResearchEvents = z.object({
  items: z.array(z.object({ id: z.number().int(), at: z.string(), stage: z.string(), level: z.string(), message: z.string() })),
})
