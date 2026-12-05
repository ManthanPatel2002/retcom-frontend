import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router'
import { TicketProvider } from './components/OrderTicket'
import { ToastProvider } from './components/ui'
import { Watchlist } from './components/Watchlist'
import { useLiveStatus } from './ctx/live'
import { LiveProvider } from './lib/live'
import { useSession } from './ctx/session'
import { SessionProvider } from './lib/session'
import { CreateAccount, Dashboard } from './pages/Dashboard'
import { FundsPage } from './pages/Funds'
import { Login } from './pages/Login'
import { OptionChainPage } from './pages/OptionChain'
import { OrdersPage } from './pages/Orders'
import { PositionsPage } from './pages/positions'
import { StrategyPage } from './pages/Strategy'
import { StrategyProvider } from './pages/strategy-store'

const ChartPage = lazy(() => import('./pages/Chart').then((m) => ({ default: m.ChartPage })))

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5_000, retry: 1, refetchOnWindowFocus: false } },
})

function LiveDot() {
  const s = useLiveStatus()
  return <span className={`badge ${s === 'live' ? 'ok' : s === 'offline' ? 'bad' : 'wait'}`}>{s}</span>
}

function Shell() {
  const { user, accounts, account, setAccountId, signOut } = useSession()
  return (
    <LiveProvider account={account?.id ?? null}>
      <TicketProvider>
        <StrategyProvider>
          <div className="shell">
            <header className="topbar">
              <span className="brand">RET<span>COM</span></span>
              <span className="paper-flag">PAPER</span>
              <nav className="nav">
                <NavLink to="/" end>Dashboard</NavLink>
                <NavLink to="/orders">Orders</NavLink>
                <NavLink to="/positions">Positions</NavLink>
                <NavLink to="/chain">Option chain</NavLink>
                <NavLink to="/strategy">Strategy</NavLink>
                <NavLink to="/funds">Funds &amp; reports</NavLink>
              </nav>
              <span className="grow" />
              <LiveDot />
              {accounts.length > 0 && (
                <select value={account?.id ?? ''} onChange={(e) => setAccountId(e.target.value)}>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              )}
              <span className="muted">{user?.display_name}</span>
              <button className="small ghost" onClick={() => void signOut()}>Sign out</button>
            </header>
            <aside className="side"><Watchlist /></aside>
            <main className="main">
              {account ? (
                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/orders" element={<OrdersPage />} />
                  <Route path="/positions" element={<PositionsPage />} />
                  <Route path="/chain" element={<OptionChainPage />} />
                  <Route path="/strategy" element={<StrategyPage />} />
                  <Route path="/funds" element={<FundsPage />} />
                  <Route path="/chart/:token" element={<Suspense fallback={<div className="muted">Loading chart…</div>}><ChartPage /></Suspense>} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              ) : (
                <CreateAccount />
              )}
            </main>
          </div>
        </StrategyProvider>
      </TicketProvider>
    </LiveProvider>
  )
}

function Gate() {
  const { user, loading } = useSession()
  if (loading) return <div className="login"><span className="muted">Loading…</span></div>
  return user ? <Shell /> : <Login />
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <SessionProvider>
            <Gate />
          </SessionProvider>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
}
