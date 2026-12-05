# 4H Live Model v3.15: changelog

STATUS: **UNVALIDATED.** Built and statically checked. The TradingView tool was in cooldown (TOOL_QUOTA_EXCEEDED) when the compile/run was attempted, so nothing below has been compiled or run yet. See "What is and is not verified".

Basis: Mac's pasted v3.14.1 (`basis-v3.14.1.pine`, 1,750 lines). v3.15 is 2,000 lines. Only **28 basis lines changed or were removed**; everything else is byte-identical (`diff-vs-basis.txt`). The 28 lines are: the version strings (3), the table size (1), the 4H NOW row's two hoisted definitions (2), the f_candle signature and its box line plus the two calls (4), the three rows of nStamp tracking (1 declaration is an insert), and the 14 f_rowBg + 5 f_tfRow row indexes, which shift by `rb`. No new `request.*` call: 24 `request.security` + 4 `request.security_lower_tf` call sites, the same as the basis.

## What was built (Upgrade 6)

**One shared state block** (global scope, every bar, right before the DRAWING section). It reads the outputs of `f_fourNow`, the confirmed-state engine that already feeds the 4H NOW row: `nPeriod, nDir, nStage, nLost, nOpen, nHigh, nLow, nClose` (+ a new `nStamp`, the confirmed close time of the 3m/5m candle the state was read from). From them it derives, per bar: `zPh` (the phase), the target, near/done flags, the extreme-extension clock, the opening/closing windows, the phase color, the tint, and the alert transitions.

Phase `zPh`: 0 none · 1 AT THE OPEN (no extreme yet) · 2 extreme forming (nStage 1) · 3 extreme set (nStage 2) · 4 reclaimed, expansion zone live (nStage 3-6) · 5 near the target · 6 move done (target tagged) · 7 reclaim lost · 8 drive. Priority: lost > no direction > drive > forming > set > done > near > live.

**6a Price zones** (4 persistent boxes + 3 persistent labels, updated in place, current 4H candle only, drawn with `xloc.bar_time` from the candle start to its close):
- NO-INTEREST ZONE (amber): open to the confirmed extreme. Grows as the extreme extends; fades after the reclaim. Label "NO INTEREST — EXTREME ZONE".
- EXPANSION ZONE (green bullish / red bearish): open to the target. Dashed outline only before the reclaim ("YOUR TRADE — AFTER THE RECLAIM"); filled after it; gray when the target is tagged ("MOVE DONE"); dashed red outline when the reclaim is lost ("RECLAIM LOST"); not drawn on DRIVE.
- TARGET ZONE: the last `nearTgtPct`% of the open-to-target distance, shown only in phase 5. When the target is tagged the expansion zone goes gray.
- AT THE OPEN marker: thin band at the open (phase 1 only) labeled "AT THE OPEN — NO EXTREME YET".

**6b Tint**: one `bgcolor(..., force_overlay = true)` in global scope. Priority RECLAIM LOST > OPENING/CLOSING window > phase. Colors: at the open gray-blue #6b86a8; forming/set amber #ffb300; reclaimed/near green or red by template; done gray #9e9e9e; lost = RECLAIM LOST color at (tint transparency − 8, min 60); drive #8b5a5a; opening window violet #7c4dff; closing window orchid #ce93d8. Default transparency 92.

**6c Windows**: from the chart bar's own time, so they never change inside a bar. On a chart coarser than the window (a 1H chart and a 15-minute window) the tint covers whole chart bars.

**6d Patience panel** (dashboard): ZONE (second line = the patience line), PHASE CLOCK (desktop only), TIME; right after 4H NOW. Mobile: ZONE (one line, no patience line) and TIME only.

**6e Alerts** (global scope, `varip` transitions, real-time bars only): reclaim confirmed (default ON), reclaim lost, target tagged, closing window (default OFF).

**6f** C4H LIVE candle border takes the phase color (width 2, own toggle, default on). P4H unchanged.

## New inputs (group "Zones & Patience", appended after the existing ones)
| input | default |
|---|---|
| Price zones on the chart | on |
| Zone labels | on |
| Background tint by 4H phase | on |
| Tint transparency (70-98) | 92 |
| Opening window, first N minutes (0 = off) | 15 |
| Closing window, last N minutes (0 = off) | 15 |
| Near the target, % of open-to-target distance still to go | 20 |
| Patience rows (ZONE, PHASE CLOCK, TIME) | on |
| Color the C4H LIVE candle border with the phase color | on |
| Alert: 4H reclaim confirmed | on |
| Alert: 4H reclaim lost | off |
| Alert: 4H target tagged | off |
| Alert: entering the 4H closing window | off |

## Dashboard
Table rows: desktop 20 → 23, mobile 14 → 16 (shrinks back when "Patience rows" is off, via `rb`). ZONE=3, PHASE CLOCK=4, TIME=5 (mobile: ZONE=3, TIME=4); every later row index shifts by `rb` (3 desktop, 2 mobile). Nothing removed. ZONE uses amber text and background only while the extreme is forming/set and for "price through the open" (the patience color, as in the tint), direction color in expansion/near/drive, and neutral for at-the-open and done.

## Engine outputs used
`f_fourNow` → `nPeriod` (guards that the state belongs to the current 4H candle), `nDir` (template, locked by the first excursion), `nStage` (1 forming, 2 set, 3-6 reclaimed), `nLost`, `nOpen`, `nHigh`, `nLow`, `nClose` (confirmed 3m/5m close), `nStamp` (new, time of the confirming candle). Plus `p4H` / `p4L` for the target and the drive test. The 4H NOW row now reads `zTgtRaw` and `zDrive` from the shared block (same formulas as before, same wording).

## Conflicts and rulings
- **R1 base**: Mac's pasted v3.14.1, not MacArthur's earlier v3.14 candidate. Differences Mac can decide on: the basis sets `dynamic_requests = true` (candidate: false); its bias is the condensed `f_biasScore`, not the parity-proven `f_lpBias`; its 4H NOW row is fed by `f_fourNow`; it lacks the review fixes (mobile strings, basing on closed candles, flip wording, nextT, rule-(c) fix, lp_ renames, +8 label offset). Nothing was merged.
- **R2 engine**: the spec says f_life; the 4H NOW row uses f_fourNow (confirmed, never flips, 3m/5m close cadence). Zones follow f_fourNow so ZONE always agrees with 4H NOW and never flickers. f_life is untouched. **Known disagreement (reported, not fixed):** f_life (4H row, gate, plan) flips the side when a later reclaim goes the other way; f_fourNow never does.
- **R3 phases**: done as specified. Only nStage 4 is EXPANDING; 3, 5 and 6 are "reclaimed, zone live".
- **R4 target**: P4H HIGH/LOW only counts when it lies beyond the open. If not, the far end of the expansion zone uses the nearest level beyond the open, the ZONE row says "no target level ahead", and NEAR THE TARGET / MOVE DONE are not raised. **Edge to know:** the unchanged 4H NOW row reads `targetReached` without that check, so in that gap case it can say "target reached" while ZONE does not. Fix would be a 4H NOW wording change, left for Mac.
- **R5**: `extT` is tracked in global scope from `nStamp`; no change to the engine tuple. "MIN AGO" is exact to the confirming 3m/5m candle. "MIN IN" and the TIME row use `timenow` (live bar), so they only advance on ticks.
- **R6 wording additions** (Mac's words, flagged): "PRICE THROUGH THE OPEN · waiting for the 5m close" (price through the open on the reclaim side before the reclaim is confirmed, or back through it after); the DRIVE line "DRIVE ▲/▼ · ran through P4H HIGH/LOW, no reclaim — not your trade"; "NEAR THE TARGET · move nearly done" for the spec's "MOVE DONE territory"; PHASE CLOCK "NO EXTREME YET · n MIN IN" at the open; a mirrored forming line "Every pop is the candle making its high…" for bearish; expansion label "YOUR AREA — EXPANSION ZONE → <target>". No patience line for AT THE OPEN, DRIVE or NEAR THE TARGET; PHASE CLOCK shows "—" in the reclaimed/done/lost/drive phases.
- **R7**: boxes 2 (side candles) + 4 persistent = 6 of 20; labels: 3 persistent added; lines unchanged.
- **R8 / R9 / R10 / R11 / R12**: as specified. Alerts: one `alert()` per transition, `alert.freq_once_per_bar`.
- **R13 dynamic_requests = true**: no effect on the new code (it adds no request call). Unverified side effect: none seen statically.
- **Live-price pieces**: the ZONE row's "at the open / through the open" sub-state and the PHASE CLOCK distance use the live close, so those two texts can change per tick even though the phase cannot. The tint, the boxes and the near/done flags use confirmed values only.
- **Near-target** can toggle between phases 4 and 5 as confirmed closes move in and out of the last 20%; there is no hysteresis.
- **Stale-stage note**: when `nLost` is true the engine keeps its previous nStage; the lost test is checked first everywhere (as the 4H NOW row already does).

## What is and is not verified
- **Done (static)**: exact-match patch with 0 anchor failures; no name collisions between the 130 new names and the basis; request call-site tally identical to the basis; the mock phase table derived by hand (below).
- **NOT done (tool cooldown)**: TradingView compile of the full file; the v5-basis vs v3.15 numeric parity run; the phase test on real data; the 1H/5m/1m/4H runtime runs; the repaint test. The market is closed until Sunday evening, so no live bar exists to test repaint on until then.
- **Ready to run**: `runs/H_unit.pine` (302 lines, the new blocks + a mocked engine cycling 12 states; expected zPh by bar_index % 12 = **1,2,3,3,4,4,5,7,2,4,8,6**), `runs/H_v315.pine` and `runs/H_basis.pine` (full files with 62 / 54 probe plots; the common probes align by plot index; v3.15 adds 8 at the end). Each full harness is about 30k tokens to submit, so run it from a fresh desk.
