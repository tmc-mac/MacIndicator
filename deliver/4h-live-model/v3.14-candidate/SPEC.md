# 4H Live Model v3.14: Mac's spec (12/04, verbatim) + MacArthur's rulings

## Base
- `base-v3.13-live.pine` (sha256 prefix 7757b23d) is the build Mac runs. It is the repo v3.13 with the desktop text size default set to "Tiny".
- NOTE: an earlier repo "v3.14" (3 IN A ROW row, 11/27) was never installed. Do not start from it. The new 3-CANDLE row (Upgrade 3) supersedes it.

## MacArthur's rulings on spec conflicts (apply these; list each in the changelog under "Conflicts")
1. **Stage list.** The spec says OPEN > EXTREME > RECLAIM > EXPANSION > TARGET > CLOSED. On 11/24 Mac ruled "We can remove target and closed, I only care for the first 4", and the live code has 4 stages. Keep the 4 stages exactly.
2. **"The template never flips mid-candle."** The live f_life engine deliberately flips the side when a later reclaim closes through the open the other way (latest cross wins, flips counter; Mac asked for this 11/25 when the open was reclaimed more than once).
   - Parity is the acceptance bar, so do NOT change this. Flag it.
   - The 4H NOW row may say "RECLAIMED THE OTHER WAY" when the flips counter is > 0, if that is the honest wording.
3. **Upgrade 2 (BIAS) is ON HOLD** pending Mac's decision.
   - The Levels PRO v2.4.2 control score exists: `deliver/levels-pro-2.4.1/LevelsPRO-v2.4.2.pine` section 9, `bias_score`. It is a stateful per-level engine (sections 4-7, about 900 lines over 27+ levels).
   - Do not build it.
   - Leave the table room for one BIAS row, placed in the PHASE/PLAN groups as you see fit, and a commented hook.
4. **Version label.** v3.14, as Mac asked.

## Mac's spec (verbatim)

WHAT MUST NOT CHANGE (invariants)
- The model rule: a 4H candle's life is OPEN → EXTREME → RECLAIM → EXPANSION → TARGET → CLOSED. Whichever extreme forms FIRST names the template (low first = BULLISH, high first = BEARISH); the template never flips mid-candle. The model is a read of what the candle is doing, never a prediction.
- RECLAIM = a 3m / 5m candle CLOSES through the 4H open (the confTF input). No percentage thresholds for stages.
- P4H values confirmed-only (lookahead_on + [1]); nothing new may repaint. Any new detection fires only on CLOSED candles of its own timeframe.
- The levels set exactly as built (Levels PRO v2.4.2 math), the AT LEVEL logic, the WAIT / ARMED / GO plan, the entry gate, A+, patience/chase rules, GRAB/SHIFT, full alignment, alerts, and mobile mode all stay and keep working.
- Stay inside Pine object limits (boxes 20 / lines 120 / labels 120). The dashboard table is currently 2 × 16 — resize it as needed for the new rows and say so in the changelog.
- Every new feature gets its own input toggle in its own input group, so Mac can turn each one off without touching the rest.

UPGRADE 0 — PINE SCRIPT v6 MIGRATION + PUBLISH-READY (do this FIRST)
Mac wants to publish this script, and TradingView's current standard is Pine Script v6. The attached code is //@version=5.
- Migrate the whole script to //@version=6 and fix every v6 incompatibility until it compiles clean: strict boolean typing (conditions must be real bools, no numeric truthiness), ternary branches must share one type (watch the string/float/na mixes in the dashboard text builders), and v6's stricter typing on function returns and var/varip declarations.
- v6 makes request calls dynamic by default — audit every request.security / request.security_lower_tf call (there are ~12) so behavior is identical to v5: same values, same lookahead settings, no new repainting, and stay inside TradingView's request limits. No request calls inside loops or conditional local scopes unless v6 semantics require it and the output is provably unchanged.
- Behavior parity is the acceptance bar: v3.14 on v6 must produce the same MODEL, stage, plan, gate, and level values as v3.13 on v5 at the same moment on the same chart. If a v6 rule forces a behavior change anywhere, flag it in the changelog — do not ship it silently.
- Publish-ready finish: a clean header comment that describes what the indicator does in plain language (what the 4H model is, what the dashboard shows), no leftover dev notes or version-archaeology comments in the published header, all inputs labeled in plain words (a stranger should understand every setting), and no claims of profit or performance anywhere in the code or comments.

UPGRADE 1 — READABILITY PASS (presentation only, no logic changes)
- Dashboard hierarchy: the two rows Mac acts on — ENTRY and the new 4H NOW row (Upgrade 5) — get the strongest visual weight. Group the rest: PLAN (ENTRY / CHECK / IN THE WAY / WATCH), PHASE (4H NOW / 4H / chart-TF stage), TIMEFRAMES (TF rows / TF ALIGN), then the rest. Use background shading to separate the groups instead of relying on text alone.
- Color discipline: green/red only for direction, amber only for warnings (IN THE WAY, CONTESTED/chop, NOT CONFIRMED), gray/white for neutral facts. Nothing else gets a bright color.
- Level labels on the chart: give the level labels the same solid-plate treatment the path labels already have (v3.9) so the name + price reads cleanly over candles; add an input to show name-only labels (no price) for a cleaner chart.
- Side candles: keep P4H muted, C4H LIVE vivid; make sure the wick/border contrast reads on both light and dark chart themes.
- No information may be removed in this pass — if a row has to move or merge to fit, say which and why in the changelog.
- Readability is an acceptance criterion: change the dashboard text-size default from Tiny to Small on desktop (mobile already defaults to Small); every dashboard row must be legible at a normal chart zoom; level and path labels must not collide at the default offsets on a 15m NQ chart; all text must read on BOTH light and dark chart themes; and the 5-second glance test — MODEL, 4H NOW, BIAS band, and ENTRY readable in one look — must pass on desktop and in MOBILE MODE.

UPGRADE 2 — BIAS: ON HOLD (see ruling 3).

UPGRADE 3 — THREE WHITE SOLDIERS / THREE BLACK CROWS (15m, 30m, 1H, 4H)
Detect them on closed candles of the 15m, 30m, 1H, and 4H timeframes (request.security per timeframe, confirmed values only — a pattern counts only when its third candle has CLOSED, and it must never appear and then vanish):
- Three White Soldiers: three consecutive bullish candles; each opens within the previous candle's body; each closes above the previous close and near its own high; bodies are real (not dojis).
- Three Black Crows: the mirror — three consecutive bearish candles; each opens within the previous body; each closes below the previous close and near its own low.
- Strictness inputs (defaults): minimum body as % of the candle's range (50%), maximum wick on the close side as % of range (25%), and whether each open must sit inside the prior body (on).
- Dashboard: one row, 3-CANDLE, showing per timeframe the most recent completed pattern and how fresh it is, e.g. "15m 3WS ✓ (2 bars ago) · 30m — · 1H 3BC ✓ (1 bar ago) · 4H —". A pattern older than an input number of that timeframe's bars (default 6) drops off the row.
- Chart: when the pattern completes on the CHART timeframe, drop a small label at the third candle (3WS / 3BC) — own toggle, default on. Patterns on other timeframes live in the dashboard only.
- Alert (own toggle, default off): fires on completion, naming the timeframe and pattern.

UPGRADE 4 — BASING / CONSOLIDATION DETECTION (the trap guard)
Mac's ask: "identify when price is basing/consolidating so I'm not trapped selling lows or buying highs." A mechanical state read — a description of what price is doing, never a trade signal:
- Compute on the chart timeframe over the last N bars (input, default 6): price is BASING when (a) the window's total range (highest high − lowest low) is compressed relative to ATR — input multiple, default window range ≤ 1.0 × ATR(14) scaled appropriately for the window; document your exact formula in a comment; (b) net progress is small: |last close − first open of the window| ≤ 25% of the window range; and (c) no close in the window has broken out of the window's own range.
- Dashboard row STATE: BASING / TRENDING (i.e. not basing), plus a location tag when the base sits at something that matters: at a drawn level (use the existing AT LEVEL tolerance), at the C4H HIGH or C4H LOW, or mid-range. E.g. "BASING · at PDH", "BASING · at C4H LOW", "TRENDING".
- Trap framing: when price is basing at the C4H LOW / a support level after a down-move, the row appends "· don't sell lows"; basing at the C4H HIGH / a resistance level after an up-move appends "· don't buy highs". Keep this wording — it's Mac's.
- Feed the same basing read into the 4H NOW row (Upgrade 5): a 4H candle whose post-reclaim state is the engine's CONSOLIDATING and basing on the chart timeframe reads as chopping/basing, in those words.

UPGRADE 5 — THE 4H NOW ROW: WALK MAC THROUGH THE CANDLE
One plain line, placed directly under ENTRY, built from what f_life already computes (stage, now-state EXPANDING / RETEST / CONSOLIDATING, drive, reclaim lost):
- "CREATING THE EXTREME · LOW forming 27,051" (stage 2, extreme still extending)
- "EXTREME SET · LOW 27,051 · waiting for the reclaim of 27,082"
- "RECLAIMED ✓ · holding above the open" / "· RETEST at the open"
- "EXPANDING ▲ · body building · next target P4H HIGH 27,210" (target = the existing target logic)
- "CHOPPING · reclaimed but no new prices · basing under PDH" (post-reclaim CONSOLIDATING + Upgrade 4 basing)
- "DRIVE ▼ · ran through P4H LOW, no reclaim — not a setup"
- "RECLAIM LOST · back through the open"
Wording stays in Mac's language: extreme, reclaim, expansion/body, chop/basing. No new terminology. This row replaces nothing — the existing 4H stage row stays as the compact version.

DELIVERY
1. Full v3.14 .pine file (full replacement). 2. Short changelog (per upgrade, every new input with default, rows added/moved, exact basing formula). 3. Load checks Mac can run in two minutes (a)-(e): parity mid-4H vs v3.13; 3WS/3BC labels only on the 3rd closed candle and never disappear; known chop stretch reads BASING + 4H NOW chopping; no runtime errors on 1m/15m/1H/4H desktop + mobile; readability light+dark, no collisions at default offsets on 15m.
