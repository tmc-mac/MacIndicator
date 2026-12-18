# edge r2.3 (work in progress, NOT READY)
Safety fixes on top of r2.2 (no trading-logic change):
- P4-account-pin.diff (12/18, MUST): if PTX_ACCOUNT_ID is set and that account is not active for the login, refuse to start.
  r2.2 (and every r1.x) took the single remaining account when only one was active. On 12/17 the pinned practice
  account id had been replaced, and the bot started on the Express funded account until Mac stopped it.
- P3-market-entry-unfilled.diff (SHOULD, reviewer 12/17): cancel an unfilled market reclaim entry 60 s after the close.
Each needs a test and the ship gate before it reaches Mac.
