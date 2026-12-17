# edge r2.1 independent review (12/17): FIX-FIRST
- MUST: levelsAsOf reads levels one period late at every 4H and 1H start (lib/reclaim21.js:59/62/64). Patch review-patches/P1-*.diff. Carried into r2.2.
- Gate items passed: cross-check, 11/05 witness (18/18 trades), Mac-box (peak RSS 303 MB, 1 core, 961 MB, heap 493), restart soak (4 kills), install path 86/0 incl. rollback, health alerts, sheet.
- SHOULD: resting L2/L3 limit blocks market setups; rolling opens at a period start; rig gateway auto-cancel. All carried into r2.2.
- Offline (reviewer sim, 11 days, NOT a result): 257 trades, 79 full stops; L4/S4 sweeps = 61 of 79 full stops.
r2.1 will not ship; r2.2 replaces it.
