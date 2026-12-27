# edge r2.3 (work in progress, NOT READY)
Safety fixes on top of r2.2 (no trading-logic change):
- P4-account-pin.diff (12/18, MUST): if PTX_ACCOUNT_ID is set and that account is not active for the login, refuse to start.
  r2.2 (and every r1.x) took the single remaining account when only one was active. On 12/17 the pinned practice
  account id had been replaced, and the bot started on the Express funded account until Mac stopped it.
- P3-market-entry-unfilled.diff (SHOULD, reviewer 12/17): cancel an unfilled market reclaim entry 60 s after the close.
Each needs a test and the ship gate before it reaches Mac.

## P5 exit labels (12/27, record/display only)
`exitReasonOf` (lib/phoneSnapshot.js) had no case for the r2.1 reclaim exits `LEVEL_FAILED_EXIT` and `RECLAIM_FAILED_EXIT`, and `EXIT_ROW_CODES` dropped those rows, so post_exit, the phone and dayRisk's counts labelled them UNKNOWN (or TP1/TP2 when a leg had already filled). P5 adds both codes and the labels LEVEL_FAILED / RECLAIM_FAILED. Replaying the 12/21-12/24 journal's own trade_manage rows through the module: UNKNOWN 9 -> 0, 14 of 35 exits relabelled, no other label changes. No order path is touched. Not yet in a package: it rides the next build through the full gate.

## P6 missing estimate P&L (12/27, record only, proposal; not yet a diff)
`exitFillOf` (live-executor.js:494-499): when leg 2 and the runner both close inside one poll (`POSITION_CLOSED` in LEG23_OPEN), leg 2's price is pushed as `null` ("TP2 or break-even (both gone in one poll)"). `exitEstimate` (506-513) then returns `realizedPnl: null`. On 12/21-12/24 this happened on 7 of 35 trades, in each case leg 2 and the runner stopped together about 1 pt behind the TP1 price, where the trail had locked (one was stopped before the lock). Live polls every 20 s.
Proposal: price that leg by side. Price leg 2 at the stop order it was actually resting on (the bot knows that order's price; it is the same lock as the runner's trail stop in all 7 cases) unless the TP2 limit's fill is confirmed. Tag the source "inferred (both gone in one poll)" so the estimate never passes for a broker fill. The broker-confirmed row still wins wherever it exists. It needs a unit test on the 7 real cases against MacMillionz's broker nets before it ships, and it rides the next build through the full gate.
