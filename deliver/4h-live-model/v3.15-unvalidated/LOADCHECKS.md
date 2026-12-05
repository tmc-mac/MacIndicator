# v3.15 load checks (about two minutes each)

**Do not install until the file has compiled once in TradingView** (it has not been compiled yet; see CHANGELOG "What is and is not verified"). If TradingView shows a compile error, send me the line and message.

Paste v3.15 into a new indicator on a 15m MNQ chart next to v3.14.1, then:

**(a) Mid-candle, agrees with 4H NOW.** Load it while a 4H candle is part-way through.
- The amber NO-INTEREST band runs from the 4H open to the 4H extreme the 4H NOW row names (LOW for a bullish template, HIGH for a bearish one), and its edge sits at the same price as "LOW 27,051 / HIGH ..." on the 4H NOW row (within one 3m/5m candle; both read confirmed values).
- The ZONE row says the same story as 4H NOW: "CREATING THE EXTREME" ↔ "IN THE NO-INTEREST ZONE · extreme still forming"; "EXTREME SET" ↔ "... extreme set, waiting on the reclaim"; "RECLAIMED ✓ / EXPANDING" ↔ "IN THE EXPANSION ZONE".
- The old rows (ENTRY, MODEL, BIAS, CHECK, IN THE WAY, WATCH, 4H, TF rows) show the same values as v3.14.1 at the same moment. Only their row positions moved down.

**(b) History does not move.** Scroll back over two or three finished 4H candles and press refresh (or reload the chart). The background tint colors on those bars are the same before and after. Only the CURRENT candle has price zones (boxes), by design.

**(c) Windows.** At the start of a 4H candle (first 15 minutes) the tint goes violet and the TIME row reads "JUST OPENED · n MIN IN — expect funky action near the open". In the last 15 minutes the tint goes orchid and TIME reads "CLOSING WINDOW · 4H closes in n MIN ...". In between they switch back to the phase color and "MID-CANDLE · 4H closes in 2H 05M". On a **1H chart** the 15-minute window covers the whole chart bar, so the tint changes per bar there; that is expected. RECLAIM LOST overrides the window tint.

**(d) No runtime errors.** Load on 1m, 5m, 15m, 1H and 4H, desktop and MOBILE MODE. Mobile should show ZONE (one line) and TIME only from this upgrade. Turn each new toggle off in "Zones & Patience": the zones, the tint, the labels, the three rows and the C4H border should each disappear without touching anything else.

**(e) Readable on light AND dark.** Switch the chart theme both ways.
- The tint should read as a faint wash, not a flood (raise "Tint transparency" toward 98 if it is too strong).
- The zone labels sit on a dark plate; check they do not cover price or the level labels at the left edge on a 15m chart (labels start 2 chart bars inside the left edge; turn "Zone labels" off if crowded).
- The table is taller now (23 rows desktop): check it still fits your screen at the default "Small" text.

**Alert check.** Create one alert on the indicator with "Any alert() function call". The reclaim-confirmed alert is on by default; it fires once when the 4H reclaim confirms ("4H RECLAIM ✓ — your expansion zone is live · bullish ▲ · reclaim line ... · price ...").
