// App shell: sidebar (nav + agent status), top bar (IST date, greeting, search, Paper/Live, alerts, sync).
import { Notifier } from './Notifier'
import { type ReactNode, useState } from 'react'
import { NavLink } from 'react-router'
import { useLiveEvents, useLiveStatus } from '../ctx/live'
import { useSession } from '../ctx/session'
import { useAdvisorBadge } from '../lib/advisor-hooks'
import { useNow, useSystem } from '../lib/hooks'
import { marketLine } from '../lib/format'
import { ago, greeting, istDateLine, istHm } from '../lib/time'
import { GlobalSearch } from './GlobalSearch'
import { Icon, type IconName, Logo } from './icons'

interface NavItem {
  to: string
  label: string
  icon: IconName
  badge?: boolean
}

const PRIMARY: NavItem[] = [
  { to: '/', label: 'Command Center', icon: 'grid' },
  { to: '/advisor', label: 'AI Advisor', icon: 'spark', badge: true },
  { to: '/research', label: 'Research', icon: 'search' },
  { to: '/chat', label: 'Advisor Chat', icon: 'spark' },
  { to: '/agents', label: 'AI Agents', icon: 'grid' },
  { to: '/scoreboard', label: 'Scoreboard', icon: 'bars' },
  { to: '/factory', label: 'Strategy Factory', icon: 'bars' },
  { to: '/scanner', label: 'Market Scanner', icon: 'search' },
  { to: '/explore', label: 'Market Explorer', icon: 'compass' },
  { to: '/chain', label: 'Option Chain', icon: 'chain' },
  { to: '/paper', label: 'Paper Trading', icon: 'paper' },
]
const SECONDARY: NavItem[] = [
  { to: '/screener', label: 'Screener', icon: 'search' },
  { to: '/watchlist', label: 'Watchlist', icon: 'star' },
  { to: '/portfolio', label: 'Portfolio', icon: 'pie' },
  { to: '/analytics', label: 'Analytics & Reports', icon: 'bars' },
  { to: '/news', label: 'News & Insights', icon: 'news' },
  { to: '/alerts', label: 'Alerts', icon: 'bell' },
  { to: '/providers', label: 'Data Providers', icon: 'chain' },
  { to: '/system', label: 'System Health', icon: 'cog' },
  { to: '/skills', label: 'Skills Library', icon: 'news' },
  { to: '/architecture', label: 'How it works', icon: 'compass' },
  { to: '/settings', label: 'Settings & Broker', icon: 'cog' },
]

function NavRow({ item, badge }: { item: NavItem; badge: number }) {
  return (
    <NavLink to={item.to} end={item.to === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
      <Icon name={item.icon} />
      <span className="label-text">{item.label}</span>
      {item.badge && badge > 0 && <span className="badge solid-red">{badge}</span>}
    </NavLink>
  )
}

function AgentCard() {
  const { data } = useSystem()
  const ws = useLiveStatus()
  const now = useNow(1000)
  if (!data) {
    return (
      <div className="agent-card">
        <div className="lbl" style={{ color: 'var(--lavender)' }}>Agent status</div>
        <div className="small-text muted" style={{ marginTop: 8 }}>Connecting…</div>
      </div>
    )
  }
  const run = data.advisor.last_run
  const running = run?.status === 'running'
  const feed = data.feed
  const dot = !data.advisor.available ? 'down' : running ? 'live' : run ? 'wait' : 'down'
  return (
    <div className="agent-card">
      <div className="lbl" style={{ color: 'var(--lavender)' }}>Agent status</div>
      <div className="row" style={{ marginTop: 8, fontSize: 13, fontWeight: 600 }}>
        <span className={`dot ${dot}`} />
        {!data.advisor.available
          ? 'Advisor DB not set up'
          : running
            ? `Running ${run.type} · ${feed.subscribed.toLocaleString('en-IN')} symbols`
            : run
              ? `Idle · last ${run.type} ${run.status}`
              : 'No advisor run yet'}
      </div>
      <div className="small-text muted" style={{ marginTop: 4 }}>
        Last tick {ago(feed.last_tick, now)} · WebSocket {ws}
      </div>
    </div>
  )
}

function SyncPill() {
  const { data } = useSystem()
  const ws = useLiveStatus()
  if (!data) return <div className="sync"><span className="dot wait" />Connecting…</div>
  const f = data.feed.state
  const dot = ws !== 'live' ? 'down' : f === 'live' || f === 'replay' ? 'live' : f === 'stale' ? 'stale' : f === 'down' && data.market.is_live ? 'down' : 'wait'
  const text = ws !== 'live' ? 'Reconnecting…' : f === 'idle' ? 'Feed idle' : f === 'down' ? 'Feed offline' : f === 'stale' ? 'Feed stale' : 'Live'
  return (
    <div className="sync" title={marketLine(data.market)}>
      <span className={`dot ${dot}`} />
      {text}
      {f === 'replay' && <span className="chip-replay">REPLAY</span>}
    </div>
  )
}

function AlertsBell() {
  const events = useLiveEvents('alerts')
  const [open, setOpen] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <button className="icon-btn" aria-label={`Alerts (${events.length})`} onClick={() => setOpen((o) => !o)}>
        <Icon name="bell" />
        {events.length > 0 && <span className="badge solid-red">{events.length}</span>}
      </button>
      {open && (
        <div className="popover" style={{ left: 'auto', right: 0, width: 320 }}>
          {events.length === 0 ? (
            <div className="item muted">No alerts in this session.</div>
          ) : (
            events.map((e, i) => (
              <div key={i} className="item">
                <span className="grow">{String(e.data.text ?? e.data.type ?? 'alert')}</span>
                <span className="asof">{istHm(e.ts)}</span>
              </div>
            ))
          )}
          <NavLinkClose to="/alerts" onClick={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}

function NavLinkClose({ to, onClick }: { to: string; onClick: () => void }) {
  return (
    <NavLink to={to} className="item" onClick={onClick} style={{ color: 'var(--lavender)' }}>
      Manage alerts →
    </NavLink>
  )
}

function ModeToggle() {
  return (
    <div className="mode-toggle" role="group" aria-label="Trading mode">
      <button className="on" aria-pressed="true">Paper</button>
      <button disabled title="Live trading is coming later. All orders are paper orders." aria-pressed="false">
        <Icon name="lock" /> Live
      </button>
    </div>
  )
}

function TopBar() {
  const { user } = useSession()
  const { data } = useSystem()
  const now = useNow(30_000)
  const t = data?.market.server_time ?? new Date(now).toISOString()
  return (
    <header className="topbar">
      <div className="greet">
        <div className="lbl">{istDateLine(t)}</div>
        <h1 style={{ marginTop: 4 }}>
          {greeting(t)}, {user?.display_name || 'Trader'}
        </h1>
      </div>
      <GlobalSearch />
      <ModeToggle />
      <SyncPill />
      <AlertsBell />
    </header>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const { signOut } = useSession()
  const badge = useAdvisorBadge()
  return (
    <div className="app">
      <nav className="sidebar" aria-label="Main">
        <div className="brand">
          <Logo />
          <div className="txt">
            <div className="name">Nakshatra AI</div>
            <div className="sub">Advisor · NSE / BSE</div>
          </div>
        </div>
        {PRIMARY.map((i) => <NavRow key={i.to} item={i} badge={badge} />)}
        <div className="nav-sep" />
        {SECONDARY.map((i) => <NavRow key={i.to} item={i} badge={0} />)}
        <AgentCard />
        <button className="ghost small" style={{ marginTop: 8 }} onClick={() => void signOut()}>
          Sign out
        </button>
      </nav>
      <main className="content">
        <TopBar />
        <Notifier />
        {children}
      </main>
    </div>
  )
}
