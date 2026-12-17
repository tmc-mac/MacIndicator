# edge r2.2: NOT GATED YET, DO NOT INSTALL

Status 12/17 (afternoon): Mac ruled "Yes, expansion close", so `entryOnFavorClose` now ships 'on' (executor d8674f3d; the earlier mirror 2080cb6 was 9d60bdf3 with 'off'). The builder's suites, the bot-vs-simulator check and the TradingView engine parity were re-run on this build and pass (TESTS.md, section 0). The feature-by-feature comparison with the indicator is INDICATOR-MATCH.md.

The reviewer's ship gate has NOT passed. Its rig (the strict fake broker, the Mac-box cgroup, the 11/05 replay) was never committed, so these items could not be run outside MacArthur's computer and are still missing:
- the Mac-box run at x1 with the 2000-bar warm-up timing and peak memory on THIS build;
- the 3-kill restart soak;
- the full 11/05 trade witness on the packaged tree (the reviewer's earlier witness ran on a pre-packaging tree and showed an unexplained S2 entry at 22:01 PT on 11/04 where its simulator had S4 trades 21:45-22:01);
- G4: install over r1.6 / r1.7 / r1.8 twice + rollback with THIS zip (the earlier zip passed 86 / 0);
- the live health alerts.

Open from the reviewer (not applied, not tested): a market reclaim entry whose marketable limit does not fill at once is treated as a resting limit (r2.1 behaviour). The reviewer drafted a 60 s cancel for it (patch P3 in its notes). Needs a ruling and a test before the gate.

MacArthur sends the install sheet with the gate verdict. The draft sheet INSTALL-edge-r2.2.txt carries a NOT READY banner until then.
