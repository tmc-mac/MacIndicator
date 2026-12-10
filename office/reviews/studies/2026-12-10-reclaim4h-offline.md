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
