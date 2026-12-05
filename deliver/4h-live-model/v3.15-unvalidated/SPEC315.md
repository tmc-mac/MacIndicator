# 4H Live Model v3.15: Mac's spec (12/04, verbatim) + MacArthur's rulings

Basis: `basis-v3.14.1.pine` (Mac's pasted v3.14.1, Pine v6). Deliver as v3.15, a full replacement file.

## Mac's spec (verbatim)

MacArthur — this builds on the 4H Live Model (apply on top of v3.14; if v3.14 isn't built yet, apply after it, on the same invariants). Deliver as v3.15, a full replacement file.

WHY THIS EXISTS (Mac's words, paraphrased tight)
Mac's most successful manual trade is the 4H expansion trade — wait for the 4H candle to create its extreme first, then trade the expansion after the reclaim of the open. His biggest problem as a manual trader is patience: waiting for price to reclaim the area of interest instead of getting sucked into the noise while the extreme is forming. The extreme can take a long time to form before the reclaim slams through, or it can happen fast when momentum is already strong — either way, he should be doing nothing until his zone is live. He already watches the printed 4H candles on the right side of his chart on every timeframe; this upgrade paints where price is in the candle's order directly onto the chart as color zones, so a lower-timeframe chart can't lie to him about what part of the 4H candle he's in.
Design rule for everything below: the zones are driven by the 4H candle's events, never by chart-timeframe noise. A zone changes only when the 4H story changes (extreme forms/extends, reclaim closes, reclaim is lost, target is tagged, candle opens/closes) — not on any single lower-timeframe candle.

WHAT MUST NOT CHANGE
- All v3.13/v3.14 invariants stand: the model rule (first extreme names the template, never flips mid-candle), RECLAIM = 3m/5m close through the 4H open (confTF), P4H confirmed-only, no repainting, levels/plan/gate/A+/GRAB-SHIFT/BIAS/3-candle/STATE/4H NOW all keep working.
- Use the existing stage engine (f_life and its outputs — stage, now-state, drive, reclaim lost, targets) as the source for every zone. Do not build a second, parallel phase calculation that could disagree with the dashboard.
- Zones must never flicker: derive the phase from the engine's confirmed state (closed-candle confirmations where the engine already requires them), so a zone can't appear and vanish inside one bar.
- Stay inside Pine object limits: the price zones are a small set of boxes updated in place (not one box per bar), and the background tint uses bgcolor, not objects.

UPGRADE 6 — COLOR ZONES: WHERE PRICE IS IN THE CANDLE'S ORDER

6a. Price zones (boxes, updated in place, drawn for the CURRENT 4H candle)
- NO-INTEREST ZONE (amber, translucent): the band between the 4H open and the current extreme (below the open when the low is forming/formed first; above the open for the mirror). This is the area that is NOT Mac's trade — price trading here before the reclaim is the candle making its extreme. Label it once, small: "NO INTEREST — EXTREME ZONE". The band grows as the extreme extends; it stops growing once the extreme stops extending.
- EXPANSION ZONE (green for a bullish template, red for bearish): from the 4H open toward the candle's target (the existing target logic — P4H HIGH/LOW or the next level the engine already names). Before the reclaim, draw it faint/outlined only, labeled "YOUR TRADE — AFTER THE RECLAIM". After the reclaim closes, it fills in solid (translucent) — his area is live.
- TARGET ZONE: when price enters the last stretch before the target (input: within 20% of the open→target distance remaining), the expansion zone's far end changes shade and the dashboard ZONE row reads MOVE DONE territory; when the target is tagged, the expansion zone goes gray — the move is complete, no chasing what's left.
- Before any extreme exists (just opened, no break of the open yet), draw only a thin marker band AT the open labeled "AT THE OPEN — NO EXTREME YET". No zones are guessed before the candle declares itself.

6b. Background tint (bgcolor, whole chart, low transparency, own toggle)
Tint the chart background by the current phase so Mac can feel where he is without reading anything:
- Just opened / no extreme yet — neutral gray-blue.
- Extreme forming or set, awaiting reclaim — amber. (The patience color: nothing to do.)
- Reclaimed — expansion live — green (bullish template) / red (bearish template).
- Reclaim lost — deep red/amber flash tint until the next event.
- Move done (target tagged) — gray.
- Drive (ran through, no reclaim — not a setup) — dark gray/red, clearly "not yours."
Transparency is an input (default strong transparency — a wash, not a flood). The tint must read on light and dark themes.

6c. Time zones — the open and the close are events too
Price acts funky near a 4H open and near a 4H close. Mark the windows:
- OPENING WINDOW: the first N minutes of the 4H candle (input, default 15). CLOSING WINDOW: the last N minutes before the 4H close (input, default 15).
- During either window, the background tint is overridden by the window color (violet/gray, distinct from every phase color) — priority: RECLAIM LOST > OPENING/CLOSING window > phase tint — and the TIME row (6d) calls it out in words.
- The existing 4H CLOSE countdown stays; the TIME row adds the words (below).

6d. Patience panel (dashboard — the point of the whole upgrade)
Three new rows, plain language, Mac's words:
- ZONE — where price is right now, one line:
  "IN THE NO-INTEREST ZONE · extreme still forming — not your trade"
  "IN THE NO-INTEREST ZONE · extreme set, waiting on the reclaim"
  "AT THE OPEN · the decision line"
  "IN THE EXPANSION ZONE · your area — trade your plan"
  "NEAR THE TARGET · move nearly done"
  "MOVE DONE · target tagged — stand aside"
  "RECLAIM LOST · your side is gone"
- PHASE CLOCK — the facts that make waiting easier: "EXTREME SET 42 MIN AGO · no new low since · reclaim line 27,082 · price 18 pts away" (mirror for bearish). While the extreme is still extending: "EXTREME STILL FORMING · 26 MIN IN · new lows still coming".
- TIME — "JUST OPENED · 9 MIN IN — expect funky action near the open" / "CLOSING WINDOW · 4H closes in 11 MIN — expect funky action near the close" / mid-candle: "MID-CANDLE · 4H closes in 2H 05M".
- One rotating patience line under ZONE, per state, in Mac's language:
  Extreme forming: "Every dip is the candle making its low. Your trade is the expansion, after the reclaim."
  Extreme set, awaiting reclaim: "Nothing to do. The reclaim is the trade."
  Expansion live: "Your zone is live. Work the plan — levels and targets."
  Reclaim lost: "Side's gone. Patience resets with the next candle."
  Move done: "The move paid already. Don't chase the leftovers."

6e. Alerts (own toggles, default off except reclaim)
- Reclaim confirmed — "4H RECLAIM ✓ — your expansion zone is live" (default ON — this is the alert that lets him stop watching the chart while the extreme forms).
- Reclaim lost; target tagged; entering the CLOSING WINDOW.

6f. Toggles & mobile
- Own input group "Zones & Patience": price zones on/off, background tint on/off + transparency, zone labels on/off, time-window minutes (open/close separately), patience rows on/off, each alert separately.
- Mobile mode: zones and tint work unchanged (they're chart-level); the dashboard shows ZONE + TIME only from this upgrade.
- The C4H LIVE side candle: tint its border/background with the current phase color so the candle he already watches on the right edge carries the same read (own toggle, default on).

DELIVERY
1. The full v3.15 .pine file (full replacement, not a patch).
2. Changelog: zones/tints implemented, every new input with its default, how zone state derives from the existing engine (name the engine outputs used).
3. Load checks Mac can run in two minutes: (a) open a chart mid-candle — the NO-INTEREST band spans exactly open→extreme and the ZONE row agrees with the 4H NOW row; (b) scroll to a completed candle sequence — zones never repaint or move after the fact on refresh; (c) during an opening/closing window the tint and TIME row switch, then switch back; (d) no runtime errors on 1m–4H, desktop and MOBILE MODE; (e) the tint and zone labels read on light AND dark themes.
If any spec above conflicts with how the current code is built, flag the conflict and your proposed resolution instead of silently changing behavior.

## MacArthur's rulings (each also goes into CHANGELOG.md under "Conflicts and rulings")

R1. Base. Mac's pasted v3.14.1 is the base. It is NOT the same file as MacArthur's earlier v3.14 candidate in deliver/4h-live-model/v3.14-candidate/. Known differences: the basis sets dynamic_requests = true; its bias is a condensed f_biasScore, not the parity-proven f_lpBias; its 4H NOW row is fed by a confirmed-state engine, f_fourNow; it lacks the review fixes. Do not merge anything from the candidate. List the differences in CHANGELOG.md so Mac can decide.

R2. Engine. The spec says to use f_life. But in the basis the 4H NOW row is not fed by f_life; it is fed by f_fourNow, a confirmed-state engine (outputs nPeriod, nDir, nStage, nLost, nOpen, nHigh, nLow, nClose). f_fourNow locks the template by the first excursion, never flips, and only updates on confirmed 3m/5m closes. That satisfies "never flicker", "never flips mid-candle", and load check (a) (ZONE agrees with 4H NOW). Ruling: ONE shared state block, in global scope, reads those f_fourNow outputs. Zones, tint, the ZONE / PHASE CLOCK / TIME rows, the C4H candle tint and the alerts all read that block. The 4H NOW row's derived values (targetReached, confirmedDrive, and so on) are hoisted into the block so the 4H NOW row and the zones use one definition; the 4H NOW wording does not change. f_life, the 4H row, the gate, the plan, A+, the path and GRAB stay untouched. Any state where f_life and f_fourNow disagree is reported, not "fixed".

R3. Phase enum computed per bar in the global scope (not only on the last bar), so the tint is consistent over history: 0 none, 1 AT_OPEN (no extreme yet), 2 FORMING, 3 SET (awaiting reclaim), 4 EXPANSION LIVE, 5 NEAR TARGET, 6 MOVE DONE, 7 RECLAIM LOST, 8 DRIVE. Plus the PRICE-THROUGH-OPEN-UNCONFIRMED sub-state of 2/3. f_fourNow stages: nStage 1 = extreme forming, 2 = set, 3-6 = reclaimed (4 = expansion, 5 = retest, 6 = consolidating after the reclaim). nLost = lost. Stages 3, 5 and 6 are "reclaimed, zone live". Only stage 4 reads EXPANDING.

R4. Target. P4H HIGH (bullish template) / P4H LOW (bearish), the same as the 4H NOW row. If P4H is not beyond the open in the template direction, use the nearest drawn level beyond the open (existing f_tgtLv on lvN/lvP). If there is none, draw no far end, and the ZONE row says "no target level ahead". "Tagged" is the same confirmed targetReached as the 4H NOW row. After the tag the expansion zone goes gray; it does NOT extend to a next level. "Near the target" = within the input percentage (default 20) of the open→target distance remaining.

R5. PHASE CLOCK needs the time of the last extension of the extreme. The f_fourNow tuple arity does not change. extT is tracked in global scope: set to the chart-bar time when the confirmed extreme side (nLow if bullish, nHigh if bearish) moves beyond its previous value within the same 4H candle (nPeriod == t4), reset on a new candle. "N MIN IN" comes from time since the candle start (t4). Live values use timenow; document the history/live difference.

R6. Wording additions beyond the spec, all in Mac's language: price through the open on the reclaim side but not confirmed: "PRICE THROUGH THE OPEN · waiting for the <confTF> close". DRIVE: "DRIVE ▲/▼ · ran through P4H HIGH/LOW, no reclaim — not your trade". The spec's "MOVE DONE territory" is the NEAR THE TARGET line; use "NEAR THE TARGET · move nearly done". AT THE OPEN and DRIVE show no patience line (no invented lines). The AT THE OPEN state uses the existing retest zone (rtTicks around the open).

R7. Zones as persistent objects: `var box` handles (and `var label` handles) updated with box.set_* / label.set_*, not entries in the bxs/lns/lbs arrays that f_clear() deletes every tick. 4 boxes at most: no-interest, expansion, target stretch, open marker. xloc.bar_time from the candle start (t4) to its close time, like the level lines. Hide a zone when it does not apply. Report counts.

R8. Tint: bgcolor(..., force_overlay = true) in global scope, one call, every bar. Priority: RECLAIM LOST > OPENING / CLOSING window > phase. Window colors: violet (opening) and slate (closing), distinct from every phase color. Default transparency 92 (input 70-98). Must read on both themes. On charts coarser than the window (a 1H chart and a 15-minute window), the tint covers whole chart bars; say so in LOADCHECKS.

R9. C4H LIVE candle border = the phase color (width 2, own toggle default on). f_candle gets an optional border-color parameter. The P4H call is unchanged.

R10. Table: row count grows with the new rows. Desktop: ZONE (patience line as its second line via "\n"), PHASE CLOCK, TIME right after 4H NOW, inside the PHASE group. Mobile: ZONE and TIME only. Keep the group shading and colors (green/red = direction, amber = warning only). Mobile strings short.

R11. Alerts: global-scope varip transitions, realtime only, once per transition. Reclaim confirmed: default ON, "4H RECLAIM ✓ — your expansion zone is live" plus the symbol and direction. Reclaim lost, target tagged, entering the closing window: default OFF. Same alert() style as the basis.

R12. Inputs: one new group "Zones & Patience" with price zones on/off; background tint on/off + transparency; zone labels on/off; open-window minutes (15); close-window minutes (15); near-target % (20); patience rows on/off; C4H candle tint on/off; each alert's toggle. Appended after the existing inputs so saved settings keep their order.

R13. Report whether the basis' dynamic_requests = true does anything unexpected for the new code. No new request.* calls (the request budget is tight); report the final count.
