# edge r2.2 vs the 4H Live Model v4.7c: feature by feature (12/17)

Mac 12/17: "if the bot can do this same thing we will have a fully autonomous system". This table compares what the indicator reads and does with what the r2.2 bot trades, with the shipped switches (directionSource priceAction, entryOnFavorClose on, ltfOpens journal, sweepSetups trade, indicatorLevels on).
Source of the indicator: deliver/4h-live-model/v4.0/4H-Live-Model-v4.0.pine (header v4.7c). The project file 4H-Live-Model-v4.1.pine is an older version (12/10). Which one is on Mac's chart is not confirmed.

## Counts
- **Match: 11**
- **Partial: 5**
- **Missing in the bot: 3**
- **Bot does more than the indicator (spec conflicts for Mac): 2** (plus conflict 2 inside a partial row)
- **Indicator rule the bot leaves out by Mac's ruling: 1** (the 1.5R GO / SKIP, Mac 12/10)

## Reading the chart (who is in control, extremes, reclaim zones)
| # | indicator | bot r2.2 | verdict | evidence |
|---|---|---|---|---|
| 1 | 4H phases OPEN / EXTREME / RECLAIM / EXPANSION / RETEST / CONTINUATION / NO TRADE (f_rcEng) | lib/candleEngine.js, f_rcEng ported line by line | match | TradingView export parity: 4H 4,973 / 4,973 bars, every field; the bot's live path 2,857 / 2,858 after 60 candles |
| 2 | Who is in control: price-action direction, first extreme (default dmode) | directionSource 'priceAction' | match | same parity |
| 3 | Extreme: wick extreme, the 35% extreme zone = NO TRADE | engine's own, zE / inZ journaled | match | same parity |
| 4 | Reclaim of the 4H open (doji band 5%, leg 5%) | engine's own | match | same parity |
| 5 | Retest zone 5 pts, RETEST -> CONTINUATION | engine's own; L1b enters there | match | same parity; xcheck 0 differences |
| 6 | P4H colour as the direction (an indicator option) | directionSource 'p4h' (switch) | match | xcheck 0 differences |
| 7 | 1H engine read beside the 4H | journaled every 5m close (reclaim4h_control), not a trade filter | partial | 1H parity 4,915 / 4,915; the bot does not gate entries on it |
| 8 | REVERSAL state (engulf / drive-through) with the SELL / BUY RETEST line | price-action flips give S1 / L1 at the flip; the engulf flip (L5) only in p4h mode; no RETEST-line entry | partial | code read |
| 9 | AT LEVEL: a sweep at a level graded A+ | L4 / S4 sweep setup trades sweeps at levels, no grade | partial | code read; sweeps trade by default |
| 10 | "N levels in / late (3+)" (Mac chose late3, 12/10) | not in the r2.2 engine (late3 exists only on the old r20 engine, shipped off) | missing | code read |
| 11 | ACCEPTED after 3 chart-timeframe closes past the 4H open | not read (display only in the indicator, no trade effect there either) | missing | code read |

## Executing (entries, stops, targets)
| # | indicator | bot r2.2 | verdict | evidence |
|---|---|---|---|---|
| 12 | Enter on: Close (confirmed reclaim) | L1 at the 4H EXPANSION close (Mac 12/17 "Yes, expansion close"); the reclaim close journaled as a shadow | match (Mac's ruling) | xcheck 761 / 761 signals, 0 differences |
| 13 | Enter on: Retest | L1b at RETEST -> CONTINUATION | match | xcheck |
| 14 | Stop 4 ticks beyond the extreme | pad 1.0 pt (4 ticks) beyond the extreme, capped at 150 pts / $900 risk (Mac's spec) | match | code read |
| 15 | "Reclaim lost" = INVALID | reclaim-failed exit at the 5m close back through the 4H open | match | rig smoke 11/05 (builder) |
| 16 | T1 = nearest level more than 4 ticks away | same rule, but measured from the ENTRY; the indicator measures from max(close, 4H open) long / min short | partial (conflict 2) | code read; differs only on L2 / L4 entries past the 4H open |
| 17 | T2 at least a third of a normal candle range past T1 (max(8 ticks, 0.35 x ATR14)) | T2 = the next distinct level (0.5 pt grouping), no spacing rule | partial | reviewer: 60 of 241 trades had T2 closer than the indicator allows |
| 18 | Level set: 4H refs, PDH / PDL / PDC, PWH / PWL, PMoH / PMoL, MO, Week Open, Daily Open, 06:30 and 15:00 opens, Asia / London H / L, IB H / L, PWO, PMO, MH / ML | all of these (indicatorLevels 'on') | match | code read |
| 19 | VWAP as a level | not used (a moving level) | missing | code read |
| 20 | T1 and T2 only | T1, T2 and T3 (3 lots) | bot extra (conflict 1) | Mac's written spec 12/11 |
| 21 | Targets from the level set above | also 1H open / high / low, NY high / low and London open | bot extra (conflict 3) | Mac's written spec 12/11 |
| 22 | GO only at 1.5R or better, else SKIP | no 1.5R rule | left out by Mac's ruling 12/10 | reviewer: only 29 of 241 entries would pass 1.5R |

Not compared: the dashboard, path line, side candles, colours and alerts (display; the bot journals every read instead).

## The three spec conflicts (the builder kept Mac's written spec; Mac rules)
1. **T3:** the indicator draws T1 and T2 only. The bot runs a third lot to T3. Keep T3, or 2 targets like the chart?
2. **Where targets are measured from:** the bot measures from its entry price, the indicator from the higher of the close and the 4H open (long). They differ only when the bot enters past the 4H open (L2 / L4). Measure like the chart?
3. **Extra target levels:** the bot also targets the 1H open / high / low, the NY high / low and the London open, which the indicator's target picker never uses. Keep them, or the chart's set only?

Also worth a ruling, not in the three: the T2 spacing rule (row 17) and VWAP (row 19).
