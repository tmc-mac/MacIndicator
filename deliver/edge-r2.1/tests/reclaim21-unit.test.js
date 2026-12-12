'use strict';
// Unit tests for lib/reclaim21.js (edge r2.1, Mac's 12/11 spec) and the r2.1 engine option of lib/reclaim4h.js: node reclaim21-unit.test.js <tree>
const path = require('path');
const T = path.resolve(process.argv[2] || '.');
const X = require(path.join(T, 'lib/reclaim21.js')), R = require(path.join(T, 'lib/reclaim4h.js'));
let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log('ok   ' + n); } else { fail++; console.log('FAIL ' + n); } };
const M = 60000, M15 = 900000, H = 3600000;
const ET = (y, mo, d, h, mi) => { for (const off of [4, 5]) { const t = Date.UTC(y, mo - 1, d, h + off, mi); const w = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit', minute: '2-digit' }).format(new Date(t)); if (w.replace(/^24/, '00') === `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`) return t; } throw new Error('ET'); };
const W0 = ET(2026, 11, 4, 10, 0);   // a 4H window 10:00-14:00 ET (07:00-11:00 PT)
const P = { start: W0 - 4 * H, end: W0, o: 100, h: 110, l: 90, c: 108 };   // P4H bullish (body 8 of range 20)
const b15 = (i, o, h, l, c) => ({ t: W0 + i * M15, o, h, l, c });
const m1flat = (t0, n, px) => Array.from({ length: n }, (_, i) => ({ t: t0 + i * M, o: px, h: px, l: px, c: px }));

// ---------- bars / direction ----------
{ const m = [{ t: W0, o: 1, h: 2, l: 0.5, c: 1.5 }, { t: W0 + M, o: 1.5, h: 3, l: 1, c: 2 }, { t: W0 + 15 * M, o: 2, h: 2, l: 2, c: 2 }];
  const a = X.aggregate(m, M15, W0 + 15 * M); ok(a.length === 1 && a[0].h === 3 && a[0].l === 0.5 && a[0].c === 2, 'aggregate: closed 15m buckets only, OHLC from 1m'); }
{ ok(X.dirInfo(P).dir0 === 1 && !X.dirInfo(P).doji, 'direction: P4H body green = long');
  ok(X.dirInfo({ ...P, c: 92 }).dir0 === -1, 'direction: P4H body red = short');
  const d = X.dirInfo({ ...P, c: 102 }); ok(d.dir0 === 0 && d.doji && d.body === 2 && d.range === 20, 'direction: body 2 of range 20 (10%) = doji, no trade (body / range logged)');
  ok(X.dirInfo({ ...P, c: 102.25 }).dir0 === 1, 'direction: body just above 10% is not a doji');
  ok(X.dirInfo({ ...P, c: 102 }, 0.05).dir0 === 1, 'direction: the doji threshold is a parameter (dojiPct)');
  ok(X.dirInfo(null).dir0 === 0, 'direction: no P4H = no direction'); }
{ // flip: P4H bearish (o 108 c 92, h 110 l 90): trade below 90, then a 15m close above 110 -> long
  const Pb = { ...P, o: 108, c: 92 };
  const bars = [b15(0, 95, 96, 89, 91), b15(1, 91, 105, 91, 104), b15(2, 104, 112, 103, 111)];
  const f = X.flipScan(bars, Pb, -1); ok(f.k === 2 && f.tradedK === 0, 'flip: traded below the P4H low, then a 15m close above the P4H high -> flip at that close');
  ok(X.flipScan([b15(0, 95, 112, 91, 111)], Pb, -1).k === -1, 'flip: a close above the P4H high WITHOUT first trading below its low is no flip');
  ok(X.flipScan([b15(0, 95, 112, 89, 110.5)], Pb, -1).k === 0, 'flip: the same 15m candle can trade below the low and close above the high');
  ok(X.flipScan([b15(0, 95, 96, 89, 91), b15(1, 91, 110.2, 91, 110.1)], Pb, -1).k === -1, 'flip: the close must be beyond the extreme by more than 1 tick');
  const Pg = P; ok(X.flipScan([b15(0, 105, 111, 100, 108), b15(1, 100, 100, 85, 89)], Pg, 1).k === 1, 'flip (mirror): above the P4H high, then a 15m close below the P4H low -> short');
  const da = X.directionAt({ candles: [Pb], bars15Win: bars, winStart: W0, k: 1 }), db = X.directionAt({ candles: [Pb], bars15Win: bars, winStart: W0, k: 2 });
  ok(da.dir === -1 && !da.flipped && db.dir === 1 && db.flipped && db.source === 'flip' && db.flipT === W0 + 3 * M15, 'directionAt: P4H direction until the flip close, the new direction from it (rest of the 4H)');
  ok(X.directionAt({ candles: [Pb], bars15Win: bars, winStart: W0, k: 2, flipOn: false }).dir === -1, 'directionAt: engulfFlip off = no flip'); }

// ---------- levels as of tau ----------
{ // trade day 11/05 (starts 11/04 15:00 PT = 23:00Z); 1m bars with distinct prices
  const t0 = Date.UTC(2026, 10, 4, 23, 0), m1 = [];
  for (let i = 0; i < 16 * 60; i++) { const t = t0 + i * M, px = 1000 + i; m1.push({ t, o: px, h: px + 0.5, l: px - 0.5, c: px + 0.25 }); }
  const tau = Date.UTC(2026, 10, 5, 14, 20);   // 06:20 PT (London), 10 min into the 4H that began 13:00Z? (4H windows: 18,22,02,06,10,14 ET -> 08:00 ET = 13:00Z? no: 06:00 ET = 11:00Z, 10:00 ET = 15:00Z)
  const L = X.levelsAsOf({ m1, candles: [], refs: { PDH: 1, MO: 2 }, tau }), g = n => (L.find(x => x.name === n) || {}).price;
  const at = t => 1000 + (t - t0) / M;   // the open of the 1m bar at t
  const w = R.h4Window(tau - 1);
  ok(g('PDH') === 1 && g('MO') === 2, 'levels: the reference levels pass through (PDH, MO)');
  ok(g('4H Open') === at(w.start), 'levels: 4H Open = the first 1m open of the current 4H');
  ok(g('1H Open') === at(Date.UTC(2026, 10, 5, 14, 0)) && g('30m Open') === at(Date.UTC(2026, 10, 5, 14, 0)) && g('15m Open') === at(Date.UTC(2026, 10, 5, 14, 15)), 'levels: 1H / 30m / 15m opens of the periods holding tau - 1');
  ok(g('1H High') === at(Date.UTC(2026, 10, 5, 13, 59)) + 0.5 && g('1H Low') === at(Date.UTC(2026, 10, 5, 13, 0)) - 0.5, 'levels: 1H High / Low = the previous COMPLETED 1H (13:00-14:00Z), not the running hour');
  ok(g('Asia Open') === 1000 && g('Asia High') === at(Date.UTC(2026, 10, 5, 7, 59)) + 0.5 && g('Asia Low') === 999.5, 'levels: Asia Open / High / Low (15:00-24:00 PT of the trade day)');
  ok(g('London Open') === at(Date.UTC(2026, 10, 5, 8, 0)) && g('London High') === at(Date.UTC(2026, 10, 5, 14, 19)) + 0.5, 'levels: London Open / running High as of tau (only bars ended by tau)');
  ok(g('NY Open') === undefined, 'levels: NY not started yet -> no NY levels');
  const L2 = X.levelsAsOf({ m1, candles: [], refs: {}, tau: Date.UTC(2026, 10, 5, 14, 45) }), g2 = n => (L2.find(x => x.name === n) || {}).price;
  ok(g2('NY Open') === at(Date.UTC(2026, 10, 5, 14, 30)) && g2('NY High') === at(Date.UTC(2026, 10, 5, 14, 44)) + 0.5, 'levels: NY Open (06:30 PT) / High after the NY open');
  const L3 = X.levelsAsOf({ m1, candles: [{ start: w.start - 4 * H, end: w.start, o: 1, h: 9, l: 0.5, c: 3 }], refs: {}, tau }), g3 = n => (L3.find(x => x.name === n) || {}).price;
  ok(g3('P4H High') === 9 && g3('P4H Low') === 0.5 && g3('P4H Open') === 1 && g3('P4H Close') === 3, 'levels: P4H high / low / body open / body close from the closed 4H candles'); }
{ const G = X.dedupe([{ name: 'A', price: 100 }, { name: 'B', price: 100.5 }, { name: 'C', price: 101 }, { name: 'D', price: 90 }]);
  ok(G.length === 3 && G[1].price === 100 && G[1].name === 'A/B' && G[2].price === 101, 'dedupe: levels within 2 ticks are one level (lowest price, names joined)');
  const t = X.targets(G, 1, 99.5); ok(t[0].price === 101 && t[1] === null, 'targets: T1 = the nearest level >= 1 pt beyond the entry (100 / 100.5 are within 1 pt of 99.5)');
  const t2 = X.targets([{ name: 'a', price: 100.5 }, { name: 'b', price: 103 }, { name: 'c', price: 101.2 }, { name: 'd', price: 110 }, { name: 'e', price: 98 }], 1, 100);
  ok(t2[0].price === 101.2 && t2[1].price === 103 && t2[2].price === 110, 'targets: T1 / T2 / T3 in order; a level < 1 pt beyond is not a target');
  const t3 = X.targets([{ name: 'a', price: 103 }], -1, 100); ok(t3[0] === null && t3[1] === null, 'targets: none in the trade direction = no T1 (noT1 skip)');
  ok(X.capStop(1, 1000, 800) === 850 && X.capStop(1, 1000, 900) === 900 && X.capStop(-1, 1000, 1200) === 1150, 'stop cap: never more than 150 pts from the entry');
  const lg = X.legsFor3([{}, {}, {}]), lg2 = X.legsFor3([{}, {}, null]), lg1 = X.legsFor3([{}, null, null]);
  ok(lg.leg1 === 1 && lg.leg2 === 1 && lg.runner === 1 && lg.t3 && lg2.runner === 1 && !lg2.t3 && lg1.leg2 === 0 && lg1.runner === 2, 'legs: 1 / 1 / 1 (no T3: leg 3 rides; no T2: 2 ride on the trailed stop)'); }
{ const hs = W0, m1 = [{ t: hs, o: 100, h: 100, l: 97, c: 98 }, { t: hs + M, o: 98, h: 101, l: 98, c: 100.5 }];
  ok(X.alignedAt({ m1, tau: hs + 2 * M, dir: 1 }) === true && X.alignedAt({ m1, tau: hs + 2 * M, dir: -1 }) === false, 'L6: the 1H traded below its open and closed back above = aligned long (tag only)');
  ok(X.alignedAt({ m1: m1.slice(0, 1), tau: hs + M, dir: 1 }) === false, 'L6: below the open, not back above = not aligned'); }

// ---------- L1 / L1b from the engine with direction p4h ----------
{ const prevGreen = { start: W0 - 4 * H, end: W0, o: 90, h: 101, l: 89, c: 100 };
  const bar = (i, o, h, l, c) => ({ t: W0 + i * 300000, o, h, l, c, v: 1 });
  const bars = [bar(0, 100, 100.5, 98, 98.5), bar(1, 98.5, 99, 96, 97), bar(2, 97, 101.5, 97, 101), bar(3, 101, 102.5, 100.5, 102)];
  const run = n => R.evaluate({ candles: [prevGreen], bars5: bars.slice(0, n), params: { trendTemplate: 'on', direction: 'p4h' } });
  ok(X.l1Kind(run(3)) === 'L1' && run(3).state.dir === 1 && run(3).state.ext === 96, 'L1: P4H green, the 4H dips below its open, then the 5m close back above it = L1 at THAT close (extreme 96)');
  ok(X.l1Kind(run(4)) === null, 'L1: the next close past the reclaim candle (r2.0 Entry A) is NOT a trigger in r2.1');
  const prevRed = { ...prevGreen, o: 100, c: 90 };
  const e2 = R.evaluate({ candles: [prevRed], bars5: bars.slice(0, 3), params: { trendTemplate: 'on', direction: 'p4h' } });
  ok(e2.state.T === -1 && X.l1Kind(e2) !== 'L1', 'L1: with a red P4H the long reclaim is not taken (direction = P4H colour)');
  const prevDoji = { ...prevGreen, o: 95, c: 95.5 };
  ok(R.evaluate({ candles: [prevDoji], bars5: bars.slice(0, 3), params: { trendTemplate: 'on', direction: 'p4h' } }).state.T === 0, 'engine: a doji P4H gives T 0 (the step skips it as doji)');
  const ev = R.evaluate({ candles: [{ ...prevGreen, o: 100, c: 90 }, prevGreen].map((c, i) => ({ ...c, start: W0 - (2 - i) * 4 * H, end: W0 - (1 - i) * 4 * H })), bars5: bars.slice(0, 3), params: { trendTemplate: 'on', direction: 'p4h' } });
  ok(ev.state.T === 1, 'engine: T = the LAST closed 4H colour, not the running trend');
  const wick = [bar(0, 100, 100.5, 97, 100.75)];
  ok(X.l1Kind(R.evaluate({ candles: [prevGreen], bars5: wick, params: { trendTemplate: 'on', direction: 'p4h' } })) === 'L1', 'L1: a wick below the open (>= 2 pts) and the first 5m close above it = L1 (dipped below, closed back above)');
  // L1b: reclaim -> away -> retest of the open -> continuation
  const seq = [bar(0, 100, 100, 96, 97), bar(1, 97, 101.5, 97, 101), bar(2, 101, 108, 106, 107.5), bar(3, 107.5, 107.8, 104, 105), bar(4, 105, 109, 105, 108.5)];   // away (low > open + 5), retest (low <= open + 5), continuation past the retest high
  const kinds = seq.map((_, i) => X.l1Kind(R.evaluate({ candles: [prevGreen], bars5: seq.slice(0, i + 1), params: { trendTemplate: 'on', direction: 'p4h' } })));
  ok(kinds[1] === 'L1' && kinds[4] === 'L1b' && kinds[2] === null && kinds[3] === null, 'L1b: the retest of the 4H open holds and the next close continues past the retest high = L1b'); }

// ---------- 15m setups ----------
{ const G = [{ name: 'PDH', price: 105 }, { name: 'Asia High', price: 108 }, { name: 'X', price: 120 }];
  const bars = [b15(0, 100, 104, 99, 103), b15(1, 103, 109, 102, 108.75)];
  const a = X.acceptAt(bars, 1, G, 1); ok(a && a.level.price === 108 && a.far === 102, 'L2: a 15m close above levels from below arms the HIGHEST level accepted (limit AT 108), far end = the candle low');
  ok(X.acceptAt([b15(0, 100, 104, 99, 106), b15(1, 106, 109, 105, 107)], 1, G, 1) === null, 'L2: already above (previous close above) = no new acceptance');
  ok(X.acceptAt(bars, 1, G, -1) === null, 'L2: no short acceptance from a close above');
  const s = X.sweepAt([b15(0, 106, 107, 105.5, 106), b15(1, 106, 106.5, 104, 106)], 1, G, 1); ok(s && s.level.price === 105 && s.extreme === 104, 'L4: from above, a wick below PDH and the 15m close back above it = sweep and reclaim (stop beyond the sweep low)');
  ok(X.sweepAt([b15(0, 106, 107, 105.5, 106), b15(1, 106, 106.5, 104, 104.5)], 1, G, 1) === null, 'L4: a close below the level is no reclaim');
  ok(X.sweepAt([b15(0, 106, 107, 105.5, 106), b15(1, 106, 106.5, 104, 106)], 1, G, -1) === null, 'L4: no counter-direction sweep');
  const w = [b15(0, 100, 101, 99, 100), b15(1, 100, 100, 98, 99), b15(2, 99, 103, 99.5, 102)];
  ok(X.extremeZone(w, 1, 1) === true && X.extremeZone(w, 2, 1) === false && X.extremeZone(w, 0, 1) === false, 'extreme zone: a long trigger candle that set a new 4H low is skipped (first candle: no prior extreme)'); }
{ const G = [{ name: 'T', price: 120 }, { name: 'U', price: 130 }, { name: 'V', price: 150 }];
  const d = X.decide21({ setup: 'L2', dir: 1, entry: 108, rawStop: 102, level: { name: 'Asia High', price: 108 }, groups: G, h4End: W0 + 4 * H, closeT: W0 + H });
  ok(d.stop === 101 && d.t1.price === 120 && d.t2.price === 130 && d.t3.price === 150 && !d.skip.length && d.riskPts === 7, 'decide: stop = far end - 1, T1-T3 the next three levels, no skip');
  const d2 = X.decide21({ setup: 'L4', dir: 1, entry: 300, rawStop: 100, groups: G.map(g => ({ ...g, price: g.price + 200 })), h4End: W0 + 4 * H, closeT: W0 + H });
  ok(d2.stop === 150 && d2.capped && d2.stopRaw === 99, 'decide: a stop beyond 150 pts is capped at 150 (raw kept)');
  ok(X.decide21({ setup: 'L1', dir: 1, entry: 108, rawStop: 102, groups: G, h4End: W0 + 4 * H, closeT: W0 + 4 * H - 15 * M }).skip.includes('late4h'), 'filter: exactly 15 min left in the 4H = late4h (15 or less)');
  ok(!X.decide21({ setup: 'L1', dir: 1, entry: 108, rawStop: 102, groups: G, h4End: W0 + 4 * H, closeT: W0 + 4 * H - 20 * M }).skip.length, 'filter: 20 min left is fine; no late3 and no per-4H count in the decision');
  ok(X.decide21({ setup: 'L1', dir: 1, entry: 160, rawStop: 102, groups: G, h4End: W0 + 4 * H, closeT: W0 }).skip.includes('noT1'), 'filter: no level in the trade direction = noT1'); }

// ---------- management ----------
{ const tl = [105, 110, 120];
  ok(X.trail21({ dir: 1, entry: 100, trailLevels: tl, close: 111, curStop: 95 }).stop === 109, 'trail: a 15m close beyond 105 and 110 -> stop 1 pt past the last level that broke and held (109)');
  ok(X.trail21({ dir: 1, entry: 100, trailLevels: tl, close: 110.1, curStop: 95 }).stop === 104, 'trail: within 1 tick of a level is not beyond it');
  ok(X.trail21({ dir: 1, entry: 100, trailLevels: tl, close: 108, curStop: 106 }) === null, 'trail: never loosens');
  ok(X.trail21({ dir: -1, entry: 100, trailLevels: [95, 90], close: 89, curStop: 105 }).stop === 91, 'trail (short): 1 pt above the last level broken');
  ok(X.levelFailed({ dir: 1, level: 100, close: 99.5 }) && !X.levelFailed({ dir: 1, level: 100, close: 99.75 }), 'early exit: a close more than 1 tick back through the level');
  ok(X.pendingCancel21({ dir: 1, t1: 120, hiLo: { h: 120, l: 105 }, dirNow: 1, now: W0, h4End: W0 + H }) === 'next-level', 'limit cancel: the next level reached without a retest');
  ok(X.pendingCancel21({ dir: 1, t1: 120, hiLo: { h: 119, l: 105 }, dirNow: -1, now: W0, h4End: W0 + H }) === 'flip', 'limit cancel: the direction flipped');
  ok(X.pendingCancel21({ dir: 1, t1: 120, hiLo: { h: 119, l: 105 }, dirNow: 1, now: W0 + 45 * M, h4End: W0 + H }) === 'late4h', 'limit cancel: 15 min left in the 4H');
  ok(X.pendingCancel21({ dir: 1, t1: 120, hiLo: { h: 119, l: 105 }, dirNow: 1, now: W0, h4End: W0 + H }) === null, 'limit: none of the cancel rules -> keeps resting'); }
{ const t0 = ET(2026, 11, 5, 10, 0);   // 07:00 PT
  const mk = arr => arr.map((x, i) => ({ t: t0 + i * M, o: x[0], h: x[1], l: x[2], c: x[3] }));
  const s1 = X.simulate21({ dir: 1, entry: 100, entryT: t0, stop: 90, tgts: [105, 110, 115], trailLevels: [105, 110, 115], exitRule: { kind: 'level15', level: 100 }, m1: mk([[100, 106, 99, 105], [105, 111, 104, 110], [110, 116, 109, 115]]) });
  ok(s1.done && s1.legs.map(x => x.px).join() === '105,110,115' && s1.pts === 30, 'simulate: T1, T2 (placed after TP1), T3 -> +30 pts');
  const s2 = X.simulate21({ dir: 1, entry: 100, entryT: t0, stop: 90, tgts: [105, null, null], trailLevels: [105], exitRule: null, m1: mk([[100, 106, 99, 105], [105, 105, 89, 90]]) });
  ok(s2.done && s2.legs[0].px === 105 && s2.legs[1].px === 90 && s2.legs[2].px === 90 && s2.pts === -15, 'simulate: no T2 -> 2 ride on the stop');
  const bars = []; for (let i = 0; i < 16; i++) bars.push([100, 101, 99.5, i === 14 ? 98 : 100.5]);
  const s3 = X.simulate21({ dir: 1, entry: 100, entryT: t0, stop: 90, tgts: [120, 130, 140], trailLevels: [120], exitRule: { kind: 'level15', level: 100 }, m1: mk(bars) });
  ok(s3.done && s3.legs[0].why === 'early' && s3.legs[0].px === 98, 'simulate: a 15m close back through the entry level = early exit at that close'); }
{ const sh = { dir: 1, X: 108, t1: 120, armT: W0, levels: [108, 120, 130], status: 'armed' };
  const ev1 = X.shadowStep21(sh, { b15: b15(1, 110, 112, 107.5, 109), m1In: [{ t: W0 + M15, o: 110, h: 112, l: 109, c: 110 }, { t: W0 + M15 + M, o: 110, h: 110, l: 107.5, c: 109 }] });
  ok(ev1.some(e => e.kind === 'touch') && ev1.some(e => e.kind === 'enter') && sh.entry === 109 && sh.stop === 106.5 && sh.tgts[0] === 120, 'shadow: touch of the level, the 15m close back above it = the option-2 entry (stop = retest low - 1)');
  const sh2 = { dir: 1, X: 108, t1: 120, armT: W0, levels: [108, 120], status: 'armed' };
  const ev2 = X.shadowStep21(sh2, { b15: b15(1, 110, 121, 109, 120), m1In: [{ t: W0 + M15, o: 110, h: 121, l: 109, c: 120 }] });
  ok(ev2[0].kind === 'no-retest' && sh2.status === 'done', 'shadow: the next level reached without a retest = no option-2 entry');
  const sh3 = { dir: 1, X: 108, t1: 120, armT: W0, levels: [108, 120], status: 'armed' };
  const ev3 = X.shadowStep21(sh3, { b15: b15(1, 110, 110, 105, 106), m1In: [{ t: W0 + M15, o: 110, h: 110, l: 105, c: 106 }] });
  ok(ev3.some(e => e.kind === 'level-lost'), 'shadow: touched and closed back below = level lost, no entry'); }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
