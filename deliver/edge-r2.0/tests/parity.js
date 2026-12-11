'use strict';
// Parity: lib/reclaim4h.js vs the study's Python ports on the 11 saved 1m days.
// node parity.js <tree> <1m dir> <signals.json> <off|on> [out.json]
const fs = require('fs'), path = require('path');
const [TREE, DIR, SIGF, MODE, OUT] = process.argv.slice(2);
const R = require(path.resolve(TREE, 'lib/reclaim4h.js'));
const files = fs.readdirSync(DIR).filter(f => /^MNQ1-1m-.*\.json$/.test(f)).sort();
const m1 = [], fileTd = new Map();
for (const f of files) { const td = f.slice(8, 18); const bars = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')).sort((a, b) => a.t - b.t); for (const b of bars) { const x = { t: b.t * 1000, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }; m1.push(x); fileTd.set(x.t, td); } }
let tdMismatch = 0; for (const b of m1) if (R.tradeDay(b.t) !== fileTd.get(b.t)) tdMismatch++;
const m5 = R.fiveFromOne(m1), atr = R.atr14(m5);
const PREV_FIRST = { H: 29996.0, L: 29033.25, C: 29092.25 };
const params = { trendTemplate: MODE };
// 1) continuous engine
const eng = R.createEngine(params); const sigs = []; const seqCont = [];
let j = 0; // m1 index pointer
const lastIdxOf5 = new Map(); for (let i = 0; i < m1.length; i++) lastIdxOf5.set(m1[i].t - (m1[i].t % 300000), i);
for (let k = 0; k < m5.length; k++) {
  const b = m5[k], win = R.h4Window(b.t); const r = eng.step(b, win); seqCont.push(r.ph);
  if (!r.kind) continue;
  const st = eng.state(), iLast = lastIdxOf5.get(b.t), td = R.tradeDay(b.t + 300000 - 60000);
  const prevDay = td === fileTd.get(m1[0].t) ? PREV_FIRST : R.prevDayOf(m1.slice(0, iLast + 1), td);
  const lv = R.levelsAt({ m1: m1.slice(Math.max(0, iLast - 2000), iLast + 1), entryLastT: m1[iLast].t, td, prevDay, st });
  const d = R.decide({ kind: r.kind, barT: b.t, st, lv, atr: atr[k], params });
  sigs.push({ t: (b.t + 300000) / 1000, kind: r.kind, ...d, stopA: st.ext - st.dir * 1.0 });
}
// 2) the adapter (pure re-evaluation at every bar, as the live bot and a restart do) must give the same phase as the continuous run
const c4 = R.candles4h(m1); let adapterDiff = 0, adapterSig = 0;
for (let k = 0; k < m5.length; k++) {
  const now = m5[k].t + 300000; const ev = R.evaluate({ candles: c4.filter(c => c.end <= now), bars5: m5.slice(Math.max(0, k - 60), k + 1), params });
  if (!ev || ev.state.ph !== seqCont[k]) adapterDiff++; if (ev && ev.signal) adapterSig++;
}
// 3) compare with Python
const py = JSON.parse(fs.readFileSync(SIGF, 'utf8')).signals;
const key = s => `${s.t}|${s.kind}|${s.dir}`;
const pyMap = new Map(py.map(s => [key(s), s])), jsMap = new Map(sigs.map(s => [key(s), s]));
const onlyPy = py.filter(s => !jsMap.has(key(s))).map(key), onlyJs = sigs.filter(s => !pyMap.has(key(s))).map(key);
const fieldDiffs = []; const near = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) < 1e-6);
const skipMap = { 'late>1leg': 'late', '<15min': 'late4h', noT1: 'noT1', late3: 'late3' };
for (const s of py) { const m = jsMap.get(key(s)); if (!m) continue; const diffs = [];
  if (!near(s.entry, m.entry)) diffs.push('entry'); if (!near(s.O, m.h4Open)) diffs.push('O'); if (!near(s.ext, m.extreme)) diffs.push('ext'); if (!near(s.stop, m.stopA)) diffs.push('stopA');
  const stopB = (s.dir === 1 ? s.rcLo : s.rcHi) - s.dir * 1.0; if (!near(stopB, m.stop)) diffs.push('stopB');
  if (!near(s.t1, m.t1 && m.t1.price) || (s.t1n || null) !== (m.t1 ? m.t1.name : null)) diffs.push(`t1 ${s.t1n} ${s.t1} vs ${m.t1 && m.t1.name} ${m.t1 && m.t1.price}`);
  if (!near(s.t2, m.t2 && m.t2.price) || (s.t2n || null) !== (m.t2 ? m.t2.name : null)) diffs.push(`t2 ${s.t2n} ${s.t2} vs ${m.t2 && m.t2.name} ${m.t2 && m.t2.price}`);
  if (!near(s.mins_left, m.minsLeft)) diffs.push('minsLeft');
  if (s.T !== undefined && s.T !== m.trend) diffs.push('T'); if (s.wick !== undefined && !!s.wick !== m.wick) diffs.push('wick');
  const ps = (s.skip || []).map(x => skipMap[x]).filter(Boolean).filter(x => x !== 'late').sort().join(','), js = m.skip.filter(x => ['late4h', 'noT1'].concat(s.levelsIn !== undefined ? ['late3'] : []).includes(x)).sort().join(',');
  if (ps !== js) diffs.push(`skip py[${ps}] js[${js}]`);
  if (s.late3 !== undefined || s.levelsIn !== undefined) { const pl = s.levelsIn ?? s.levels_in; if (pl !== undefined && pl !== m.levelsIn) diffs.push(`levelsIn ${pl} vs ${m.levelsIn}`); }
  if (diffs.length) fieldDiffs.push({ k: key(s), diffs }); }
const res = { mode: MODE, m1: m1.length, m5: m5.length, tradeDayMismatch: tdMismatch, signalsJs: sigs.length, signalsPy: py.length, onlyPy, onlyJs, fieldDiffs, adapterPhaseDiffs: adapterDiff, adapterSignals: adapterSig,
  kinds: sigs.reduce((a, s) => (a[s.kind] = (a[s.kind] || 0) + 1, a), {}) };
console.log(JSON.stringify({ ...res, fieldDiffs: fieldDiffs.slice(0, 15), fieldDiffCount: fieldDiffs.length }, null, 1));
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ res, sigs }, null, 1));
