# edge r2.2: why the full stops happen, and what fixes them (12/17)

Mac: "We still are not fixing the issue at hand which is the huge full stops", then "Continue doing research to fix our issue".

**Update 12/17 night:** this study ran on the v4.7c engine. Mac then said "follow my chart" (v4.0.9). Re-tested on his chart's rules, the 5m level exit and no NY sweeps still help and stay on; late3 and the retest entry no longer help and are off by default (CHART-MATCH.md, executor 399d3a78).

**Update 12/17 evening:** Mac picked "Both". "N+retest3" below (the 5m level exit, late3, no NY sweeps, the retest entry +3 pts / 60 min) is now built into r2.2 as four switches, on by default (executor 68a5bb09, still NOT READY); the bot replay reproduces this table's row exactly (TESTS.md 0b).

**Offline estimate only.** When this study was written nothing in the bot, the install or its defaults had changed. Every number comes from `tests/sim22.py` replaying the
11 saved 1m days (10/23 to 11/06) with the expansion close on, 3 contracts and targets as built. These are the only saved 1m days in the repos and
project files; TradingView 5m bars for 11/22 to 12/17 exist but have no 1m or daily bars, so they were not used.

Overfitting guard: thresholds were chosen on the first 7 days (10/23 to 11/02, "tune") and checked on the last 4 (11/03 to 11/06, "check").
"E" = the as-built bot plus the 5m failed-reclaim exit and the late (3+ levels in) skip from STOPS.md.

## 1. What the full stops have in common

Baseline, 28 full stops against 82 winners:

| | Full stops | Winners |
|---|---|---|
| L4 / S4 sweeps | 18 of 28 (64%) | 38 of 82 (46%) |
| In the NY session (05:30 to 13:00 PT) | 15 of 28 (54%) | 27 of 82 (33%) |
| Median stop width | 30 pts | 63.5 pts |
| Stops of 25 pts or less | 11 of 22 such trades end as a full stop | |
| Median minutes to the end | 6.5 | 20.5 |
| Median best move in favour first (MFE) | 2 pts; 68% never got 10 pts | 55 pts |
| 1H engine with the trade | 54% | 65% |

- **NY-session sweeps are the core:** 26 baseline trades, 11 full stops, -$2,114 net. On the tune days alone the same shows (7 of the 15 tune full stops).
  In E they are 8 of 19 full stops.
- **Most full stops are narrow, not wide:** the sweep wick sits close, so noise takes it out within minutes. Wide stops (100+ pts) end as a full
  stop only 3 times in 44 and net +$1,082. The few wide ones that do (the 140, 139.5 and 111.25-pt stops) are what makes the dollars huge.
- **They never get going:** most full stops never move 10 pts in favour and are over within about 5 minutes.
- Every trade is already with 4H control (the bot takes direction from the 4H engine). Levels in, minutes into the 4H window and the reclaim count
  do not separate full stops from winners.

## 2. Fixes tested on top of E

| Fix | Trades | Full stops (cost) | Biggest loss | Worst day | Worst stretch | Net after fees | Tune / check after fees |
|---|---|---|---|---|---|---|---|
| As built | 170 | 28 (-$7,104) | -$840 | -$1,445.50 | -$3,223.50 | +$2,503 | -$1,327 / +$3,830 |
| E | 147 | 19 (-$3,608) | -$667.50 | -$997 | -$2,320 | +$3,823 | -$58 / +$3,882 |
| E + skip stops over 50 pts | 114 | 26 (-$3,501) | -$289.50 | -$650 | -$1,940 | +$902 | -$973 / +$1,876 |
| E + stop at the reclaimed level + 3 | 175 | 70 (-$10,239) | -$458 | -$735 | -$2,340 | +$3,470 | -$840 / +$4,310 |
| E + stop at the 5m swing + 6 | 151 | 29 (-$5,140) | -$458 | -$1,132 | -$2,594 | +$3,399 | -$717 / +$4,116 |
| E + time exit (best: 20 min, +15 pts) | 152 | 20 (-$3,753) | -$667.50 | -$997 | -$2,142 | +$3,610 | +$75 / +$3,535 |
| E + retest entry (+3 pts) | 123 | 30 (-$3,327) | -$447 | -$562 | -$994 | +$3,975 | +$1,551 / +$2,424 |
| E + 15-pt minimum stop | 146 | 14 (-$3,435) | -$667.50 | -$997 | -$2,151 | +$3,998 | +$110 / +$3,888 |
| E + 1H engine must agree | 94 | 13 (-$2,906) | -$667.50 | -$520.50 | -$1,504.50 | +$3,990 | +$1,322 / +$2,668 |
| **E + no NY-session sweeps** | 136 | **11 (-$2,096)** | -$667.50 | -$934 | -$1,933 | **+$5,166** | **+$412 / +$4,754** |
| + 15-pt minimum stop | 136 | 8 (-$1,988) | -$667.50 | -$934 | -$1,933 | +$5,212 | +$453 / +$4,760 |
| **+ retest entry (+3 pts)** | 114 | 23 (-$2,196) | **-$306** | **-$621** | **-$886** | +$5,152 | +$1,699 / +$3,453 |
| + 5m swing stop on stops over 75 | 140 | 15 (-$2,884) | -$446 | -$934 | -$1,933 | +$4,872 | -$30 / +$4,901 |

Rejected:
- **Tighter stops** (reclaimed level, 5m or 15m swing) turn far more trades into full stops, because the problem is noise near the entry, not distance.
- **Skip stops over 50 pts** keeps exactly the narrow trades that fail most and drops the wide trades that mostly win.
- **Time exits** barely change anything: the full stops are over before a time rule can act.
- **1H filter** helps the tune days and hurts the check days: it only works on the days it was tuned on.

Held up on both halves:
- **No NY-session sweeps** (L4 / S4 whose signal closes 05:30 to 13:00 PT): full stops 28 to 11 with E, better on the tune and the check days.
- **Retest entry** (L1 / L1b / L4 rest a limit 3 pts past the reclaimed level instead of entering at the close; stop and targets as built; cancelled
  when price reaches T1 first, after 60 minutes, on a flip or a window): the worst stretch halves on both halves (-$886 tune, -$855 check) and the
  biggest loss drops to -$306. Its extra profit only showed on the tune days. 49 of 119 retest orders never filled because price reached T1 first,
  and the win rate falls to about 25%, so most trades are small losses and a few large wins. The simulator fills the limit on touch, which is optimistic.
- The 15-pt minimum stop was the tune-day pick (25 pts was close), and its gain on the check days is about zero.

## 3. Candidates for r2.2

1. **No NY-session sweeps:** one skip rule. Full stops 28 to 11, net +$5,166, but the biggest loss stays -$667.50 and the worst stretch -$1,933.
2. **No NY-session sweeps + retest entry:** caps the size of a loss (biggest -$306, worst stretch -$886) at the cost of 49 missed entries and a new
   order type for L1 and L4.

All of this is in-sample on 11 days; the NY sweep rule was found by looking at all 11 days, though the tune days alone show it. Either needs a
small rebuild and MacArthur's gate before it can be installed.

Reproduce: `python3 -I tests/research22.py tests/sim22.py <rig data dir> <out dir> tests/research-configs/round2.json`, then
`python3 tests/dissect22.py <out dir>/trades.json`. All new simulator options are off by default; with them off the replay equals the bot.
