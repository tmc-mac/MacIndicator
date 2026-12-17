# edge r2.2 (work in progress, NOT READY)
r2.1 plus the 4H Live Model v4.7c engine as the bot's reader. Brief: office/reviews/plans/2026-12-17-r2.2-indicator-engine-brief.md.
Changed files only (the rest = deliver/edge-r2.1/tree): lib/candleEngine.js (new, 100% parity vs Pine v4.7c on 4973 4H/5m and 4915 1H/5m bars), lib/reclaim21.js + live-executor.js (15m/30m opens journal-only, switch reclaim4h.ltfOpens), tests/reclaim22-ltfopens.test.js (18/0).
parity/rceng47c.pine = the Pine engine extract plotted per bar, the reference for the JS port.
