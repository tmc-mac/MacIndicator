# 4H Live Model v3.14: changelog

Base: v3.13 as installed (desktop text Tiny). Deliverable: `4H-Live-Model-v3.14.pine` (1811 lines, Pine v6).
Pure migration kept separately: `v6-migration-only.pine` (v3.13 logic, v6, nothing else changed).

## Upgrade 0: Pine v6 migration + publish-ready
- `//@version=6`, plus `dynamic_requests = false` in `indicator()`. This keeps v5 request behaviour, and the nested bias requests need it.
- No other code change was needed. The compiler raised no strict-bool, ternary-type or na-bool errors.
- **Request audit.** Every call is at global scope, never inside a loop or a condition, and keeps its symbol, timeframe, expressions, lookahead and default gaps. Three same-timeframe groups were merged into tuples to free request slots:
  - P4H with P2 (the 4H candle before P4H): one 240 call;
  - the four weekly values: one W call;
  - the four monthly values: one M call.
  The parity runs below prove the values are identical.
- **Request count: 39 of 40.**
  - 10 base calls: 240 lookahead_on, 240 lookahead_off, W, M, 3/5/15/30/60, and the lower-timeframe feed.
  - BIAS outer calls: 15/60/240 `request.security` and 15m `request.security_lower_tf`.
  - Nested calls: 5 inside each of the 4 bias contexts, plus 5 for the chart-timeframe bias.
- **Forced v6 behaviour changes: none found.** The one theoretical difference is v6 bool history on bar 0 (`lvInAsia[1]` is false, not na). It affects only the first bar of history, and its result is overwritten on the same bar.
- **Header and labels.**
  - The header is plain language: what the model is, what the chart and dashboard show, the data rules. It has no dev notes, version history, names or performance claims.
  - Every input label is in plain words. Tooltips no longer carry names or dates.
  - Comments in the code body no longer carry names, dates or version tags.
  - New inputs are appended after the existing ones, so the saved settings of existing inputs keep their positions.
- Removed dead display variables that were computed but never shown (old MODEL/LOCATION/RANGE strings). No visible information is lost.

## Upgrade 1: readability (presentation only)
- **Row groups**, shaded as bands (input "Shade the dashboard row groups", on):
  - HEADLINE: ENTRY, 4H NOW.
  - PHASE: BIAS, 4H, chart TF, STATE.
  - PLAN: CHECK, IN THE WAY, WATCH.
  - TIMEFRAMES: 3m to 1H, TF ALIGN, 3-CANDLE.
  - OTHER: GRAB / SHIFT, 4H CLOSE.
- ENTRY and 4H NOW are one text size larger on desktop (input "ENTRY and 4H NOW one text size larger", on).
- The desktop text default is now **Small** (was Tiny). Mobile stays Small.
- **Colors:**
  - Green/red mean direction only.
  - Amber means a warning only: IN THE WAY, NOT CONFIRMED, chop/basing, POKE/TESTING/SHIFTING, CHOP STAND ASIDE, the 4H NOW warnings.
  - Gray/white mean neutral facts.
- **Color changes:**
  - The neutral title went from purple to gray.
  - SHIFTING went from orange to amber.
  - LIQUIDITY GRAB ✓ went from an amber background to the original side's direction color (the original side held).
  - WATCH ★ went from amber to white (the ★ stays).
- **Level labels:** key-level labels sit on the same solid dark plate as the path labels. The 4H reference labels already had solid colored plates, which are kept (dark-blue text would not read on a dark plate). The new input "Level labels: name only (no price)" (off) also applies to IN THE WAY.
- **Rows moved:**
  - 4H NOW is directly under ENTRY (new row).
  - BIAS, 4H, chart TF and STATE moved up under it, so MODEL, 4H NOW, BIAS and ENTRY read at a glance.
  - CHECK, IN THE WAY and WATCH moved below them.
  - Mobile uses the same order.
- **Nothing removed.** Row count: desktop 19 including the title (table 2 × 19, was 2 × 16). Mobile 12 including the title (13 with the optional 3-CANDLE row); it was 9.

## Upgrade 3: 3-CANDLE (3WS / 3BC)
- **Rules.** Three consecutive same-direction candles:
  - each body is at least 50 % of its range;
  - the wick on the close side is at most 25 % of the range;
  - each close is beyond the previous close;
  - each open is inside the previous body (switchable).
- **Closed candles only, no requests.** The 15m/30m/1H/4H candles are built on closed chart bars:
  - Timeframes at or above the chart's are built from the chart's bars, using TradingView's own periods.
  - Timeframes below the chart's (for example 15m on a 1H chart) are built from the chart bar's 1m/3m/5m bars.
  - A pattern counts only after its third candle has closed. Age is counted in that timeframe's candles.
- **Row:** `15m 3WS 2 ago · 30m — · 1H 3BC 1 ago · 4H —` (compact since the review). A pattern drops off after N of its own candles (6).
- **Chart:** a small 3WS/3BC tag on the third closed chart candle (the newest 20 are kept).
- **Alert** (off by default) names the timeframe and the pattern.

## Review fixes (after the independent review: ship with fixes)
- **Basing reads CLOSED candles only.** On the live bar the previous bar's reading is shown, so STATE, the trap tag and 4H NOW "CHOPPING" cannot flicker inside a bar. History is unchanged by this.
- **Basing rule (c) is now "a close beyond the EARLIER range = breakout".** Each close is tested only against candles i+1..N−1, so the impulse candle entering a base no longer delays BASING. See the formula below.
- **Flip wording:** "RECLAIMED THE OTHER WAY ▲/▼ · back through the open", in the direction color. "RECLAIM LOST" and amber are kept for the engine's lost state only.
- **Next target:** the P4H high/low while the 4H candle has not yet traded through it (kH < P4H high / kL > P4H low); otherwise the ENTRY gate's target.
- **Mobile short forms:**
  - 4H NOW: "DRIVE ▼ thru P4H L · no setup", "EXPANDING ▲ → P4H H 27,210", "CHOP · basing under PDH", "RECLAIMED OTHER WAY ▲ · RT", "RECLAIMED ✓ · RT".
  - BIAS: "5m +0.12 LEAN ▲ · 15m +0.04 CONT · CHOP" (STRONG / CTRL / LEAN / CONT).
  - Desktop 3-CANDLE is compact: "15m 3WS 2 ago".
- **Lower-timeframe patterns on higher charts** (15m on a 1H chart, and so on) are confirmed at the chart candle's close. This is stated in the alert tooltip.
- **Shadowing warnings:** the score function's local variables are renamed with an `lp_` prefix. This is a pure rename; values do not change.
- **Level labels on desktop** sit 8 bars further right (the key-level lines and the IN THE WAY line end there too), clear of "3 RECLAIM ×2 · RETEST ◀". Mobile is unchanged.
- **BIAS origin:** BIAS went ahead on MacArthur's recommendation after Mac asked "Which do you think is best?": an exact port, on 15m / 1H / 4H. The bands are from Mac's 12/04 spec: STRONG ≥ 0.45, IN CONTROL ≥ 0.22, LEANING ≥ 0.10, CONTESTED inside ±0.10.
- **Not yet verified for the review build** (TradingView daily quota exhausted): the validation, the 1m/5m/4h runtime runs, the 15m parity re-run and the two-run test. See "Verification".

## Upgrade 4: basing (STATE row)
The exact formula, also written in the code. The window is the last N chart candles (N = 6), live candle included. wHi/wLo are the window's highest high and lowest low; R = wHi − wLo.
- (a) **Tight:** R ≤ 1.0 × ATR(14) × √N. √N scales one candle's ATR to an N-candle window, so the default is 2.45 ATR.
- (b) **Flat:** |close − open[N−1]| ≤ 25 % × R.
- (c) **No breakout close:** each close lies inside the high/low range of the window's EARLIER candles, i+1..N−1. The oldest candle has no test.
- **BASING** = (a), (b) and (c) together.
- **Location:** at the C4H LOW/HIGH when the window's low/high is within the AT LEVEL tolerance of the 4H low/high; else at the key level inside [wLo − tol, wHi + tol] nearest to price; else mid-range.
- **Trap wording:**
  - At the C4H LOW, or at a level at/below the base middle, after a down-move of at least 1 ATR (close[N] − close[2N]): "· don't sell lows".
  - The mirror case: "· don't buy highs".
- It is read on CLOSED candles only: the live bar shows the last closed bar's reading.

## Upgrade 5: 4H NOW
Mac's phrases, built from the existing f_life values:
- "CREATING THE EXTREME · LOW forming x"
- "EXTREME SET · LOW x · waiting for the reclaim of open"
- "RECLAIMED ✓ · holding above the open" or "· RETEST at the open"
- "EXPANDING ▲ · body building · next target P4H HIGH x"
- "CHOPPING · reclaimed but no new prices · basing under PDH"
- "DRIVE ▼ · ran through P4H LOW, no reclaim — not a setup"
- "RECLAIM LOST · back through the open"

Stage 1 reads "OPEN · waiting for the extreme", which is the existing path wording. The next target is the P4H high/low while it is still ahead of price; otherwise it is the ENTRY gate's target level.

## Upgrade 2: BIAS (level control score)
- An exact port of the Levels PRO score (the desk module, unedited apart from comments), read on the last closed 15m, 1H and 4H candle (`[1]` + lookahead_on).
- **Desktop:** `15m +0.31 IN CONTROL ▲ · 1H +0.12 LEAN ▲ · 4H +0.48 STRONG ▲`.
- **Mobile:** the chart timeframe and 15m.
- A 15m |score| below 0.10 turns the row amber and appends "— CHOP, STAND ASIDE".
- **Charts above 15m:** the 15m value is the last COMPLETED 15m candle's score, read from `request.security_lower_tf` (the last element on a closed chart bar, the one before last on the live bar). It is not blanked.
- **On a 4H chart the 1H shows "1H —".** A completed-candle read would need 6 more requests, which would go past 40.
- **Bands:** the Levels PRO lean tier is 0.099; this uses Mac's 0.10. So [0.099, 0.10) reads LEANING in Levels PRO and CONTESTED here.
- The Levels PRO **SHIFTING override is not included**.
- **Alert** (off by default) when the 15m enters or leaves CONTESTED.

## New inputs (defaults)
- **4H NOW row:** Show the 4H NOW row = on.
- **Basing:**
  - Detect basing = on;
  - candles in the window = 6;
  - tight range = 1.0 × ATR × √N;
  - little progress = 25 %;
  - trap move = 1.0 ATR.
- **3-candle patterns:**
  - Show the row = on;
  - minimum body = 50 %;
  - maximum close-side wick = 25 %;
  - open inside the previous body = on;
  - drop after = 6 candles;
  - chart tags = on;
  - alert = off;
  - show on mobile = off.
- **Readability:**
  - shade the groups = on;
  - ENTRY/4H NOW one size larger = on;
  - level labels name only = off.
- **BIAS:** show the row = on; CONTESTED alert = off.
- **Changed default:** dashboard text size Tiny → Small.

## Object limits (worst case)
- **Boxes:** 2 of 20.
- **Lines:** 4 candle wicks, 5 path, 4 4H levels, 12 key levels (30 at the input maximum), 1 IN THE WAY = 26 (44 at the input maximum) of 120.
- **Labels:** 2 candles, 7 path, 4 4H levels, 12 key levels (30), 1 GRAB, 1 IN THE WAY, 20 pattern tags = 47 (65 at the input maximum) of 120.
- **Table:** 2 × 19.

## Verification (TradingView, CME_MINI:MNQ1!)
**The results below are for the build BEFORE the review fixes.** After the fixes the TradingView daily quota was exhausted. The validation call was refused (TOOL_QUOTA_EXCEEDED), so the review build is **not yet compiled**, not run on 1m/5m/4h, and not re-run for parity or the two-run test.

Mechanical check: none of the old-logic code lines (the plan, gate, A+, levels, life engine, timeframe closes, GRAB) were changed by the fixes. The only changes are to display, basing, the 4H NOW text, the renamed score function and the label positions.

- **Compile.** `v6-migration-only` and the full v3.14 file: valid, 0 errors.
  - The pre-BIAS v3.14 had 0 warnings.
  - The final file has 48 warnings, all "Shadowing variable" inside the ported score function (its local level names match the script's globals). They change no values.
  - Fix: move `f_lpBias` above the KEY LEVELS block. Not done, because it would need another validation and the tool quota is nearly used up.
- **Parity, v5 base vs v6 migration.** Every key series was hoisted from the `barstate.islast` block over the last 260 bars: side4, stage, now4, ext4, the reclaim count and flips, drive, plan state and target, enter, A+, setupOk, wayOn, GRAB state, TF align, s3/s5/s15/s60, the lengths of the ENTRY/CHECK/stage text, P4H O/H/L/C, kO/kH/kL, PDH/PDL/PDC, DO, Asia H/L, London H/L, VWAP, PWH, MO, 06:30 open, IBH, and bSide/bExtP/bNow/bRF/bExp/reclaim count/bStage. They were compared as per-bar group checksums plus a packed state code.
  - **15m:** 199 closed bars, 0 mismatches.
  - **1h:** 199 closed bars, 0 mismatches.
  - The only difference was the live bar, which moved between calls.
- **Parity, v5 base vs the final request structure.** The merged tuples and the lower-TF feed with `time` added: 15m, 197 closed bars, 0 mismatches. Every other old-logic code line in v3.14 is byte-identical to the migration (checked mechanically).
- **New series, cross-check.** The 1h chart builds its 15m/30m candles from intrabars; the 15m chart builds them from chart bars. They agree on the 15m, 30m, 1H and 4H patterns: 198 bars each, 0 mismatches.
  - The bias values line up bar for bar within 5.9e-5.
  - The plain 1H/4H requests, which are the same code on both charts, differ by the same amount (≤1.6e-5), so this is history depth (EMA warm-up, monthly accumulators), not the lower-TF read.
- **No repaint (two independent runs, 1h):** basing, chart pattern, the four timeframe patterns and four bias values: 199 closed bars × 10 series, 0 changed values.
- **Not run:** 5m parity and a second 15m two-run test (tool quota).

## Conflicts
1. **Stage list.** The spec lists 6 stages; the live code has 4 (ruling 1). The 4 are kept.
2. **"Never flips mid-candle."** The live engine flips on a later opposite reclaim (ruling 2). This is kept. When the latest reclaim is a flip, 4H NOW reads "RECLAIMED THE OTHER WAY ▲/▼ · back through the open" in the direction color.
3. **"RECLAIM LOST · back through the open."**
   - Since the every-close-counts rule, the 4H engine has no lost state: `lostS4` is always false, and a close back through the open is a reclaim the other way.
   - "RECLAIM LOST" is wired only to the engine's lost flag (it never fires today). The flip case uses the "reclaimed the other way" wording.
   - A live poke back through the open with no 3m/5m close reads as RETEST, matching the gate.
   - **Proposal:** Mac confirms this reading, or asks for a display-only "back through the open" warning on a live poke.
4. **3WS/3BC "request.security per timeframe."** With BIAS added, 8 pattern requests would exceed 40. The candles are built from closed chart/intrabar bars instead. The rules are the same and the result is proven equal across two build paths.
5. **BIAS 1H row on 4H charts** shows "1H —" (request budget). The lean tier is 0.10 vs Levels PRO's 0.099. There is no SHIFTING override.
6. **Mobile grew from 9 to 12 rows** because 4H NOW, BIAS and STATE are required. 3-CANDLE is off on mobile by default.
7. **Saved settings.** The new Small default only applies to a fresh add. A chart that already saved "Tiny" keeps it until it is changed in the inputs.
8. **Basing on closed candles.** The spec asks to describe what price is doing now; the invariant says nothing new may repaint. The invariant wins: basing updates at each chart-candle close, one candle behind a live read.
