# edge r2.2 ship gate (12/17, reduced scope at Mac's request: "just build, verify, and send")
Verdict: SHIP on the reduced gate. Build d4fab9f, executor 399d3a78, zip sha256 5f0aa450... (ZIP.sha256).
PASS: tree vs SHA256SUMS; node --check 67 files; suites 327/0 on Node 18.19.1; Mac-box boot (1 core, 961 MB cgroup, heap 493,
107 MB journal): warm-up 4 s, LIVE 5.6 s, peak RSS 283 MB, failcnt 0; G4 over r1.6 + r1.7 69/0 incl. rollback and self-undo;
health alerts fire; start line and switch tools checked; old executors refuse the new switch lines.
SKIPPED at Mac's request: full 11/05 trade witness (the 1 trade reached matched sim22 exactly) and the 3-kill restart soak
(1 kill done: resumed LIVE with its trade and orders). Not run: G4 over r1.8, v4.0.9 engine on TradingView itself.
Open SHOULD (next build): P3, cancel an unfilled market reclaim order 60 s after the close (reviewer patch, not applied).
