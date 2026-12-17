# edge r2.2: NOT GATED YET, DO NOT INSTALL

Status 12/17 (night): Mac said "follow my chart", so the reclaim engine now reads like the 4H Live Model v4.0.9 on his chart (engineRules 'v409', executor 399d3a78; the evening build was 68a5bb09, the afternoon build d8674f3d). Re-tested on the chart's rules, the 5m level exit and no NY sweeps stay on; late3 and the retest entry are now off; the chart's 1.5R "too far" rule is built as roomMinR but off (Mac's 12/10 "Remove the 1.5R rule"), waiting on Mac. The builder's suites (327 / 0), an independent Python port of the chart's Pine vs the bot's engine (3,036 / 3,036 rig bars and 4,999 / 4,999 TradingView bars, all 12 fields), the bot-vs-simulator check (428 / 428 signals, 0 differences) and the 11-day replay (108 trades, 11 full stops, +$4,242 after fees) pass on this build (TESTS.md, section 0c). The chart comparison and the per-fix table are CHART-MATCH.md.

The reviewer's ship gate has NOT passed. Its rig (the strict fake broker, the Mac-box cgroup, the 11/05 replay) was never committed, so these items could not be run outside MacArthur's computer and are still missing:
- the Mac-box run at x1 with the 2000-bar warm-up timing and peak memory on THIS build;
- the 3-kill restart soak;
- the full 11/05 trade witness on the packaged tree (the reviewer's earlier witness ran on a pre-packaging tree and showed an unexplained S2 entry at 22:01 PT on 11/04 where its simulator had S4 trades 21:45-22:01);
- G4: install over r1.6 / r1.7 / r1.8 twice + rollback with THIS zip (the earlier zip passed 86 / 0);
- the live health alerts.

New for the gate on this build (12/17 night):
- the start line names the engine ("price action (indicator v4.0.9 (Mac's chart) engine ...); engine rules v409; room to T1 off") and set-reclaim4h.sh show prints engineRules and roomMinR;
- set engineRules v47c and back, and set roomMinR 1.5 and back, each restart cleanly, and an old executor refuses those lines;
- the v4.0.9 engine was checked against an independent port of the chart's Pine, not against TradingView itself (the TradingView run of v4.0.9 could not be done here). If MacArthur can, run the v4.0.9 f_rcEng on TradingView as was done for v4.7c (parity/rceng47c.pine is the pattern) and diff it with parity/parity409.js;
- the 11/05 witness on THIS build with the simulator at its new defaults (SIM_ENG v409, SIM_FAIL5 on, SIM_LATE3 0, SIM_NOSWEEP ny, SIM_RETEST off, SIM_ROOM 0).
Still for the gate from the evening build (switches now off by default, but they ship and can be turned on):
- the retest limit end to end on the strict fake broker: placed as a LIMIT at level + 3 (not market), its fill, and each cancel: next-level, expired at 60 min, flip, late4h; a market setup does not cancel it; no option-2 shadow row;
- a restart while a retest limit rests keeps the original expiry (machine test 11d covers the state machine only);
- the 5m level exit for L2-L5 (level-failed, tf 5m) and that the 15m exit still fires when 5m is off;
- late3 and no-sweep-session skips appear in the journal at the right closes (the simulator agrees at every close);
- the stop floor and risk checks on a retest LIMIT (the narrower stop of a retest goes through the same floor as an L2 limit);
- the 11/05 witness again, since L1 and L4 now enter on a retest: the witness's own simulator needs SIM_FAIL5 / SIM_LATE3 / SIM_NOSWEEP / SIM_RETEST at the shipped values (they are sim22.py's defaults now).

Open from the reviewer (not applied, not tested): a market reclaim entry whose marketable limit does not fill at once is treated as a resting limit (r2.1 behaviour). The reviewer drafted a 60 s cancel for it (patch P3 in its notes). Needs a ruling and a test before the gate. L1 / L4 now mostly enter by limit, so this matters less, but L2-L5 market paths still have it.

MacArthur sends the install sheet with the gate verdict. The draft sheet INSTALL-edge-r2.2.txt carries a NOT READY banner until then.
