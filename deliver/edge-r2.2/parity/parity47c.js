'use strict';
// parity: lib/candleEngine.js vs the TradingView run of the v4.7c f_rcEng extract (rceng47c.pine) on the same MNQ1! 5m bars.
// node parity47c.js <tree> <tv merged json> <parent 4H|1H> [dmode priceAction|p4h|engulf] [out json]
// Seed: the JS engine starts at the first parent boundary inside the data, with TradingView's avgR and T at that bar (they need the history before the data).
const fs = require('fs'), path = require('path');
const [TREE, TV, PARENT, DM = 'priceAction', OUT] = process.argv.slice(2);
const E = require(path.resolve(TREE, 'lib/candleEngine.js'));
const rows = JSON.parse(fs.readFileSync(TV, 'utf8')).slice(0, -1);   // the last bar is forming: dropped
let i0 = 1; while (i0 < rows.length && rows[i0].tS === rows[i0 - 1].tS) i0++;
const seed = { avgR: rows[i0].avgR, T: rows[i0].T };
const eng = E.createCandleEngine({ parent: PARENT, dmode: DM, seed, rules: 'v47c' });   // TradingView ran the v4.7c extract: test the bot's v47c rules
const F = ['tS', 'ph', 'dir', 'O', 'ext', 'nR', 'nF', 'avgR', 'T', 'rcl', 'cont', 'legE', 'band'];
const eq = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)));
const per = Object.fromEntries(F.map(f => [f, 0])), diffs = []; let n = 0, phdir = 0, all = 0, windows = new Set();
const phCount = {};
for (let i = i0; i < rows.length; i++) {
  const r = rows[i], j = eng.step({ t: r.t, o: r.o, h: r.h, l: r.l, c: r.c }); n++; windows.add(r.tS);
  phCount[r.ph] = (phCount[r.ph] || 0) + 1;
  const bad = F.filter(f => !eq(j[f], r[f]));
  for (const f of bad) per[f]++;
  if (j.ph === r.ph && j.dir === r.dir) phdir++;
  if (!bad.length) all++;
  else if (diffs.length < 40) diffs.push({ t: new Date(r.t).toISOString(), fields: Object.fromEntries(bad.map(f => [f, { js: j[f], tv: r[f] }])) });
}
const res = { parent: PARENT, dmode: DM, bars: n, windows: windows.size, from: new Date(rows[i0].t).toISOString(), to: new Date(rows[rows.length - 1].t).toISOString(), seed,
  phDirAgree: phdir, phDirPct: +(100 * phdir / n).toFixed(3), allFieldsAgree: all, perFieldDiffs: per, tvPhaseBars: phCount, firstDiffs: diffs };
console.log(JSON.stringify(res, null, 1));
if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
