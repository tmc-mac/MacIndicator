**Before anything else:** this build has NOT been compiled since the review fixes (the TradingView quota ran out). Add it to a chart first. If it shows a compile or runtime error, stop and send the error.

# v3.14 load checks (about two minutes)

Add v3.14 next to v3.13 on the same chart. Run each check desktop first, then with Mobile mode on.

a) **Parity with v3.13, mid-4H.**
   - On MNQ 15m and 5m, compare the two dashboards row by row: ENTRY, CHECK, IN THE WAY, WATCH, 3m to 1H, TF ALIGN, GRAB / SHIFT, 4H, the chart-TF stage and the 4H countdown.
   - The text must match. Only the order, the shading and the colors of SHIFTING, GRAB, WATCH ★ and the title may differ.
   - The P4H/C4H lines, the level prices and the path line must sit at the same prices.

b) **3WS / 3BC tags.**
   - On 15m, the tags sit on the third candle only, and only after that candle has closed.
   - Note one tag and its time. Reload the chart. The tag is still there, at the same candle.
   - The 3-CANDLE row's "ago" count goes up by 1 per candle of that timeframe.
   - On a chart above the pattern's timeframe (15m or 30m on a 1H chart), the pattern appears when the CHART candle closes, not at the 15m close.

c) **Basing and chop.**
   - Find a sideways stretch (6 or more candles inside a tight range) after a reclaim.
   - STATE should read "BASING · at …" in amber. It changes only when a chart candle closes, never mid-candle.
   - If the 4H is in its consolidating state at that moment, 4H NOW should read "CHOPPING · reclaimed but no new prices · basing …".
   - BIAS: when the 15m score is under 0.10, the row is amber and ends with "— CHOP, STAND ASIDE".

d) **No runtime errors** on 1m, 15m, 1H and 4H, desktop and mobile.
   - On 1H, BIAS still shows a 15m value.
   - On 4H it shows "1H —". That is expected.

e) **Readability on light and dark themes.**
   - All rows are legible at normal zoom. ENTRY and 4H NOW are the biggest rows.
   - On 15m at the default offsets, the level labels, path labels and side-candle labels do not collide.
   - Desktop level labels now sit 8 bars further right than in v3.13. Check that they clear "3 RECLAIM ×2 · RETEST ◀" and still fit on screen.
   - Try "Level labels: name only" once.
   - Then set Text size to Small if your saved setting is still Tiny.
