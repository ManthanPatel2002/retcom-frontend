# Notes
## Done
- 2026-12-30 (branch `fix/p1-defects`, QA RQA-0001, 0002, 0003, 0006): "Paper trade it" finds NSE shares (`lib/instruments.ts`, RELIANCE = RELIANCE-EQ); Sign out shows the login form at once; the order ticket survives any typed price and has its own error boundary; clearing the daily loss limit sends `null`, the other limits stay.
- 2026-12-29 /scoreboard page: backtest beside paper result, new versions with admin buttons, daily job times.
- 2026-12-18 market-intelligence (merged PR #4, follow-up #5 adds the rec data-quality line; served by retcom-ui): /scanner, /providers, /system pages, alerts inbox, rec-detail evidence, agents calibration card, zod mirrors (opportunity-event.v1, rec-card fields), B-05 crash fix + error boundary. Browser-checked against a throwaway DB. Next: workspace docs/implementation/FINAL_REPORT.md §24.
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
- 2026-12-12 (M1, branch feat/m1-baseline, uncommitted): ValidationBadge ("Paper · unvalidated" / "Validated") on advisor
  and paper-hub picks; Agents page labels paper as unvalidated; daily-loss alert text explains the new response. 27 tests pass.
- 2026-12-12 (Milestone B, branch feat/milestone-b-core-integrity, committed 1396be7): RecCard zod schema has the rec-card.v1 fields
  (optional, nullable inside); contract test against the backend golden fixture; detail panel shows a provenance line
  (source, book, data age, run). 33 tests, tsc, oxlint, build pass. Not checked visually in a browser.
- 2026-12-12 (Milestone C, branch feat/milestone-c-data-integrity): AdvisorUiEvent zod schema (ui-event.v1) for the
  agent/recs WebSocket channels, with a contract test on the stock-market golden fixture; RecCard `regime_snapshot`;
  provenance line shows the regime age and "(from another run)". 38 tests, tsc, oxlint, build pass. Not checked
  visually in a browser.
- 2026-12-12 (Milestone D, branch feat/milestone-d-historical-integrity): EngineEvent zod gains optional
  `schema_version: 'paper-event.v1'` and PAPER_EVENT_KINDS; contract test on the mirrored stock-market fixture
  (paper_event.v1.json). 41 tests, tsc, oxlint, build pass.
- 2026-12-12 (Milestone E, branch feat/milestone-e-platform-completion): Funds zod is now paper-funds.v1 (object, was a
  free string map; contract test on the mirrored fixture); BacktestReport gains an optional BtLineage subset and
  PaperHub shows a Reproducibility card (lib/hub.reproView). 46 tests, tsc, oxlint, build pass, npm audit 0. Not
  checked visually in a browser.
- 2026-12-13: Advisor chat M10: `src/features/advisorChat/` — zod `advisor-event.v1` (fixture mirrored from backend),
  SSE client (`parseFrames`, `streamChat`), pure turn reducer (statuses never regress; stop/error → cancelled, never done;
  final text authoritative), chat UI (conversation list, thread, composer with Stop, agent run list, verdict badge,
  trade-plan card with R:R bar, data cards, sources with stale badges, stale-price banner, partial-result notice,
  local error boundary, preferences "Forget", feedback). Route `/chat` + nav item; the Advisor page's empty
  detail spot shows the compact chat (AskBox stays for a selected recommendation). 12 tests.
- 2026-12-28: Manual research: `/research` page, Start researching button (also on AI Advisor; the old scan is now "Quick
  re-scan"), five agent cards, decisions, backtests with sample size and 95% range, history, stop, retry. Checked in a
  browser at 1360 and 390 px against an isolated copy.
- 2026-12-29: One AI Advisor tab: details open under the picked idea, the chat stays mounted on the right (history, "Expand" =
  `?view=chat`, "About: SYMBOL" + quick questions). `/chat` redirects; AskBox and `lib/ask.ts` are gone. ⌘K questions are sent;
  a `?ask=` link only fills the box.
## Next
- Manual research: deploy after the backend.
- Milestone E: visual check of the Reproducibility card on a real backtest report.
- Milestones M1/B/C/D: merge (user decision); visual check of the provenance line.
- Mobile (Expo) later.
