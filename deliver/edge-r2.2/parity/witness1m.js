'use strict';
// witness: the bot's feed path. TradingView 1m bars (request.security_lower_tf under the 5m chart, m1feed.pine) -> 5m bars built by the bot's own
// reclaim4h.fiveFromOne -> lib/candleEngine.js, compared with TradingView's own 5m bars and its engine state (rceng47c.pine) over the parity period.
// node witness1m.js <tree> <tv1m dir> <tv 4H merged json> <tv 1H merged json>
const fs = require('fs'), path = require('path');
const [TREE, DIR, TV4, TV1] = process.argv.slice(2);
const R = require(path.resolve(TREE, 'lib/reclaim4h.js')), E = require(path.resolve(TREE, 'lib/candleEngine.js'));
const m = new Map(); let pages = 0, over5 = 0;
for (const f of fs.readdirSync(DIR).filter(x => x.endsWith('.json'))) {
  const j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')), P = j.values.plots; pages++;
  for (let i = 0; i < P.plot_0.length; i++) {
    if (P.plot_1[i] > 5) over5++;
    for (let k = 0; k < 5; k++) { const t = P['plot_' + (2 + k)][i]; if (t == null) continue; m.set(t, { t, o: P['plot_' + (7 + k)][i], h: P['plot_' + (12 + k)][i], l: P['plot_' + (17 + k)][i], c: P['plot_' + (22 + k)][i] }); }
  }
}
const m1 = [...m.values()].sort((a, b) => a.t - b.t);
const out = { pages, m1Bars: m1.length, from: new Date(m1[0].t).toISOString(), to: new Date(m1[m1.length - 1].t).toISOString(), barsOver5PerBucket: over5 };
for (const [tf, file] of [['4H', TV4], ['1H', TV1]]) {
  const rows = JSON.parse(fs.readFileSync(file, 'utf8')).slice(0, -1), last1m = m1[m1.length - 1].t;
  const five = R.fiveFromOne(m1, last1m - (last1m % 300000)), byT = new Map(five.map(b => [b.t, b]));
  // 5m OHLC: built from 1m vs TradingView's 5m
  let both = 0, same = 0; const ohlcDiff = [];
  for (const r of rows) { const b = byT.get(r.t); if (!b) continue; both++; if (b.o === r.o && b.h === r.h && b.l === r.l && b.c === r.c) same++; else if (ohlcDiff.length < 8) ohlcDiff.push({ t: new Date(r.t).toISOString(), tv: [r.o, r.h, r.l, r.c], from1m: [b.o, b.h, b.l, b.c] }); }
  // the engine on the 1m-built 5m bars, seeded from TradingView at the first parent boundary inside the 1m data, vs TradingView's engine
  let i0 = rows.findIndex((r, i) => i > 0 && r.tS !== rows[i - 1].tS && r.t >= m1[0].t);
  const e = E.createCandleEngine({ parent: tf, rules: 'v47c', seed: { avgR: rows[i0].avgR, T: rows[i0].T } }); let n = 0, agree = 0, missing = 0; const diff = [];
  for (const r of rows.slice(i0)) {
    const b = byT.get(r.t); if (!b) { missing++; continue; }
    const j = e.step(b); n++;
    if (j.ph === r.ph && j.dir === r.dir) agree++; else if (diff.length < 8) diff.push({ t: new Date(r.t).toISOString(), js: [j.ph, j.dir], tv: [r.ph, r.dir] });
  }
  out[tf] = { fiveBarsCompared: both, fiveOhlcSame: same, ohlcDiffs: ohlcDiff, engineFrom: new Date(rows[i0].t).toISOString(), engineBars: n, missing5m: missing, phDirAgree: agree, pct: +(100 * agree / n).toFixed(3), diffs: diff };
}
console.log(JSON.stringify(out, null, 1));
