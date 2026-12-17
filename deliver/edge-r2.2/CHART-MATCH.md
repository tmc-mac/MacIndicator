# Mac's chart indicator vs the bot (12/17, offline, in-sample)

Mac's chart file (header "v4.0.3", changelog to v4.0.9) is **v4.0.9**. It is not v4.7c (the bot's mirror) and not v4.1.

## Same in all three
Levels, targets (T1/T2/T3 picker), T2 spacing (v4.0.6: at least a third of a candle past T1), GO/SKIP at 1.5R, retest zone 5 pts, minimum leg input 2 pts, the reversal "levels in / late" text.

## Differences that change trades
| Rule | Mac's chart (v4.0.9) | Bot / v4.7c |
|---|---|---|
| Extreme side | first close away from the 4H open; the extreme is the other side | same, but the push must be at least 5% of the average 4H range |
| First-close wick extreme | no | yes: a 5% push one way then a close back through the open is the reclaim at once |
| Flip after a full leg | no; a close back through the open is CHOP | yes (v4.4/v4.5): the side flips and a new reclaim starts |
| Expansion | close past the reclaim candle | also any close 5% of the average range past the open (doji band) |
| Late on a reclaim entry | "too far" = GO side but R/R under 1.5 | 3+ levels between the 4H open and price (bot's late3) |

v4.1 = v4.0.9 plus the 4H engulf trend, the trend-side wick extreme and the 3-levels late count.

## Replay, 11 saved days, 3 contracts, targets as built (tests/sim22.py SIM_ENG=v409)
| Engine | Fixes | Trades | Wins | Full stops | Cost of full stops | Biggest loss | Worst day | Worst stretch | Net after fees | Tune / check |
|---|---|---|---|---|---|---|---|---|---|---|
| v4.7c (shipped) | all on | 114 | 29 | 23 | -2,196 | -306 | -621 | -886 | +5,152 | +1,699 / +3,453 |
| v4.0.9 (Mac's chart) | all on | 71 | 18 | 15 | -1,340 | -249 | -656 | -1,148 | +2,606 | +1,233 / +1,372 |
| v4.7c | off | 170 | 82 | 28 | -7,104 | -840 | -1,446 | -3,224 | +2,503 | -1,327 / +3,830 |
| v4.0.9 | off | 112 | 53 | 21 | -4,901 | -840 | -1,150 | -2,386 | +1,998 | +252 / +1,746 |

With the fixes on, 61 trades are the same on both engines; 53 happen only on v4.7c (mostly L1/S1 after a flip, +$3,384 together) and 10 only on v4.0.9 (+$742).
The bot's parity (761/761 signals) is with v4.7c, so it does not hold for Mac's chart: the bot will take trades his chart does not show. The research numbers were all measured on v4.7c.
In-sample: the same 11 days the fixes were chosen on. Defaults of r2.2 are unchanged.
