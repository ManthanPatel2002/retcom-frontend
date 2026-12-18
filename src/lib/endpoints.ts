// Nakshatra UI endpoints (system, market, advisor, strategies, ...). Every response is zod-checked.
import { z } from 'zod'
import { call, json } from './http'
import * as S from './schemas'

export const ui = {
  agents: () => call(S.Agents, '/agents'),
  agentLeaderboard: (days = 30) => call(S.AgentLeaderboard, `/agents/leaderboard?window_days=${days}`),
  consensus: () => call(S.Consensus, '/agents/consensus'),
  agentFactory: () => call(S.Factory, '/agents/factory'),
  workspace: (id: S.AgentId) => call(S.Workspace, `/agents/${encodeURIComponent(id)}`),
  skills: () => call(S.Skills, '/skills'),
  research: () => call(S.Research, '/agents/research/list'),
  setAgentStatus: (id: S.AgentId, status: 'active' | 'paused', reason: string) =>
    call(z.record(z.string(), z.unknown()), `/agents/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      ...json({ status, reason }),
    }),
  promote: (sid: string, version: number, to: 'paper' | 'approved' | 'retired' | 'suspended', note: string) =>
    call(z.object({ strategy_id: z.string(), version: z.number().int(), status: z.string() }), `/agents/strategies/${encodeURIComponent(sid)}/promotion`, {
      method: 'POST',
      ...json({ version, to, note }),
    }),
  addResearch: (agent: S.AgentId, text: string) =>
    call(z.object({ id: z.number().int(), status: z.string() }), '/agents/research', { method: 'POST', ...json({ agent, text }) }),
  system: () => call(S.SystemStatus, '/system/status'),
  marketStatus: () => call(S.MarketStatus, '/market/status'),
  indices: () => call(S.IndexPayload, '/market/indices'),
  sectors: () => call(S.IndexPayload, '/market/sectors'),
  movers: (n = 5) => call(S.Movers, `/market/movers?n=${n}`),
  screener: () => call(S.Screener, '/market/screener'),
  settings: () => call(S.UserSettings, '/settings'),
  saveSettings: (body: { risk: S.RiskPrefs; notifications: S.NotifyPrefs }) =>
    call(S.UserSettings, '/settings', { method: 'PUT', ...json(body) }),
  alerts: () => call(S.Alerts, '/alerts'),
  autoPaper: () => call(S.AutoPaper, '/auto-paper'),
  hubOverview: () => call(S.HubOverview, '/paper-hub/overview'),
  hubStrategy: (id: string) => call(S.HubStrategy, `/paper-hub/strategies/${encodeURIComponent(id)}`),
  hubBacktest: (id: string) => call(S.HubBacktest, `/paper-hub/backtests/${encodeURIComponent(id)}`),
  hubPicks: (hours = 24) => call(S.HubPicks, `/paper-hub/picks?hours=${hours}`),
  pushKey: () => call(S.PushKey, '/push/key'),
  pushSubscribe: (body: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    call(z.undefined(), '/push/subscriptions', { method: 'POST', ...json(body) }),
  pushUnsubscribe: (endpoint: string) =>
    call(z.undefined(), '/push/unsubscribe', { method: 'POST', ...json({ endpoint }) }),
  pushTest: () => call(z.object({ sent: z.number().int() }), '/push/test', { method: 'POST' }),
  addAlert: (body: { token: string; op: 'above' | 'below'; price: string; note: string }) =>
    call(S.AlertRule, '/alerts/rules', { method: 'POST', ...json(body) }),
  deleteAlert: (id: number) => call(z.undefined(), `/alerts/rules/${id}`, { method: 'DELETE' }),
  notifications: (kind?: S.NotificationKind, unread = false) => {
    const p = new URLSearchParams({ limit: '50' })
    if (kind) p.set('kind', kind)
    if (unread) p.set('unread', 'true')
    return call(S.Notifications, `/notifications?${p.toString()}`)
  },
  markNotificationsRead: (body: { ids: number[] } | { all: true }) =>
    call(z.object({ updated: z.number().int() }), '/notifications/read', { method: 'POST', ...json(body) }),
  deleteNotification: (id: number) => call(z.undefined(), `/notifications/${id}`, { method: 'DELETE' }),

  recs: (style?: S.RecStyle, scope: 'live' | 'all' = 'live', limit = 30, agent?: S.AgentId, book: 'leader' | 'agent' | 'all' = 'leader') =>
    call(
      S.RecList,
      `/advisor/recommendations?scope=${scope}&limit=${limit}&book=${book}${style ? `&style=${style}` : ''}${agent ? `&agent=${agent}` : ''}`,
    ),
  recSummary: () => call(S.RecSummary, '/advisor/recommendations/summary'),
  rec: (id: string) => call(S.RecDetail, `/advisor/recommendations/${encodeURIComponent(id)}`),
  activity: (limit = 20) => call(S.Activity, `/advisor/activity?limit=${limit}`),
  performance: (windowDays?: number) =>
    call(S.Performance, `/advisor/performance${windowDays ? `?window_days=${windowDays}` : ''}`),
  riskToday: () => call(S.RiskToday, '/advisor/risk/today'),
  overlays: (symbol: string) => call(S.Overlays, `/advisor/overlays/${encodeURIComponent(symbol)}`),
  regime: () => call(S.Regime, '/advisor/regime'),
  vetoes: (limit = 20) => call(S.Vetoes, `/advisor/vetoes?limit=${limit}`),

  candles: (token: string, tf: S.Tf, days: number) =>
    call(S.CandleSeries, `/market/candles/${encodeURIComponent(token)}?tf=${tf}&days=${days}`),
  leaderboard: () => call(S.Leaderboard, '/strategies/leaderboard'),
  news: (params: { limit?: number; impact?: string; symbol?: string; sector?: string } = {}) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (v !== undefined) q.set(k, String(v))
    return call(S.NewsList, `/news?${q.toString()}`)
  },
  calendar: (days = 14) => call(S.CalendarList, `/news/calendar?days=${days}`),
  brokerHoldings: () => call(S.BrokerHoldings, '/broker/holdings'),
  registry: () => call(S.Registry, '/strategies/registry'),
  changes: (limit = 30) => call(S.Changes, `/strategies/changes?limit=${limit}`),
  backtestState: () => call(S.BacktestState, '/strategies/backtest'),
  backtest: (step = 5) => call(S.JobStart, '/strategies/backtest', { method: 'POST', ...json({ step }) }),
  swingParams: () => call(S.SwingParamsState, '/strategies/swing/params'),
  propose: (body: { hypothesis: string; params: Record<string, string | number> }) =>
    call(S.ProposalOut, '/strategies/proposals', { method: 'POST', ...json(body) }),
  backtestChange: (id: number) => call(S.JobStart, `/strategies/changes/${id}/backtest`, { method: 'POST' }),
  changeBacktestState: () => call(S.ChangeBacktestState, '/strategies/changes/backtest'),
  decideChange: (id: number, decision: 'accept' | 'reject') =>
    call(S.DecisionOut, `/strategies/changes/${id}/decision`, { method: 'POST', ...json({ decision }) }),
  journal: (account: string, days = 90) => call(S.Journal, `/accounts/${encodeURIComponent(account)}/journal?days=${days}`),
  askQuota: () => call(S.AskQuota, '/advisor/ask/quota'),
  scanState: () => call(S.ScanState, '/advisor/scan'),
  scan: (style: 'swing' | 'long_term') => call(S.ScanStart, '/advisor/scan', { method: 'POST', ...json({ style }) }),
}
