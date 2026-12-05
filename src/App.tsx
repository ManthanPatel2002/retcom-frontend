import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, type ReactNode, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { TicketProvider } from './components/OrderTicket'
import { Shell } from './components/Shell'
import { Loading } from './components/states'
import { ToastProvider } from './components/ui'
import { useSession } from './ctx/session'
import { LiveProvider } from './lib/live'
import { SessionProvider } from './lib/session'
import { CommandCenter } from './pages/CommandCenter'
import { Login } from './pages/Login'
import { StrategyProvider } from './pages/strategy-store'

const Advisor = lazy(() => import('./pages/Advisor').then((m) => ({ default: m.Advisor })))
const OptionChainPage = lazy(() => import('./pages/OptionChain').then((m) => ({ default: m.OptionChainPage })))
const StrategyLab = lazy(() => import('./pages/StrategyLab').then((m) => ({ default: m.StrategyLab })))
const ChartPage = lazy(() => import('./pages/Chart').then((m) => ({ default: m.ChartPage })))

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5_000, retry: 1, refetchOnWindowFocus: false } },
})

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="card"><Loading rows={6} /></div>}>{children}</Suspense>
}

function Routed() {
  const { account } = useSession()
  return (
    <LiveProvider account={account?.id ?? null}>
      <TicketProvider>
        <StrategyProvider>
          <Shell>
            <Routes>
              <Route path="/" element={<CommandCenter />} />
              <Route path="/advisor" element={<Lazy><Advisor /></Lazy>} />
              <Route path="/chain" element={<Lazy><OptionChainPage /></Lazy>} />
              <Route path="/lab" element={<Lazy><StrategyLab /></Lazy>} />
              <Route path="/chart/:token" element={<Lazy><ChartPage /></Lazy>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Shell>
        </StrategyProvider>
      </TicketProvider>
    </LiveProvider>
  )
}

function Gate() {
  const { user, loading } = useSession()
  if (loading) return <div className="login"><span className="muted">Loading…</span></div>
  return user ? <Routed /> : <Login />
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
