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

export const Funds = z.record(z.string(), z.string())
export type Funds = z.infer<typeof Funds>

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
})
export type Chain = z.infer<typeof Chain>

export const Payoff = z.object({
  net_premium: num,
  max_profit: numOrNull,
  max_loss: numOrNull,
  breakevens: z.array(num),
  risk_reward: numOrNull,
  points: z.array(z.tuple([num, num])),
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

export const EngineEvent = z.object({
  kind: z.string(),
  ts: z.string(),
  account_id: z.string(),
  data: z.record(z.string(), z.unknown()),
})

export const WsMessage = z.union([
  z.object({ ch: z.literal('quotes'), data: z.record(z.string(), Tick) }),
  z.object({ ch: z.literal('funds'), account_id: z.string(), data: Funds }),
  z.object({ ch: z.literal('account'), data: EngineEvent }),
  z.object({ error: z.string() }),
])
export type WsMessage = z.infer<typeof WsMessage>
