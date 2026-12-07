# v3.15 validation status (12/05)

| Check | Result |
|---|---|
| Full-file compile (Pine v6, 2000 lines) | Passed: 0 errors, 48 shadowing warnings (all inside f_biasScore, from the basis; they change no values) |
| Phase-mapping unit test (H_unit, MNQ1! 15m) | Passed: 12 of 12 phase values match the hand-derived sequence |
| Parity of the existing series against v3.14.1 (12/06, MNQ1! 15m, 300 bars) | Passed: 51 shared probe series, 0 mismatches at 1e-9. Per-bar series (31) over 300 bars; 20 last-bar-only probes. The basis harness was rebuilt from the v3.15 harness by reversing the listed changes, so it matches by construction, not byte for byte. 1h repeat not run |
| Phase transitions on real bars (zPhase vs nStage/nDir/nLost, last 200 bars) | Passed: 0 violations in 300 bars. Phases 1 (at open) and 8 (drive) did not occur in that window; they are covered by the unit test. Note: phase 7 (reclaim lost) was active on 110 of the last 200 bars |
| Repaint test (12/07, MNQ1! 15m, 2 runs ~10 min apart, 298 closed bars compared) | Passed for the zone phase, tint inputs, zone box/label inputs, engine stage/direction/lost, 15m bias and the 15m pattern: 0 mismatches. The 1H and 4H bias values differ by up to 1.1e-4 between runs (calculation-window warm-up; not confirmed with a same-window rerun); they feed only the BIAS display row. The tool recalculates server-side, so browser live-tick behavior is still untested |
| Light/dark themes, label placement, alerts, table fit | Not checked (by eye) |
| Independent review | Skipped at Mac's request (12/04) |

Next run: drop the five "Previous 4H" data-window plots from the v3.15 harness (67 to 62 plots), run H_v315 once at 15m with 300 bars, then H_basis once; diff by script.
