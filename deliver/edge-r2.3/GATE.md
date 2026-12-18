# edge r2.3 ship gate (12/18, Mac's "just build, verify, and send": no market replays)
Verdict: SHIP. Executor e65f24c5 (r2.2 399d3a78 + P4 account pin + P3 market-unfilled 60 s cancel + the reclaim21-r2.3 label). Zip sha256 a2a46e1e... (ZIP.sha256), built deterministically (touch -d 2026-12-17T00:00:00Z, C-sorted list, TZ=UTC zip -X; the same method reproduces r2.2's 5f0aa450 exactly; rebuilt twice, same hash).
PASS:
- Zip extracted with python3 -m zipfile: tree matches SHA256SUMS (72 files) and lists exactly its files; byte-identical to the package the boots and G4 ran on.
- node --check 67 tree files + 3 new test files, bash -n on 6 scripts (Node 18.19.1).
- Suites on Node 18.19.1: 354 / 0 (r2.2's 327 + acctpin-boot 11 + rc23-machine 16). Both new tests fail on the r2.2 tree (mutation check).
- Mac-box boot: 1 core, 961 MiB memory cgroup (no swap on this host), heap 493, 107 MB journal, warm-up from the 1m archive: warm-up 1,366 15m bars in 3 s, LIVE 5.4 s, start line reclaim21-r2.3, stamp e65f24c5; 12 min; peak RSS 307 MB (VmHWM), cgroup peak 291 MB, failcnt 0, no FATAL.
- Refusal boot: fake broker with one account, PTX_ACCOUNT_ID set to another id: "refusing to start", only the login reached the broker (no bars, no orders). r2.2 on the same rig went LIVE on that account (12/17 reproduced).
- G4 over r2.2 (a real r2.2 install on an r1.6 stand-in) and over r1.6: 68 / 0. Install twice (second STOPs), rollback and rollback --full byte-identical, auto-undo at files 3 / 36 / 72, kill -9 + printed rollback, refusals before YES, phone-server faults (r1.6), switch lines (r2.2 needs no clear; r1.6 STOPs until clear). Account pin refusal after install: exit 2, no undo to the old build, r2.3 stays, bot stopped.
NOT RUN: trade witness and restart soak (no replays, Mac's order; no trading logic changed); the health pushes on a refused start under systemd (expected: r2.2's unchanged "restarted 2 times in 30 min"); G4 over r1.7 / r1.8 (no longer baselines).
Before install Mac must check PTX_ACCOUNT_ID in the env file is his active practice account (sheet step b); otherwise r2.3 installs and stays stopped, by design.
