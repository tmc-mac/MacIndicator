'use strict';
// edge r2.2 (record-only): the close types of Mac's 4H Live Model v4.7c and the nested 'control' read. Pure: no I/O; the executor journals the rows.
// 5m closes, per parent engine (4H and 1H, lib/candleEngine.js dmode 0):
//   RECLAIM       a 5m close back through the parent open after a qualifying extreme (the engine's nR rose; a price-action flip included, flip: true)
//   EXPANSION     the step into EXPANSION (past the reclaim candle, or beyond the band) other than a retest continuation
//   CONTINUATION  RETEST -> EXPANSION: the retest of the open held and a close went past the retest extreme (RETEST-HOLD / CONTINUATION)
//   CHOP          a 5m close inside the band (bandPct x avgR) around the parent open; one row when a chop run starts
//   SHIFT         at a parent candle's close: it engulfed the previous body the other way (open at / beyond the previous body, close past its other end)
// 15m closes: LEVEL ACCEPT (the 15m close crossed a level: previous close at / before it, this close beyond it by more than a tick) and LEVEL REJECT (a wick through a
// level and the 15m close back on the side it came from), both directions, over the tradable level groups (lib/reclaim21.js groups21).
const CE = require('./candleEngine');
const TOL = 0.25, ETOL = 1.0, M5 = 300000, M15 = 900000;

function stepTypes(seq, tf) {   // seq = an evaluate() seq (the parent window's 5m steps); the types of its newest step
  const st = seq && seq[seq.length - 1]; if (!st) return [];
  const prev = seq.length > 1 ? seq[seq.length - 2] : null, out = [], lvl = { name: tf + ' Open', price: st.O };
  if (st.reclaimed) out.push({ kind: 'RECLAIM', tf, dir: st.dir, level: lvl, flip: !!st.flipped, nR: st.nR, ext: st.ext });
  if (st.ph === 4 && st.prevPh === 5 && st.cont === 1) out.push({ kind: 'CONTINUATION', tf, dir: st.dir, level: lvl });
  else if (st.ph === 4 && st.prevPh !== 4 && st.nR > 0) out.push({ kind: 'EXPANSION', tf, dir: st.dir, level: lvl });
  const inBand = x => x && x.O != null && x.band != null && Math.abs(x.c - x.O) < x.band;
  if (inBand(st) && !(prev && inBand(prev))) out.push({ kind: 'CHOP', tf, dir: 0, level: lvl, band: Math.round(st.band * 100) / 100 });
  return out;
}
// SHIFT: the parent candle that closed at closeT vs the one before it (candles = closed parent candles, oldest first)
function shiftAt(candles, closeT, tf, etol = ETOL) {
  const i = candles.findIndex(c => c.end === closeT); if (i < 1) return null;
  const c = candles[i], p = candles[i - 1], bt = Math.max(p.o, p.c), bb = Math.min(p.o, p.c);
  const dir = c.o >= bt - etol && c.c < bb ? -1 : c.o <= bb + etol && c.c > bt ? 1 : 0;
  return dir ? { kind: 'SHIFT', tf, dir, level: { name: 'P' + tf + (dir === 1 ? ' body top' : ' body bottom'), price: dir === 1 ? bt : bb }, candle: { o: c.o, h: c.h, l: c.l, c: c.c } } : null;
}
// LEVEL ACCEPT / REJECT at the close of bars15[k] over groups [{ name, price }]
function levelTypes(bars15, k, groups, tol = TOL) {
  const b = bars15[k], p = bars15[k - 1]; if (!b || !p) return [];
  const out = [];
  for (const g of groups || []) {
    const x = g.price;
    if (p.c <= x + tol && b.c > x + tol) out.push({ kind: 'LEVEL ACCEPT', tf: '15m', dir: 1, level: g });
    else if (p.c >= x - tol && b.c < x - tol) out.push({ kind: 'LEVEL ACCEPT', tf: '15m', dir: -1, level: g });
    else if (p.c > x + tol && b.l < x - tol && b.c > x + tol) out.push({ kind: 'LEVEL REJECT', tf: '15m', dir: 1, level: g });   // swept below and closed back above: rejected lower
    else if (p.c < x - tol && b.h > x + tol && b.c < x - tol) out.push({ kind: 'LEVEL REJECT', tf: '15m', dir: -1, level: g });
  }
  return out;
}
// the most telling 15m type for the control read: an acceptance beats a rejection; among them the level farthest in the move (highest for up, lowest for down)
function last15Type(types) {
  if (!types.length) return { kind: 'NONE', dir: 0, level: null };
  const pick = k => types.filter(t => t.kind === k).sort((a, b) => (b.level.price - a.level.price) * (b.dir || 1))[0];
  const t = pick('LEVEL ACCEPT') || pick('LEVEL REJECT');
  return { kind: t.kind, dir: t.dir, level: t.level, n: types.length };
}
// both parent engines at a 5m close; candles4h / candles1h = closed parent candles (any history), bars5 = closed 5m bars
function engines({ candles4h, candles1h, bars5, closeT }) {
  const b5 = bars5.filter(b => b.t + M5 <= closeT);
  return { h4: CE.evaluate({ candles: candles4h, bars5: b5, parent: '4H' }), h1: CE.evaluate({ candles: candles1h, bars5: b5, parent: '1H' }) };
}
// the control read: 4H dir + 1H dir + the last 15m close type. nest: 'aligned' (4H and 1H in a reclaim the same way), 'against' (opposite), 'partial' (one of them), 'none'
function control({ h4, h1, m15 }) {
  const rd = ev => { const s = ev && ev.state; return s ? { dir: s.dir, ph: s.ph, phase: s.phase, inReclaim: s.ph >= 3 && s.ph <= 5, O: s.O, nR: s.nR, nF: s.nF, ext: s.ext, zE: s.zE, inZ: s.inZ } : { dir: 0, ph: 0, phase: null, inReclaim: false }; };
  const a = rd(h4), b = rd(h1), da = a.inReclaim ? a.dir : 0, db = b.inReclaim ? b.dir : 0;
  const nest = da && db ? (da === db ? 'aligned' : 'against') : da || db ? 'partial' : 'none';
  const m15ok = m15 && m15.dir && (da || db) ? (m15.dir === (da || db) ? 'with' : 'against') : 'n/a';
  return { h4: a, h1: b, m15: m15 || { kind: 'NONE', dir: 0, level: null }, nest, m15VsControl: m15ok, controlDir: da && db && da === db ? da : 0 };
}
// everything at one 5m close (pure). Returns { types: [...rows], control }
function readAt({ candles4h, candles1h, bars5, bars15, closeT, groups }) {
  const e = engines({ candles4h, candles1h, bars5, closeT }), types = [];
  for (const [tf, ev] of [['4H', e.h4], ['1H', e.h1]]) {
    const st = ev && ev.state;
    if (st && st.tc === closeT) types.push(...stepTypes(ev.seq, tf));
    const sh = shiftAt(tf === '4H' ? candles4h : candles1h, closeT, tf); if (sh) types.push(sh);
  }
  const b15 = bars15.filter(b => b.t + M15 <= closeT), k = b15.length - 1;
  const lt = k >= 1 ? levelTypes(b15, k, groups) : [];
  if (k >= 0 && b15[k].t + M15 === closeT) types.push(...lt);   // the 15m rows only at the 15m close itself
  const m15 = last15Type(lt);
  if (k >= 0) m15.barT = b15[k].t;
  return { types, control: control({ h4: e.h4, h1: e.h1, m15 }), engines: e };
}

module.exports = { stepTypes, shiftAt, levelTypes, last15Type, engines, control, readAt };
