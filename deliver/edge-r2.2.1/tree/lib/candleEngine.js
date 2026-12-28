'use strict';
// edge r2.2: the 4H Live Model reclaim engine (f_rcEng) ported line by line. Two rule sets (Mac 12/17 "follow my chart"):
//   rules 'v409' (shipped) = the indicator on Mac's chart, 4H Live Model v4.0.9 (header v4.0.3; project file indicators/4H-Live-Model-on-Mac-chart-2026-12-17.pine):
//     the extreme leg is rcMinLeg (leg0) only, no first-close wick extreme, no full-leg flips, EXPANSION only on a close past the reclaim candle (no doji band);
//   rules 'v47c' = v4.7c (deliver/4h-live-model/v4.0/4H-Live-Model-v4.0.pine line 573), the r2.2 engine before 12/17 evening.
//   The rule set comes from opts.rules, else the module setting (setRules; the executor sets reclaim4h.engineRules at start).
// Pure: no I/O. One engine per (parent TF, confirm TF): parent '4H' (the 18:00 ET anchored 4H windows, = TradingView time("240") on CME futures) or '1H';
// confirm = the 5m candles fed to step(). 15m stays the level-acceptance TF (lib/reclaim21.js).
// Phases: 1 OPEN, 2 EXTREME, 3 RECLAIM, 4 EXPANSION, 5 RETEST, 6 NO TRADE.
// dmode: 'priceAction' (0, the indicator's default "Price action (first extreme)"), 'p4h' (1, "P4H color"), 'engulf' (2).
// Bars: { t (start ms), o, h, l, c }; the bar's close time = t + confirmMs.
const R = require('./reclaim4h');
const VERSION = 'candleEngine-v409+v4.7c';
const RULES = ['v409', 'v47c'];
let rulesNow = 'v409';
function setRules(r) { if (!RULES.includes(r)) throw new Error('candleEngine: unknown rules ' + r); rulesNow = r; return rulesNow; }
function getRules() { return rulesNow; }
const M5 = 300000, H1 = 3600000;
const DMODE = Object.freeze({ priceAction: 0, p4h: 1, engulf: 2 });
// the indicator's inputs: rcRtPts 5, rcZonePct 35, rcMinLeg 2, rcEngTk 4 (x mintick 0.25 = 1.0), rcLegPct 5, rcBandPct 5; tol = syminfo.mintick
const DEFAULTS = Object.freeze({ tol: 0.25, rtz: 5.0, zp: 0.35, leg0: 2.0, etol: 1.0, legPct: 0.05, bandPct: 0.05, dmode: 'priceAction', parent: '4H', confirmMs: M5 });
const PHASES = Object.freeze({ 1: 'OPEN', 2: 'EXTREME', 3: 'RECLAIM', 4: 'EXPANSION', 5: 'RETEST', 6: 'NO TRADE' });

function parentStart(parent, t) {
  if (parent === '4H') return R.h4Window(t).start;
  if (parent === '1H') return t - (t % H1);
  throw new Error('candleEngine: parent must be 4H or 1H');
}

// seed (optional): { avgR, T, pO, pH, pL, pC } = the state a longer history would have before the first window (Pine: avgR / T / pX are carried 'var's).
// Applied before the first bar; the first window's boundary then leaves them as they are (Pine: na(O) at the first nb skips the T / avgR update).
function createCandleEngine(opts = {}) {
  const p = { ...DEFAULTS, rules: rulesNow, ...opts }, dmode = typeof p.dmode === 'number' ? p.dmode : DMODE[p.dmode];
  if (![0, 1, 2].includes(dmode)) throw new Error('candleEngine: unknown dmode ' + p.dmode);
  if (!RULES.includes(p.rules)) throw new Error('candleEngine: unknown rules ' + p.rules);
  const V409 = p.rules === 'v409';   // v4.0.9 has no dmode / P4H side: it is dmode 0 without the v4.3-v4.5 additions
  const { tol, rtz, zp, leg0, etol, legPct, bandPct } = p;
  const s = { O: null, H: null, L: null, dir: 0, ph: 0, ext: null, rcl: null, rtX: null, nR: 0, phT: null, cont: 0, pO: null, pC: null, pH: null, pL: null,
    tS: null, lastC: null, away: false, drvL: 0, T: 0, avgR: null, nF: 0, rcHi: null, rcLo: null, rcT: null };
  if (p.seed) for (const k of ['avgR', 'T', 'pO', 'pH', 'pL', 'pC']) if (p.seed[k] != null) s[k] = p.seed[k];
  const na = x => x == null || Number.isNaN(x);

  // the boundary update of Pine's 'if nb' for the window that just ended (T, avgR, pO..pC)
  function boundary() {
    if (na(s.O)) return;
    if (dmode !== 2) s.T = s.lastC > s.O + tol ? 1 : s.lastC < s.O - tol ? -1 : 0;   // v4.2: the previous parent body colour; a doji = 0
    else if (!na(s.pO)) {
      const tbt = Math.max(s.pO, s.pC), tbb = Math.min(s.pO, s.pC);
      if (s.O >= tbt - etol && s.lastC < tbb) s.T = -1;
      else if (s.O <= tbb + etol && s.lastC > tbt) s.T = 1;
      else if (s.T === 0) s.T = s.lastC > s.O ? 1 : s.lastC < s.O ? -1 : 0;
    }
    s.avgR = na(s.avgR) ? s.H - s.L : s.avgR + (s.H - s.L - s.avgR) / 20.0;   // v4.4: 20-candle EMA of the parent range
    s.pO = s.O; s.pH = s.H; s.pL = s.L; s.pC = s.lastC;
  }
  // a whole closed parent candle as history (the bot's evaluate(): candles before the current window); same carried state as its 5m bars would leave
  function stepCandle(c) {
    if (c.start !== s.tS) boundary();
    s.O = c.o; s.H = c.h; s.L = c.l; s.lastC = c.c; s.tS = c.start; s.dir = 0; s.ph = 1; s.ext = null; s.rcl = null; s.rtX = null; s.nR = 0; s.cont = 0; s.away = false; s.drvL = 0; s.nF = 0;
  }
  function step(bar) {
    const { o: open, h: high, l: low, c: close } = bar, timeClose = bar.t + p.confirmMs;
    const t4e = parentStart(p.parent, bar.t), nb = t4e !== (s.tS == null ? -1 : s.tS), prevPh = nb ? 1 : s.ph, nR0 = nb ? 0 : s.nR, prevNF = nb ? 0 : s.nF;   // a new window counts its reclaims / flips from 0
    if (nb) {
      boundary();
      s.O = open; s.H = high; s.L = low; s.dir = 0; s.ph = 1; s.ext = null; s.rcl = null; s.rtX = null; s.nR = 0; s.cont = 0; s.tS = t4e; s.away = false; s.drvL = 0; s.nF = 0; s.phT = timeClose; s.rcHi = s.rcLo = s.rcT = null;
    } else if (!na(s.O)) { s.H = Math.max(s.H, high); s.L = Math.min(s.L, low); }
    s.lastC = close;
    const Ts = V409 || dmode === 0 ? 0 : s.T;
    const legE = V409 ? leg0 : dmode === 0 && !na(s.avgR) ? Math.max(leg0, legPct * s.avgR) : leg0;
    const band = dmode === 0 && !na(s.avgR) ? bandPct * s.avgR : tol;
    if (!na(s.O)) {
      const O = s.O, H = s.H, L = s.L, extPrev = s.ext;
      const cs = close > O + tol ? 1 : close < O - tol ? -1 : 0;
      if (!V409 && s.ph === 1 && Ts === 0 && cs !== 0 && (cs === -1 ? H - O : O - L) >= legE && (cs === -1 ? H - O >= O - L : O - L >= H - O)) {
        // v4.3 wick extreme (price action): the first close is already back through the open after a push of legE+ the other way (the larger side)
        s.dir = cs; s.ph = 3; s.nR += 1; s.rcl = cs === -1 ? low : high; s.away = false; s.cont = 0;
      } else if (s.ph === 1 && cs !== 0 && (Ts === 0 || cs === -Ts)) {
        s.dir = Ts === 0 ? -cs : Ts; s.ph = 2;
      } else if (s.ph === 1 && Ts !== 0 && cs === Ts && (Ts === -1 ? H - O : O - L) >= legE) {
        s.dir = Ts; s.ph = 3; s.nR += 1; s.rcl = Ts === -1 ? low : high; s.away = false; s.cont = 0;   // v4.1 wick extreme against the trend
      }
      if (s.dir !== 0) {
        s.ext = s.dir === 1 ? L : H;
        const newExt = !na(extPrev) && (s.dir === 1 ? low < extPrev : high > extPrev);
        if (s.ph === 2) {
          if (cs === s.dir) {
            if (Math.abs(O - s.ext) >= legE) { s.ph = 3; s.nR += 1; s.rcl = s.dir === 1 ? high : low; s.cont = 0; s.away = false; s.drvL = 0; }
            else if (Ts !== 0) { s.ph = 1; s.ext = null; }
            else { s.dir = -s.dir; s.ext = s.dir === 1 ? L : H; }
          }
        } else if (s.ph >= 3 && s.ph <= 5) {
          if (!V409 && cs === -s.dir && dmode === 0 && (s.dir === 1 ? H - O : O - L) >= legE) {
            // v4.5 price-action flip: the side ran a full leg, then a close through the open the other way
            s.nF += 1; s.dir = -s.dir; s.ext = s.dir === 1 ? L : H; s.ph = 3; s.nR += 1; s.rcl = s.dir === 1 ? high : low; s.away = false; s.cont = 0;
          } else if (cs === -s.dir) { s.ph = 6; s.cont = 0; }
          else {
            const touch = s.away && (s.dir === 1 ? low <= O + rtz : high >= O - rtz);
            if (s.ph === 3) {
              if ((s.dir === 1 ? close > s.rcl : close < s.rcl) || (!V409 && dmode === 0 && (s.dir === 1 ? close - O : O - close) >= band)) s.ph = 4;
              else if (touch) { s.ph = 5; s.away = false; s.rtX = s.dir === 1 ? high : low; }
            } else if (s.ph === 4) {
              if (touch) { s.ph = 5; s.away = false; s.rtX = s.dir === 1 ? high : low; }
            } else {
              if (s.dir === 1 ? close > s.rtX : close < s.rtX) { s.ph = 4; s.cont = 1; }
              else s.rtX = s.dir === 1 ? Math.max(s.rtX, high) : Math.min(s.rtX, low);
            }
          }
        } else if (s.ph === 6) {
          if (!V409 && dmode === 0 && cs === -s.dir && (s.dir === 1 ? H - O : O - L) >= legE) {
            // v4.4 price-action flip out of NO TRADE
            s.nF += 1; s.dir = -s.dir; s.ext = s.dir === 1 ? L : H; s.ph = 3; s.nR += 1; s.rcl = s.dir === 1 ? high : low; s.away = false; s.cont = 0;
          } else if (cs === s.dir) { s.ph = 3; s.nR += 1; s.rcl = s.dir === 1 ? high : low; s.away = false; }
          else if (newExt) s.ph = 2;
        }
        if (s.ph >= 3 && s.ph <= 5) s.away = s.away || (s.dir === 1 ? low > O + rtz : high < O - rtz);
      }
    }
    if (s.nR > nR0) { s.rcHi = high; s.rcLo = low; s.rcT = bar.t; }   // the reclaim candle (the bot's l1Stop 'reclaimCandle'; not in the Pine)
    if (s.ph !== prevPh) s.phT = timeClose;
    if (s.ph === 2 && !na(s.pL) && (s.dir === 1 ? close < s.pL : close > s.pH)) s.drvL = 1;
    const zE = s.dir === 1 ? s.ext + (s.O - s.ext) * zp : s.dir === -1 ? s.ext - (s.ext - s.O) * zp : null;
    const inZ = s.dir !== 0 && !na(zE) && (s.dir === 1 ? close <= zE : close >= zE) ? 1 : 0;
    const drv = s.ph === 2 ? s.drvL : 0;
    const eng = na(s.pO) || na(s.O) ? 0 : (s.O >= Math.max(s.pO, s.pC) - etol && close < Math.min(s.pO, s.pC)) ? -1 : (s.O <= Math.min(s.pO, s.pC) + etol && close > Math.max(s.pO, s.pC)) ? 1 : 0;
    return { t: bar.t, tc: timeClose, c: close, prevPh, ph: s.ph, phase: PHASES[s.ph] || null, dir: s.dir, O: s.O, ext: s.ext, rcl: s.rcl, rtX: s.rtX, nR: s.nR, phT: s.phT, cont: s.cont,
      inZ, drv, eng, tS: s.tS, zE, T: s.T, avgR: s.avgR, nF: s.nF, legE, band, reclaimed: s.nR > nR0, flipped: s.nF > 0 && s.nR > nR0 && prevNF < s.nF, rcHi: s.rcHi, rcLo: s.rcLo, rcT: s.rcT };
  }
  return { step, stepCandle, state: () => ({ ...s }), params: { ...p, dmode } };
}

// closed parent candles from any intraday bars whose duration divides the parent; the first candle is dropped when the bars begin after its start (partial; edge r2.0 P1)
function candlesOf(bars, parent, nowMs = Infinity) {
  if (parent === '4H') return R.candles4h(bars, nowMs);
  const out = []; let cur = null;
  for (const b of bars || []) {
    if (!b || !Number.isFinite(b.t)) continue;
    const st = parentStart(parent, b.t);
    if (!cur || cur.start !== st) { cur = { start: st, end: st + H1, o: b.o, h: b.h, l: b.l, c: b.c, first: b.t }; out.push(cur); }
    else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; }
  }
  return out.filter((x, i) => x.end <= nowMs && !(i === 0 && x.first > x.start)).map(({ first, ...x }) => x);
}
// the bot's read (pure, from the bars alone, so a restart reads what no restart would): the closed parent candles before the newest 5m bar's window carry avgR / T / pO..pC
// (avgR starts at the first candle given, so it converges to the indicator's over ~60 candles: the bot's 2000 15m bars give ~125 4H / ~500 1H candles), then the 5m bars of
// that window are stepped. Returns { win: { start }, seq (per 5m step), state (the last step) } or null.
function evaluate({ candles = [], bars5 = [], parent = '4H', dmode = 'priceAction', opts = {} }) {
  if (!bars5.length) return null;
  const last = bars5[bars5.length - 1], start = parentStart(parent, last.t);
  const e = createCandleEngine({ ...opts, parent, dmode });
  for (const c of candles) if (c.start < start && c.end <= start) e.stepCandle(c);
  const seq = [];
  for (const b of bars5) { if (b.t < start || parentStart(parent, b.t) !== start) continue; seq.push(e.step(b)); }
  return { win: { start }, seq, state: seq.length ? seq[seq.length - 1] : null, avgRFrom: candles.length ? candles[0].start : null };
}
// run over a list of closed confirm bars; returns the per-bar outputs
function run(bars, opts = {}) { const e = createCandleEngine(opts); return bars.map(b => e.step(b)); }

module.exports = { VERSION, RULES, setRules, getRules, DEFAULTS, DMODE, PHASES, parentStart, createCandleEngine, candlesOf, evaluate, run };
