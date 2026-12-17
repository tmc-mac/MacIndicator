# edge r2.2: NOT GATED YET, DO NOT INSTALL

Status 12/17 (evening): Mac picked "Both" for the full stops, so this build adds the 5m level exit, late3, no NY sweeps and the retest entry, each its own switch and on by default (executor 68a5bb09; the afternoon build was d8674f3d). The builder's suites (309 / 0), the bot-vs-simulator check (761 / 761, 0 differences, retest prices and the new skips included) and the 11-day replay (114 trades, 23 full stops, +$5,152 after fees, exactly the study's numbers) pass on this build (TESTS.md, section 0b). The study is RESEARCH.md; the indicator comparison is INDICATOR-MATCH.md.

The reviewer's ship gate has NOT passed. Its rig (the strict fake broker, the Mac-box cgroup, the 11/05 replay) was never committed, so these items could not be run outside MacArthur's computer and are still missing:
- the Mac-box run at x1 with the 2000-bar warm-up timing and peak memory on THIS build;
- the 3-kill restart soak;
- the full 11/05 trade witness on the packaged tree (the reviewer's earlier witness ran on a pre-packaging tree and showed an unexplained S2 entry at 22:01 PT on 11/04 where its simulator had S4 trades 21:45-22:01);
- G4: install over r1.6 / r1.7 / r1.8 twice + rollback with THIS zip (the earlier zip passed 86 / 0);
- the live health alerts.

New for the gate on this build (the executor paths the builder could only cover with unit, source and order-machine tests):
- the retest limit end to end on the strict fake broker: placed as a LIMIT at level + 3 (not market), its fill, and each cancel: next-level, expired at 60 min, flip, late4h; a market setup does not cancel it; no option-2 shadow row;
- a restart while a retest limit rests keeps the original expiry (machine test 11d covers the state machine only);
- the 5m level exit for L2-L5 (level-failed, tf 5m) and that the 15m exit still fires when 5m is off;
- late3 and no-sweep-session skips appear in the journal at the right closes (the simulator agrees at every close);
- the stop floor and risk checks on a retest LIMIT (the narrower stop of a retest goes through the same floor as an L2 limit);
- the 11/05 witness again, since L1 and L4 now enter on a retest: the witness's own simulator needs SIM_FAIL5 / SIM_LATE3 / SIM_NOSWEEP / SIM_RETEST at the shipped values (they are sim22.py's defaults now).

Open from the reviewer (not applied, not tested): a market reclaim entry whose marketable limit does not fill at once is treated as a resting limit (r2.1 behaviour). The reviewer drafted a 60 s cancel for it (patch P3 in its notes). Needs a ruling and a test before the gate. L1 / L4 now mostly enter by limit, so this matters less, but L2-L5 market paths still have it.

MacArthur sends the install sheet with the gate verdict. The draft sheet INSTALL-edge-r2.2.txt carries a NOT READY banner until then.
