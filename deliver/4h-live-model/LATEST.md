# 4H Live Model: latest version

**Current: v4.7c** (12/16): level labels back on their own lines (tighter label gap); the path line follows the chart timeframe (v4.7b).

**Previous: v4.7** (12/14): a 5m close back through the 4H open flips the side at once when the side just left ran a full leg (5% of the average 4H range, about 16 pts); no band wait. Engine ran on 5m MNQ: short reclaim, expansion to 26,390, then the first 5m close back above the open (26,472.75) read LONG RECLAIM and the next close EXPANSION.

**Previous: v4.6b** (12/14): + ACCEPTED on the reclaim node after 3 chart-timeframe closes beyond the 4H open (counts 3m closes on a 3m chart, 15m on 15m; setting), the phone path sits clear of the side candles with wider steps. The path line follows the 4H candle from the reclaim engine, so the path, background, zones and top bar tell one story; the v3.3 chart-candle path is a setting ('Path line follows'). Not compiled by Team Mac.

**Previous: v4.5** (12/14): no one-flip limit. Closes within a doji band around the open (5% of the average 4H range, about 16 pts; setting) are chop; a close beyond the band after the other side ran a full leg (10%) sets the body's side, any time in the 4H; a close beyond the band on the reclaim side counts as expansion. Engine compiled and ran on 15m MNQ; the full script was not compiled by Team Mac.

**Previous: v4.4** (12/14): price action reads a real extreme (at least 10% of the average 4H range, about 30 pts on MNQ now; setting) and flips the side once per 4H when the reclaimed side ran a full leg and price closes back through the open (that run was the extreme). The engine compiled and ran on 15m MNQ (TradingView); the full script was not compiled by Team Mac.

**Previous: v4.3** (12/14): default direction = PRICE ACTION: the first push away from the 4H open is the extreme and the reclaim of the open sets the side (Mac 12/14: "Once we reclaim that 4hr open the body is making itself"); the phone's bottom row shows the P4H color. The reclaim engine compiled and ran on 15m MNQ (TradingView); the full script was not compiled by Team Mac.

**Previous: v4.2** (12/13): the extreme side follows the previous 4H body color (Mac 12/11 rule, the same as the reclaim bot); the setting 'Direction (extreme side) from' restores v4.1's engulf trend. Not compile-checked by Team Mac (TradingView tool limits); Mac's Save compiles it.

**Previous: v4.1** (12/11): adds three things on top of v4.0.9, the previous reference version. (1) The 4H trend sets the extreme side; the trend flips only on an opposite engulf. (2) A wick of 2 pts or more against the trend counts as the extreme. (3) Late = 3 or more levels in. File: `deliver/4h-live-model/v4.0/4H-Live-Model-v4.0.pine`. Commit 56fb69a. v4.0.9 (commit 78e235a) is the version Mac confirmed on the chart on 12/10; v4.1 is not chart-checked yet.

- It is built on Mac's v3.3 and keeps everything in it: the side candles, the path line, the levels, the dashboard and the alerts. `v4.0/basis-v3.3.pine` is that basis.
- It adds:
  - a four-state background: EXTREME orange, RECLAIM blue, EXPANSION green / red, CHOP gray;
  - a REVERSAL state, for when the 4H engulfs the previous 4H or drives through its far side;
  - zones: extreme, reclaim, expansion to T1, and a reversal zone anchored at the confirmation level;
  - T1 / T2 targets and a SELL / BUY RETEST line;
  - a 4-row phone dashboard: a LONG / SHORT / WAIT bar, T1 · T2, WATCH, and 4H CLOSE.
- The 4H phase is read only from closed 5m candles (`f_rcEng`). The bot plan (office/reviews/plans/2026-12-10-4h-reclaim-bot.md) uses this same engine.
- Checks: TradingView compile is clean (1 harmless shadowing warning), and it runs in mobile mode on 1m, 5m, 15m, 30m and 1H MNQ. Live-tick behavior and alerts were checked only on Mac's chart.
- Superseded drafts: `deliver/reclaim-desk/` (Reclaim Desk 2.0) and `v3.14-candidate` / `v3.15-unvalidated`.
