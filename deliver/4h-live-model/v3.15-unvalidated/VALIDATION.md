# v3.15 validation status (12/05)

| Check | Result |
|---|---|
| Full-file compile (Pine v6, 2000 lines) | Passed: 0 errors, 48 shadowing warnings (all inside f_biasScore, from the basis; they change no values) |
| Phase-mapping unit test (H_unit, MNQ1! 15m) | Passed: 12 of 12 phase values match the hand-derived sequence |
| Parity of the existing series against v3.14.1 | NOT RUN (the harness had 67 plots, over TradingView's 64 limit, then the daily tool quota ended) |
| Phase transitions on real bars (zPhase vs nStage/nDir/nLost) | NOT RUN |
| Repaint test (needs a live bar) | NOT RUN (market closed until Sunday evening) |
| Light/dark themes, label placement, alerts, table fit | Not checked (by eye) |
| Independent review | Skipped at Mac's request (12/04) |

Next run: drop the five "Previous 4H" data-window plots from the v3.15 harness (67 to 62 plots), run H_v315 once at 15m with 300 bars, then H_basis once; diff by script.
