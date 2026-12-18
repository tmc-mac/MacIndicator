'use strict';
// edge r2.2 unit tests: lib/candleEngine.js (the v4.7c engine read from bars), lib/closeTypes.js, lib/reclaim21.js r2.2 (directionSource, entryOnFavorClose,
// sweepSetups, the as-of fix P1 and the own-open rule). node reclaim22-unit.test.js <tree> <rig data dir with m1.json (t in s)>
const path = require('path'), fs = require('fs');
const T = path.resolve(process.argv[2] || '.'), DATA = process.argv[3];
const E = require(path.join(T, 'lib/candleEngine.js')), CT = require(path.join(T, 'lib/closeTypes.js')), X = require(path.join(T, 'lib/reclaim21.js')), R = require(path.join(T, 'lib/reclaim4h.js'));
E.setRules('v47c');   // edge r2.2 (12/17 night): this file tests the v4.7c rules (reclaim4h.engineRules 'v47c'); the shipped v409 rules (Mac's chart) are in reclaim22-chart.test.js
let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log('ok   ' + n); } else { fail++; console.log('FAIL ' + n); } };
const M1 = 60000, M5 = 300000, M15 = 900000, H = 3600000;

// ---------- 1. the engine on a hand-built 4H: extreme, reclaim, expansion, retest, continuation, price-action flip ----------
const W = R.h4Window(Date.UTC(2026, 10, 5, 16, 0)).start;   // a 4H window start (11:00 ET)
const PREV = { start: W - 4 * H, end: W, o: 150, h: 160, l: 60, c: 80 };   // range 100 -> avgR 100 -> legE 5, band 5
const B = [[100, 101, 95, 96], [96, 97, 90, 91], [91, 101, 91, 100.5], [100.5, 103, 100, 102], [102, 110, 102, 108], [108, 112, 106, 111], [111, 111, 104, 106], [106, 113, 106, 112], [112, 112, 97, 98]]
  .map(([o, h, l, c], i) => ({ t: W + i * M5, o, h, l, c }));
const ev = k => E.evaluate({ candles: [PREV], bars5: B.slice(0, k + 1), parent: '4H' });
{ const s = k => ev(k).state;
  ok(s(0).ph === 2 && s(0).dir === 1 && s(0).avgR === 100 && s(0).legE === 5 && s(0).band === 5, 'engine: avgR from the closed 4H history (100) -> legE 5, band 5; the first push down = EXTREME, dir long');
  ok(s(2).ph === 3 && s(2).reclaimed && s(2).nR === 1 && s(2).rcHi === 101 && s(2).rcLo === 91, 'engine: a close back above the open after a 10-pt extreme = RECLAIM (nR 1, the reclaim candle kept)');
  ok(s(3).ph === 4 && s(3).prevPh === 3 && !s(3).reclaimed, 'engine: a close past the reclaim candle high = EXPANSION');
  ok(s(6).ph === 5 && s(7).ph === 4 && s(7).cont === 1, 'engine: away, back to within 5 of the open = RETEST; a close past the retest high = CONTINUATION');
  ok(s(8).ph === 3 && s(8).dir === -1 && s(8).nF === 1 && s(8).reclaimed && s(8).flipped, 'engine: the long side ran 13 (>= legE), then a close back below the open = price-action FLIP to short (a new reclaim)');
  const cont = E.createCandleEngine({ parent: '4H' }); cont.stepCandle(PREV); const seq = B.map(b => cont.step(b));
  ok(seq.every((x, i) => x.ph === ev(i).state.ph && x.dir === ev(i).state.dir && x.nR === ev(i).state.nR), 'engine: evaluate() from the bars at every close == the continuous engine (restart-safe)');
  const ww = E.evaluate({ candles: [PREV], bars5: [{ ...B[0], o: 100, h: 106, l: 99.5, c: 99 }], parent: '4H' }).state;
  ok(ww.reclaimed && ww.dir === -1 && ww.ph === 4, 'engine: a first 5m that wicks 6 up and closes below the open (and below its own low-side reclaim level) = wick extreme -> RECLAIM short and EXPANSION in the same bar, as the Pine');
  ok(E.evaluate({ candles: [PREV], bars5: [{ ...B[0], o: 100, h: 104, l: 99.5, c: 99 }], parent: '4H' }).state.ph === 2, 'engine: the same with a 4-pt wick (< legE 5) = EXTREME only');
  ok(E.parentStart('1H', W + 25 * M1) === W && E.candlesOf([{ t: W + 5 * M1, o: 1, h: 2, l: 0, c: 1 }, { t: W + H, o: 1, h: 3, l: 1, c: 2 }, { t: W + 2 * H, o: 2, h: 2, l: 2, c: 2 }], '1H', W + 2 * H + M1).length === 1, 'engine: 1H windows on the hour; candlesOf drops the partial first candle and the forming one'); }

// ---------- 2. close types and the control read ----------
{ const t = k => CT.stepTypes(ev(k).seq, '4H').map(x => x.kind);
  ok(t(0).includes('CHOP') && !t(1).includes('CHOP'), 'closeTypes: CHOP when a chop run starts (close within the 5-pt band), not at a close outside it');
  ok(t(2).includes('RECLAIM') && t(2).includes('CHOP'), 'closeTypes: RECLAIM at the reclaim close (inside the band here: also a new CHOP run)');
  ok(t(3).includes('EXPANSION') && t(7).includes('CONTINUATION') && !t(7).includes('EXPANSION'), 'closeTypes: EXPANSION at the step into it, CONTINUATION (not EXPANSION) after a held retest');
  const f = CT.stepTypes(ev(8).seq, '4H').find(x => x.kind === 'RECLAIM'); ok(f && f.flip && f.dir === -1 && f.level.name === '4H Open' && f.level.price === 100, 'closeTypes: the flip is a RECLAIM row with flip: true, dir -1, level 4H Open 100');
  const sh = CT.shiftAt([{ start: 0, end: 1, o: 100, h: 112, l: 99, c: 110 }, { start: 1, end: 2, o: 110.5, h: 111, l: 95, c: 98 }], 2, '4H');
  ok(sh && sh.kind === 'SHIFT' && sh.dir === -1, 'closeTypes: SHIFT when the closed candle opened at the previous body top and closed below its bottom');
  ok(CT.shiftAt([{ start: 0, end: 1, o: 100, h: 112, l: 99, c: 110 }, { start: 1, end: 2, o: 110, h: 115, l: 105, c: 106 }], 2, '4H') === null, 'closeTypes: a correction inside the body is no SHIFT');
  const b15 = [{ t: 0, o: 99, h: 100, l: 98, c: 99 }, { t: M15, o: 99, h: 102, l: 98.5, c: 101 }, { t: 2 * M15, o: 101, h: 101.5, l: 99, c: 101.25 }], g = [{ name: 'PDH', price: 100 }];
  ok(CT.levelTypes(b15, 1, g)[0].kind === 'LEVEL ACCEPT' && CT.levelTypes(b15, 1, g)[0].dir === 1, 'closeTypes: LEVEL ACCEPT up (previous close below PDH, this close above it)');
  ok(CT.levelTypes(b15, 2, g)[0].kind === 'LEVEL REJECT' && CT.levelTypes(b15, 2, g)[0].dir === 1, 'closeTypes: LEVEL REJECT (wick below PDH, the close back above)');
  const k = CT.control({ h4: ev(4), h1: ev(4), m15: { kind: 'LEVEL ACCEPT', dir: 1, level: g[0] } });
  ok(k.nest === 'aligned' && k.controlDir === 1 && k.m15VsControl === 'with', 'control: 4H and 1H in a reclaim long + a 15m acceptance up = aligned, control long, 15m with it');
  ok(CT.control({ h4: ev(4), h1: ev(8), m15: null }).nest === 'against', 'control: 4H long vs 1H short = against'); }

// ---------- 3. scanClose21: priceAction L1 at the reclaim close, or at the expansion close (entryOnFavorClose); both points journaled ----------
const m1 = []; for (const b of B) for (let i = 0; i < 5; i++) m1.push({ t: b.t + i * M1, o: i ? b.c : b.o, h: b.h, l: b.l, c: b.c });
const scan = (k, cfg) => X.scanClose21({ m1: m1.filter(x => x.t + M1 <= B[k].t + M5), candles: [PREV], bars5: B.slice(0, k + 1), b15: X.aggregate(m1, M15, B[k].t + M5), closeT: B[k].t + M5, refs: { PDH: 130, PWH: 140, MO: 150 },
  cfg: { directionSource: 'priceAction', l1: 'on', l2: 'on', l4: 'on', l5: 'on', l1Stop: 'extreme', stopCapPts: 150, levels: 'full', ltfOpens: 'journal', sweepSetups: 'trade', ...cfg }, new5: true, is15: (B[k].t + M5) % M15 === 0 });
{ const off2 = scan(2, {}), on2 = scan(2, { entryOnFavorClose: 'on' }), on3 = scan(3, { entryOnFavorClose: 'on' }), off3 = scan(3, {});
  const l1 = sc => sc.cands.find(x => x.l1);
  ok(l1(off2) && l1(off2).setup === 'L1' && l1(off2).entry === 100.5 && l1(off2).d.stop === 89 && l1(off2).point === 'reclaim' && off2.ctx.source === 'priceAction', 'scan priceAction: L1 long at the reclaim close 100.5, stop = extreme 90 - 1');
  ok(!l1(on2) && l1(on3) && l1(on3).entry === 102 && l1(on3).point === 'expansion' && !l1(off3), 'scan entryOnFavorClose on: no L1 at the reclaim close; L1 at the EXPANSION close 102 (and off: none at the expansion)');
  ok(off2.shadows.length === 1 && off2.shadows[0].point === 'reclaim' && off2.shadows[0].taken && on3.shadows[0].point === 'expansion' && on3.shadows[0].taken && off3.shadows[0].point === 'expansion' && !off3.shadows[0].taken, 'scan: both entry points are shadow rows whatever the switch (taken = the switch\'s point)');
  ok(l1(scan(7, {})).setup === 'L1b' && l1(scan(7, { entryOnFavorClose: 'on' })).setup === 'L1b', 'scan: the continuation after a held retest = L1b with either setting');
  const f = scan(8, {}); ok(l1(f) && l1(f).setup === 'S1' && l1(f).flip && f.ctx.dir === -1, 'scan priceAction: the flip close = S1 (a new reclaim the other way); the direction follows it');
  ok(scan(1, {}).ctx.dir === 0 && scan(1, {}).ctx.why === 'pa-phase-2' && scan(4, {}).ctx.dir === 1, 'scan priceAction: no direction in EXTREME (no 15m setups), long in EXPANSION');
  ok(scan(4, {}).ctx.shadowDir && scan(4, {}).ctx.shadowDir.source === 'p4h' && scan(4, {}).ctx.shadowDir.dir === -1, 'scan priceAction: the P4H read is recorded alongside (P4H red -> -1)');
  ok(scan(2, { directionSource: 'p4h', direction: 'p4h', engulfFlip: 'on', dojiPct: 0.1 }).ctx.source !== 'priceAction', 'scan directionSource p4h: r2.1\'s P4H direction'); }

// ---------- 4. levels as of tau (r2.1 review MUST P1) and the own-open rule (SHOULD 2), on the saved 11/05 bars ----------
if (DATA && fs.existsSync(path.join(DATA, 'm1.json'))) {
  const mm = JSON.parse(fs.readFileSync(path.join(DATA, 'm1.json'), 'utf8')).map(b => ({ t: b.t * 1000, o: b.o, h: b.h, l: b.l, c: b.c })).sort((a, b) => a.t - b.t);
  const C = R.candles4h(mm), ws = R.h4Window(Date.UTC(2026, 10, 5, 12, 0)).start, cur = C.find(c => c.end === ws), pick = (L, n) => L.find(x => x.name === n);
  const L0 = X.levelsAsOf({ m1: mm, candles: C, tau: ws });
  ok(pick(L0, 'P4H High').price === cur.h && pick(L0, 'P4H Low').price === cur.l && cur.h === 28450 && cur.l === 28247, 'as-of P1: at the 4H start 11/05 11:00Z the P4H is the candle that just closed (28450 / 28247, r2.1 read 28414.75 / 28167)');
  const o4 = pick(L0, '4H Open'), trueO = mm.find(b => b.t === ws).o;
  ok(o4.price === trueO && o4.price === 28430.5 && o4.own === true, 'as-of: at the 4H start the 4H Open is the true current-period open 28430.5 (the trigger candle\'s own open), marked own');
  const hs = Date.UTC(2026, 10, 5, 17, 0), L2 = X.levelsAsOf({ m1: mm, candles: C, tau: hs }), hb = mm.filter(b => b.t >= hs - H && b.t < hs);
  ok(pick(L2, '1H High').price === Math.max(...hb.map(b => b.h)) && pick(L2, '1H Low').price === Math.min(...hb.map(b => b.l)) && pick(L2, '1H High').price === 27358.75, 'as-of P1: at the hour start 17:00Z 1H High / Low = the hour that just closed (27358.75 / 26842.5)');
  const o1 = pick(L2, '1H Open'); ok(o1.price === mm.find(b => b.t === hs).o && o1.own === true, 'as-of: at the hour start the 1H Open is the true current-hour open, own');
  const L3 = X.levelsAsOf({ m1: mm, candles: C, tau: hs + M15 }); ok(pick(L3, '1H Open').price === o1.price && !pick(L3, '1H Open').own, 'as-of: 15 min into the hour the same 1H Open, not own (a later candle may arm on it)');
  const ga = X.groups21({ m1: mm, candles: C, refs: {}, tau: hs, forArm: true }), gt = X.groups21({ m1: mm, candles: C, refs: {}, tau: hs });
  ok(!ga.some(g => g.name.split('/').includes('1H Open')) && gt.some(g => g.name.split('/').includes('1H Open')), 'own-open rule: the trigger candle never arms on its own 1H open (arm groups), it stays a target / trail level');
} else ok(false, 'as-of tests need the rig data dir (arg 2)');

// ---------- 5. sweepSetups record: the L4 / S4 row is kept with a skip, no order ----------
{ const b15 = [{ t: W, o: 100, h: 101, l: 99, c: 100.5 }, { t: W + M15, o: 100.5, h: 101, l: 98, c: 100.6 }];
  const g = [{ name: 'PDH', price: 99.5 }];
  ok(!!X.sweepAt(b15, 1, g, 1), 'sweep: a wick under a level and the close back above = an L4 candidate');
  const src = fs.readFileSync(path.join(T, 'lib/reclaim21.js'), 'utf8');
  ok(/x\.sweep && cfg\.sweepSetups === 'record'\) d\.skip\.push\('sweep-record'\)/.test(src), "sweepSetups 'record' adds the skip 'sweep-record' to every L4 / S4 decision (the executor journals it, places nothing)"); }


// ---------- 6. the indicator's target picker and level set (Mac 12/17: "execute the same way") ----------
{ const G = [{ name: 'A', price: 101 }, { name: 'B', price: 101.25 }, { name: 'C', price: 105 }];
  const t = X.targets(G, 1, 100); ok(t[0].name === 'B' && t[1].name === 'C' && !t[2], 'targets: a level exactly 4 ticks away is not a target (the indicator: gap > 4 ticks); 4 ticks + 1 is');
  if (DATA && fs.existsSync(path.join(DATA, 'm1.json'))) {
    const mm = JSON.parse(fs.readFileSync(path.join(DATA, 'm1.json'), 'utf8')).map(b => ({ t: b.t * 1000, o: b.o, h: b.h, l: b.l, c: b.c })).sort((a, b) => a.t - b.t);
    const ib0 = Date.UTC(2026, 10, 5, 14, 30), ibb = mm.filter(b => b.t >= ib0 && b.t < ib0 + H), pick = (L, n) => L.find(x => x.name === n);
    const L1 = X.levelsAsOf({ m1: mm, candles: [], tau: ib0 + H }), L0 = X.levelsAsOf({ m1: mm, candles: [], tau: ib0 + H - M15 });
    ok(pick(L1, 'IB High').price === Math.max(...ibb.map(b => b.h)) && pick(L1, 'IB Low').price === Math.min(...ibb.map(b => b.l)) && !pick(L0, 'IB High'), 'IB High / Low = the 06:30-07:30 PT range, from 07:30 PT on (none while it forms)');
    const g1 = X.groups21({ m1: mm, candles: [], refs: { PWO: 1, PMO: 2, MH: 3, ML: 4 }, tau: ib0 + H }), g0 = X.groups21({ m1: mm, candles: [], refs: { PWO: 1, PMO: 2, MH: 3, ML: 4 }, tau: ib0 + H, indicatorLevels: 'off' });
    const has = (g, n) => g.some(x => x.name.split('/').includes(n));
    ok(['IB High', 'IB Low', 'PWO', 'PMO', 'MH', 'ML'].every(n => has(g1, n)) && !['IB High', 'IB Low', 'PWO', 'PMO', 'MH', 'ML'].some(n => has(g0, n)), "indicatorLevels 'on': IB, PWO, PMO, MH / ML are levels; 'off' = r2.1's set");
  } }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
