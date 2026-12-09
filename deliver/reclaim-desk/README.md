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
| Gray | NO TRADE | A 5m candle closed back through the open; darker gray means price is back in the extreme zone | No valid trade. A new extreme resets to EXTREME |

The dashboard also reads two more states:
- **DRIVE**: the extreme runs through the previous 4H's far side with no reclaim. This is not a setup.
- **ENGULF ▲/▼**: the 4H body is engulfing the previous 4H body, a reversal of the last 4H. If it runs against your side, ACTION reads REVERSAL.

## On the chart
- **4H OPEN · RECLAIM LINE**: a thick line. It is white until the reclaim, then green or red.
- **EXTREME ZONE**: an orange box covering the part of the extreme leg nearest the extreme (35% by default).
- **T1, T2, T3**: dashed lines in your trade color. They are the next three levels beyond price on the reclaim side.
- **Your levels**: the nearest N are drawn, 6 on mobile and 10 on desktop:
  - Purple: the previous 4H high, low, body open and body close.
  - Gold: monthly, weekly and daily highs and lows, WO and MO.
  - Cyan dotted: session levels, opens, IB and VWAP.
- **Stop**: a gray dotted line beyond the extreme.
- Labels that would overlap share one plate.

## Dashboard rows (mobile)
ACTION · RECLAIM LINE · TARGET 1 · NEXT (T2, T3) · STOP · R · 4H (template, P4H, engulf) · 3 IN A ROW (only runs from the last 4 candles, only for timeframes at or above the chart) · 4H CLOCK.

## Settings worth knowing
- Retest zone: 5 points around the open.
- Extreme zone: 35% of the extreme leg.
- EXTENDED (don't chase): price is more than 1 extreme leg past the open.
- Stop buffer: 4 ticks.

Education and decision support only. The indicator describes what price did; it does not predict.
