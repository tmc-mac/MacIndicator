# edge r2.2 sizing study (12/17): is a full stop too big to recover from?

Mac 12/17: "Run the test with $150". OFFLINE estimate, in-sample, not a P&L result: tests/sim22.py on the 11 saved days (10/23 - 11/06), expansion close on, targets as built (Mac's spec: T1 / T2 / T3), the shipped windows, the 2-pt marketable-limit buffer on market fills, MNQ $2 / pt / contract. Each version is a full re-run (a skipped trade can let a later setup in). The bot itself is unchanged; the sizing lives only in the simulator (SIM_SIZE / SIM_RISK / SIM_MAXSTOP / SIM_DAYSTOP, defaults = the bot; the default signals are identical to before, 4,158 / 4,158).

Fees: TopstepX MNQ $0.74 per contract round turn (NFA + clearing, Topstep help centre, read 12/17), times every contract traded.

| version | trades | win % | full stops | biggest loss | worst day | max drawdown | net gross | fees | net after fees |
|---|---|---|---|---|---|---|---|---|---|
| 1 as built: 3 contracts | 170 | 48% | 28 | -$840 | -$1,445.50 | -$3,223.50 | +$2,880.50 | $377 | **+$2,503** |
| 2 3 contracts, skip stops over 50 pts | 126 | 39% | 42 | -$289.50 | -$719 | -$1,981.50 | +$1,564 | $280 | +$1,284 |
| 3 $300 risk per trade | 179 | 48% | 37 | -$352.50 | -$1,216 | -$2,753.50 | +$1,099 | $477 | +$622 |
| 4 $150 risk, skip over 75 pts, $500 daily stop | 172 | 55% | 44 | -$200 | -$529.50 | -$1,613 | +$716.50 | $271 | +$446 |

Rules used:
- Risk sizing: contracts = floor(risk / (stop pts x $2)) at the signal, at most 15. 3+ contracts are split over T1 / T2 / T3 as evenly as possible (extra contracts to T1 first); 2 contracts = one at T1, one at T2; 1 contract = T1 only.
- Version 4: 98 of 172 trades were 1 micro (T1 only), 37 were 2, 37 were 3 or more. 35 of 172 trades had a stop of 25 pts or less (version 1: 24 of 170). Stops as built: median 56.75 pts, middle half 34 to 104 pts, widest 152.
- Daily stop: no new entry once the day's REALISED loss reaches $500; a trade already open runs to its exit (that is how 11/05 ended at -$529.50).
- A loss can be bigger than the risk: market entries fill at the next minute's open plus the 2-pt buffer, worse than the signal close the size was set on.
- A full stop = every contract out at the original stop.

What it says (in-sample, 11 days, one market stretch):
- The wide-stop trades carried most of the profit here. Every cap cut the worst trade and the worst day, and also cut the net.
- As built, the drawdown (-$3,223.50) is deeper than a $2,000 loss limit.
- Version 4 has the smallest worst day and drawdown, but the drawdown (-$1,613) still uses most of a $2,000 limit, and net after fees is about a sixth of version 1's.
- Version 2 lost the most win rate: skipping wide stops let tighter, weaker setups in.
