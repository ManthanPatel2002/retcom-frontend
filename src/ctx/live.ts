// One WebSocket per tab: live quotes (all tokens any component asks for) + account events/funds.
// Reconnects with backoff; on 4001 (access token expired) refreshes the session first.
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import { tryRefresh } from '../lib/http'
import { type Funds, type IndexRow, type SystemStatus, type Tick, type UiEvent, WsMessage } from '../lib/schemas'

export type SubChannel = 'system' | 'indices' | 'agent' | 'recs' | 'alerts' | 'jobs'
export interface TimedEvent {
  ts: string
  data: UiEvent
}
const EVENT_BUFFER = 50

type Listener = () => void

export class LiveStore {
  quotes = new Map<string, Tick>()
  funds = new Map<string, Funds>()
  system: SystemStatus | null = null
  systemAt: string | null = null
  indices = new Map<string, IndexRow>() // key: "<group>:<KEY>"
  events = new Map<SubChannel, TimedEvent[]>()
  version = 0
  eventVersion = 0
  private listeners = new Set<Listener>()
  private wanted = new Map<string, number>()
  private channels = new Map<SubChannel, number>()
  private ws: WebSocket | null = null
  private account: string | null = null
  private stopped = false
  private backoff = 1000
  status: 'connecting' | 'live' | 'offline' = 'connecting'

  subscribe = (l: Listener) => {
    this.listeners.add(l)
    return () => {
      this.listeners.delete(l)
    }
  }
  snapshot = () => this.version
  private emit() {
    this.version++
    for (const l of this.listeners) l()
  }

  want(tokens: string[]): () => void {
    for (const t of tokens) this.wanted.set(t, (this.wanted.get(t) ?? 0) + 1)
    this.sendTokens()
    return () => {
      for (const t of tokens) {
        const n = (this.wanted.get(t) ?? 1) - 1
        if (n <= 0) this.wanted.delete(t)
        else this.wanted.set(t, n)
      }
      this.sendTokens()
    }
  }

  /** Reference-counted channel subscription; returns the release function. */
  sub(ch: SubChannel): () => void {
    const n = this.channels.get(ch) ?? 0
    this.channels.set(ch, n + 1)
    if (n === 0) this.send({ op: 'sub', ch })
    return () => {
      const left = (this.channels.get(ch) ?? 1) - 1
      if (left <= 0) {
        this.channels.delete(ch)
        this.send({ op: 'unsub', ch })
      } else this.channels.set(ch, left)
    }
  }

  private send(msg: object) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg))
  }

  setAccount(id: string | null) {
    this.account = id
    if (id && this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ op: 'account', account_id: id }))
  }

  private sendTokens() {
    if (this.ws?.readyState === WebSocket.OPEN) {
      const tokens = [...this.wanted.keys()].slice(0, 200)
      this.ws.send(JSON.stringify({ op: 'quotes', tokens }))
    }
  }

  start() {
    this.stopped = false
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${proto}://${location.host}/api/v1/ws`)
    this.ws = ws
    this.status = 'connecting'
    this.emit()
    ws.onopen = () => {
      this.backoff = 1000
      this.status = 'live'
      this.sendTokens()
      this.setAccount(this.account)
      for (const ch of this.channels.keys()) this.send({ op: 'sub', ch })
      this.emit()
    }
    ws.onmessage = (ev: MessageEvent<string>) => {
      let raw: unknown
      try {
        raw = JSON.parse(ev.data)
      } catch {
        return
      }
      const parsed = WsMessage.safeParse(raw)
      if (!parsed.success) return
      const msg = parsed.data
      if ('ch' in msg) {
        if (msg.ch === 'quotes') for (const [k, v] of Object.entries(msg.data)) this.quotes.set(k, v)
        else if (msg.ch === 'funds') this.funds.set(msg.account_id, msg.data)
        else if (msg.ch === 'system') {
          this.system = msg.data
          this.systemAt = msg.ts
        } else if (msg.ch === 'indices') {
          for (const r of msg.data) this.indices.set(`${r.group ?? 'headline'}:${r.key}`, r)
        } else if (msg.ch === 'account') this.eventVersion++
        else {
          const buf = [{ ts: msg.ts, data: msg.data }, ...(this.events.get(msg.ch) ?? [])]
          this.events.set(msg.ch, buf.slice(0, EVENT_BUFFER))
        }
        this.emit()
      }
    }
    ws.onclose = async (ev) => {
      this.ws = null
      this.status = 'offline'
      this.emit()
      if (this.stopped) return
      if (ev.code === 4001 || ev.code === 1008) await tryRefresh()
      setTimeout(() => !this.stopped && this.start(), this.backoff)
      this.backoff = Math.min(this.backoff * 2, 30_000)
    }
  }

  stop() {
    this.stopped = true
    this.ws?.close()
  }
}

export const LiveCtx = createContext<LiveStore | null>(null)

function useStore(): LiveStore {
  const s = useContext(LiveCtx)
  if (!s) throw new Error('LiveProvider missing')
  return s
}

/** Live quotes for tokens (re-renders on any quote change; cheap for our sizes). */
export function useQuotes(tokens: string[]): Map<string, Tick> {
  const s = useStore()
  const key = tokens.join(',')
  useEffect(() => s.want(key ? key.split(',') : []), [s, key])
  useSyncExternalStore(s.subscribe, s.snapshot)
  return s.quotes
}

export function useLiveFunds(account: string | null): Funds | undefined {
  const s = useStore()
  useSyncExternalStore(s.subscribe, s.snapshot)
  return account ? s.funds.get(account) : undefined
}

/** Increments whenever the engine reports an order/fill/ledger event for the account. */
export function useEventVersion(): number {
  const s = useStore()
  const [v, setV] = useState(s.eventVersion)
  const sync = useCallback(() => setV(s.eventVersion), [s])
  useEffect(() => s.subscribe(sync), [s, sync])
  return v
}

export function useLiveStatus(): LiveStore['status'] {
  const s = useStore()
  useSyncExternalStore(s.subscribe, s.snapshot)
  return s.status
}

/** Subscribe to a server channel while the component is mounted. */
export function useChannel(ch: SubChannel): void {
  const s = useStore()
  useEffect(() => s.sub(ch), [s, ch])
}

export function useLiveSystem(): { data: SystemStatus | null; at: string | null } {
  const s = useStore()
  useChannel('system')
  useSyncExternalStore(s.subscribe, s.snapshot)
  return { data: s.system, at: s.systemAt }
}

/** Live index rows pushed by the server (merged over the REST snapshot by the caller). */
export function useLiveIndices(): Map<string, IndexRow> {
  const s = useStore()
  useChannel('indices')
  useSyncExternalStore(s.subscribe, s.snapshot)
  return s.indices
}

export function useLiveEvents(ch: Exclude<SubChannel, 'system' | 'indices'>): TimedEvent[] {
  const s = useStore()
  useChannel(ch)
  useSyncExternalStore(s.subscribe, s.snapshot)
  return s.events.get(ch) ?? []
}
