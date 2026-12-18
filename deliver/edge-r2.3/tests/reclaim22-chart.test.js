'use strict';
// edge r2.2 (12/17 night, Mac: "follow my chart"): the shipped reclaim engine rules 'v409' = the 4H Live Model v4.0.9 on Mac's chart
// (indicators/4H-Live-Model-on-Mac-chart-2026-12-17.pine). Bar-for-bar parity with that Pine is parity/parity409.py; this file pins the rule
// differences from v4.7c, the chart's room rule (roomMinR) and the executor / tool wiring. node reclaim22-chart.test.js <tree>
const path = require('path'), fs = require('fs');
const T = path.resolve(process.argv[2] || '.');
const E = require(path.join(T, 'lib/candleEngine.js')), X = require(path.join(T, 'lib/reclaim21.js')), R = require(path.join(T, 'lib/reclaim4h.js'));
let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log('ok   ' + n); } else { fail++; console.log('FAIL ' + n); } };
const M1 = 60000, M5 = 300000, M15 = 900000, H = 3600000;

// ---------- 1. rule set switch ----------
ok(E.getRules() === 'v409' && E.RULES.join() === 'v409,v47c', 'rules: v409 (Mac\'s chart) is the default; v47c is the other choice');
let threw = false; try { E.setRules('v41'); } catch (e) { threw = true; } ok(threw && E.getRules() === 'v409', 'rules: an unknown rule set throws and leaves v409 in place');
threw = false; try { E.createCandleEngine({ rules: 'x' }); } catch (e) { threw = true; } ok(threw, 'rules: createCandleEngine rejects an unknown rules option');

// ---------- 2. the same hand-built 4H as reclaim22-unit, read by both rule sets ----------
const W = R.h4Window(Date.UTC(2026, 10, 5, 16, 0)).start;
const PREV = { start: W - 4 * H, end: W, o: 150, h: 160, l: 60, c: 80 };   // avgR 100
const B = [[100, 101, 95, 96], [96, 97, 90, 91], [91, 101, 91, 100.5], [100.5, 103, 100, 102], [102, 110, 102, 108], [108, 112, 106, 111], [111, 111, 104, 106], [106, 113, 106, 112], [112, 112, 97, 98]]
  .map(([o, h, l, c], i) => ({ t: W + i * M5, o, h, l, c }));
const st = (bars, k, rules, candles = [PREV]) => E.evaluate({ candles, bars5: bars.slice(0, k + 1), parent: '4H', opts: rules ? { rules } : {} }).state;
{ const a = B.map((_, k) => st(B, k)), b = B.map((_, k) => st(B, k, 'v47c'));
  ok(a.slice(0, 8).every((x, i) => x.ph === b[i].ph && x.dir === b[i].dir && x.nR === b[i].nR), 'v409 = v47c through extreme, reclaim, expansion, retest and continuation on a plain 4H');
  ok(a[0].legE === 2 && b[0].legE === 5 && st(B, 0, null, [{ ...PREV, h: 1060 }]).legE === 2 && st(B, 0, 'v47c', [{ ...PREV, h: 1060 }]).legE === 50, 'v409: the minimum push is the fixed 2 pts whatever the 4H range (v47c: 5% of avgR)');
  ok(a[8].ph === 6 && a[8].dir === 1 && a[8].nF === 0 && a[8].nR === 1, 'v409: a close back through the open after a full leg = NO TRADE (phase 6), no flip');
  ok(b[8].ph === 3 && b[8].dir === -1 && b[8].nF === 1, 'v47c (switch): the same close flips to a short reclaim'); }
{ const wick = [{ ...B[0], o: 100, h: 106, l: 99.5, c: 99 }], a = st(wick, 0), b = st(wick, 0, 'v47c');
  ok(a.ph === 2 && a.dir === 1 && !a.reclaimed && b.ph === 4 && b.reclaimed, 'v409: no first-close wick extreme (v47c reads RECLAIM + EXPANSION on that bar)'); }
{ const B2 = B.map(x => ({ ...x })); B2[2] = { ...B2[2], h: 108 }; B2[3] = { ...B2[3], h: 106, c: 105.5 };
  ok(st(B2, 3).ph === 3 && st(B2, 3, 'v47c').ph === 4, 'v409: no doji-band expansion; a close 5 pts past the open but under the reclaim candle high stays RECLAIM'); }
{ const c = E.createCandleEngine({ parent: '4H' }); c.stepCandle(PREV); const seq = B.map(x => c.step(x));
  ok(seq.every((x, i) => x.ph === st(B, i).ph && x.dir === st(B, i).dir), 'v409: evaluate() at every close == the continuous engine (restart-safe)'); }

// ---------- 3. scanClose21 on v409: no S1 flip, and the chart's room rule (roomMinR) ----------
const m1 = []; for (const b of B) for (let i = 0; i < 5; i++) m1.push({ t: b.t + i * M1, o: i ? b.c : b.o, h: b.h, l: b.l, c: b.c });
const scan = (k, cfg) => X.scanClose21({ m1: m1.filter(x => x.t + M1 <= B[k].t + M5), candles: [PREV], bars5: B.slice(0, k + 1), b15: X.aggregate(m1, M15, B[k].t + M5), closeT: B[k].t + M5, refs: { PDH: 130, PWH: 140, MO: 150 },
  cfg: { directionSource: 'priceAction', l1: 'on', l2: 'on', l4: 'on', l5: 'on', l1Stop: 'extreme', stopCapPts: 150, levels: 'full', ltfOpens: 'journal', sweepSetups: 'trade', ...cfg }, new5: true, is15: (B[k].t + M5) % M15 === 0 });
{ const s8 = scan(8, {}); ok(!s8.cands.some(c => c.setup === 'S1') && s8.ctx.dir === 0 && s8.ctx.why === 'pa-phase-6', 'scan v409: the close back through the open is NO TRADE (no S1, no direction)'); }
{ const l1 = cfg => scan(2, cfg).cands.find(c => c.l1);
  ok(l1({ roomMinR: 0 }).d.room === undefined && l1({ roomMinR: 0 }).d.skip.length === 0, 'scan roomMinR 0 (shipped): no room check');
  ok(l1({ roomMinR: 1.5 }).d.room === 2.57 && !l1({ roomMinR: 1.5 }).d.skip.includes('room'), 'scan roomMinR 1.5: room to T1 130 from 100.5 over the 11.5 stop = 2.57R, kept');
  ok(l1({ roomMinR: 3 }).d.skip.includes('room'), 'scan roomMinR 3: 2.57R < 3 -> skip "room" (the chart\'s WAIT · TOO FAR)'); }

// ---------- 4. executor and tool wiring ----------
const ex = fs.readFileSync(path.join(T, 'live-executor.js'), 'utf8'), sh = fs.readFileSync(path.join(T, 'tools/set-reclaim4h.sh'), 'utf8');
ok(/engineRules: 'v409', roomMinR: 0 \}/.test(ex), 'executor defaults: engineRules v409, roomMinR 0');
ok(/'reclaim4h\.engineRules': \['v409', 'v47c'\]/.test(ex), 'executor: engineRules is an enum of v409 / v47c');
ok(/roomMinR >= 0 && r\.roomMinR <= 5/.test(ex) && /candleEngineLib\.RULES\.includes\(r\.engineRules\)/.test(ex) && /candleEngineLib\.setRules\(r\.engineRules\)/.test(ex), 'executor: validates roomMinR 0-5 and engineRules, then sets the engine rules');
ok(/engineRules='v409'/.test(sh) && /roomMinR=0/.test(sh) && /engineRules/.test(sh.split('ENUM')[1] || ''), 'set-reclaim4h.sh: knows engineRules and roomMinR, defaults v409 / 0');

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
