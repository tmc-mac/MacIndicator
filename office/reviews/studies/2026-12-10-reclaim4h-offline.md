# X-11 step 1: 4H reclaim, offline estimate (12/10)

This is an offline estimate, not a result. The data is 11 TradeDays of 1m MNQ (10/23 to 11/06), a volatile downtrend. No 1m high/low data exists for 11/07 to 11/23. The engine is a line-by-line Python port of the indicator's `f_rcEng` (v4.0.9); it has not been parity-tested against TradingView. The study desk's files are in the session scratchpad, `reclaim4h-study/`.

## As specified
The rules: entry on the 5m expansion close (A) or the continuation close (B); stop at the 4H extreme ± 4 ticks; T1 is the next level; skip if late, if under 15 min are left, or if the reward is under 1.5R.

| Variant | Stop cap | n | Win | Net | Per trade | Full stops |
|---|---|---|---|---|---|---|
| All out at T1 or stop | 20 / 30 / 40 | 0 | - | - | - | - |
| All out at T1 or stop | none | 4 | 75% | +$475 | +$119 | 1 |
| Half at T1 + break-even runner to T2 | none | 4 | 75% | +$544 | +$136 | 1 |

- **Signal funnel:** 82 raw signals (69 A, 13 B). 71 failed 1.5R and 29 were late.
- **Why so few:** the stop at the 4H extreme has a median of **91 pts** (10th to 90th percentile 46 to 203). The nearest level is a median **0.23R** away.

## Diagnostic only: without the 1.5R rule (not a proposal)
- n=43, 72% win, 7 full stops (16%).
- Net per trade +$8.4, CI −$2,048..+$2,501, so no edge can be shown either way.
- By session: Asia +$215 (n=15), London −$26 (16), NY +$167 (11).
- By entry: A +$389 (39), B −$27 (4).
- Worst trade: 11/05 11:45 PT, a long with a 248-pt stop, −$498.

## The bot's actual 4H Open trades on the same days
- n=24, 62% win, −$59, 25% full stops. These are at about 3 contracts, so compare rates, not dollars.

## Finding
The reclaim signal comes often (about 7 a day) and wins about 72% of the time. But a stop at the 4H extreme does not fit a T1 at the next level. The stop/target geometry is a design decision for Mac before any build. X-11 is unchanged: at n=4 it can be neither supported nor killed.

## Rerun without the R gate (X-12, Mac 12/10), same 11 days, offline estimate
Changes from the first run:
- no minimum-R rule and no stop cap;
- the late and under-15-min filters are kept;
- exit at the first 5m close back through the 4H open (open failure).

n=47: 43 Entry A, 5 Entry B.

| Stop | Management | T1 hit | Win | Net | Per trade | Full stops | Open-failure exits | 95% CI net |
|---|---|---|---|---|---|---|---|---|
| (a) 4H extreme | all out at T1 | 57% | 62% | +$155 | +$3.3 | 0 | 16 | −1,520..+1,764 |
| (a) 4H extreme | half T1, runner T2 | 57% | 62% | +$401 | +$8.5 | 0 | 16 | −1,357..+1,956 |
| (b) reclaim candle | all out at T1 | 57% | 62% | +$229 | +$4.9 | 6 | 10 | −1,340..+1,775 |
| (b) reclaim candle | half T1, runner T2 | 57% | 62% | +$475 | +$10.1 | 6 | 10 | −1,162..+1,978 |

- **By session (b, ii):**
  - Asia: n=17, T1 hit 47%, +$276.
  - London: n=17, 59%, −$69. London is negative in every variant.
  - NY: n=12, 67%, +$266.
- **Room a reclaim needs:** on the 27 trades that reached T1, the adverse move before T1 was a median 8.75 pts, 90th percentile 40.75. The median T1 is 27.5 pts away.
- **Read:** the T1-hit rate is 57%, under X-12's 60% line. The small positive net comes mostly from the open-failure exit cutting losers. This is an offline estimate on 11 down-trend days, not the X-12 verdict. The verdict is taken on 20 recorded live signals.

## X-13: the 4H trend sets the template (Mac 12/10), same 11 days, offline estimate
- The trend flips only when a 4H candle engulfs the previous 4H body the opposite way. It flipped 9 times over the 11 days.
- 66 raw signals; 33 passed the filters (28 A, 5 B).

| Stop / management | x12: n, T1 hit, $/trade, net [CI] | x13: n, T1 hit, $/trade, net [CI] |
|---|---|---|
| (a) 4H extreme, all out at T1 | 47, 57%, +$3.3, +$155 [−1,520, +1,764] | 32, 62%, +$27.1, +$867 [+134, +1,595] |
| (b) reclaim candle, all out at T1 | 47, 57%, +$4.9, +$229 [−1,340, +1,775] | 32, 62%, +$28.0, +$896 [+139, +1,647] |
| (b) reclaim candle, half T1 + runner | 47, 57%, +$10.1, +$475 [−1,162, +1,978] | 31, 61%, +$31.9, +$988 [+12, +1,956] |

- **By session (x13, b, i):** Asia n=9, +$410; London n=14, −$43; NY n=6, +$440. London is still negative.
- **Direction:** the gain is almost all shorts (n=26, +$893) in a market that fell from about 30,000 to 27,000. Longs: n=6, +$3. It needs an uptrend period before anyone trusts it.
- **Not yet in this run:** the wick-extreme rule Mac added the same day.

## X-14: trend + wick + late3 (Mac's rule: late = 3+ levels broken since the 4H open), offline estimate
- 88 raw signals; 69 pass the filters (55 A, 14 B).
- The wick rule's signals now pass: 16 of 22.

| Stop / management | n | T1 hit | Win | $/trade | Net [95% CI] | Full stops |
|---|---|---|---|---|---|---|
| (a) 4H extreme, all out at T1 | 64 | 64% | 66% | +$26.9 | +$1,724 [+77, +3,375] | 4 |
| (b) reclaim candle, all out at T1 | 64 | 64% | 66% | +$28.8 | +$1,843 [+294, +3,471] | 9 |
| (b) reclaim candle, half T1 + runner | 62 | 63% | 60% | +$27.3 | +$1,696 [−122, +3,675] | 9 |

- **By session, per trade:** Asia +$45 (n=27), London +$2.8 (18), NY +$30 (16).
- **By direction:** longs n=17, +$654; shorts n=47, +$1,189.
- **Wick signals:** n=14, T1 hit 79%, +$525.
- Still only 11 days in a downtrend.
