# LP bias port: report (saved by MacArthur from the desk's hand-back, 12/04)

## Result
The port is exact and does not repaint.

### Parity on MNQ1!, 300 bars, forming bar excluded
- **15m:** 299 bars, max abs diff 5.55e-17.
- **1h:** 299 bars, max abs diff 5.55e-17 on the same data. TradingView served two versions of the 11/27 1h bar between calls (up to 1.37e-5). That is a data difference, not the port.
- **15m requested from a 5m chart:** 504 bars equal the 15m chart's previous closed bar. No history change between two runs.
- **1H requested from 5m:** exact.

## What the score is built from
- bias_score = Σ SCORE·L_IMP·prox / Σ L_IMP·prox over levels that are ON and priced.
- SCORE needs HOLD_ST/LT, DLT, DEF, INBAND, the roll resets, the push/flow EMAs, the closed 1H atr_ref, all 27 L_PX, and L_ON with hide_sub and dedupe.

## Simplifications (none change the score)
- Dropped BEH/sweep/fail/reject/CTL/L_AGE/RVOL/plan: they do not feed the score.
- Inputs are constants at LP's defaults.
- LP's 14 requests become 5 tuples per context.
- Not included: LP's SHIFTING override (board_shift).

## Bands
- LP's own lean tier is 0.099; Mac's spec uses 0.10. So [0.099, 0.10) reads LEANING in LP but CONTESTED here.

## Limits
- Request count: 16 security + 1 lower_tf + 3 outer + 15 nested = 35 of 40.
- Nested requests need dynamic_requests=false (tested).
- A stub of the model's requests + module + 3 calls compiled and ran.
- The full ~1575-line merge was not compiled.

## Integration
```
lpb15  = request.security(tid, "15",  f_lpBias()[1], lookahead_on)
lpb60  = request.security(tid, "60",  f_lpBias()[1], lookahead_on)
lpb240 = request.security(tid, "240", f_lpBias()[1], lookahead_on)
[v, word, side] = f_lpBand(x)
```

## Open risks
1. On a chart timeframe above the requested one, the request becomes lower-timeframe and returns an intrabar value. It needs gating.
2. The 4H context was not parity-run.
3. The oldest bars may differ: history start, MH/ML, EMA warm-up.
4. The full-merge compile and token count are untested; request headroom is about 5.
5. The TradingView tool quota is past half.

Files: bias_module.pine, parity_harness.pine, harness_module.pine, lp_prefix_run.pine, req_test_5m.pine, size_stub_req.pine, size_stub_full.pine, runs/.
