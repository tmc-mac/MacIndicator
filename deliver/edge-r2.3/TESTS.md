# edge r2.3 tests (2026-12-18, executor e65f24c5)

Builder and verifier desk, nice 19, at most 2 heavy processes. Node 18.19.1 (the server's version) for every suite, check and boot. Python 3 -I for data.
r2.3 = r2.2 (executor 399d3a78) + P4 (account pin) + P3 (market entry unfilled 60 s) + the reclaim21 VERSION label. The r2.2 test history (engine parity, xcheck, the sim) is in deliver/edge-r2.2/TESTS.md; none of it is affected (no trading-logic change).

## 1. Suites (tests/, `node <suite> <tree> [<tmpdir> | <data dir>]`)
| suite | result | note |
|---|---|---|
| reclaim22-unit | 38 / 0 | with the rig data dir (m1.json) as the 2nd argument; without it 30 / 1 (the data case), as in r2.2 |
| reclaim22-chart | 18 / 0 | |
| reclaim22-ltfopens | 18 / 0 | |
| reclaim22-fixes | 34 / 0 | |
| rc22-machine | 40 / 0 | |
| reclaim21-unit | 65 / 0 | |
| rc21-machine | 29 / 0 | |
| reclaim4h-unit | 66 / 0 | |
| rc4-machine | 19 / 0 | |
| **acctpin-boot** (new, P4) | 11 / 0 | |
| **rc23-machine** (new, P3) | 16 / 0 | |
| **total** | **354 / 0** | r2.2's 327 + 27 new |

- node --check on all 67 .js / .cjs files of the tree and the 3 new test files; bash -n on the 4 tools and both scripts: OK. tree/SHA256SUMS verifies (72 files).

## 2. P4 account pin: tests/acctpin-boot.test.js (+ tests/acctpin-stub.cjs)
Boots the REAL live-executor.js (`--live`, no TTY, as under systemd, heap 493) with a preload that replaces fetch by a stub broker (login, contract, account list; every request logged). Stub ids only.
- 1 pin 1003 among 1001 / 1002 / 1003: confirms LIVE on 1003.
- 2a-c pin 1001 missing, only 1002 active (the 12/17 case): exit 1 before LIVE, the "PTX_ACCOUNT_ID=1001 is not among this login's active accounts — refusing to start. Found:" line and the account found, no order request, never confirms 1002.
- 3 pin 1003 missing among 1001 / 1002: refuses, lists both.
- 4 PTX_ACCOUNT_ID=0, one account: takes it (old behaviour). 8 PTX_ACCOUNT_ID empty, one account: takes it.
- 5 no pin, two accounts, no TTY: refuses as before. 9 pin 0, two accounts: refuses as before.
- 6 no pin, one account: takes it. 7 pin = the only account: confirms it.
- Mutation check: the same test on the r2.2 tree fails 2a, 2b, 2c and 3 (r2.2 confirmed LIVE on 1002 = the 12/17 incident reproduced).

## 3. P3 market entry unfilled: tests/rc23-machine.test.js
The executor's own `rc21Pending` is taken by its text from <tree>/live-executor.js and run against the REAL LiveStateMachine (marketableLimitBufferPoints 2) on rc22-machine's stateful stub broker.
- 0 the shipped function has the market branch (armT null, 60 s, market-unfilled).
- 1a-f a MARKET L1 goes out as a 3x marketable buy limit @ entry + 2 and does not fill: resting at +30 s and +59.9 s; at +60 s cancelled (verified), FLAT, a reclaim4h_cancel row reason market-unfilled, the log line, no market order chases it.
- 2a-c filled at +25 s: LEG1_OPEN with the 3x stop and TP1; nothing cancelled at +61 s.
- 3 the fill lands just before the 60 s cancel: the verified cancel finds it, the fill wins (LEG1_OPEN, protected, no cancel row).
- 4a-b restart while it rests: the record (armT null, closeAt) is restored; cancelled at +90 s, market-unfilled.
- 5 a resting L2 limit (armT set) at +10 min: still resting (the 60 s rule is for market entries only). 6 its next-level cancel still works. 7 flat: nothing.
- Mutation check: on the r2.2 tree 0, 1c, 1d, 1e, 3 and 4b fail (the unfilled market entry rests on).

## 4. Rig boots (S/r23/rig = the gate22 rig: strict fake gateway fakegw22s.cjs, replay clock, `unshare -n`)
- Data: the 1m archive (10/23 - 11/06) built by mkdata.py prefix14, byte-identical to the gate22 rig data. Journal: the 107 MB synthetic journal (106,997,211 bytes).
- Mac-box boot (x1): 1 core (taskset), memory cgroup v1 limit 961 MiB (1,007,681,536 bytes; this host has no swap), node 18.19.1 `--max-old-space-size=493`, replay 11/05 18:50-19:02Z at 1x (12 min real). Confirmed LIVE on the rig account; warm-up OK 1,366 15m bars after 3 s (the bot's warning floor is 1,200); "Entering live loop" 5.4 s after start; session stamp executor e65f24c5; start line `reclaim21-r2.3`. Peak VmRSS 300 MB, VmHWM 307 MB; cgroup peak 291 MB (278 MiB), failcnt 0; no FATAL / out-of-memory. No signal in that window (no order).
- Refusal boot (pin): same rig, the gateway's only account 1001, PTX_ACCOUNT_ID=1002: "PTX_ACCOUNT_ID=1002 is not among this login's active accounts — refusing to start. Found: id=1001 ..."; the gateway saw one request (the login): no bars, no order. The r2.2 tree on the same rig: "Confirmed LIVE mode against account RIG-ACCOUNT (1001)" and a session stamp (the bug).
- A first boot on data built with prefix2 (a 42-day copy with a gap) read 1,006 15m bars and raised the "warm-up cut short" alert, then went LIVE: a data-layout artifact, discarded; the gate numbers above are from the prefix14 data.

## 5. G4 install / rollback (S/r23/g4, stand-ins from gate22: systemctl / install / sleep stubs; journalctl = a real 12 s paper boot of the installed executor, cached)
Baselines: r1.6 (deliver/edge-r1.6/tree) and r2.2 = an r1.6 stand-in host with the REAL r2.2 zip's installer run over it (byte-identical to r2.2's SHA256SUMS). 68 checks, 0 fail:
- each baseline: install 1 DONE with the e65f24c5 stamp; 72 edge files match, every other file unchanged; phone-server restarts 0 from r2.2, 1 from r1.6; prints baseline and the .edge23 backup; safety-only text from r2.2, trading-change text from r1.6, the account-pin note; env file untouched; install 2 STOPs "already on edge r2.3" with no change and no systemctl call; rollback byte-identical with the old stamp; install then rollback --full byte-identical; switches show / set engineRules v47c / v409 / record DONE on r2.3; not flat, answers yes / no / empty, an edited file, stopPts 25: STOP, nothing changed; install failing at file 3 / 36 / 72: auto-undo byte-identical; kill -9 at file 3 / 36 / 72 then the printed rollback: byte-identical.
- r2.2: rollback with switch lines in config-local.json needs no clear (r2.2 boots with them, real boot, stamp 399d3a78).
- r1.6: rollback with switch lines STOPs; clear then rollback DONE; the r1.6 executor refuses the reclaim4h lines (real boot); phone server PROXY_FAIL / PROXY_BADLINE: auto-undo, old proxy running.
- Account pin (journalctl stand-in prints the executor's refusal lines): exit 2, NO undo to the old build, r2.3 installed, the bot stopped, the fix and the rollback line printed, no DONE. Both baselines.
- Partial install (the new executor alone over r2.2): STOP partial. An r1.7 host (no longer a baseline): STOP, nothing changed.

## Not run
- Market replays (trade witness, restart soak): skipped at Mac's request ("just build, verify, and send"). r2.3 changes no entry, exit, stop or size; the r2.2 gate's witness and single-kill restart stand.
- The health pushes on a refused start: not exercised on the rig. The refusal is an exit 1 before the live loop; under systemd the restarts would trigger r2.2's unchanged "restarted 2 times in 30 min" push (health noteStart runs before the account step).
- G4 over r1.7 / r1.8: no longer baselines (the installer STOPs on them).
