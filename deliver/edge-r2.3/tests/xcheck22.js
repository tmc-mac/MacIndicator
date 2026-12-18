'use strict';
// edge r2.2 cross-check (r2.1's xcheck21.js + the r2.2 switches from XC_DIR / XC_FAVOR / XC_LTF / XC_SWEEP, and the 12/17 full-stop fixes from XC_LATE3 / XC_NOSWEEP / XC_RETEST / XC_RTOFF, the engine rules from XC_ENG (v409 | v47c) and the room rule from XC_ROOM; run sim22.py with the same SIM_ values)
// edge r2.1 cross-check: the bot's pure candidate scan (lib/reclaim21.js scanClose21, the code the executor calls) vs the independent Python simulator (sim21.py,
// SIM_SIGNALS mode) at every 5m / 15m close of the saved days. The bot sees what rc4Bars gives it: the last 1500 closed 1m bars, 4H candles, the reference levels
// (here the simulator's refs, so this compares everything except the Levels PRO board, which the rig witness covers).
// node xcheck21.js <tree> <rig data dir> <sim signals json> [out json]
const fs = require('fs'), path = require('path');
const [TREE, DATA, SIG, OUT] = process.argv.slice(2);
const R = require(path.resolve(TREE, 'lib/reclaim4h.js')), X = require(path.resolve(TREE, 'lib/reclaim21.js'));
require(path.resolve(TREE, 'lib/candleEngine.js')).setRules(process.env.XC_ENG || 'v409');   // edge r2.2 (12/17 "follow my chart"): the engine rules, = sim22.py SIM_ENG
const M1 = 60000, M5 = 300000, M15 = 900000;
const m1 = JSON.parse(fs.readFileSync(path.join(DATA, 'm1.json'), 'utf8')).map(b => ({ t: b.t * 1000, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v })).sort((a, b) => a.t - b.t);
const sig = JSON.parse(fs.readFileSync(SIG, 'utf8'));
const E = process.env, cfg = { direction: 'p4h', engulfFlip: 'on', l1: 'on', l2: 'on', l4: 'on', l5: 'on', l1Stop: 'extreme', stopCapPts: 150, dojiPct: 0.10, levels: 'full', alignedTag: 'on',
  directionSource: E.XC_DIR || 'priceAction', entryOnFavorClose: E.XC_FAVOR || 'on', ltfOpens: E.XC_LTF || 'journal', sweepSetups: E.XC_SWEEP || 'trade', indicatorLevels: E.XC_IND || 'on',
  late3: E.XC_LATE3 || 'off', noSweepSessions: E.XC_NOSWEEP || 'ny', retestEntry: E.XC_RETEST || 'off', retestOffsetPts: Number(E.XC_RTOFF || 3), roomMinR: Number(E.XC_ROOM || 0) };   // edge r2.2 switches (env); the full-stop fixes default as shipped (sim22.py defaults match)
const byTc = new Map(); for (const s of sig) { const k = s.tc * 1000; if (!byTc.has(k)) byTc.set(k, []); byTc.get(k).push(s); }
const near = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 1e-6);
const IGN = new Set(['counter', 'after-flip', 'doji']);
let idx = 0, closes = 0, cmp = 0; const diffs = [], onlyPy = [], onlyJs = [], kinds = {};
const C4ALL = R.candles4h(m1);   // every complete 4H candle of the data (the first, partial one dropped by P1)
// every 5m close of the days in the signals file (also closes where the simulator found nothing: the bot must find nothing too)
const days = new Set(sig.map(s => R.tradeDay(s.tc * 1000 - 1)));
const closesAll = []; for (const b of m1) { const tc = b.t + M1; if (tc % M5 === 0 && days.has(R.tradeDay(tc - 1))) closesAll.push(tc); }
for (const tc of closesAll) {
  while (idx < m1.length && m1[idx].t + M1 <= tc) idx++;
  const mk = m1.slice(Math.max(0, idx - 1500), idx);
  if (!mk.length || mk[mk.length - 1].t + M1 !== tc) continue;   // no bar ended at this close (halt)
  closes++;
  const candles = C4ALL.filter(c => c.end <= tc), bars5 = R.fiveFromOne(mk, tc), b15 = X.aggregate(mk, M15, tc);   // the closed 4H candles (built once; = the bot's merged 15m + 1m candles)
  const all = byTc.get(tc) || [], py = all.filter(s => s.setup !== 'doji' && s.setup !== 'refs'), rr = all.find(s => s.setup === 'refs') || { refs5: {}, refs15: {} };
  // the 15m setups read the levels as of the 15m candle start, L1 as of the 5m candle start: the simulator's refs for each (the bot: its Levels PRO board)
  const scan = refs => X.scanClose21({ m1: mk, candles, bars5, b15, closeT: tc, refs, cfg, new5: true, is15: tc % M15 === 0 }).cands;
  const js = [...scan(rr.refs15).filter(x => !x.l1), ...scan(rr.refs5).filter(x => x.l1)].filter(x => !x.d.skip.some(k => IGN.has(k)));
  const key = s => s.setup.replace(/^S/, 'L') + '|' + s.dir;
  for (const p of py) {
    kinds[p.setup] = (kinds[p.setup] || 0) + 1;
    const j = js.find(x => key(x) === key(p)); if (!j) { onlyPy.push(`${new Date(tc).toISOString()} ${p.setup}`); continue; }
    cmp++; const d = j.d, f = [];
    if (!near(d.entry, p.entry)) f.push(`entry js ${d.entry} py ${p.entry}`);
    if (!near(d.stop, p.stop)) f.push(`stop js ${d.stop} py ${p.stop}`);
    if (!/1b?$/.test(p.setup) && !near(d.level && d.level.price, p.level)) f.push(`level js ${d.level && d.level.price} py ${p.level}`);
    const jt = [d.t1, d.t2, d.t3].map(x => x ? x.price : null); for (let i = 0; i < 3; i++) if (!near(jt[i], p.T[i])) f.push(`T${i + 1} js ${jt[i]} py ${p.T[i]}`);
    const sk = a => a.filter(k => ['late4h', 'noT1', 'extreme-zone', 'late3', 'no-sweep-session', 'room'].includes(k)).sort().join(','); if (sk(d.skip) !== sk(p.skip.concat(p.ez ? ['extreme-zone'] : []).filter((v, i, a) => a.indexOf(v) === i))) f.push(`skip js [${sk(d.skip)}] py [${sk(p.skip)}]`);
    if (f.length) diffs.push(`${new Date(tc).toISOString()} ${p.setup}: ${f.join('; ')}`);
  }
  for (const j of js) if (!py.find(p => key(p) === key(j))) onlyJs.push(`${new Date(tc).toISOString()} ${j.setup}`);
}
const res = { closes, pySignals: sig.filter(s => s.setup !== 'doji' && s.setup !== 'refs').length, compared: cmp, kinds, onlyPy: onlyPy.length, onlyJs: onlyJs.length, fieldDiffs: diffs.length, examples: { onlyPy: onlyPy.slice(0, 10), onlyJs: onlyJs.slice(0, 10), diffs: diffs.slice(0, 15) } };
console.log(JSON.stringify(res, null, 1));
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ res, onlyPy, onlyJs, diffs }, null, 1));
const bad = onlyPy.length + onlyJs.length + diffs.length; console.log(bad ? `XCHECK FAIL (${bad})` : 'XCHECK OK: the bot lib and the independent simulator agree at every close'); process.exit(bad ? 1 : 0);
