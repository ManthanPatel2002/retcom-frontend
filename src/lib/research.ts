// Pure helpers for the manual research screens: button state, polling pace, labels and numbers.
// Nothing here estimates a value: progress and results come from the server as they are.
import type { BacktestBrief, ResearchCurrent, ResearchHead, ResearchStatus } from './schemas'

const LIVE: ReadonlySet<ResearchStatus> = new Set(['queued', 'running', 'cancelling'])
export const isLive = (s: ResearchStatus | undefined): boolean => s !== undefined && LIVE.has(s)
/** Poll often only while a session runs. */
export const pollMs = (s: ResearchStatus | undefined): number => (isLive(s) ? 3_000 : 60_000)

export interface StartState {
  text: string
  disabled: boolean
  note: string
  tone: '' | 'warn' | 'bad'
}

/** What the Start Researching button says for each server state. */
export function startState(c: ResearchCurrent | undefined, isAdmin: boolean, sending: boolean): StartState {
  const st = c?.session?.status
  const worker = c && !c.worker_alive ? 'The background worker is not running, so research waits until it starts.' : ''
  if (sending) return { text: 'Starting…', disabled: true, note: '', tone: '' }
  if (c?.session && isLive(st)) {
    return {
      text: st === 'cancelling' ? 'Stopping…' : `Researching… ${c.session.progress}%`,
      disabled: true,
      note: worker,
      tone: worker ? 'bad' : '',
    }
  }
  const text = st === undefined ? 'Start researching' : 'Start new research'
  if (!isAdmin) return { text, disabled: true, note: 'Only an admin can start research.', tone: '' }
  if (!c) return { text, disabled: true, note: '', tone: '' }
  if (worker) return { text, disabled: false, note: worker, tone: 'bad' }
  if (c.market.watchlist_reason) return { text, disabled: false, note: c.market.watchlist_reason, tone: 'warn' }
  return { text, disabled: false, note: '', tone: '' }
}

export const STATUS_TEXT: Record<ResearchStatus, string> = {
  queued: 'waiting to start',
  running: 'running',
  cancelling: 'stopping',
  completed: 'completed',
  partial: 'completed with gaps',
  failed: 'failed',
  cancelled: 'cancelled',
}

export function tone(s: string): string {
  if (s === 'completed' || s === 'passed' || s === 'ok') return 'ok'
  if (s === 'failed' || s === 'fail') return 'bad'
  if (s === 'running' || s === 'queued' || s === 'testing') return 'purple'
  if (s === 'partial' || s === 'cancelling' || s === 'skipped' || s === 'warn') return 'warn'
  return ''
}

export const pct = (v: number | null | undefined): string => (v === null || v === undefined ? '–' : `${(v * 100).toFixed(0)}%`)
export const num = (v: number | null | undefined, digits = 2, unit = ''): string =>
  v === null || v === undefined ? '–' : `${v.toFixed(digits)}${unit}`

/** Win rate never stands alone: always with its sample size and 95% range. */
export function winRateText(b: BacktestBrief): string {
  if (!b.trades) return 'no trades'
  const ci = b.win_rate_ci95
  return `${pct(b.win_rate)} of ${b.trades} trades${ci ? ` (95% range ${pct(ci[0])}–${pct(ci[1])})` : ''}`
}

export function summaryLine(h: ResearchHead): string {
  const s = h.summary
  if (!('candidates' in s)) return ''
  return `${s.agents_completed}/${s.agents_total} agents · ${s.candidates} candidates · ${s.published} sent to paper · ${s.ideas} ideas`
}
