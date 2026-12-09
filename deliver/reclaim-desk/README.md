# Reclaim Desk 2.0

A TradingView indicator for one routine: wait for the 4H candle to reclaim its open, then trade the body expansion into the next level. It is a new script. It replaces the dashboards of the 4H Live Model and Reclaim Desk 1.x and does not change them.

## How to install
1. Open TradingView, then the Pine Editor, then New, and paste `Reclaim-Desk-v2.0.pine`.
2. Click Save, then Add to chart. On the iPhone, the chart uses the saved script from your account.
3. MOBILE MODE is on by default. Turn it off under Settings → Look on desktop for longer wording and two more rows.
4. Alerts: create one alert on the script with "Any alert() function call".

## The background is the 4H candle's phase
The phase is read only from closed 5-minute candles, so a color never appears and then vanishes.

| Color | Phase | What happened | What to do |
|---|---|---|---|
| Slate | OPEN | The 4H opened; no 5m close away from the open yet | Wait |
| Orange | EXTREME | A 5m candle closed away from the open. Low first means the bullish template; high first means bearish | Wait for the reclaim |
| Cyan | RECLAIM | A 5m candle CLOSED back beyond the open: control shifted | Armed: wait for the expansion close |
| Green / red | EXPANSION | A 5m candle closed past the reclaim candle's high (bullish) or low (bearish) | The trade: into T1, T2, T3 |
| Yellow | RETEST | After the reclaim, price came back to the open and 5m candles still close on your side | Wait for the CONTINUATION close (past the retest's high or low) |
| Violet | NO TRADE | A 5m candle closed back through the open; stronger violet means price is back in the extreme zone | No valid trade. A new extreme resets to EXTREME |

The dashboard also reads two more states:
- **DRIVE**: the extreme runs through the previous 4H's far side with no reclaim. This is not a setup.
- **ENGULF ▲/▼**: the 4H body is engulfing the previous 4H body, a reversal of the last 4H. If it runs against your side, ACTION reads REVERSAL.

## On the chart
- **4H OPEN · RECLAIM LINE**: a thick line in the chart text color until the reclaim, then green or red.
- **EXTREME ZONE**: an orange box covering the part of the extreme leg nearest the extreme (35% by default).
- **T1, T2, T3**: dashed lines in your trade color. They are the next three levels beyond price on the reclaim side.
- **Your levels**: the nearest N are drawn, 6 on mobile and 10 on desktop:
  - Purple: the previous 4H high, low, body open and body close.
  - Gold: monthly, weekly and daily highs and lows, WO and MO.
  - Cyan dotted: session levels, opens, IB and VWAP.
- **Stop**: a gray dotted line beyond the extreme.
- Labels that would overlap share one plate.

## Dashboard rows (mobile)
NOW (what to do) · LINE (4H open and distance) · T1 · NEXT (T2, T3) · STOP (with R to T1, shown only after the reclaim) · 4H (low/high first, P4H direction, engulf) · 3 ROW (runs from the last 4 candles, only for timeframes at or above the chart) · CLOCK (time to the 4H close · time in this phase). Targets read "—" when there is no valid trade.

## Settings worth knowing
- Retest zone: 5 points around the open.
- Extreme zone: 35% of the extreme leg.
- EXTENDED (don't chase): price is more than 1 extreme leg past the open.
- Stop buffer: 4 ticks.

Education and decision support only. The indicator describes what price did; it does not predict.

## Checks run (12/09)
- Compile on TradingView (Pine v6): 0 errors, 0 warnings.
- Engine on real MNQ 15m data, 120 bars: the 4H open and the previous 4H high match TradingView's own 4H values on every bar.
- Engine on 1H and 1m: no runtime errors. On 1m, every value comes from a 5m candle that has already closed (close time at or before the bar).
- Full script on 15m: the dashboard and drawing block ran to the end with 19 levels, 3 targets, 7 lines and 6 labels. It read NO TRADE · reclaim lost, with the 4H closing in 1h49.
- An independent code and UI review found 6 MUST items: retest detection, engulf tolerance, the 3-hour 4H clock, header contrast, the stale state in the first 5 minutes of a new 4H, and the reclaim line on the light theme. All 6 are fixed, along with most SHOULD items.

## Not checked yet (needs your phone)
- The pixel width of the dashboard and the label plates on the iPhone 14 Plus.
- How the background tints look on your chart theme.
- Live-tick behavior and alerts during a session.
