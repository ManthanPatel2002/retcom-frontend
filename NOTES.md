# Notes
## Done
- 2026-12-05: Nakshatra AI UI (React 19 + Vite, TS strict): shell, Command Center, AI Advisor (+ Ask SSE, Re-scan),
  Option Chain + Builder, Strategy Lab, Paper Desk (journal CSV, risk on trade), Explorer, Screener, Watchlist,
  Portfolio, Analytics, News, Alerts, Settings; global Notifier. 21 Vitest tests, oxlint clean.
## Next
- Main bundle is 636 kB (lightweight-charts in the entry chunk): lazy-load the Command Center chart.
- OptionChain put-side LTP cell uses an inline IIFE; tidy when next touched.
- Mobile (Expo) later.
