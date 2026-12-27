# edge r2.3 (work in progress, NOT READY)
Safety fixes on top of r2.2 (no trading-logic change):
- P4-account-pin.diff (12/18, MUST): if PTX_ACCOUNT_ID is set and that account is not active for the login, refuse to start.
  r2.2 (and every r1.x) took the single remaining account when only one was active. On 12/17 the pinned practice
  account id had been replaced, and the bot started on the Express funded account until Mac stopped it.
- P3-market-entry-unfilled.diff (SHOULD, reviewer 12/17): cancel an unfilled market reclaim entry 60 s after the close.
Each needs a test and the ship gate before it reaches Mac.

## P5 exit labels (12/27, record/display only)
`exitReasonOf` (lib/phoneSnapshot.js) had no case for the r2.1 reclaim exits `LEVEL_FAILED_EXIT` and `RECLAIM_FAILED_EXIT`, and `EXIT_ROW_CODES` dropped those rows, so post_exit, the phone and dayRisk's counts labelled them UNKNOWN (or TP1/TP2 when a leg had already filled). P5 adds both codes and the labels LEVEL_FAILED / RECLAIM_FAILED. Replaying the 12/21-12/24 journal's own trade_manage rows through the module: UNKNOWN 9 -> 0, 14 of 35 exits relabelled, no other label changes. No order path is touched. Not yet in a package: it rides the next build through the full gate.
