# edge r2.3 (12/18, executor e65f24c5): safety only, on top of edge r2.2 (executor 399d3a78). No change to entries, exits, stops, sizing, targets or alerts.

- **Account pin (P4, MUST; the 12/17 incident).** When PTX_ACCOUNT_ID is set (and not 0), it is a hard pin: if that account is not among the login's active accounts, the bot prints "PTX_ACCOUNT_ID=... is not among this login's active accounts — refusing to start" with the accounts it found and exits 1, before LIVE mode and before any order request. It never falls back to the only (or first) account. r2.2 and every r1.x took the single active account without looking at the pin; on 12/17 the pinned practice id no longer existed, only an Express funded account was active, and the bot went LIVE on it. PTX_ACCOUNT_ID unset, empty or 0 keeps the old behaviour (one account: taken; several without a terminal: refuse).
- **Unfilled market reclaim entry (P3, SHOULD; reviewer r2.2).** A MARKET reclaim entry goes out as a marketable limit (2 pts past the price). If it has not filled 60 s after its signal close, it is cancelled (verified; a fill wins) with a `reclaim4h_cancel` row, reason `market-unfilled`, and the log line "the L1 market entry @ ... did not fill within 60 s of its close: cancelling it, not chased." r2.2 left it resting until a spec cancel (next level, flip, 15 min left in the 4H). Resting L2 / L3 / retest limits are unchanged.
- **Label.** The start line reads `[reclaim4h] reclaim21-r2.3 (engine r21): ...` (lib/reclaim21.js VERSION; label only).
- **Installer.** Moves the bot from edge r2.2 (executor 399d3a78, FROM-edge-r2.2.sha256) or edge r1.6 (26089560, FROM-edge-r1.6.sha256); r1.7 / r1.8 are no longer accepted. From r2.2 the phone server file is unchanged and is not restarted. If the new bot refuses to start because of the account pin, the installer does NOT undo to the old build (the old build would take the single account): edge r2.3 stays installed, the bot is stopped (not trading), and it says how to fix the pin. Backup folder `.edge23-backup-*`. Rollback to r2.2 needs no `set-reclaim4h.sh clear` (r2.2 knows every switch).
- Files: live-executor.js (account choice; rc21Pending market branch), lib/reclaim21.js (VERSION). Tests: tests/acctpin-boot.test.js + tests/acctpin-stub.cjs (P4, boots the real executor), tests/rc23-machine.test.js (P3, the executor's own rc21Pending on the real state machine).

# edge r2.2 (12/17 night): the bot reads price like the indicator on Mac's chart, v4.0.9 (Mac 12/17 "follow my chart")

Mac sent the indicator on his chart (indicators/4H-Live-Model-on-Mac-chart-2026-12-17.pine: header "v4.0.3", changelog to v4.0.9). It is not the v4.7c the bot mirrored (CHART-MATCH.md). Shipped value first; the other value = the 12/17 evening build (executor 68a5bb09).
- **Engine rules** (`engineRules: 'v409'` | 'v47c'): lib/candleEngine.js reads like v4.0.9: the minimum push is the fixed 2 pts (v4.7c: 5% of the average 4H range); no first-close wick extreme; no flip after a full leg (a close back through the 4H open is NO TRADE, phase 6); expansion only on a close past the reclaim candle (no doji band). 'v47c' keeps the exact evening engine (TradingView parity unchanged). Direction, close types, the control read and the 1H read all follow the switch.
- **The full-stop fixes, re-tested on the chart's rules** (11 saved days, tests/sim22.py): the 5m level exit and no NY sweeps still help and stay on. The late skip (`late3`) and the retest entry (`retestEntry`) no longer help on top of them and are now **off** by default (switches kept). See CHART-MATCH.md.
- **The chart's "WAIT · TOO FAR / don't chase"** (`roomMinR: 0` | x): skip a setup whose room to T1 at the close is under x times its stop (the chart uses 1.5). Built, but **off**, because Mac's 12/10 ruling was "Remove the 1.5R rule". Mac to decide.
- The bot's own late3 (3+ levels between the 4H open and the entry) is not on the chart; the chart's late text is display only. It stays a switch, off.
- Sizing and targets unchanged: 3 contracts, T1 / T2 / T3 as built.
- Offline estimate, the 11 saved days, in-sample: 108 trades, 52 wins, 11 full stops (-$1,804.50), biggest loss -$372, worst day -$950.50, worst losing stretch -$1,393, +$4,241.74 after TopstepX fees (tune days +$1,025.50, check days +$3,216.20). The evening build (v4.7c, all four fixes): 114 trades, 23 full stops, -$306, -$621, -$886, +$5,152.
- Files: lib/candleEngine.js (rule sets, setRules / getRules), lib/reclaim21.js (room skip), live-executor.js (engineRules, roomMinR, defaults, start line), tools/set-reclaim4h.sh (the new switches and defaults).

# edge r2.2 (12/17 evening): the full-stop fixes (Mac 12/17 "Both", after the study in RESEARCH.md)

Mac: "We still are not fixing the issue at hand which is the huge full stops", then "Both". Each fix is its own switch in `reclaim4h`; shipped value first, the other value = the 12/17 afternoon build (executor d8674f3d).
- **late3** (`late3: 'on'` | 'off'): skip a setup with 3 or more levels strictly between the 4H open and the entry (the indicator's "levels in / late (3+)"). Decided in lib/reclaim21.js at the close, before a retest moves the entry. The executor's own r20 late3 count is gone.
- **5m level exit** (`levelExit5m: 'on'` | 'off'): L2-L5 also get out on a 5m close back through their level (the 15m close stays). L1 / L1b already used the 5m close back through the 4H open. Exit kind `level-failed`, journal `tf: '5m'`.
- **No NY sweeps** (`noSweepSessions: 'ny'` | 'off'): no L4 / S4 whose signal closes 05:30-15:00 PT (skip `no-sweep-session`). Most full stops were NY sweeps.
- **Retest entry** (`retestEntry: 'on'` | 'off'; `retestOffsetPts: 3`, `retestMaxMin: 60`): L1 / L1b / L4 rest a 3-lot LIMIT 3 pts past the reclaimed level (L1: the 4H open, L4: the swept level) instead of a market order at the close. Stop, T1-T3 and the trail levels stay as at the close. When that price is not between the stop and the close, the market entry stands. The limit is cancelled at T1 (next-level), after 60 min (`expired`, the expiry is in the saved trade record so a restart does not reset it), on a flip, or with 15 min left in the 4H. A market setup does not cancel a resting retest limit; no option-2 shadow for a retest.
- Sizing and targets unchanged: 3 contracts, one each at T1 / T2 / T3 (Mac has not picked a sizing; "Keep my spec" on the targets).
- Offline estimate, the 11 saved days, in-sample (RESEARCH.md): 114 trades, 23 full stops (-$2,196), biggest loss -$306, worst day -$621, worst losing stretch -$886, +$5,152 after TopstepX fees. The 12/17 afternoon build: 170 trades, 28 full stops (-$7,104), biggest -$840, worst stretch -$3,223.50, +$2,503 after fees. 49 of 119 retest limits never fill; about 1 trade in 4 wins.
- Files: lib/reclaim21.js (levelsIn21, sessionOf21, retestOf21, pendingCancel21 expiry, the scan), live-executor.js (switches, validation, rc21Pending expiry, rc21Enter retest record, the 5m level exit), lib/liveStateMachine.js (cancel text and row carry the limit price and the retest), tools/set-reclaim4h.sh (the new switches).

# edge r2.2: the bot reads price like the 4H Live Model v4.7c (Mac 12/17) + the r2.1 review fixes (on top of edge r2.1)

## Trading changes (each behind a switch in `reclaim4h`, shipped value first; the other value = r2.1)
- **Direction from price action** (`directionSource: 'priceAction'` | 'p4h'; Mac 12/17): the direction is the indicator v4.7c engine's (lib/candleEngine.js, f_rcEng ported line by line, dmode 0 "Price action (first extreme)") while it shows a reclaim (RECLAIM / EXPANSION / RETEST); none in OPEN / EXTREME / NO TRADE. L1 / S1 = the 5m close of a new reclaim (a price-action flip included); L1b = RETEST -> CONTINUATION. L5 (the engulf flip) exists only with 'p4h'. The P4H read is journaled alongside (`shadowDir`).
- **Only higher-timeframe opens** (`ltfOpens: 'journal'` | 'trade'; Mac 12/17): the 15m and 30m opens are journal reference only (`ltfOpenRef` on every reclaim row), never a T1-T3, an L2 / L3 / L4 level, a trail level or a late3 count. Monthly, weekly, 4H, 1H opens and the institutional levels stay.
- **Entry on the favour close** (`entryOnFavorClose: 'on'` | 'off'; Mac 12/17 "Yes, expansion close"): 'on' (shipped) = L1 at the EXPANSION close instead of the reclaim close (L1b unchanged); 'off' = L1 at the reclaim close (the 2080cb6 mirror's default). Both points are journaled every time (`reclaim4h_entry_shadow`).
- **Sweeps** (`sweepSetups: 'trade'` | 'record'; Mac 12/17 "I want full setup now"): 'record' journals L4 / S4 with the skip `sweep-record`, no order.
- **Levels as of the trigger candle (r2.1 review MUST P1)**: every period is the one that contains the trigger candle's start (r2.1 read the 4H / 1H / P4H / session one period late at a period start). At a period start its open is the true current-period open (the trigger candle's own open) and the candle never arms (L2 / L3 / L4) on its own open (it stays a target / trail level).
- **Targets and levels as the indicator** (Mac 12/17 "execute the same way"): a level is a target only when MORE than 4 ticks beyond the entry (the indicator's f_tgtLv); `indicatorLevels: 'on'` | 'off' adds the indicator's IB High / Low (06:30-07:30 PT), PWO, PMO and MH / ML to the level set. The no-trade zones are the engine's own (retest zone 5 pts; the 35% extreme zone = NO TRADE in priceAction mode); zE / inZ journaled in the control row.
- **A resting L2 / L3 limit yields** to a market setup (r2.1 review SHOULD 1, the spec): it is cancelled (verified; a fill wins and the market signal is skipped as in-position), `reclaim4h_limit_yield` row.

## Record-only (no trading effect)
- `controlRead: 'on'`: at every 5m close a `reclaim4h_control` row (4H engine dir / phase + 1H engine dir / phase + the last 15m close type, nest aligned / against / partial / none) and `reclaim4h_closetype` rows (RECLAIM, EXPANSION, CONTINUATION, CHOP, SHIFT on 4H and 1H; LEVEL ACCEPT / REJECT on 15m) - lib/closeTypes.js.

## Fixes (r2.1 review)
- Restart while TP1 fills during the downtime (found by the builder's rig smoke, r2.1 had it too): the reclaim trade is resumed and TP1 booked, instead of adopting the rest as a foreign position.
- The resting-limit next-level / late4h checks also run while the 1m bars are stale (NIT). rc4TrailTo trails the runner stop in LEG3_OPEN (NIT). tools/set-reclaim4h.sh: the r2.2 switches, `fixedContracts 1 / 2` refused with a message, `show` precedence (P2).
- Files: lib/candleEngine.js (new), lib/closeTypes.js (new), lib/reclaim21.js, live-executor.js, lib/liveStateMachine.js, tools/set-reclaim4h.sh.

# edge r2.1: Mac's reclaim-bot spec (12/11) on top of edge r2.0 (office/reviews/plans/2026-12-11-reclaim-bot-spec.md)

## What changes (engine 'r21', shipped; `reclaim4h.engine: 'r20'` = edge r2.0 exactly)
- **Direction** = the previous 4H candle's body colour; a doji (body <= 10% of its range, `dojiPct`) = no trade. **Engulf flip**: in the current 4H, price trades beyond the P4H extreme on one side, then a 15m close beyond the other extreme flips the direction at once for the rest of that 4H (one flip). No counter-direction entries.
- **L1 / S1** (5m): the 4H open reclaim on the 5m close that brings price back over the open after it dipped below it (one candle earlier than r2.0's Entry A, which is dropped); **L1b**: the retest of the open that holds and continues (r2.0 Entry B). Stop: beyond the 4H extreme -/+ 1 pt. Early exit unchanged: a 5m close back through the 4H open. Not after an L5 flip in the same 4H.
- **L2 / L3** (15m): a 15m close beyond a level arms it; a 3-lot LIMIT rests AT the level (L2 = the first arm of the 4H / since a flip, L3 = later). Stop: beyond the far end of the acceptance candle, -/+ 1 pt. Cancelled (verified; a fill always wins) when the next level is reached without a retest (a new acceptance there re-arms), the direction flips, 15 min or less are left in the 4H, an entry window starts (existing rule), or another position appears. No 5-min pending expiry for it (`limitExpiry`); kept across a restart (`keepLimitOnRestart`). Shadow rows (`reclaim4h_shadow`): what the confirmed-retest market entry (option 2) would have done on the same level.
- **L4 / S4** (15m): from above, a wick through a level and the 15m close back beyond it: market, stop beyond the sweep extreme -/+ 1. **L5 / S5**: the engulf-flip close: market, stop beyond the trigger candle -/+ 1. L2-L5 early exit: a 15m close back through the entry level (`level-failed`).
- **L6**: `aligned` tag when the current 1H traded through its own open and closed back beyond it in the trade direction (rows only, never a gate).
- Every reclaim stop is capped at 150 pts (`stopCapPts`). **Fixed 3 contracts** (`fixedContracts`), the reclaim trades' own $ cap 3 x 150 x $2 = $900 (`maxRiskUsd`; legacy sources keep maxRiskPerTradeUsd). One contract each at **T1 / T2 / T3** = the next three distinct levels (no T3: leg 3 rides; no T2: two ride). **No break-even at TP1**; the stop is **trailed** to 1 pt past every level (entry snapshot, beyond the entry) that a 15m close breaks and holds, on every live stop (verified replace). **No 4H-close exit** (`holdPast4h`); the session close and morning hold still flatten.
- Levels: the 15m Levels PRO board (PDH / PDL / PDC, Daily Open = the 15:00 PT open, PWH / PWL, Week Open) and levelEvent.htfLevels (MO, PMH, PML) + new, computed as of the trigger candle's start from the 1m bars: 4H / 1H / 30m / 15m opens, the previous completed 1H high / low, P4H high / low / body open / close, Asia / London / NY open / high / low. De-duplicated within 2 ticks.
- Filters: late3 and max-per-4H removed (switches `late3`, `max4h`); kept: one position at a time, entry windows, 15 min or less left in the 4H, daily stop, news wait, pause, the extreme zone (L1: the engine; L2/L3: the trigger candle set a new 4H extreme), a target level must exist.
- minContracts 3 with legacySetups off: the startup check runs on the reclaim path (fixed 3 at the $900 reclaim cap), not on the old setups' stop floors (the `[size]` line says so).
- Journal: `reclaim4h_signal` (taken / skipped), `reclaim4h_arm`, `reclaim4h_cancel`, `reclaim4h_shadow`, `reclaim4h_trail`, `reclaim4h_exit_decision`, `reclaim4h_flatten`, `reclaim4h_exit`, `reclaim4h_stale`, `reclaim4h_gap`: setup id, aligned, level, stop, T1-T3, direction source and the switches.
- Review follow-ups: two stale 5m candles in a row = one health push (rows carry `streak` / `staleToday`); an empty 5m inside trading hours = a `reclaim4h_gap` row; reviewer patch P2 (a new-bucket bar after the re-read proves a no-trade minute); the per-4H count is given back only when no entry was acknowledged (an ack counter, never the phase).
- Files: lib/reclaim21.js (new, pure), lib/reclaim4h.js (direction 'p4h' engine option, P2), live-executor.js (config, the r21 step / manage, sizing, startup guard, refs, startup line with `switches=`), lib/liveStateMachine.js (TP3 leg, trail, no break-even, the limit's own cancel rules, restart keep, `level-failed`), lib/initialQuantity.js (setup-id grades), tools/set-reclaim4h.sh (`set KEY VALUE`, checks `switches=`).

# edge r2.0: the bot trades the 4H reclaim (on top of edge r1.8; Mac 12/10: "its time to make changes", "Remove the 1.5R rule")

## What it does
- **One setup, `reclaim4h`:** the indicator's 4H engine (`f_rcEng`, 4H Live Model v4.0.9) ported to `lib/reclaim4h.js` (pure, no I/O) and run on CLOSED 5m candles the bot builds from its own 1m bars. 4H candles anchored at 18:00 ET (the 14:00 ET candle ends at 17:00).
  - Trend template (Mac 12/10, addenda 1-2): the 4H trend T (engulf of the previous 4H body sets it; continuation / correction keeps it; seeded from the first candle's colour) sets the extreme side. With the trend, the extreme may be a wick of >= 2 pts (RECLAIM at the first with-trend 5m close). `trendTemplate: 'off'` = the first 5m close away from the open, as the indicator.
  - Entry A: the 5m close where RECLAIM -> EXPANSION (close past the reclaim candle). Entry B: RETEST -> CONTINUATION. MARKET, through the existing entry path (`takeEntry` -> `stateMachine.openEntry`), right after the 5m close.
  - Skips (one `reclaim4h_signal` row each, with the reason): `late3` (3+ levels, de-duplicated within 2 ticks, strictly between the 4H open and the entry; addendum 3), `late4h` (< 15 min left in the 4H), `noT1`, `in-position`, `max2per4h`, `window: ...` (the existing day / session rules: daily floor, desync, morning hold, NY-open, Asia blackout, session close, pause, news wait), `risk-cap` (existing sizeForRisk; RISK_CAP_SKIP row as before), `stale` (signal candle closed > 2 min ago, e.g. after a restart), `stop-passed`, `record-only`. No minimum-R rule.
  - Stop: the reclaim 5m candle's low - 1 pt (long) / high + 1 pt (short), absolute (never shifted with the fill, no session floor, no stop cap from the fill). Size: the $ risk cap (sizeForRisk) as today.
  - T1 = the next level >= 4 ticks beyond the entry; T2 = the next level >= 0.35 x ATR14(5m) beyond T1. Level set: PDH / PDL / PDC, Daily Open, 4H Open, P4H Open / High / Low / Close, Asia High / Low, London High / Low, 06:30 Open, VWAP (06:30 PT, 1m).
  - Legs: half (round down, min 1) at T1; the rest gets a break-even stop at TP1 and a TP2 limit at T2 (no T2 level: a break-even runner with no trail).
  - Exits: a 5m close more than 1 tick back through the 4H open = flatten at market (`reclaim-failed`); at the 4H close (10 s before) = flatten (`4h-close`). Both on the existing verified exit (`sessionFlatten`, like the level-loss exit). The session close and the morning hold still flatten.
  - Isolation: while a trade carries the reclaim record (`sm.rc4`), the stop cap from the fill, early adverse exit (X-02), np1, level-loss, smart hold, profit trail, runner ratchet / lock (X-03 / X-04), profit lock, the reversal shadow and so1 do not act on it; the stop-ladder audit and stale-stop sweep (safety) do.
- **Old setups switch `legacySetups`:** 'off' (shipped) = no entry from any old setup (single choke point in takeEntry; one `LEGACY_SKIP` row per 15 min and source); the reclaim re-entry, wave and reversal steps do not run. 'live' = edge r1.8 behaviour.
- Journal: `reclaim4h_signal` (every signal, taken or skipped: phase, entry type, 4H open, extreme, reclaim level, stop, T1 / T2 names and prices, levelsIn, minutes left, trend, wick, skip reasons, the level set, switches), `reclaim4h_exit_decision`, `reclaim4h_flatten`, `reclaim4h_exit` (exitReason, MFE / MAE pts, switches). Push on each entry (side, entry, stop, T1, T2) and each exit. Health alerts unchanged.
- Restart: the engine is recomputed from the bars at every 5m close (same inputs, same phase). The open trade's record (4H open / end, stop, T1 / T2, last 5m candle checked, MFE / MAE, a decided exit) is in the trade-state file and resumes. Per-4H entry count and the last acted candle: `reclaim4h-state-MNQ.json`.

## Review fixes (reviewer FIX-FIRST, 12/11)
- MUST (P1): the 4H candle list built from the last 1500 1m bars starts inside a 4H window; that first, partial candle is now dropped (`candles4h`), so it never replaces the complete candle built from the 15m history and can no longer flip the trend T. Live-merge parity (the feed exactly as the bot builds it): 88 / 88 trend on, 82 / 82 trend off, 0 field differences; without the fix: 6 differences with trend on.
- SHOULD (b): the 1m read after each 5m close must contain that 5m candle's last 1m bar; if not, one re-read at about +10 s; still missing = one `reclaim4h_stale` journal row (missing bar, reads, switches) and no signal (and no open-failure check) from that candle (`createBarReader` in lib/reclaim4h.js). A 5m with no 1m bar at all after the re-read is a halt (CME daily break, weekend): no row.
- The per-4H entry count is saved BEFORE the order call (given back only when no order was placed), so a crash can never allow a 3rd entry in one 4H.
- Startup log: with legacySetups off the `[lv1]` line says the levels-triggered entries are NOT TRADED and names the reclaim4h mode; the `[reclaim4h]` line names legacySetups.
- `reclaim4h_flatten` rows carry the switches.

## Switches (config-local.json; `tools/set-reclaim4h.sh` changes them when flat)
`"reclaim4h": { "mode": "live" | "record" | "off", "trendTemplate": "on" | "off" }` (shipped live / on), `"legacySetups": "off" | "live"` (shipped off). Edge r1.8 and older REFUSE to start with these lines: `set-reclaim4h.sh clear` before a rollback (the rollback script STOPs and says so).

## Files (vs edge r1.8)
- lib/reclaim4h.js (new, pure): engine, trend, 4H windows, 5m / 4H aggregation, ATR14, levels, targets, skip decision, legs, open-failure test.
- live-executor.js: require; CONFIG `reclaim4h`, `legacySetups` + enums; startup line; takeEntry: LEGACY_SKIP and the per-trade gate bypass for source reclaim4h, legs; `reclaim4hStep` / `reclaim4hManageStep` (one 1m read per 5m bucket); the old exit steps guarded by `!rc4On`; reclaim / wave / reversal steps only with legacySetups live; stop cap skipped for a reclaim trade.
- lib/liveStateMachine.js: the `rc4` record (openEntry, snapshot, restore, pending recovery, reset); fill handling without shift / TP1-from-fill / floor / runner plan for it (a fill through the stop exits); no so1 for it; leg labels; flatten kinds `reclaim-failed` and `4h-close`; one `reclaim4h_exit` row and push at reset.
- lib/initialQuantity.js: grade ceilings for source reclaim4h (A / B = 5; the $ cap and baseContracts still size it).
- lib/journalMeta.js: reclaim4h and legacySetups in the projected trading settings.
- tools/set-reclaim4h.sh (new): show | live | record | off | trend-on | trend-off | legacy-on | legacy-off | clear (same staged-write core as set-afterexit.sh).
- tmc-proxy.js and every other file: byte-identical to edge r1.8.

# edge r1.8: server-enforced READ-ONLY MODE for the phone server (on top of edge r1.7; trading logic untouched)

## What it does
With `PROXY_READONLY_KEY` and/or `PROXY_READONLY_CIDRS` set in the proxy's environment, a request is read-only class when it comes from a non-loopback address in the tailnet ranges (default 100.64.0.0/10 and fd7a:115c:a1e0::/48) or presents the read-only key. That class can only GET an 11-route allowlist (the phone page, /bias, the journal and trade reads, /mode); everything else, for every method, with or without any key (the full PROXY_SECRET included), is 403. Default deny: `/flatten`, `/pause`, `/cancel-entry`, `/flag`, `/api/*`, `/terminal.html`, `/prop-farm.html`, OPTIONS and HEAD of anything not allowlisted, odd request lines (`//x`, absolute-URI, `%2f`, `..`).

## Switch
Neither variable set: every well-formed request is answered exactly as r1.7 (tests/readonly-proxy.test.js compares r1.7 and r1.8 on 191 requests: status, all headers, bodies, files written, broker calls; the wrong-key lockout is switched off for that comparison). A bad value stops the proxy at start with `FATAL: read-only mode misconfigured`.

## Crash fix and lockout (all modes, not switchable except the lockout)
- A malformed request target used to kill the whole proxy before the key check; now it is a 400. The request handler, `clientError`, `error`, the broker relay and `uncaughtException` are guarded; one log line per 10 s at most, never the raw request. Tests: tests/readonly-proxy.test.js section 2, tests/fuzz-proxy.test.js (audit cases and 12,000-request seeded fuzz per configuration).
- lib/authLockout.js (new): 10 wrong keys from one non-loopback address in 60 s lock it out for 120 s (429). Loopback never limited; 2000 addresses at most. `PROXY_AUTH_LOCKOUT=off` or `fails:windowSec:lockSec`.

## Files (vs edge r1.7)
- lib/readonlyGate.js (new, pure, no dependencies): CIDR parsing, the allowlist, `decide()`.
- lib/authLockout.js (new, pure): the wrong-key lockout.
- tmc-proxy.js: one require block, one classification block at the top of the request handler, the key gate skipped for the read-only class, `/mode`, the page marker, a startup line. The journal-streaming code is untouched.
- tools/check-readonly.sh (new): PASS/STOP check Mac runs on the laptop.
- Not in this tree: the page patch (terminal 2.3 + read-only view) is delivered separately.

## Known limit
A loopback source is full control by design (the bot's own calls). A forwarder that delivers from 127.0.0.1 (tailscale serve, portproxy to localhost, ssh -L) defeats the address rule; it is only restricted if the phone sends the read-only key. Do not forward the tailnet through a loopback forwarder (NOTE.md).

# Change 5: exitOnLevelLoss (exits5m r1, on top of the Nov 2 build lv1 r13.3.5, pkg-A47, executor 07e8e798)

## What it does
Before TP1 (phase LEG1_OPEN) only: when a completed 5m bar closes 1+ tick back through the trade's trigger level against the position
(long close < level, short close > level), the whole position is closed at market through the existing verified session-close
exit (`sessionFlatten`, kind `level-loss`): stop and TP cancelled verified, stops put back if the market exit is rejected.
The stop is never moved or tightened. A wick does not count, nor the still-forming bar. Never before the fill; a bar that ended
before the fill never counts. After TP1 it does nothing (a decided exit that TP1 beats is abandoned). The decision is saved before
the exit is sent; the journal row `level_loss_exit` {t, level, levelName, close5m, qty, entry, pnlPts, barT, dir, journalId} is written once.

Trigger level = the entry's `signalContext.levelProof.price` (the level event the order was taken on). No level proof (MAC-only entry,
adopted position) = never evaluated.

## Switch
`"exitOnLevelLoss": false` in config-local.json turns it off (shipped default true). Off: no 5m read, no level noted, no state field,
np1 runs as before; the trade-state file and decisions are identical to Nov 2 (test 5).

## Files (vs pkg-A47)
- lib/exits5m.js (new, pure): `completedBars`, `levelLost`.
- live-executor.js: :62 require; :1441 CONFIG default `exitOnLevelLoss: true`; :1982 startup log line; :4239-4268 level note map,
  one 5m read (12 bars) per 5m bucket, `levelLossStep` (arms `stateMachine.lossLevel` once the fill's journal id is known);
  :5528 level noted when the order is handed off; :5930 called each poll before np1 (np1 skipped while a level-loss exit is under way).
- lib/liveStateMachine.js: :33 require; :37 `levelLossStep` persisted; :63 `lossLevelRestore`; :154 field; :258 saved in the trade
  state; :346-347 restored (flattenKind 'level-loss' kept); :1094 `levelLossStep` decision; :1215 level-loss label in `sessionFlatten`;
  :1236 close cause `level_loss`; :1758 flat-confirm message; :2572 cleared on reset.
- lib/journalMeta.js:42 `exitOnLevelLoss` added to the projected trading settings.

## Restart
`lossLevel` (incl. a decided `exitAt`) is in the trade-state file. After a restart the machine evaluates only bars that ended after
the restored fill time; when the fill time does not restore (np1 coverage invalid) it uses the restore time, so a bar completed
before the restart is not evaluated. A decided exit resumes without a second journal row.

## Known limits (not changed, for the reviewer)
- The level is held in memory between the order and the first LEG1_OPEN poll: a restart while the entry is still resting, or before
  that first poll, leaves that trade without the level-loss exit (it trades exactly as Nov 2).
- It uses the session-close exit as is: an exit whose broker outcome is unknown (timeout) is treated like a rejection (stops put
  back, retried), as the session close does today; np1's halt-on-unknown is not applied to it.
- If TP1 fills during the exit's cancels, the remaining size is still closed at market (the exit was already decided).

## Tests (Node 18.19.1, offline, stubbed broker): exits-build/tests/c5-tests.js - 25 passed, 0 failed
1 fires long and short on a 5m close through (journal row fields checked; stop untouched; close exactly at the level does not fire);
2 wicks do not fire (incl. a forming bar beyond the level); 3 no fire in LEG23_OPEN / LEG3_OPEN; 4 no fire in PENDING_ENTRY / FLAT
or on a bar that ended before the fill; 5 off: executor gate, state snapshot and np1 decisions identical to the pkg-A47 machine;
6 save, restore (level + fill time kept), no fire on the same bars, fires once on the next bar, decision on disk, second restart
resumes the pending exit without a second row.

## Boot pass (boot-run.py, fake broker, Node 18.19.1, live config-local)
run1: Entering live loop at 1.5 s, 29 overrides applied, peak RSS 224 MB, no errors, clean SIGINT exit.
run2 (restart): live loop at 1.0 s, 29 overrides, peak RSS 232 MB, no errors.
run3 (config-local + exitOnLevelLoss:false): accepted by the strict loader (30 overrides), "level-loss exit off", live loop, no errors.
