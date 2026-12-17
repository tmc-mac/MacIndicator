# edge r2.2 stop study (12/17): fewer and smaller full stops

Mac 12/17: "We still are not fixing the issue at hand which is the huge full stops" and "Test the stop fixes". OFFLINE estimate, in-sample, not a P&L result: tests/sim22.py on the 11 saved days (10/23 - 11/06), expansion close on, 3 contracts, targets as built, the 2-pt marketable-limit buffer on market fills. Each row is a full re-run, so a changed exit can let a different later setup in ("new trades"). The bot is unchanged; the rules live only in the simulator (SIM_FAIL5 / SIM_BE / SIM_LATE3, all off = the bot; the default signals are identical, 4,158 / 4,158). Fees: TopstepX MNQ $0.74 per contract round turn.

A full stop = all 3 contracts out at the original stop. As built: 28 full stops cost -$7,104, and 18 of them are L4 / S4 sweeps.

| version | trades | win % | full stops | full-stop $ | baseline full stops removed | baseline winners cut short / skipped | biggest loss | worst day | worst losing stretch | net gross | net after fees |
|---|---|---|---|---|---|---|---|---|---|---|---|
| as built | 170 | 48% | 28 | -$7,104 | - | - | -$840 | -$1,445.50 | -$3,223.50 | +$2,880.50 | +$2,503 |
| A 5m close back through the level | 183 | 48% | 24 | -$5,763 | 7 | 2 / 2 | -$840 | -$1,194.50 | -$2,330 | +$4,868.50 | +$4,462 |
| B break-even after T1 | 215 | 61% | 40 | -$8,994 | 1 | 38 / 8 | -$840 | -$1,519 | -$2,343 | +$2,059 | +$1,582 |
| C skip late entries (3+ levels in) | 138 | 43% | 22 | -$4,384.50 | 8 | 0 / 26 | -$667.50 | -$1,044 | -$2,466.50 | +$2,926 | +$2,620 |
| D A + B + C | 182 | 55% | 26 | -$5,032.50 | 14 | 26 / 29 | -$667.50 | -$967 | -$2,057 | +$1,836 | +$1,432 |
| E A + C (extra row, no break-even) | 147 | 42% | 19 | -$3,607.50 | 13 | 2 / 28 | -$667.50 | -$997 | -$2,320 | +$4,149.50 | +$3,823 |

Choices made where the spec is silent (closest to the indicator):
- A: the "reclaimed level" is the setup's own level. L1 / L1b already exit at the next minute's open after a 5m close back through the 4H open (the indicator's "reclaim lost"); A adds the same 5m-close exit to L2 / L3 / L4, which today wait for the 15m close.
- B: r2.2 has NO break-even at T1 today (Mac 12/11: the other contracts keep the trailed stop). B moves their stop to the entry fill when T1 fills; the 15m trail can still move it further.
- C: the indicator counts levels between its reversal anchor and the close ("N levels in / late (3+)"). The bot counts distinct levels strictly between the 4H open and the entry, in the trade direction; 3 or more = skip. The old r20 engine counted the same way.

What it says (in-sample, 11 days):
- A removed 7 full stops and raised the net, mostly because getting out sooner let 16 other setups in. It did not touch the three biggest full stops (stops of 140, 139.5 and 111.25 pts that ran to the stop inside 15-20 minutes).
- B removes almost no full stops (a full stop never reaches T1). It stops 19 of the 21 "T1, then a loss" trades but cuts 38 winners short: net down.
- C removed 8 full stops by skipping them, including the two 140-pt sweeps, and skipped 26 winners; net about the same.
- E (A + C) cut full stops from 28 to 19 and their cost by about half, with the worst day near -$1,000. Even so, the worst losing stretch (-$2,320) is still deeper than a $2,000 loss limit.
- The single biggest full stops come from wide stops. Only skipping late entries or capping the stop width (SIZING.md, version 2) removes them.
