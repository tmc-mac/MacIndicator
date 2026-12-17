# edge r2.2 builder tests (2026-12-17)

All runs by the builder desk at nice 19, at most 2 heavy processes. Node 18.19.1 (the gate's version) for the suites, the executor check and the rig. Python 3 -I for data.
Test files: tests/ (this folder). The parity files are in parity/. The rig (S/r22/rig) uses the reviewer's strict gateway fakegw21s.cjs (r2.1 review SHOULD 3: no auto-cancel on flat; cancelled orders stay in history as status 3, fillVolume 0).

## 0. Re-run 12/17 on the entryOnFavorClose 'on' build (executor d8674f3d)
Run by the thread that finished the build after MacArthur hit its usage limit. Node v22 (the gate's Node 18.19.1 was not available here), Python 3 -I. The 11 archive days (10/23 - 11/06) were rebuilt from the team line's 1m day files; the daily bars from the replay1104 d1 file plus sessions built from 1m (two variants, identical results).
- Suites: reclaim22-unit 38 / 0, reclaim22-ltfopens 18 / 0, rc22-machine 34 / 0, reclaim21-unit 65 / 0, rc21-machine 29 / 0, reclaim4h-unit 66 / 0, rc4-machine 19 / 0. Total 269 / 0.
- node --check on all 67 .js / .cjs files and bash -n on the scripts: OK. tree/SHA256SUMS verifies.
- xcheck22 (bot scan vs sim22): favour ON (shipped) 3,036 closes, 761 / 761 signals, 0 only-in-one, 0 field differences. Favour off: 850 / 850, 0 / 0. (Counts differ from section 3 because the day data was rebuilt.)
- compare22 on the rebuilt data: BASE (favour ON) 170 trades / 28 full stops / +$2,880; favour off 202 / 39 / +$1,944; p4h 234 / 71 / -$295; ltfOpens trade 178 / 29 / +$2,560; sweepSetups record 130 / 16 / +$4,576; indicatorLevels off 168 / 29 / +$1,260. Same direction as the builder's section 4.
- Engine parity (parity/, unchanged engine): reproduced, 4H 4,973 / 4,973 and 1H 4,915 / 4,915 on all fields; the bot path 2,857 / 2,858 (4H) and 3,688 / 3,688 (1H).
- NOT re-run: the rig (section 5) and the reviewer's gate (section 6). The rig is not in the repo.

## 0b. Re-run 12/17 evening on the full-stop fixes build (executor 68a5bb09; Mac "Both")
Same machine as section 0 (Node v22, Python 3 -I, the rebuilt 11 days).
- Suites: reclaim22-unit 38 / 0, reclaim22-ltfopens 18 / 0, reclaim22-fixes 34 / 0 (new: late3 count, session of a close, retest price, retest expiry, executor wiring), rc22-machine 40 / 0 (new 11a-11f: the retest limit in the real state machine: rests at level + 3, expired cancel row, restart keeps the expiry, fill managed, L1 retest without an entry level), reclaim21-unit 65 / 0, rc21-machine 29 / 0, reclaim4h-unit 66 / 0, rc4-machine 19 / 0. Total 309 / 0.
- node --check on all .js / .cjs files and bash -n on the scripts: OK. tree/SHA256SUMS verifies.
- xcheck22 with the shipped switches (late3 on, noSweepSessions ny, retestEntry on +3): 3,036 closes, 761 / 761 signals, 0 only-in-one, 0 field differences. The compare now includes the late3 (234) and no-sweep-session (103) skips; 405 entry prices differ from the afternoon build because of the retest, and the bot and the simulator agree on all of them.
- sim22.py defaults are now the shipped bot (SIM_FAIL5 on, SIM_LATE3 3, SIM_NOSWEEP ny, SIM_RETEST on, SIM_RTOFF 3). compare22 / sizing22 / stops22 / research22 pin the afternoon values so their earlier tables still reproduce.
- The 11-day replay with the sim's defaults (no SIM_ fix variables set): 114 trades, 29 wins, 23 full stops (-$2,196), biggest -$306, worst day -$621, worst stretch -$886, +$5,405.50 gross, +$5,152.42 after fees; tune days +$1,699.10, check days +$3,453.32. Identical to RESEARCH.md's "N+retest3".
- NOT re-run: the rig and the reviewer's gate (NOT-READY.md).

## 0c. Re-run 12/17 night on the build that follows Mac's chart (executor 399d3a78; Mac "follow my chart")
Same machine as section 0 (Node v22, Python 3 -I, the rebuilt 11 days).
- Suites: reclaim22-unit 38 / 0 (now pinned to the v47c rules), reclaim22-chart 18 / 0 (new: the v409 rules, no flip, no wick extreme, no band expansion, fixed legE, the room skip, executor and tool wiring), reclaim22-ltfopens 18 / 0, reclaim22-fixes 34 / 0, rc22-machine 40 / 0, reclaim21-unit 65 / 0, rc21-machine 29 / 0, reclaim4h-unit 66 / 0, rc4-machine 19 / 0. Total 327 / 0.
- node --check live-executor.js and bash -n tools/set-reclaim4h.sh: OK. tree/SHA256SUMS verifies.
- v4.0.9 engine parity (parity/parity409.py, an independent port of f_rcEng from Mac's chart file, vs parity/parity409.js, the bot's engine with rules v409), 12 fields: rig 5m bars 3,036 / 3,036; TradingView 5m bars (tv-h4-5m.json) 4,999 / 4,999. Mutations on the Python side: leg0 15 -> 93 differences, leg0 30 -> 1,041, rtz 4 -> 165, direction sign flipped -> 4,351 (leg0 3 or 10: 0, no pushes in that range). Phase changes covered on the TradingView bars: 2>3 127, 3>4 107, 3>5 10, 3>6 96, 4>5 54, 4>6 42, 5>4 32, 5>6 29, 6>2 68, 6>3 89. Not covered: TradingView's own run of the v4.0.9 Pine (not possible here).
- v4.7c switch vs TradingView (parity47c.js with rules v47c): 4H 4,973 / 4,973, 1H 4,915 / 4,915; the bot path (parity47c-eval.js) 4H 2,857 / 2,858 after 60 candles, 1H 3,688 / 3,688 after 125. Unchanged.
- xcheck22 (bot scan vs sim22), 3,036 closes each: shipped (v409, 5m exit, no NY sweeps) 428 / 428 signals, 0 only-in-one, 0 field differences; all switches on (late3, retest, room 1.5) 428 / 428; v47c 761 / 761; v47c with the evening switches 761 / 761.
- sim22.py defaults are now this build (SIM_ENG v409, SIM_FAIL5 on, SIM_LATE3 0, SIM_NOSWEEP ny, SIM_RETEST off, SIM_ROOM 0). compare22 / sizing22 / stops22 / research22 pin SIM_ENG v47c and SIM_ROOM 0 so their earlier tables still reproduce.
- The 11-day replay with the sim's defaults: 108 trades, 52 wins, 11 full stops (-$1,804.50), biggest -$372, worst day -$950.50, worst stretch -$1,393, +$4,481.50 gross, +$4,241.74 after fees. Identical to CHART-MATCH.md's shipped row.
- NOT re-run: the rig and the reviewer's gate (NOT-READY.md).

## 1. Engine parity with the 4H Live Model v4.7c Pine on TradingView (parity/)
Method: f_rcEng was extracted verbatim (rceng47c.pine; parent TF as an input, inputs as in the indicator). It was run on TradingView with CME_MINI:MNQ1!, 5m, full ETH, in 1000-bar pages with overlap (0 conflicts on merge). lib/candleEngine.js was fed the same OHLC. avgR and T are seeded from TradingView at the first parent boundary of the data (TV calculates on more history than it returns). The forming last bar is left out. Thirteen fields are compared per bar: tS, ph, dir, O, ext, nR, nF, avgR, T, rcl, cont, legE, band.

| parent / confirm | span | bars | windows | ph + dir agree | all 13 fields agree |
|---|---|---|---|---|---|
| 4H / 5m | 11/22 23:00Z - 12/17 07:05Z | 4973 | 109 (Thanksgiving short windows included) | 4973 / 4973 (100%) | 4973 |
| 1H / 5m | 11/23 04:00Z - 12/17 07:15Z | 4915 | 411 | 4915 / 4915 (100%) | 4915 |

- Coverage on 4H: EXTREME to RECLAIM 81x, RECLAIM to EXPANSION 220x, EXPANSION to RETEST 96x, RETEST to CONTINUATION 40x, to NO TRADE 19x, NO TRADE to RECLAIM 12x. Also 268 price-action flips and 15 first-bar wick reclaims.
- Mutation check (the diff can fail): legPct 6% gives 183 ph/dir differences; bandPct 6% gives 15; rtz 4 gives 41; dmode p4h gives 2266.
- The simulator's own engine port (tests/sim22.py class Eng47, Python, ported from the Pine separately) vs TradingView on 4H: 4973 / 4973 on all fields (parity/parity_py.py).
- The bot's path (parity/parity47c-eval.js): evaluate() from the bars alone at every close. avgR starts at the first candle given, with no TV seed.
  - 1H: 100% after 125 candles of history (3688 / 3688).
  - 4H: 2857 / 2858 after 60 candles. The one difference (12/03 11:05Z) is a legE close call: a push of 15.25 vs legE 14.95 (TV) / 15.27 (bot, avgR still 2% off after 60 candles).
  - On the server the warm-up gives about 125 4H candles, so the avgR error is about 0.16%.
- Feed witness (parity/witness1m.js): TradingView 1m bars (m1feed.pine: request.security_lower_tf under the 5m chart, 24,596 bars, 11/23 to 12/17) built into 5m by the bot's own reclaim4h.fiveFromOne.
  - 5m OHLC vs TV's 5m: 4909 / 4912 equal. The 3 that differ are the 12/10 bars TradingView revised between fetches; they match the later 1H fetch, which agrees 4914 / 4914.
  - Engine on the 1m-built bars vs TradingView: 4H 4877 / 4877, 1H 4903 / 4903 (100%).
- Not covered: the 11 archive days (Oct/Nov) are older than TradingView returns. dmode-1 parity was skipped by the coordinator's decision (p4h is only a setting now).

## 2. Unit tests
- tests/reclaim22-unit.test.js, 38 passed, 0 failed:
  - engine phases on a hand-built 4H: extreme, reclaim, expansion, retest, continuation, PA flip, wick extreme ±legE;
  - evaluate() == the continuous engine; 1H windows and candlesOf;
  - close types: CHOP, RECLAIM, EXPANSION, CONTINUATION, the flip row, SHIFT and no-shift, LEVEL ACCEPT, LEVEL REJECT; control nest aligned / against;
  - scan priceAction: L1 at the reclaim close, entryOnFavorClose on = L1 at the EXPANSION close, both points as shadows, L1b either way, S1 at the flip, no direction in EXTREME, the P4H shadow read, p4h mode;
  - as-of P1 on the saved 11/05 bars: P4H 28450 / 28247 at the 11:00Z 4H start (r2.1 read 28414.75 / 28167); 4H Open 28430.5 = the true open, marked own; 1H High / Low 27358.75 / 26842.5 at the 17:00Z hour start; 1H Open own at the hour start, not 15 min later;
  - own-open rule: never an arm level, still a target;
  - sweepSetups record;
  - the indicator's target picker: a level counts only when it is more than 4 ticks beyond the entry;
  - IB High / Low = 06:30-07:30 PT, from 07:30 PT on;
  - indicatorLevels on / off.
- tests/reclaim22-ltfopens.test.js, 18 / 0. A 3-day synthetic walk with 151 candidates: no 15m or 30m open as an entry level, T1-T3, group or trail level. With 'trade' the same walk picks them (41x as a level, 17x as a target).
- tests/rc22-machine.test.js, 34 / 0. This is rc21-machine plus:
  - 8a / 8b: a resting L2 limit is cancelled (verified) for a market setup, with a reclaim4h_cancel row "yield to L1"; the L1 then opens;
  - 8c: a fill before the cancel wins;
  - 9: the trail moves the 2-lot runner stop in LEG3_OPEN. This test fails on the r2.1 tree (noop there);
  - 10: TP1 fills while the bot is down; the restart resumes the reclaim trade and books the TP1.
- Regression, same as r2.1: reclaim21-unit 65 / 0, rc21-machine 29 / 0, reclaim4h-unit 66 / 0, rc4-machine 19 / 0.
- r2.0 parity (tests/parity.js, the 11 saved days): x14 88 / 88 and x12 82 / 82, 0 field differences; the live-merge feed 88 / 88 and 82 / 82, 0 differences.
- Older repo suites, same results as r1.8 / r2.1:
  - edge1-tests 78 passed / 1 failed (B11b, the old source-text check);
  - review-edge11-fix-tests 14 / 1 (F2b, "expected to fail = finding").
- node --check live-executor.js: OK.

## 3. The bot's scan vs the independent simulator (tests/xcheck22.js vs tests/sim22.py SIM_SIGNALS), every 5m / 15m close of the 11 saved days
3,036 closes per configuration. "Only in one" means a signal one side has and the other does not.

| config | signals | only in one | field differences |
|---|---|---|---|
| base (priceAction, ltfOpens journal, favour off, sweeps trade, indicatorLevels on) | 831 | 0 | 0 |
| directionSource p4h | 749 | 0 | 0 |
| entryOnFavorClose on | 742 | 0 | 0 |
| ltfOpens trade | 850 | 0 | 0 |
| sweepSetups record | 831 | 0 | 0 |
| indicatorLevels off | 830 | 0 | 0 |

Found and fixed by this check (in both the bot and the simulator):
- a reclaim on the FIRST 5m of a window was not counted (nR compared with the previous window's count);
- the first 5m of a window reported the previous window's phase as prevPh. It now starts from OPEN, as sim21 / r2.1 did.

## 4. OFFLINE comparison (tests/compare22.py; cmp/compare22.md): sim22.py on the 11 saved days (10/23 - 11/06)
3 lots, one leg each at T1 / T2 / T3, MNQ $2 per point per contract, gross (no fees), the 2-pt marketable-limit buffer on market fills, the shipped windows. A full stop = all three legs out at the original stop. This is an estimate, not a P&L result; n = trades.

| config | trades | full stops | net $ | L1 n / full / $ | L1b | L2 | L3 | L4 | L5 |
|---|---|---|---|---|---|---|---|---|---|
| BASE r2.2 (shipped switches) | 196 | 35 | +1202 | 99 / 5 / +1486 | 4 / 0 / +6 | 16 / 6 / -112 | 11 / 5 / -554 | 66 / 19 / +376 | - |
| directionSource p4h | 236 | 70 | -500 | 75 / 13 / +906 | 1 / 0 / -148 | 18 / 6 / -134 | 10 / 5 / -1104 | 129 / 46 / +70 | 3 / 0 / -90 |
| entryOnFavorClose on | 166 | 27 | +2214 | 68 / 3 / +1605 | 4 / 0 / -241 | 16 / 2 / -52 | 9 / 4 / -770 | 69 / 18 / +1673 | - |
| ltfOpens trade | 201 | 33 | +1916 | 100 / 5 / +1885 | 5 / 0 / +111 | 15 / 5 / +33 | 10 / 5 / -702 | 71 / 18 / +589 | - |
| sweepSetups record (variant) | 152 | 25 | +2565 | 93 / 3 / +2485 | 8 / 0 / -402 | 22 / 9 / +298 | 29 / 13 / +184 | - | - |
| indicatorLevels off | 196 | 35 | +904 | 99 / 5 / +1188 | 4 / 0 / +6 | 16 / 6 / -112 | 11 / 5 / -554 | 66 / 19 / +376 | - |
| ref: r2.1 switches + review fixes | 241 | 66 | -358 | 74 / 12 / +1130 | 1 / 0 / -148 | 19 / 7 / +8 | 11 / 5 / -841 | 133 / 42 / -416 | 3 / 0 / -90 |
| ref: r2.1 switches, as-of tau-1, limit blocks (r2.1 but T1 > 4 ticks) | 238 | 72 | -4094 | 71 / 11 / +965 | 2 / 0 / +132 | 19 / 6 / +117 | 9 / 2 / -792 | 134 / 53 / -4427 | 3 / 0 / -90 |

Each row changes one switch from BASE. The last two rows are references.
Note 12/17: BASE in this table is the 2080cb6 default (favour off). The shipped default is now the "entryOnFavorClose on" row; see section 0 for the re-run.

## 5. Rig smoke (S/r22/rig/runs/smoke22a-d): the reviewer's strict gateway, 11/05 evening at x30 / x10, with kill -9 restarts
Setup: 1 core, a 961 MB memory cgroup, Node 18.19.1 with --max-old-space-size=493, the 103.6 MB journal, Mac's config-local overrides.
- smoke22a (17:00-23:00 PT, x30, kill -9 at 19:20 PT with the L1 trade open):
  - L1 long at the 19:15 PT close: entry~28398, stop 28355.75, T1 28476.25 (1H High), T2 28587 (MO), T3 28646.25 (PDC). This equals the simulator.
  - RESUMED after the kill (LEG1_OPEN, 2 resting orders kept).
  - Reclaim-failed exit at the 19:25 PT 5m close (simulator: flat 19:26).
  - S4 at the 19:45 PT close: stop 28403, T1 28331.25. Equals the simulator.
- smoke22b (19:40-23:30 PT, x30, kill at 20:15 PT): S4 at the 21:00 PT close (entry~28259.25, stop 28333.75, T1 Week Open 28201, T2 28180.25, T3 PWL 28101.25), then T1, T2 and the trail. Exit row T1+T2+trail-stop. Equals the simulator (+209.25 pts).
  - The 19:45 / 20:00 / 20:15 / 20:45 closes were skipped "stale": at x30 the old executor's per-close work (about 0.6 s real for the control formula alone) takes more than 2 replay minutes.
  - The r2.2 scan itself measures 30 ms per 15m close, plus 16 ms for the control read, on 1 core with Node 18 (tmp/bench.js).
- smoke22c (x10, kill -9 at 21:30 PT while the 21:00 S4 was open): TP1 filled at the broker while the bot was down. On restart the bot refused to resume ("size differs: broker 2x, saved LEG1_OPEN expects 3x") and adopted the 2 lots as a foreign position under the old so1 rules.
  - FIXED in lib/liveStateMachine.js restoreFromState: an r2.1 reclaim trade in LEG1 with the broker at contracts - leg1 is resumed, its TP1 is never re-placed, and the next tick books the TP1 and moves to LEG23. This affects r2.1 too.
  - Test: rc22-machine 10, which failed before the fix and passes after it (34 / 0).
- smoke22d (the same run on the fixed tree, while the reviewer's two rig runs shared the CPU): the restart-after-TP1 case did NOT recur, so it is covered only by rc22-machine 10.
  - The 21:00 PT S4 order went out at 21:01:01 (CPU contention). Its marketable limit 28257.25 did not fill, and rc21Pending cancelled it (verified) under the resting-limit next-level rule when price reached T1 28201. This is r2.1 behaviour: a market reclaim entry that does not fill at once is treated as a resting limit.
  - After the kill at 21:30 PT the bot started flat and took the 21:30 S4: fill 28210.25, T1, T2, then the trail to 28181.25.
- Peak memory: VmHWM 311 MB, cgroup max 305 MB, failcnt 0. No FATAL in any run.
- Journal rows seen: reclaim4h_control (one per 5m close), reclaim4h_closetype, reclaim4h_entry_shadow, reclaim4h_signal, _trail, _exit. 0 legacy orders.

## 6. Not done here (the reviewer's gate)
- the full 11/05 trade witness;
- the Mac-box run at x1 with the 2000-bar warm-up timing;
- the 3-kill restart soak;
- G4 (install over r1.6 / r1.7 / r1.8 + rollback).
