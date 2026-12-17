# edge r2.1 design (builder desk, checkpoint before code)

Base: the fixed edge r2.0 tree (executor 9f317b4b, zip 09aeeb6d...). Spec: office/reviews/plans/2026-12-11-reclaim-bot-spec.md (6c54202..6a9c14e). Where the coordinator brief and the spec differ, the spec wins.
Spec conflict resolved: the L2/L3 table says "stop below the retest low"; the later "Level entries L2/L3 (option 1)" section (Mac's final choice) says "beyond the 15m acceptance candle". The later section is used.

## 0. Shape of the build
- `lib/reclaim4h.js` stays the pure core (no I/O). New pure parts: `direction21()`, `levelSet21()`, `scan21()` (L1-L5 + L6 tag on closed 5m / 15m candles), `targets21()` (T1-T3), `trail21()`, `exit21()`, `decide21()`. The r2.0 engine (f_rcEng port) is kept and reused for L1.
- `live-executor.js`: `reclaim4hStep` becomes the r2.1 step (5m close: L1; 15m close: L2-L5, the armed limit, the trail and the early exits). Same per-5m 1m read (`createBarReader`, the review fix); 15m candles are built from the same 1m bars as the 5m ones.
- `lib/liveStateMachine.js`: the existing `rc4` record grows to the r2.1 trade record. New: a T3 limit on leg 3, a verified stop trail on every live leg, a `level-failed` flatten kind, no break-even move at TP1 (question Q3), rc4 resting limits exempt from the pending timer and the startup cancel (they have their own cancel rules).
- No new order path: market entries and the resting limit both go `takeEntry` -> `stateMachine.openEntry` (MARKET / LIMIT already exist, including PENDING_ENTRY, verified cancels and restart recovery).

## 0b. Reviewer follow-ups on the r2.0 fix diff (cleared, no MUST), carried into r2.1
- SHOULD delayed feed: the executor counts consecutive stale 5m candles; at 2 in a row it pushes once through the health module (`health.alert('reclaim4h-stale', { key: 'rc4-stale|<first candle>', ... })`, gated by `health.once`), and the streak resets on the first complete candle. There is no daily summary row in the executor today (searched: no *summary* journal type), so each `reclaim4h_stale` row carries `staleToday` (count for the TradeDay) and `streak` instead. A daily summary row is not invented for this.
- SHOULD feed outage: an empty 5m bucket after the re-read while `NP.statusPushWindow(t)` is true and the session-close flat window is not active (the executor's existing `inTradingHours` test, live-executor.js ~2114) writes one `reclaim4h_gap` row (bucket close, last bar seen, reads) and computes no signal; outside trading hours it stays a silent halt.
- NIT no-trade minute: reviewer patch P2 applied as given (after the re-read, a bar of the new bucket proves the missing minute had no trades: not stale). My unit test "a later (forming) bar does not stand in for the missing one" is inverted to expect not-stale; the reviewer's `r20-review/p2test.js` must print all true.
- NIT count-before-takeEntry: `placed` is decided only from the entry order id changing (stateMachine.entryOrderId !== before, or the attempt receipt's handedOff), never from the phase, so a fill-and-exit inside takeEntry cannot give the count back. r2.1 has no max-per-4H count by default (max4h 0), but the same rule decides when an arm / signal is consumed and the per-4H record.
- Tools that read the startup log (set-reclaim4h.sh, the install check line, test drivers) match the `[lv1] levels-triggered` and `[reclaim4h]` prefixes only, never the text after them.

## 1. Direction (switch `reclaim4h.direction`: 'p4h' (default) | 'trend' = r2.0 T)
- dir = sign(P4H close - P4H open) of the last closed 4H candle (the merged 15m + 1m candles of r2.0 with P1). Doji P4H (close = open): no direction, no entry (Q5).
- Engulf flip (switch `reclaim4h.engulfFlip` on): in the current 4H, price has traded beyond the P4H extreme on the dir side's opposite (for dir -1: a 1m low < P4H low), THEN a closed 15m candle closes beyond the other extreme (close > P4H high): dir flips to +1 at that close for the rest of the 4H. Mirror for dir +1. One flip per 4H; recomputed from the bars at every close (pure; a restart gives the same answer).
- Every setup trades only with dir. A counter-dir signal is a `counter` skip row.

## 2. L1/S1: 4H open reclaim (switch `reclaim4h.l1` on)
- Trigger unchanged from r2.0 (the f_rcEng engine on closed 5m candles: Entry A on RECLAIM -> EXPANSION, Entry B on RETEST -> CONTINUATION; Q1), with the engine's T fed from item 1 instead of the running trend. The wick rule of addendum 2 keeps working off that T.
- Stop: the current 4H extreme at the signal (engine `ext`) -/+ the existing 1-pt buffer; capped at 150 pts from the entry price used for the order (switch `reclaim4h.l1Stop` 'extreme' (default) | 'reclaimCandle' = r2.0).
- Early exit unchanged: a 5m close > 1 tick back through the 4H open of the entry's 4H (stored in the record, so it still works after the 4H closes).

## 3. L2/L3: level acceptance, then a resting limit (switch `reclaim4h.l2` on)
- Arm: a closed 15m candle closes beyond a level X in dir (long: close > X + 1 tick and the previous 15m close <= X). L2 = the first arm since the 4H began / since a flip; L3 = each later arm (journal label only).
- Rest a LIMIT for 3 contracts AT X (buy limit for longs). Stop: acceptance candle low - 1 pt (long), capped 150 pts from X. T1-T3 from X (item 7).
- Only one armed level at a time. Cancel (verified cancel path, a fill always wins) with a `reclaim4h_cancel` row when:
  - `next-level`: price trades at/beyond the next level in dir (= T1) before a fill. A new acceptance there arms that level (L3);
  - `flip`: dir changes; `window`: an entry window starts (existing pendingWindowDue / blackout path) or the 15-min-left filter starts (h4End - 15 min);
  - `position`: any other position appears (broker size != 0 while pending: existing DESYNC guard; with legacySetups off nothing else can open one);
  - the existing pause, news (newsCancelRestingSec) and daily-stop cancels stay.
  - The pending timer (pendingExpireMs, 5 min shipped) does NOT apply to an rc4 limit (switch `reclaim4h.limitExpiry` off). The existing pre-send check that refuses a resting order whose life reaches a block (restingBlockHorizonMs) stays (Q6).
- Early exit after the fill: a closed 15m candle closes > 1 tick back through X -> `level-failed` flatten.
- Shadow row (switch `reclaim4h.shadow` on): for the same armed level, the confirmed-retest entry (option 2): after the touch of X, the first 15m close back beyond X = a market entry at that close, stop = retest low - 1 (capped 150), same T1-T3. Recorded only (`reclaim4h_shadow`: would-enter time / price / stop, then its simulated outcome from 1m bars: stop / T1 / T2 / T3 / level-failed / session-close), never an order. Also written when the limit was cancelled or never filled, so the two can be compared.

## 4. L4/S4: sweep and reclaim (switch `reclaim4h.l4` on)
- One closed 15m candle with low < X - 1 tick and close > X + 1 tick, previous 15m close > X (came from above), long only when dir = +1. Market entry at that close.
- Stop: the sweep low (that candle's low) - 1 pt, capped 150 pts from entry. Early exit: 15m close back through X (`level-failed`).

## 5. L5/S5: engulf reversal (switch `reclaim4h.l5` on; needs engulfFlip)
- At the 15m close that flips dir (item 1): market entry in the new dir. Stop: trigger candle low - 1 (long), capped 150. Entry level = the P4H extreme that was closed beyond (early exit: 15m close back through it).
- After a flip, L1 is not taken again in that 4H (Q2); L2-L4 continue in the new dir.

## 6. L6 aligned tag (switch `reclaim4h.alignedTag` on)
- `aligned: true` when the current 1H has traded through its own open against dir and the last close is back beyond it in dir (long: 1H low < 1H open and last close > 1H open). Tag on the entry / skip / shadow rows only; never a gate.

## 7. Levels (switch `reclaim4h.levels` 'full' (default) | 'study' = r2.0 set)
| spec name | source |
|---|---|
| MO, PMH, PML | `levelEvent.htfLevels` (CMO, PMH, PML) from the bot's 1M / 1D bars |
| WO, PWH, PWL | levelsPro board (`Week Open`, `PWH`, `PWL`); `levelEvent.weeklyLevels` as fallback |
| DO (3 PM PT) | levelsPro `Daily Open` with sessionAnchor 'cme' (verified in code: the cme day rolls at 15:00 PT, so it equals `15:00 Open`; de-dup keeps one) |
| PDH, PDL, PDC | levelsPro board |
| Asia High/Low, London High/Low | levelsPro board |
| NY Open | levelsPro `06:30 Open` |
| 4H Open, 1H Open, 30m Open, 15m Open | levelsPro board (the rolling opens) |
| P4H high / low / body open / body close | `reclaim4h.levelsAt` (r2.0, from the merged 4H candles) |
| Asia Open, London Open, NY High, NY Low, 1H High, 1H Low | NOT in the bot's level code: new pure code in lib/reclaim4h.js from the 1m bars (session bounds = r2.0 `sessionOf`: Asia 15:00, London 00:00, NY 06:30 PT); 1H High/Low = the current 1H's running high/low so far (Q4) |
- The executor passes the M15 levelsPro board (levelsParity "pine" as configured) + htf/weekly lists into the pure `levelSet21()`; de-dup within 2 ticks (the r2.0 rule); VWAP and IB are on the board but not in the spec: excluded.
- Targets: T1 = the nearest level >= 4 ticks beyond the entry in dir; T2, T3 = the next distinct levels beyond. No level in dir = `noT1` skip.

## 8. Sizing and management
- Fixed 3 contracts on every reclaim entry (switch `reclaim4h.fixedContracts` 3; 0 = r2.0 risk sizing). Risk check for source reclaim4h: 3 x stop distance x $2 <= `reclaim4h.maxRiskUsd` (900). With the 150-pt cap that always passes, so minContracts 3 never skips a reclaim trade. Legacy sources keep maxRiskPerTradeUsd. Implemented in `quantityForStop` / initialQuantity for source reclaim4h only, so the submit-time quantity re-check (entryQuantityAllowed) agrees.
- Legs 1 / 1 / 1: leg1 TP1 limit at T1, leg2 TP2 limit at T2, leg3 TP3 limit at T3 (new `leg3TargetOrderId`, placed with leg3's stop when TP1 fills; the same pattern the edge r1 ATR runner uses for its own target). No T2 / T3 level: that leg has no limit and rides on the trailed stop (switch `reclaim4h.legs` '111' | 'r20').
- Trail (switch `reclaim4h.trail` on): at each closed 15m candle, every level strictly beyond the entry in dir that the candle closed beyond by > 1 tick moves the stop to that level - 1 pt (long), only ever tighter. Applied with the existing verified replace (`replaceStopSafely`) to every live stop order (leg1 stop before TP1; leg2 and leg3 stops after). Journal `reclaim4h_trail` (level, old stop, new stop).
- At TP1 the r2.0 machine moves leg2/leg3 to break-even. r2.1: they keep the current (trailed) stop unless Q3 says break-even.
- Hold past the 4H close (switch `reclaim4h.holdPast4h` on): no 4H-close flatten for reclaim trades. The session-close flatten and the morning-hold flatten stay.
- Early exits: L1 5m close through the 4H open (`reclaim-failed`); L2-L5 15m close through the entry level (`level-failed`). Both on the existing verified `sessionFlatten`.

## 9. Filters
- Removed: late3 (switch `reclaim4h.late3` off), max 2 per 4H (switch `reclaim4h.max4h` 0 = off). One position at a time stays (also covers a resting limit: no new signal while one rests, except the re-arm in 3).
- Kept: entry windows (Asia blackout, morning hold, NY open, session close), 15 min or less left in the 4H (`late4h`), daily loss stop, news wait, pause, `noT1`, `stale` (signal close > 2 min old), `stop-passed`, `counter`, the extreme zone (Q7).

## 10. Journal
Rows `reclaim4h_signal` (taken / skipped), `reclaim4h_arm`, `reclaim4h_cancel`, `reclaim4h_shadow`, `reclaim4h_trail`, `reclaim4h_exit_decision`, `reclaim4h_flatten`, `reclaim4h_exit`, `reclaim4h_stale`. Each carries setupId (L1-L5 / S1-S5), aligned, levelName / levelPrice, stop, t1-t3 (name + price), dir and its source (p4h / flip), and the switches. The exit row adds per-leg outcome (T1 / T2 / T3 / trail stop / stop / early exit / session close) and MFE / MAE.

## 11. Restart recovery
- Engine, direction, flip, arms and shadows are recomputed from the bars at every close (pure). The per-4H / arm memory (armed level, acceptance candle, L2-or-L3 counter, last acted candle, shadow states) is in `reclaim4h-state-MNQ.json` (atomic write, saved before any order call as in the review fix).
- Resting limit: already in the trade-state file (PENDING_ENTRY + rc4). r2.0 cancels every restored resting entry at startup (TIME BLOCKS r3). For an rc4 limit (switch `reclaim4h.keepLimitOnRestart` on) the restored order is kept and governed by the r2.1 cancel rules from the first poll (direction, next level, windows, 15 min); a mismatch with the broker still goes to the existing orphan path.
- Open legs: LEG1_OPEN / LEG23_OPEN restore as in r2.0 with the new fields (leg3TargetOrderId, trail stop, levels already trailed past, entry level, setup id). The stop-ladder audit and stale-stop sweep stay.

## 12. minContracts / risk-cap startup guard (to show before changing)
Now: `minContractsProblem()` refuses to start when minContracts is 3 and `maxRiskPerTradeUsd` cannot fit 3 contracts at the largest session stop floor (NY 50 pts: 3 x 50 x $2 = $300 > $250). It is about the old setups' floors; reclaim trades skip the floor and, in r2.1, use their own $900 cap.
Proposed:
- legacySetups 'live': unchanged (the guard keeps protecting the old setups).
- legacySetups 'off' (reclaim only): the guard checks the reclaim path instead: 3 x reclaim4h.stopCapPts (150) x $2 = $900 <= reclaim4h.maxRiskUsd, and reclaim4h.fixedContracts >= minContracts. The `[size]` startup line says which check was used and why.
- Startup still refuses (fail closed) if reclaim4h.maxRiskUsd < 3 x stopCapPts x $2.
- With Mac's server config the Mac-box run also sets maxRiskPerTradeUsd >= 300 so the guard passes under both settings.

## 13. Switches (config-local `reclaim4h.*`, strict loader enums; `tools/set-reclaim4h.sh` gains matching verbs; defaults = Mac's order)
direction p4h|trend, engulfFlip on|off, l1 / l2 / l4 / l5 on|off, l1Stop extreme|reclaimCandle, stopCapPts 150, maxRiskUsd 900, fixedContracts 3, legs 111|r20, trail on|off, holdPast4h on|off, limitExpiry off|on, keepLimitOnRestart on|off, shadow on|off, alignedTag on|off, levels full|study, late3 off|on, max4h 0|2. Plus the r2.0 mode live|record|off and legacySetups. Rollback still STOPs while any reclaim4h / legacySetups line is set.

## 14. Test plan
1. Unit (pure lib): direction (bull / bear / doji, flip both ways, one flip per 4H, flip needs the opposite extreme traded first); L1 with the P4H dir (A and B, extreme stop, cap 150); L2 arm / L3 re-arm / cancel on next level, flip, 15 min, window; L4 single-candle sweep, no L4 against dir; L5 at the flip close; L6 tag; level set (every name present from fixtures, de-dup, the new Asia / London open and NY / 1H high-low); T1-T3 and missing T2 / T3; trail ratchet only tighter; early exits (5m L1, 15m L2-L5); filters (late3 and max4h gone, late4h kept, counter, noT1); evaluate-from-scratch at every bar == continuous (restart). Reader / feed: P2 (inverted test), the reviewer's p2test.js all true, 2 stale in a row = one push, `reclaim4h_gap` inside trading hours only, `placed` from the order id alone (fill-and-exit inside takeEntry keeps the count).
2. Order machine (real LiveStateMachine, stub broker): resting limit -> fill -> 3 legs with TP1 / TP2 / TP3; leg without T3 rides; trail replaces every live stop (verified); level-failed and reclaim-failed flatten; no 4H-close flatten; limit cancels (each reason) verified, a fill during the cancel wins; restart in PENDING_ENTRY keeps the rc4 limit, restart in LEG1 / LEG23 (after TP1, after TP2) keeps every order; the session-close flatten still fires; ordinary trades unchanged.
3. Independent offline simulator (Python, written BEFORE the witness, from the spec and the 1m data only; it does not import the bot's code): levels, direction, L1-L5, limit fills, legs, trail, early exits, windows -> the expected 11/05 trade list. Then the bot's lib is compared with it on all 11 saved days (signal list, arms, cancels) and differences are explained before the witness.
4. Witness 11/05 on the reviewer's fakegw (no look-ahead), 1 core / 961 MB / heap 493 / the 99 MB journal: every expected trade (setup, side, 3 contracts, entry, stop, T1-T3, leg exits) and 0 legacy orders.
5. Mac-box run with Mac's overrides (minContracts 3, accountStartingBalance 150000, accountMllLimit 4500, scaleOutRunner.atPts 15, planEndsAtTarget true, exitOnLevelLoss false, levelsParity "pine", newsCancelRestingSec 300, maxRiskPerTradeUsd 300): boots, warm-up time and peak RSS, and a reclaim trade is not skipped for size.
6. Restart soak: kill -9 while a limit rests, in LEG1, after TP1, after TP2; each start LIVE with its orders and armed setup.
7. G4 over r1.6 / r1.7 / r1.8 + rollback; old suites unchanged; r2.0 parity (switches set to r2.0 values) still 88 / 82.

## 15. Questions for the coordinator (answers change the code)
- Q1 L1 trigger: "same 5m-close trigger as now" = the r2.0 engine's Entry A (close past the reclaim candle) and Entry B (continuation after a retest), both labelled L1? The spec table reads "a 5m close back above the 4H open" (the reclaim close itself, one candle earlier than Entry A).
- Q2 After an L5 flip, is L1 allowed in the new direction in the same 4H? Proposed: no (L5 is that 4H's reversal entry; L2-L4 continue).
- Q3 Break-even at TP1: r2.0 moves the rest to break-even when TP1 fills. The spec only says "stop trailed just past the last level that broke and held". Proposed: no break-even; the stop moves only by the trail.
- Q4 "1H open, high and low": the current 1H's running high / low (proposed), or the previous 1H's?
- Q5 Doji P4H (body 0): no trade (proposed), or keep the direction before it?
- Q6 Resting limit vs entry windows: the existing guard refuses to place a resting order whose life reaches a block start (about 6 min before each block with the shipped 5-min timer). Keep it (proposed, safer), or place and rely on the cancel at the window start?
- Q7 "Not in the extreme zone" for L2-L4: L1 keeps the engine's own rule (no entry while the 4H is making its extreme; a retest back into the extreme = NO TRADE). For L2-L4, proposed: skip a long when its trigger 15m candle made a new low of the current 4H (the 4H is still making its extreme), except the L4 sweep candle itself, whose new low is the setup. Is that what Mac means?
- Q8 Trail candidates: every level in the set beyond the entry (proposed; T1-T3 are the nearest of these), or only T1-T3?

## 16. Coordinator answers (12/11, approved; these override the proposals above)
- Q1: L1 = the 5m RECLAIM close itself (Mac: "price dipped below the 4H open, then a 5m candle closes back above it -> long"), one candle earlier than the r2.0 engine's Entry A. Entry B (retest of the 4H open that holds, then continuation) stays as a second trigger, labelled L1b, same stop rule and exits. Entry A is dropped as a trigger. Consequence: r2.0 parity (x12 / x14 signal lists) no longer applies to L1; the offline simulator follows this rule. The r2.0 engine still supplies the phases (it is unchanged); r2.1 reads the 2 -> 3 (RECLAIM) transition for L1 and the 5 -> 4 continuation for L1b.
- Q2: no L1 / L1b in the new direction after an L5 flip in the same 4H; L2-L4 continue.
- Q3: no break-even at TP1; the stop moves only by the trail (T1 is a level, so a 15m close beyond it trails the stop to T1 -/+ 1).
- Q4: 1H High / 1H Low = the previous COMPLETED 1H candle (Mac's book: completed values for fixed references). 1H Open = the current 1H's open.
- Q5: doji P4H = body <= dojiPct (config `reclaim4h.dojiPct`, 0.10) of the P4H range: no trade; the skip row logs body, range and the threshold.
- Q6: keep the resting-life guard. Q7: as proposed. Q8: every level beyond the entry.

## 17. As built (differences from the plan above, all decided while building)
- L1 = the step INTO the reclaimed phases 3-5 from 1 / 2 / 6 (a wick reclaim can go OPEN -> EXPANSION in one 5m step; the first 5m of a 4H starts from OPEN, the engine's
  prevPh there belongs to the previous 4H). L1b = 5 -> 4 with continuation. r2.0 Entry A dropped (coordinator Q1), so r2.0 x12 / x14 parity no longer applies to engine r21.
- The candidate scan is one pure function (lib/reclaim21.js scanClose21) used by the executor; the independent Python simulator (tests/sim21.py) is cross-checked against it at
  every close of the 11 saved trade days (tests/xcheck21.js): 3,036 closes, 826 signals of all 10 setup kinds, 0 differences.
- Levels are read as of the trigger candle's START (fixed while it forms); the trail uses the entry snapshot's levels beyond the entry (rolling opens frozen at entry), so a new
  15m open never becomes a trail level. De-dup groups keep their lowest price.
- Arming / sweep picks the highest level crossed (long) / lowest (short). Priority at one close: L5, L1/L1b, L4, L2; the others get 'superseded' rows.
- A MARKET stop is re-capped from the live price at the order; the reclaim $ check allows the marketable-limit buffer (the order machine re-checks on the transport price).
- 'placed' for the per-4H / arm bookkeeping = the machine's acknowledged-entry counter (entryAcks, never reset), per the reviewer NIT.
- The shadow (option 2) is tracked per armed level in the state file and its outcome is simulated on the 1m bars (simulate21): touch, then the first 15m close back beyond.
- The 15m daily-stop / news / pause / window cancels of a resting limit are the order machine's existing pending cancels; each writes a reclaim4h_cancel row too.
- set-reclaim4h.sh: generic 'set KEY VALUE' (validated, refuses maxRiskUsd below fixed x cap x $2), checks the startup line's switches=JSON (prefix-matched lines only).
- Rig: tests ran on a copy of the reviewer's gateway (S/r21/rig/fakegw21.cjs) whose only change keeps filled / cancelled orders in /api/Order/search (status 2 / 3,
  fillVolume) - the bot verifies a resting entry's cancel from that history, as on a real account. The Mac-box run used data with the missing 10/19-10/22 days filled with
  copies of 10/26-10/29 (S/r21/rig/mk_mb.py) so the 2000-bar warm-up reads 1374 bars like the server.

## r2.2: high-timeframe opens only (Mac 12/17)
"only use the high time frame reclaims as relevant opens (monthly, weekly, 4hr, 1hr, & institutional levels)".
- Switch `reclaim4h.ltfOpens`: 'journal' (shipped) | 'trade' (= r2.1). With 'journal', lib/reclaim21.js groups21 drops '15m Open' and '30m Open' before dedupe, so they are never a T1-T3, an L2/L3/L4 level, a trail level, a shadow level or a late3 count. levelsAsOf still computes them.
- Journal: every reclaim4h_signal / entry row (rc21Base) carries `ltfOpens` and `ltfOpenRef` {'15m Open', '30m Open'}; the switch is in rc4Switches; the startup line says "15m/30m opens journal only".
- Kept: MO, Week Open, 4H Open, 1H Open, P4H O/H/L/C, 1H High/Low, PDH/PDL/PDC, Daily Open, PWH/PWL, PMH/PML, session opens/highs/lows (Asia/London/NY).
- Test: tests/reclaim22-ltfopens.test.js (18/0).
