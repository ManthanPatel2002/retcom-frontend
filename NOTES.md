# Notes
## Done
- 2026-12-05: Nakshatra AI UI (React 19 + Vite, TS strict): shell, Command Center, AI Advisor (+ Ask SSE, Re-scan),
  Option Chain + Builder, Strategy Lab, Paper Desk (journal CSV, risk on trade), Explorer, Screener, Watchlist,
  Portfolio, Analytics, News, Alerts, Settings; global Notifier. 21 Vitest tests, oxlint clean.
- 2026-12-06: Command Center lazy-loaded (entry chunk 636 → 439 kB; charts in their own chunk); OptionChain put cell
  uses the shared mirrored LTP helper.
- 2026-12-06: Web Push: public/sw.js (no caching; same-origin click paths), Settings → Push card, push prefs;
  Notifier refetches alerts on WS `alerts` events. 23 tests.
- 2026-12-06: Strategy Lab: Clone / + New (swing params form), proposal backtest card with gate verdicts,
  Accept → paper test / Reject / Run backtest (admin).
- 2026-12-11 (branch feat/multi-agent): pages `/agents`, `/agents/:id`, `/skills`, `/factory`, `/architecture` (pages/Agents.tsx), agent + book filter on Advisor, agent leaderboard on Command Center, zod contract test from real backend outputs. tsc, oxlint, 26 tests, build pass. Not checked visually in a browser yet.
## Next
- Mobile (Expo) later.
