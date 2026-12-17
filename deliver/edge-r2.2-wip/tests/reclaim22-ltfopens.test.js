'use strict';
// edge r2.2 (Mac 12/17: "only use the high time frame reclaims as relevant opens (monthly, weekly, 4hr, 1hr, & institutional levels)"):
// with ltfOpens 'journal' (shipped) no 15m / 30m open is ever a T1 / T2 / T3, an L2 / L3 limit level, an L4 level, a trail level or a shadow level;
// ltfOpens 'trade' = r2.1 (the same scan does pick them, which proves the checks below can fail).  node reclaim22-ltfopens.test.js <tree>
const path = require('path');
const T = path.resolve(process.argv[2] || '.');
const X = require(path.join(T, 'lib/reclaim21.js')), R = require(path.join(T, 'lib/reclaim4h.js'));
let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log('ok   ' + n); } else { fail++; console.log('FAIL ' + n); } };
const M1 = 60000, M5 = 300000, M15 = 900000;
const LTF = /(^|\/)(15m|30m) Open($|\/)/;
const hasLtf = x => !!(x && x.name && LTF.test(x.name));

// ---------- 1. the level set ----------
const t0 = Date.UTC(2026, 10, 4, 23, 0), ramp = [];
for (let i = 0; i < 16 * 60; i++) { const t = t0 + i * M1, px = 1000 + i; ramp.push({ t, o: px, h: px + 0.5, l: px - 0.5, c: px + 0.25 }); }
const tau = Date.UTC(2026, 10, 5, 14, 20);
{ const all = X.levelsAsOf({ m1: ramp, candles: [], refs: { PDH: 1, MO: 2, 'Week Open': 3 }, tau }), names = all.map(x => x.name);
  ok(names.includes('15m Open') && names.includes('30m Open'), 'levelsAsOf still computes the 15m and 30m opens (journal reference)');
  const gj = X.groups21({ m1: ramp, candles: [], refs: { PDH: 1, MO: 2, 'Week Open': 3 }, tau }), gt = X.groups21({ m1: ramp, candles: [], refs: { PDH: 1, MO: 2, 'Week Open': 3 }, tau, ltfOpens: 'trade' });
  ok(!gj.some(hasLtf), 'groups21 default (journal): no 15m / 30m open in the tradable levels');
  ok(gt.some(g => /15m Open/.test(g.name)) && gt.some(g => /30m Open/.test(g.name)), "groups21 ltfOpens 'trade': both are back (r2.1)");
  for (const n of ['4H Open', '1H Open', 'MO', 'Week Open', 'PDH']) ok(gj.some(g => g.name.split('/').includes(n)), `groups21 journal keeps ${n}`);
  const ref = X.ltfOpenRef({ m1: ramp, tau }), g = n => all.find(x => x.name === n).price;
  ok(ref['15m Open'] === g('15m Open') && ref['30m Open'] === g('30m Open'), 'ltfOpenRef = the 15m / 30m opens as of tau (for the journal row)'); }
{ // a 15m open 0.25 below PDH: r2.1 merged them and the group took the 15m price; now the group is PDH at its own price
  const tp = tau - 1, s15 = tp - (tp % M15), o15 = ramp.find(b => b.t >= s15).o;
  const gj = X.groups21({ m1: ramp, candles: [], refs: { PDH: o15 + 0.25 }, tau }), gt = X.groups21({ m1: ramp, candles: [], refs: { PDH: o15 + 0.25 }, tau, ltfOpens: 'trade' });
  const pj = gj.find(x => x.name.split('/').includes('PDH')), pt = gt.find(x => x.name.split('/').includes('PDH'));
  ok(pj.price === o15 + 0.25 && pj.name === 'PDH' && pt.price === o15 && /15m Open/.test(pt.name), 'dedupe: a nearby 15m open no longer moves an institutional level to its price'); }

// ---------- 2. targets: the 15m open as the nearest level above a long entry ----------
{ const groups = X.dedupe([{ name: '15m Open', price: 105 }, { name: '30m Open', price: 107 }, { name: '1H Open', price: 110 }, { name: 'PDH', price: 120 }, { name: 'Week Open', price: 130 }].filter(x => !X.LTF_OPENS.has(x.name)));
  const t = X.targets(groups, 1, 100); ok(t[0].name === '1H Open' && t[1].name === 'PDH' && t[2].name === 'Week Open', 'targets over the filtered set: T1 1H Open, T2 PDH, T3 Week Open (15m 105 / 30m 107 skipped)'); }

// ---------- 3. every candidate of a synthetic 3-day walk: no 15m / 30m open anywhere (and r2.1 does pick them) ----------
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const start = Date.UTC(2026, 10, 2, 23, 0), m1 = []; let px = 20000;
for (let i = 0; i < 3 * 23 * 60; i++) {
  const t = start + i * M1, et = new Date(t).getUTCHours(); if (et === 22) continue;   // the daily halt 17:00-18:00 ET
  const drift = Math.sin(i / 240) * 0.6, o = px, c = Math.round((o + drift + (rnd() - 0.5) * 6) * 4) / 4;
  const h = Math.max(o, c) + Math.round(rnd() * 8) / 4, l = Math.min(o, c) - Math.round(rnd() * 8) / 4; m1.push({ t, o, h, l, c }); px = c;
}
const C4 = R.candles4h(m1), refs = { PDH: 20040, PDL: 19960, PDC: 20005, 'Daily Open': 19995, PWH: 20120, PWL: 19880, 'Week Open': 20010, MO: 19990 };
const base = { direction: 'p4h', engulfFlip: 'on', l1: 'on', l2: 'on', l4: 'on', l5: 'on', l1Stop: 'extreme', stopCapPts: 150, dojiPct: 0.10, levels: 'full', alignedTag: 'on' };
const tally = { journal: { cands: 0, bad: 0, l2: 0, l4: 0, t: 0, trail: 0, ref: 0 }, trade: { cands: 0, bad: 0, lvl: 0, tgt: 0 } };
let idx = 0;
for (const b of m1) {
  const tc = b.t + M1; if (tc % M5) continue;
  while (idx < m1.length && m1[idx].t + M1 <= tc) idx++;
  const mk = m1.slice(Math.max(0, idx - 1500), idx); if (mk.length < 300) continue;
  const candles = C4.filter(c => c.end <= tc), bars5 = R.fiveFromOne(mk, tc), b15 = X.aggregate(mk, M15, tc);
  for (const mode of ['journal', 'trade']) {
    const sc = X.scanClose21({ m1: mk, candles, bars5, b15, closeT: tc, refs, cfg: { ...base, ...(mode === 'trade' ? { ltfOpens: 'trade' } : {}) }, new5: true, is15: tc % M15 === 0 });
    for (const x of sc.cands) {
      const d = x.d, k = tally[mode]; k.cands++;
      const bad = (!x.l1 && hasLtf(x.level)) || hasLtf(d.t1) || hasLtf(d.t2) || hasLtf(d.t3) || x.groups.some(hasLtf);
      if (bad) k.bad++;
      if (mode === 'trade') { if (!x.l1 && hasLtf(x.level)) k.lvl++; if (hasLtf(d.t1) || hasLtf(d.t2) || hasLtf(d.t3)) k.tgt++; }
      if (mode === 'journal') {
        if (/^[LS][23]/.test(x.setup) || !x.market) k.l2++; if (/^[LS]4/.test(x.setup)) k.l4++; if (d.t1) k.t++;
        const ltfPx = new Set(Object.values(d.ltfRef || {}).filter(Number.isFinite)), grpPx = new Set(x.groups.map(g => g.price));
        const trail = x.groups.map(g => g.price).filter(p => (p - x.entry) * x.dir > 0);   // = the executor's trailLevels (live-executor.js rc21Enter)
        if (trail.some(p => ltfPx.has(p) && !grpPx.has(p))) k.trail++;
        if (d.ltfOpens === 'journal' && d.ltfRef && '15m Open' in d.ltfRef) k.ref++;
      }
    }
  }
}
const J = tally.journal, Tt = tally.trade;
console.log('  walk:', JSON.stringify(tally));
ok(J.cands >= 20 && J.l2 >= 3 && J.l4 >= 3 && J.t >= 10, `walk exercised the setups (journal: ${J.cands} candidates, ${J.l2} L2/L3, ${J.l4} L4, ${J.t} with a T1)`);
ok(J.bad === 0, `journal: no 15m / 30m open as an entry level, T1 / T2 / T3 or level group (${J.bad} of ${J.cands})`);
ok(J.trail === 0, 'journal: no 15m / 30m open price in any trail level');
ok(J.ref === J.cands, 'journal: every candidate carries ltfOpens + the 15m / 30m reference prices for its journal row');
ok(Tt.lvl > 0 && Tt.tgt > 0, `trade (r2.1): 15m / 30m opens chosen as the L2 / L4 level ${Tt.lvl}x and as a T1-T3 ${Tt.tgt}x on the same walk`);
ok(Tt.bad > 0, `trade (r2.1): the same scan does use 15m / 30m opens (${Tt.bad} of ${Tt.cands}) -> the checks above are live`);

// ---------- 4. shadow (option-2) levels come from the same groups ----------
{ const sc = X.groups21({ m1: ramp, candles: [], refs: {}, tau }); const sh = { dir: 1, X: sc[0].price, t1: sc[1].price, armT: tau, levels: sc.map(g => g.price), status: 'armed' };
  const ltf = Object.values(X.ltfOpenRef({ m1: ramp, tau })); ok(!sh.levels.some(p => ltf.includes(p)), 'shadow levels (executor: x.groups prices) hold no 15m / 30m open'); }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
