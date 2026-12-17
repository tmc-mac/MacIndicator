'use strict';
// the bot's path: candleEngine.evaluate() from the bars alone at every 5m close (closed parent candles built from the 5m bars + this window's 5m bars),
// avgR started at the first candle of the data (no TradingView seed), vs TradingView's per-bar state. node parity47c-eval.js <tree> <tv merged json> <4H|1H> [skipCandles]
const fs = require('fs'), path = require('path');
const [TREE, TV, PARENT, SKIP = '0'] = process.argv.slice(2);
const E = require(path.resolve(TREE, 'lib/candleEngine.js'));
const rows = JSON.parse(fs.readFileSync(TV, 'utf8')).slice(0, -1), bars = rows.map(r => ({ t: r.t, o: r.o, h: r.h, l: r.l, c: r.c }));
const allC = E.candlesOf(bars, PARENT);
let n = 0, ok = 0, okAll = 0, from = null; const bad = [], F = ['ph', 'dir', 'O', 'ext', 'nR', 'nF', 'T', 'rcl', 'cont'];
const firstStart = allC.length ? allC[0].start : 0, skipMs = Number(SKIP) * (PARENT === '4H' ? 4 : 1) * 3600000;
for (let i = 0; i < rows.length; i++) {
  if (rows[i].t < firstStart + skipMs) continue;
  const now = rows[i].t + 300000, cs = allC.filter(c => c.end <= now);
  const ev = E.evaluate({ candles: cs, bars5: bars.slice(Math.max(0, i - 60), i + 1), parent: PARENT, opts: { rules: 'v47c' } }), j = ev.state, r = rows[i];
  if (from == null) from = new Date(r.t).toISOString(); n++;
  if (j.ph === r.ph && j.dir === r.dir) ok++; else if (bad.length < 20) bad.push({ t: new Date(r.t).toISOString(), js: [j.ph, j.dir, +j.avgR.toFixed(2)], tv: [r.ph, r.dir, +r.avgR.toFixed(2)] });
  if (F.every(f => (j[f] == null && r[f] == null) || (j[f] != null && r[f] != null && Math.abs(j[f] - r[f]) < 1e-6))) okAll++;
}
console.log(JSON.stringify({ parent: PARENT, skipCandles: +SKIP, from, bars: n, phDirAgree: ok, pct: +(100 * ok / n).toFixed(3), allFieldsAgree: okAll, firstBad: bad }, null, 1));
