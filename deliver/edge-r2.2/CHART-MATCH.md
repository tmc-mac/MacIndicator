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
In-sample: the same 11 days the fixes were chosen on. (At the time of this comparison the defaults of r2.2 were unchanged.)

## 12/17 night: rebuilt to follow the chart (Mac: "follow my chart")
The bot's engine now has two rule sets, `reclaim4h.engineRules`: **'v409'** (shipped, the rules above in the "Mac's chart" column) and 'v47c' (the evening engine, kept for comparison). Checks on this build (executor 399d3a78):
- An independent Python port of f_rcEng written straight from Mac's chart file (parity/parity409.py) vs the bot's engine with v409 rules (parity/parity409.js), 12 fields (ph, dir, open, extreme, reclaim level, retest, nR, continuations, zone, drive, engulf, zone edge): 3,036 / 3,036 rig 5m bars (the 11 days) and 4,999 / 4,999 TradingView 5m bars (11/22 to 12/17). The diff can fail: a 15-pt minimum leg gives 93 differences, a 4-pt retest zone 165, a flipped direction 4,351. This is a port-to-port check: TradingView itself could not be run on the v4.0.9 Pine here.
- The v47c switch still matches TradingView's v4.7c run as before (4H 4,973 / 4,973, 1H 4,915 / 4,915).
- The bot's scan vs the simulator at every close of the 11 days: 428 / 428 signals, 0 differences (v47c switch: 761 / 761).

### Each fix on the chart's rules (11 days, 3 contracts, targets as built, after TopstepX fees)
| Fixes (on top of v4.0.9) | Trades | Wins | Full stops | Cost of full stops | Biggest loss | Worst day | Worst stretch | Net after fees | Tune / check |
|---|---|---|---|---|---|---|---|---|---|
| none | 112 | 53 | 21 | -4,901 | -840 | -1,150 | -2,386 | +1,998 | +252 / +1,746 |
| 5m exit alone | 118 | 58 | 17 | -3,899 | -840 | -1,209 | -1,842 | +3,417 | +911 / +2,507 |
| late skip alone | 88 | 35 | 18 | -2,843 | -629 | -1,150 | -1,381 | +2,374 | -64 / +2,438 |
| no NY sweeps alone | 103 | 50 | 18 | -3,602 | -629 | -1,150 | -1,669 | +2,960 | +734 / +2,226 |
| retest entry alone | 86 | 24 | 30 | -3,680 | -629 | -1,062 | -1,660 | +903 | +1,024 / -121 |
| all four (the evening set) | 71 | 18 | 15 | -1,340 | -249 | -656 | -1,148 | +2,606 | +1,233 / +1,372 |
| 5m exit + late skip + no NY sweeps | 84 | 35 | 10 | -1,512 | -372 | -997 | -1,393 | +3,320 | +372 / +2,948 |
| **5m exit + no NY sweeps (shipped)** | **108** | **52** | **11** | **-1,805** | **-372** | **-951** | **-1,393** | **+4,242** | **+1,026 / +3,216** |
| shipped + chart's 1.5R room rule | 35 | 10 | 9 | -840 | -333 | -576 | -1,002 | +2,798 | +1,357 / +1,440 |

- **5m exit:** still helps (fewer full stops, more net on both halves). On.
- **No NY sweeps:** still helps. On.
- **Late skip (3+ levels):** helps alone, but on top of the two above it cuts net by about $920 and saves 1 full stop. It is not on the chart. Off.
- **Retest entry:** alone it adds full stops (30) and loses money on the check days; on top it cuts the biggest loss to -$249 but halves the net. Off.
- **The chart's 1.5R "too far" rule** (`roomMinR 1.5`): far fewer trades (35) and a smaller worst stretch (-$1,002), less net. Built, off, because Mac said 12/10 "Remove the 1.5R rule". Mac to decide.
- The worst stretch of the shipped set is -$1,393 on the tune days and -$939 on the check days, inside a $2,000 loss limit on these days, with about $600 to spare.
In-sample: the same 11 days; the fixes were first chosen on v4.7c and re-checked here on the chart's rules.
