import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, type ReactNode, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { PageErrorBoundary } from './components/ErrorBoundary'
import { TicketProvider } from './components/OrderTicket'
import { Shell } from './components/Shell'
import { Loading } from './components/states'
import { ToastProvider } from './components/ui'
import { useSession } from './ctx/session'
import { LiveProvider } from './lib/live'
import { SessionProvider } from './lib/session'
import { Login } from './pages/Login'
import { StrategyProvider } from './pages/strategy-store'

const CommandCenter = lazy(() => import('./pages/CommandCenter').then((m) => ({ default: m.CommandCenter })))
const Advisor = lazy(() => import('./pages/Advisor').then((m) => ({ default: m.Advisor })))
const OptionChainPage = lazy(() => import('./pages/OptionChain').then((m) => ({ default: m.OptionChainPage })))
const PaperHub = lazy(() => import('./pages/PaperHub').then((m) => ({ default: m.PaperHub })))
const StrategyDetail = lazy(() => import('./pages/PaperHub').then((m) => ({ default: m.StrategyDetail })))
const ScannerPage = lazy(() => import('./pages/MarketIntel').then((m) => ({ default: m.ScannerPage })))
const ProvidersPage = lazy(() => import('./pages/MarketIntel').then((m) => ({ default: m.ProvidersPage })))
const SystemPage = lazy(() => import('./pages/MarketIntel').then((m) => ({ default: m.SystemPage })))
const Explore = lazy(() => import('./pages/Market').then((m) => ({ default: m.Explore })))
const Screener = lazy(() => import('./pages/Market').then((m) => ({ default: m.Screener })))
const WatchlistPage = lazy(() => import('./pages/Market').then((m) => ({ default: m.WatchlistPage })))
const Portfolio = lazy(() => import('./pages/Reports').then((m) => ({ default: m.Portfolio })))
const Analytics = lazy(() => import('./pages/Reports').then((m) => ({ default: m.Analytics })))
const News = lazy(() => import('./pages/Reports').then((m) => ({ default: m.News })))
const AlertsPage = lazy(() => import('./pages/Account').then((m) => ({ default: m.AlertsPage })))
const SettingsPage = lazy(() => import('./pages/Account').then((m) => ({ default: m.SettingsPage })))
const AgentCommand = lazy(() => import('./pages/Agents').then((m) => ({ default: m.AgentCommand })))
const AgentWorkspace = lazy(() => import('./pages/Agents').then((m) => ({ default: m.AgentWorkspace })))
const SkillsLibrary = lazy(() => import('./pages/Agents').then((m) => ({ default: m.SkillsLibrary })))
const StrategyFactory = lazy(() => import('./pages/Agents').then((m) => ({ default: m.StrategyFactory })))
const ScoreboardPage = lazy(() => import('./pages/Scoreboard').then((m) => ({ default: m.ScoreboardPage })))
const Architecture = lazy(() => import('./pages/Agents').then((m) => ({ default: m.Architecture })))
const ResearchPage = lazy(() => import('./pages/Research').then((m) => ({ default: m.ResearchPage })))
const ChartPage = lazy(() => import('./pages/Chart').then((m) => ({ default: m.ChartPage })))
const AdvisorChatPage = lazy(() =>
  import('./features/advisorChat/AdvisorChat').then((m) => ({ default: m.AdvisorChatPage })),
)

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
            <PageErrorBoundary>
              <Routes>
                <Route path="/" element={<CommandCenter />} />
                <Route path="/advisor" element={<Lazy><Advisor /></Lazy>} />
                <Route path="/research" element={<Lazy><ResearchPage /></Lazy>} />
                <Route path="/chat" element={<Lazy><AdvisorChatPage /></Lazy>} />
                <Route path="/agents" element={<Lazy><AgentCommand /></Lazy>} />
                <Route path="/agents/:id" element={<Lazy><AgentWorkspace /></Lazy>} />
                <Route path="/skills" element={<Lazy><SkillsLibrary /></Lazy>} />
                <Route path="/scoreboard" element={<Lazy><ScoreboardPage /></Lazy>} />
                <Route path="/factory" element={<Lazy><StrategyFactory /></Lazy>} />
                <Route path="/architecture" element={<Lazy><Architecture /></Lazy>} />
                <Route path="/chain" element={<Lazy><OptionChainPage /></Lazy>} />
                <Route path="/lab" element={<Navigate to="/paper?section=lab" replace />} />
                <Route path="/paper" element={<Lazy><PaperHub /></Lazy>} />
                <Route path="/paper/strategy/:id" element={<Lazy><StrategyDetail /></Lazy>} />
                <Route path="/explore" element={<Lazy><Explore /></Lazy>} />
                <Route path="/screener" element={<Lazy><Screener /></Lazy>} />
                <Route path="/watchlist" element={<Lazy><WatchlistPage /></Lazy>} />
                <Route path="/portfolio" element={<Lazy><Portfolio /></Lazy>} />
                <Route path="/analytics" element={<Lazy><Analytics /></Lazy>} />
                <Route path="/news" element={<Lazy><News /></Lazy>} />
                <Route path="/alerts" element={<Lazy><AlertsPage /></Lazy>} />
                <Route path="/scanner" element={<Lazy><ScannerPage /></Lazy>} />
                <Route path="/providers" element={<Lazy><ProvidersPage /></Lazy>} />
                <Route path="/system" element={<Lazy><SystemPage /></Lazy>} />
                <Route path="/settings" element={<Lazy><SettingsPage /></Lazy>} />
                <Route path="/chart/:token" element={<Lazy><ChartPage /></Lazy>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </PageErrorBoundary>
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
