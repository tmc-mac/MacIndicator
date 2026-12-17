# Reclaim bot spec (edge r2.x), Mac 12/11

Source: Mac's answers on 12/11, plus the TGP field guides "The Life of a Candle" and "4HR Expansion & Levels V3". The guides are Mac's private study material and are not stored in this public repo.

## Roles of the timeframes
- **4H gives the direction; the bot never waits for a 4H close to trade.**
  - Direction = the previous 4H candle's direction (P4H body color).
  - Exception: the current 4H engulfs the P4H the other way with a 15m close beyond the P4H far extreme. That is an obvious reversal, and direction flips at once (L5/S5).
  - **No counter-trend trades.**
- **Levels** are where reactions are read: MO, PMH, PML, WO, PWH, PWL, DO (3 PM PT), PDH, PDL, PDC; Asia, London and NY open, high and low; the 4H open; P4H high, low, body open and body close; the 1H open, high and low; the 30m and 15m opens.
  - Target = the nearest level in the trade direction, whatever its timeframe.
- **5m close** confirms the 4H open reclaim.
- **15m close** confirms everything at a level: break and hold, retest and hold, sweep and reclaim, engulf.
- **1H** in the same direction is confluence (tagged "aligned"). It is never an entry on its own.

## Longs (shorts are the mirror)
| Id | Setup | Trigger | Stop | Target |
|---|---|---|---|---|
| L1 | 4H open reclaim | P4H bullish; the current 4H dips below its open first; a 5m close back above the 4H open | **beyond the 4H extreme** (the current 4H low − buffer) | next level up |
| L2 | Missed reclaim | 15m close above a level, a retest of it, then a 15m close back above it | below the retest low | next level |
| L3 | Level to level | L2 repeated at each new level while the expansion continues | below the retest low | next level |
| L4 | Sweep and reclaim | a wick below a level, then a 15m close back above it | below the sweep low | next level |
| L5 | Engulf reversal | P4H bearish; the current 4H trades below the P4H low, then a 15m close above the P4H high; direction flips to bull | below the 15m trigger candle | next level; L2/L3 continue from there |
| L6 | 1H confluence | the 1H has reclaimed its own open the same way | tag only | - |

## Managing an open trade
- Part off at each level reached.
- Stop trailed just past the last level that broke and held.
- The rest rides to the level of interest, **past the 4H close if needed**.
- Exit early on:
  - L1: a 5m close back through the 4H open;
  - L2–L5: a 15m close back through the entry level.

## No trade
- Against the P4H direction, except an L5/S5 engulf.
- The 4H is still making its extreme, or a retest falls back into the extreme zone.
- Rejection only, or chop at a level with no 15m close.
- Between levels with no retest (chasing).
- No level in the trade direction.

## Sizing (Mac 12/11: "I want our sizing to be consistent ... I can't judge our trade results with varying size")
- **3 contracts on every trade, every setup.** No sizing by stop or by grade. One contract comes off at each of T1, T2 and T3.
- **L1/S1 stop:** beyond the 4H extreme, with a hard cap of 150 pts. If the extreme is farther away, the stop sits 150 pts from entry: a worst case of $900 at 3 MNQ.
  - Basis: 12/10 study, 47 reclaims, 4H-extreme stop.
  - Median width 91 pts; 15 of 47 were wider than 150.
  - 0 full stops: the 5m close back through the 4H open exited every losing trade first (adverse excursion median 24 pts, p90 54).
- The per-trade $ cap applies to the capped stop (3 x 150 x $2 = $900). The old $250 cap does not apply to reclaim trades.
- Applies to the $150K practice account (MLL $4,500). A $50K combine (MLL $2,000) needs a new decision before going live there.

## Filters removed (Mac 12/11: "I want to make sure we are not including filters that are refraining us from getting in good trades")
- The late filter (3+ levels in) is removed. An entry at a level is never late.
- Max 2 trades per 4H is removed; one position at a time remains (Mac 12/11).

## Filters kept (Mac 12/11)
- Old entry windows (Asia blackout, morning hold 05:25-07:10 PT, NY open, session close).
- No new entry with 15 min or less left in the 4H.
- Daily loss stop, news wait, manual pause.
- Not in the extreme zone, no counter-trend, a target level must exist.

## Level entries L2/L3 (Mac 12/11: option 1, a limit at the level)
- After a 15m close beyond a level (acceptance), rest a limit at that level for 3 contracts: a buy limit for longs, a sell limit for shorts.
- Stop: beyond the low (long) / high (short) of the 15m acceptance candle, capped at 150 pts from the level.
- Early exit: a 15m close back through the level.
- Cancel the resting limit if any of these happens:
  - price reaches the next level without a retest (a new acceptance there re-arms at that level);
  - the direction flips;
  - an entry window or the 15-min filter starts;
  - another position opens.
- Shadow row: journal what the confirmed-retest entry (option 2) would have done on the same setup, so the two can be compared after 20 trades.

## Direction (Mac 12/17, replaces the P4H-color rule)
"Yes take its direction from price action like the indicator." From r2.2 the bot's side comes from the 4H Live Model v4.7c
price-action engine: the first qualifying push away from the 4H open is the extreme, and the 5m close back through the open sets
the side (it can flip on every qualifying reclaim). `directionSource` default "priceAction"; "p4h" stays as a setting, and the
P4H read is journaled as a shadow row.

## Relevant opens (Mac 12/17)
"No only use the high time frame reclaims as relevant opens (monthly, weekly, 4hr, 1hr, & institutional levels)". From r2.2 the
15m and 30m opens are journal reference only: never a target (T1/T2/T3), an L2/L3 entry level or a trail level. Opens that count:
monthly, weekly, 4H, 1H, plus the institutional levels (PDH/PDL, PDC, daily open, previous week high/low, and the rest of Levels PRO).

## Sweeps (Mac 12/17)
Asked whether L4/S4 sweeps (61 of 79 offline full stops in the reviewer's sim) should be record-only, Mac answered "I want full setup now":
all setups trade in r2.2 (`reclaim4h.sweepSetups` default "trade"; "record" is a switch).
