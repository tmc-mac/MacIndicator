'use strict';
// Unit tests for lib/reclaim4h.js: node reclaim4h-unit.test.js <tree>
const path = require('path');
const R = require(path.resolve(process.argv[2] || '.', 'lib/reclaim4h.js'));
let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log('ok   ' + n); } else { fail++; console.log('FAIL ' + n); } };
const ET = (y, mo, d, h, mi) => { const g = Date.UTC(y, mo - 1, d, h, mi); for (let off = 4; off <= 5; off++) { const t = g + off * 3600000; const w = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit', minute: '2-digit', day: '2-digit' }).format(new Date(t)); if (w.endsWith(`${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`) && +w.slice(0, 2) === d) return t; } throw new Error('ET'); };
// a 4H window: 2026-11-04 10:00-14:00 ET
const W0 = ET(2026, 11, 4, 10, 0);
const bar = (i, o, h, l, c, t0 = W0) => ({ t: t0 + i * 300000, o, h, l, c, v: 1 });
function run(bars, params = { trendTemplate: 'off' }, seed = null) { const e = R.createEngine(params); if (seed) e.seed(seed); const out = bars.map(b => ({ ...e.step(b, R.h4Window(b.t)), ...e.state() })); return { e, out }; }

// h4Window
{ const w = R.h4Window(W0 + 60000); ok(w.start === W0 && w.end === W0 + 4 * 3600000, 'h4Window: 10:00-14:00 ET'); }
{ const w = R.h4Window(ET(2026, 11, 4, 15, 30)); ok(w.start === ET(2026, 11, 4, 14, 0) && w.end === ET(2026, 11, 4, 17, 0), 'h4Window: the 14:00 ET candle ends at 17:00 ET (3 h)'); }
{ const w = R.h4Window(ET(2026, 11, 4, 19, 0)); ok(w.start === ET(2026, 11, 4, 18, 0), 'h4Window: 18:00 ET anchors the session'); }
{ const w = R.h4Window(ET(2026, 11, 5, 1, 0)); ok(w.start === ET(2026, 11, 4, 22, 0) && w.end === ET(2026, 11, 5, 2, 0), 'h4Window: across midnight'); }
{ const w = R.h4Window(ET(2026, 7, 15, 3, 0)); ok(w.start === ET(2026, 7, 15, 2, 0), 'h4Window: summer time (EDT)'); }

// 1 OPEN -> EXTREME -> RECLAIM -> EXPANSION (Entry A), trend off
{ const { out } = run([bar(0, 100, 100.5, 99, 99.5), bar(1, 99.5, 99.5, 97, 98), bar(2, 98, 101.5, 97.5, 101), bar(3, 101, 102.5, 100.5, 102)]);
  ok(out[0].ph === 2 && out[0].dir === 1, 'OPEN -> EXTREME on the first close below the open (long template)');
  ok(out[1].ph === 2 && out[1].ext === 97, 'EXTREME tracks the 4H low');
  ok(out[2].ph === 3 && out[2].rcl === 101.5 && out[2].nR === 1 && out[2].rcLo === 97.5, 'RECLAIM on a close back above the open after a leg >= 2 (rcl = its high)');
  ok(out[3].ph === 4 && out[3].kind === 'A', 'EXPANSION close past the reclaim high = Entry A'); }
// short mirror
{ const { out } = run([bar(0, 100, 101, 99.5, 100.5), bar(1, 100.5, 103, 100, 102), bar(2, 102, 102.5, 98.5, 99), bar(3, 99, 99.5, 97, 98)]);
  ok(out[2].ph === 3 && out[2].dir === -1 && out[2].rcl === 98.5 && out[3].kind === 'A', 'short: extreme high, reclaim below, Entry A on a close past the reclaim low'); }
// leg too small flips the template (trend off)
{ const { out } = run([bar(0, 100, 100.2, 99, 99.5), bar(1, 99.5, 101, 99.4, 100.75)]);
  ok(out[1].ph === 2 && out[1].dir === -1, 'leg < 2 pts: a close back over flips the template (trend off)'); }
// 2 RETEST -> CONTINUATION (Entry B)
{ const b = [bar(0, 100, 100.5, 99, 99.5), bar(1, 99.5, 99.5, 97, 98), bar(2, 98, 101.5, 97.5, 101), bar(3, 101, 103, 100.5, 102.5), bar(4, 102.5, 108, 105.5, 107.5), bar(5, 107.5, 107.5, 104, 104.5), bar(6, 104.5, 106, 103, 105.5), bar(7, 105.5, 109, 105, 108.5)];
  const { out } = run(b);
  ok(out[3].kind === 'A' && out[4].away === true, 'away is set once a bar trades fully beyond the retest zone');
  ok(out[5].ph === 5 && out[5].rtX === 107.5, 'RETEST: back within 5 pts of the open after leaving it (rtX = its high)');
  ok(out[6].ph === 5 && out[6].rtX === 107.5, 'RETEST holds while closes stay under rtX');
  ok(out[7].ph === 4 && out[7].cont === 1 && out[7].kind === 'B', 'CONTINUATION close past rtX = Entry B'); }
// 3 reclaim lost -> NO TRADE; 4 new extreme -> EXTREME; 5 re-reclaim
{ const base = [bar(0, 100, 100.5, 99, 99.5), bar(1, 99.5, 99.5, 97, 98), bar(2, 98, 101.5, 97.5, 101)];
  const { out } = run([...base, bar(3, 101, 101, 98.5, 99)]); ok(out[3].ph === 6, 'reclaim lost: a close back through the open = NO TRADE');
  const r2 = run([...base, bar(3, 101, 101, 98.5, 99), bar(4, 99, 99.5, 96, 99)]).out; ok(r2[4].ph === 2 && r2[4].ext === 96, 'NO TRADE + a new extreme = back to EXTREME');
  const r3 = run([...base, bar(3, 101, 101, 98.5, 99), bar(4, 99, 101.25, 98.75, 101)]).out; ok(r3[4].ph === 3 && r3[4].nR === 2 && r3[4].rcl === 101.25, 're-reclaim from NO TRADE: RECLAIM again, nR 2'); }
// 6 drive / 7 engulf flags
{ const e = R.createEngine({ trendTemplate: 'off' }); e.seed({ prev: { o: 101, h: 102, l: 99.5, c: 99.5 } });
  e.step(bar(0, 100, 100.5, 99, 99.5), R.h4Window(W0)); e.step(bar(1, 99.5, 99.5, 97, 98), R.h4Window(W0 + 300000));
  ok(e.flags().drv === 1, 'drive: EXTREME closes beyond the previous 4H low');
  ok(e.flags().eng === -1, 'engulf flag: the open at the previous body top (within etol) and a close under its bottom (bearish)'); }
// trend judge
{ ok(R.judgeTrend(0, null, { o: 100, c: 105 }, 1) === 1, 'trend seeds from the first candle colour');
  ok(R.judgeTrend(1, { o: 100, c: 110 }, { o: 110.5, c: 99 }, 1) === -1, 'bearish engulf (open within etol of the prior body top, close under its bottom) sets T -1');
  ok(R.judgeTrend(-1, { o: 110, c: 100 }, { o: 99.25, c: 111 }, 1) === 1, 'bullish engulf sets T +1');
  ok(R.judgeTrend(-1, { o: 110, c: 100 }, { o: 100, c: 104 }, 1) === -1, 'a correction keeps T'); ok(R.trendOf([{ o: 1, c: 2 }, { o: 2, c: 3 }, { o: 3, c: 1.5 }], 0.25) === -1, 'trendOf over a list'); }
// Addendum 1: with T -1 the extreme must be against the trend
{ const P = { trendTemplate: 'on' };
  const a = run([bar(0, 100, 100.5, 99, 99.5)], P, { T: -1 }).out; ok(a[0].ph === 1, 'T -1: a first close WITH the trend (below) and no wick leaves OPEN');
  const b = run([bar(0, 100, 101, 99.8, 100.75)], P, { T: -1 }).out; ok(b[0].ph === 2 && b[0].dir === -1, 'T -1: a close against the trend (above) starts EXTREME, short template');
  const c = run([bar(0, 100, 101, 99.8, 100.75), bar(1, 100.75, 101.5, 99, 99.5)], P, { T: -1 }).out; ok(c[1].ph === 1 && c[1].dir === 0 && c[1].ext === null, 'T -1: back to the trend side with a leg < 2 resets to OPEN (no flip)');
  const d = run([bar(0, 100, 100.5, 99, 99.5)], { trendTemplate: 'off' }, { T: -1 }).out; ok(d[0].ph === 2 && d[0].dir === 1, 'trendTemplate off ignores T'); }
// Addendum 2 (the Mac chart case): bear trend, one 1m wick +5 over the open, 5m closes below, next 5m closes past the reclaim bar's low = Entry A short
{ const t0 = W0, m1 = [];
  const p1 = [[100, 105, 99.5, 101], [101, 101.5, 99.5, 100], [100, 100.25, 99, 99.5], [99.5, 99.75, 98.5, 99], [99, 99.25, 98, 98.5]];   // 5m #0: high 105, close 98.5
  const p2 = [[98.5, 98.75, 97, 97.5], [97.5, 97.75, 96.5, 97], [97, 97.25, 96, 96.5], [96.5, 96.75, 95.5, 96], [96, 96.25, 95, 95.5]];   // 5m #1: close 95.5 < 98 (bar 0 low)
  p1.concat(p2).forEach(([o, h, l, c], i) => m1.push({ t: t0 + i * 60000, o, h, l, c, v: 1 }));
  const b5 = R.fiveFromOne(m1, t0 + 600000);
  const { out } = run(b5, { trendTemplate: 'on' }, { T: -1 });
  ok(b5.length === 2 && b5[0].h === 105 && b5[0].l === 98, '5m candles built from 1m (high 105 from the 1m wick)');
  ok(out[0].ph === 3 && out[0].wick === true && out[0].rcl === 98 && out[0].dir === -1 && out[0].ext === 105, 'wick rule: with-trend close after a 5-pt wick = RECLAIM at that close (rcl = its low, ext = the wick high)');
  ok(out[1].ph === 4 && out[1].kind === 'A', 'next close past the reclaim low = Entry A short');
  const d = R.decide({ kind: 'A', barT: b5[1].t, st: { ...out[1] }, lv: { PDL: 90 }, atr: 4, params: {} });
  ok(d.stop === 106 && d.t1.name === 'PDL' && d.skip.length === 0, 'wick trade: stop = reclaim bar high + 1 pt, T1 PDL, no skip (no leg-based late rule)');
  const small = []; [[100, 101.5, 99.5, 99], [99, 99.5, 98, 98.5]].forEach(([o, h, l, c], i) => small.push(bar(i, o, h, l, c)));
  ok(run(small, { trendTemplate: 'on' }, { T: -1 }).out.every(x => x.ph === 1), 'wick < 2 pts: a pure drive with the trend stays OPEN'); }
// decisions
{ const st = { dir: 1, lastC: 110, O: 100, ext: 95, rcLo: 98, rcHi: 104, rcl: 104, tS: W0, tE: W0 + 4 * 3600000, T: 1, wick: false, ph: 4, nR: 1 };
  const lv = { a: 101, b: 101.25, c: 103, d: 105, e: 120, f: 130 };
  const d = R.decide({ kind: 'A', barT: W0 + 3600000, st, lv, atr: 20, params: {} });
  ok(d.levelsIn === 3 && d.skip.includes('late3'), 'late3: 101 / 101.25 (one level within 2 ticks) / 103 / 105 = 3 levels between open and entry -> skip');
  ok(R.levelsBetween({ a: 101, b: 101.75 }, 100, 110) === 2, 'levels 3 ticks apart are two levels');
  ok(d.t1.price === 120 && d.t2.price === 130 && d.stop === 97, 'T1 next level >= 4 ticks, T2 >= 0.35 ATR beyond T1, stop = reclaim low - 1');
  const late = R.decide({ kind: 'A', barT: W0 + 4 * 3600000 - 15 * 60000, st, lv: { e: 120 }, atr: 20, params: {} }); ok(late.skip.includes('late4h') && late.minsLeft === 10, 'late4h: under 15 min left');
  ok(R.decide({ kind: 'A', barT: W0, st, lv: {}, atr: 20 }).skip.includes('noT1'), 'noT1');
  ok(R.decide({ kind: 'A', barT: W0, st, lv: { e: 120 }, atr: 20, entriesThis4h: 2 }).skip.includes('max2per4h'), 'max2per4h');
  ok(R.decide({ kind: 'A', barT: W0, st, lv: { e: 120 }, atr: 20, inPosition: true }).skip.includes('in-position'), 'in-position');
  ok(R.decide({ kind: 'A', barT: W0, st: { ...st, lastC: 140 }, lv: { e: 150 }, atr: 20 }).skip.length === 0, 'no leg-based late rule (Addendum 3) and no minimum-R rule');
  const t2none = R.pickTargets({ lv: { e: 120 }, dir: 1, entry: 110, atr: 20 }); ok(t2none.t1.price === 120 && t2none.t2 === null, 'no T2 when no level is 0.35 ATR beyond T1');
  ok(R.pickTargets({ lv: { b: 111, a: 111 }, dir: 1, entry: 110, atr: 1 }).t1.name === 'a', 'tie on distance broken by name (as the study)'); }
{ const L = R.legsFor; ok(JSON.stringify(L(1, true)) === '{"leg1":1,"leg2":0,"runner":0}' && JSON.stringify(L(5, true)) === '{"leg1":2,"leg2":3,"runner":0}' && JSON.stringify(L(3, false)) === '{"leg1":1,"leg2":0,"runner":2}' && L(0, true) === null, 'legs: half (down, min 1) at T1; rest leg2 with T2, else a BE runner'); }
{ ok(R.openFailed({ dir: 1, h4Open: 100, close5m: 99.5 }) && !R.openFailed({ dir: 1, h4Open: 100, close5m: 99.75 }) && R.openFailed({ dir: -1, h4Open: 100, close5m: 100.5 }), 'open failure: a 5m close more than 1 tick back through the open'); }
// determinism + evaluate == continuous engine (restart at any bar)
{ const b = [bar(0, 100, 100.5, 99, 99.5), bar(1, 99.5, 99.5, 97, 98), bar(2, 98, 101.5, 97.5, 101), bar(3, 101, 102.5, 100.5, 102)];
  const a1 = JSON.stringify(run(b).out), a2 = JSON.stringify(run(b).out); ok(a1 === a2, 'determinism: two runs, identical output');
  const prev = [{ start: W0 - 4 * 3600000, end: W0, o: 90, h: 101, l: 89, c: 100 }];
  const cont = R.createEngine({ trendTemplate: 'on' }); cont.step({ t: prev[0].start, o: 90, h: 101, l: 89, c: 100 }, { start: prev[0].start, end: W0 }); const ph = b.map(x => cont.step(x, R.h4Window(x.t)).ph);
  let same = true; for (let k = 0; k < b.length; k++) { const ev = R.evaluate({ candles: prev, bars5: b.slice(0, k + 1), params: { trendTemplate: 'on' } }); if (ev.state.ph !== ph[k]) same = false; }
  ok(same, 'evaluate() from scratch at every bar = the continuous engine (restart gives the same phase)'); }
// reviewer MUST (P1): a candle list whose bars start after the first 4H window's start (the last 1500 1m bars) drops that partial candle, so it never replaces the complete 15m-built one
{ const full = [], part = []; for (let t = W0 - 4 * 3600000; t < W0 + 4 * 3600000; t += 60000) { const b = { t, o: 100, h: t < W0 - 3 * 3600000 ? 120 : 101, l: 99, c: 100, v: 1 }; full.push(b); if (t >= W0 - 2 * 3600000) part.push(b); }
  const now = W0 + 4 * 3600000, c15 = R.candles4h(full, now), c1 = R.candles4h(part, now), m = R.mergeCandles(c15, c1);
  ok(c1.length === 1 && c1[0].start === W0 && !('first' in c1[0]), 'P1: candles4h drops the partial first candle of a list (no helper field left)');
  ok(m.length === 2 && m[0].start === W0 - 4 * 3600000 && m[0].h === 120, 'P1: the merge keeps the complete 15m-built candle (its high 120 survives)'); }
// reviewer SHOULD (b): the 1m read behind every 5m close (createBarReader)
(async () => {
  const C = W0 + 12 * 300000, NEED = C - 60000;   // a 5m close and its last 1m bar
  const m1At = (upTo, skip = null) => { const o = []; for (let t = C - 30 * 60000; t <= upTo; t += 60000) if (t !== skip) o.push({ t, o: 1, h: 1, l: 1, c: 1, v: 1 }); return o; };
  function mk(feeds) { const calls = [], stale = []; let i = 0; const r = R.createBarReader({ fetch1m: async () => { calls.push(i); return feeds[Math.min(i++, feeds.length - 1)]; }, onStale: x => stale.push(x) }); return { r, calls, stale }; }
  { const { r, calls } = mk([m1At(C)]);   // m1At(C) also holds the forming bar C (as includePartialBar)
    ok(await r.read(C + 1000) === null && calls.length === 0, 'reader: no read before the 2 s settle');
    const d = await r.read(C + 2500); ok(d && d.stale === false && d.tries === 1 && calls.length === 1 && d.m1[d.m1.length - 1].t === NEED, 'reader: last 1m bar present at +2.5 s -> one read, not stale, forming bar dropped');
    ok(await r.read(C + 200000) === d && calls.length === 1, 'reader: the bucket is read once (cached for the 5m)'); }
  { const { r, calls, stale } = mk([m1At(NEED - 60000), m1At(NEED - 60000)]);
    ok(await r.read(C + 2500) === null && calls.length === 1, 'reader: last 1m bar missing on the first read -> no data yet');
    ok(await r.read(C + 6000) === null && calls.length === 1, 'reader: no second read before +10 s');
    const d = await r.read(C + 10500); ok(d && d.stale === true && d.tries === 2 && calls.length === 2, 'reader: still missing at the +10 s re-read -> stale');
    ok(stale.length === 1 && stale[0].needT === NEED && stale[0].closeAt === C && stale[0].tries === 2 && stale[0].lastT === NEED - 60000, 'reader: onStale once with the missing bar time (the stale journal row)');
    await r.read(C + 30000); await r.read(C + 290000); ok(calls.length === 2 && stale.length === 1, 'reader: no more reads and no second stale row in that bucket');
    const n = await r.read(C + 300000 + 2500); ok(n === null && calls.length === 3, 'reader: the next 5m bucket starts a fresh read'); }
  { const { r, calls, stale } = mk([m1At(NEED - 60000), m1At(C)]);
    await r.read(C + 2100); const d = await r.read(C + 10100); ok(d && d.stale === false && d.tries === 2 && calls.length === 2 && stale.length === 0, 'reader: missing then present at the re-read -> not stale'); }
  { const { r, calls, stale } = mk([m1At(C, NEED), m1At(C, NEED)]);   // reviewer P2: after the re-read, a bar of the new bucket proves the missing minute had no trades
    await r.read(C + 12000); const d = await r.read(C + 14000); ok(d && d.stale === false && d.tries === 2 && calls.length === 2 && stale.length === 0, 'reader (P2): missing last minute but the feed has a new-bucket bar after the re-read -> a no-trade minute, not stale'); }
  { const { r, calls, stale } = mk([m1At(C, NEED), m1At(C, NEED)]);
    const d1 = await r.read(C + 2500); ok(d1 === null && calls.length === 1, 'reader (P2): the new-bucket bar does not count on the FIRST read (one re-read first)'); const d = await r.read(C + 10500); ok(d && d.stale === false && stale.length === 0, 'reader (P2): ... and counts on the re-read'); }
  { const { r, calls, stale } = mk([m1At(C - 300000 - 60000), m1At(C - 300000 - 60000)]);   // the CME daily break / weekend: no 1m bar at all in the closed 5m
    await r.read(C + 2500); const d = await r.read(C + 10500); ok(d && d.stale === false && d.empty === true && calls.length === 2 && stale.length === 0, 'reader: a 5m bucket with no 1m bar after the re-read = halt: not stale, no stale row');
    const { r: r2, stale: st2 } = mk([m1At(C - 300000 - 60000)]); let rows = 0; for (let k = 0; k < 24; k++) { const c = C + k * 300000; await r2.read(c + 2500); await r2.read(c + 10500); } ok(st2.length === 0, 'reader: a 2-hour halt writes no stale row'); }
  { // the executor wiring: a stale bucket gives no signal and no open-failure check (source)
    const src = require('fs').readFileSync(path.resolve(process.argv[2] || '.', 'live-executor.js'), 'utf8');
    ok(/reclaim4hLib\.createBarReader\(/.test(src) && /type: 'reclaim4h_stale'/.test(src) && /if \(D\.stale\) return 'stale';/.test(src) && /if \(D\.stale\) \{ try \{ sm\.saveState\(\);/.test(src), 'executor: rc4Bars reads through createBarReader; stale = reclaim4h_stale row, no signal, no open-failure judgement'); }
  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
