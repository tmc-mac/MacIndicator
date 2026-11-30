# Three bot studies (11/30, Mac 11/29: "Where is our trading bot currently struggling?")

All figures are **offline estimates** from the ledger and price paths over 20 TradeDays, 10/22 to 11/23: n=376 trades, of which 110 are under the current rules from 11/12.
- 95% CIs come from a bootstrap of TradeDays, 5,000 resamples.
- The journal ends 11/23 18:10 PT (R-10).
- Nothing here changes the bot.

## Card
| Study | Question | Answer | Verdict |
|---|---|---|---|
| S1 | Only take 30m / 1H Open entries with the 4H side? | **Already live.** Since 10/28 the HTF_ALIGN gate needs 15m + 1H + 4H to agree: 366 of 376 trades were with the 4H, and 110 of 110 under the current rules. The 30m/1H losses are on the 4H side (n=148, -$947, 27 full stops). Signals the gate blocked would have won only 66% (n=290) against a 71% break-even; taken trades reached TP1 before a stop 78% of the time (n=199). Skipping ALL 30m/1H: +$1,307, CI -1,808..+4,296, losing 88 winners ($7,534). | No new filter. The gate earns its keep. |
| S2 | Protect trades at +8 / +10 / +12 (BE, lock +3, partial)? | Saves 19-28 full stops but cuts 64-87 TP1 winners. The central estimate is -$1.2k to -$1.8k for every variant and negative in both halves (CI for BE at 12, current half: -2,194..-917). The 21 full stops with MFE >= 10 net -$5,226 (an earlier note said -$3.5k: corrected). | Not worth it. This repeats the L-10 kill. |
| S3 | Stop vs TP1 geometry; X-03 old-rule comparison | Tighter stop at p90/p95 of winners' MAE: +$700 to +$900 on the current half but -$620 when the halves are reversed, and stop-outs triple (as on 11/03-11/04). TP1 at 18/20/22 loses in the current half even in the best case. When a trade ends at TP1 or the full stop, TP1 wins 81% on current days (break-even 75.5%). X-03: the bot's own runner shadow puts all-out ahead, +$361 (CI +231..+481, n=50), so the kill rule is not triggered; the formal verdict needs edge r1.8's recorder. | Keep the stop, TP1 and X-03. |

## What the studies point to
- The race between TP1 and the full stop pays under the current rules.
- The leak is the 63 trades closed by **no-progress-exit** and **early-adverse-exit**: median MFE 5.5 pts, median MAE 19 pts. These drag the share of winning trades down to 61.8%, against a dollar break-even of 62.6% on current days.
- Next study (S4, proposed): what predicts a stall at entry (level, session, minutes into the 4H, distance to the next level, volatility), and whether the no-progress exit could cut earlier and smaller.

Files: scratchpad studies1130/s1, s2, s3 (scripts, per-trade outputs). Pinned data: agent-line commit 4f90e14.
