'use strict';
// edge r2.0: the 4H reclaim engine (pure; no I/O, no requires). A line-for-line port of the indicator's f_rcEng (4H Live Model v4.0.9)
// run on CLOSED 5m candles, plus the 4H trend template (Mac 12/10, Addenda 1 and 2; the study port is x13.py, trendTemplate 'off' = x12.py).
// Phases: 1 OPEN, 2 EXTREME, 3 RECLAIM, 4 EXPANSION, 5 RETEST, 6 NO TRADE. Entry A = 3 -> 4; Entry B = 5 -> 4 with continuation.
// Times are ms. 4H windows are anchored at 18:00 America/New_York (TradingView's CME 4H); the 14:00-17:00 ET candle ends at 17:00.
const VERSION = 'reclaim4h-r2.0';
const DEFAULTS = Object.freeze({ tick: 0.25, tol: 0.25, rtz: 5, leg0: 2, etol: 1.0, trendTemplate: 'on', direction: 'trend', dojiPct: 0.10, lateMin: 15, t1MinPts: 1.0, t2Atr: 0.35, stopPadPts: 1.0, max4h: 2, late3: 3, dedupePts: 0.5 });
const M5 = 300000, H = 3600000;

// ---------- clock helpers (America/New_York, America/Los_Angeles) ----------
const fmtCache = {};
function wall(tMs, tz) {   // { y, mo, d, h, mi, s } wall time in tz
  const f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const p = {}; for (const x of f.formatToParts(new Date(tMs))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month, d: +p.day, h: (+p.hour) % 24, mi: +p.minute, s: +p.second };
}
function tzOffset(tMs, tz) { const w = wall(tMs, tz); return Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) - Math.floor(tMs / 1000) * 1000; }
function fromWall(y, mo, d, h, mi, tz) {   // the instant whose wall time in tz is y-mo-d h:mi
  const g = Date.UTC(y, mo - 1, d, h, mi); let t = g - tzOffset(g, tz); t = g - tzOffset(t, tz); return t;
}
// 4H window containing t: { start, end } (start = session 18:00 ET + 4k h; end = min(start + 4 h, session + 23 h))
function h4Window(tMs) {
  const w = wall(tMs, 'America/New_York');
  let s = fromWall(w.y, w.mo, w.d, 18, 0, 'America/New_York');
  if (w.h < 18) { const p = new Date(Date.UTC(w.y, w.mo - 1, w.d) - 86400000); s = fromWall(p.getUTCFullYear(), p.getUTCMonth() + 1, p.getUTCDate(), 18, 0, 'America/New_York'); }
  const k = Math.floor((tMs - s) / (4 * H)), start = s + k * 4 * H;
  return { start, end: Math.min(start + 4 * H, s + 23 * H) };
}
function ptMinutes(tMs) { const w = wall(tMs, 'America/Los_Angeles'); return w.h * 60 + w.mi; }
// trade day key (YYYY-MM-DD) of a bar: 15:00 PT starts the next calendar day's trade day
function tradeDay(tMs) { const w = wall(tMs, 'America/Los_Angeles'); const base = Date.UTC(w.y, w.mo - 1, w.d) + (w.h >= 15 ? 86400000 : 0); return new Date(base).toISOString().slice(0, 10); }
function sessionOf(tMs) { const m = ptMinutes(tMs); return m >= 900 ? 'Asia' : m < 390 ? 'London' : m < 780 ? 'NY' : 'Late'; }

// ---------- bars ----------
// closed 5m candles from 1m bars (bucket end <= nowMs); bar fields t (start ms), o, h, l, c, v
function fiveFromOne(bars1m, nowMs = Infinity) {
  const out = []; let cur = null;
  for (const b of bars1m) {
    if (!b || !Number.isFinite(b.t)) continue;
    const k = b.t - (b.t % M5);
    if (!cur || cur.t !== k) { cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v || 0, last: b.t }; out.push(cur); }
    else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; cur.v += b.v || 0; cur.last = b.t; }
  }
  return out.filter(x => x.t + M5 <= nowMs).map(({ last, ...x }) => x);
}
// 4H candles (18:00 ET anchored) from any intraday bars whose duration divides 4 h; only windows that ended by nowMs
function candles4h(bars, nowMs = Infinity) {
  const out = []; let cur = null;
  for (const b of bars) {
    if (!b || !Number.isFinite(b.t)) continue;
    const w = h4Window(b.t);
    if (!cur || cur.start !== w.start) { cur = { start: w.start, end: w.end, o: b.o, h: b.h, l: b.l, c: b.c, first: b.t }; out.push(cur); }
    else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; }
  }
  // the list's first candle is partial when the bars begin after its start (e.g. the last 1500 1m bars): dropped, so it never overrides a complete candle
  return out.filter((x, i) => x.end <= nowMs && !(i === 0 && x.first > x.start)).map(({ first, ...x }) => x);
}
// merge candle lists by start; later lists win (1m-built over 15m-built)
function mergeCandles(...lists) { const m = new Map(); for (const l of lists) for (const c of l || []) m.set(c.start, c); return [...m.values()].sort((a, b) => a.start - b.start); }
// ATR14 (Wilder, as ta.atr) on 5m bars: array aligned with bars (null until 14 bars)
function atr14(bars5) {
  const out = []; let prevc = null, atr = null; const trs = [];
  for (const b of bars5) {
    const tr = prevc == null ? b.h - b.l : Math.max(b.h - b.l, Math.abs(b.h - prevc), Math.abs(b.l - prevc));
    trs.push(tr); if (trs.length === 14) atr = trs.reduce((a, x) => a + x, 0) / 14; else if (trs.length > 14) atr = (atr * 13 + tr) / 14;
    out.push(atr); prevc = b.c;
  }
  return out;
}

// ---------- trend (Addendum 1) ----------
function judgeTrend(T, prev, cur, etol) {   // prev/cur: { o, c } bodies; returns the new T
  if (prev) {
    const bt = Math.max(prev.o, prev.c), bb = Math.min(prev.o, prev.c);
    if (cur.o >= bt - etol && cur.c < bb) return -1;
    if (cur.o <= bb + etol && cur.c > bt) return 1;
  }
  if (T === 0) return cur.c > cur.o ? 1 : cur.c < cur.o ? -1 : 0;
  return T;
}
function trendOf(candles, etol) { let T = 0, prev = null; for (const c of candles) { T = judgeTrend(T, prev, c, etol); prev = c; } return T; }

// ---------- the engine ----------
function createEngine(opts = {}) {
  const p = { ...DEFAULTS, ...opts }, trendOn = p.trendTemplate === 'on';
  const s = { O: null, H: null, L: null, dir: 0, ph: 0, ext: null, rcl: null, rtX: null, nR: 0, cont: 0, pO: null, pH: null, pL: null, pC: null, tS: null, tE: null, lastC: null,
    away: false, drvL: 0, rcHi: null, rcLo: null, rcT: null, T: 0, wick: false, phT: null, lastT: null };
  function seed({ prev = null, T = 0 } = {}) { if (prev) { s.pO = prev.o; s.pH = prev.h; s.pL = prev.l; s.pC = prev.c; } s.T = trendOn ? T : 0; }
  // one CLOSED 5m bar; win = h4Window(bar.t). Returns { prevPh, ph, kind } kind = 'A' | 'B' | null
  function step(b, win) {
    const prevPh = s.ph;
    if (win.start !== s.tS) {
      if (s.O != null) {
        if (trendOn && p.direction === 'p4h') { const body = Math.abs(s.lastC - s.O), range = s.H - s.L; s.T = !(range > 0) || body <= p.dojiPct * range + 1e-9 ? 0 : s.lastC > s.O ? 1 : -1; }   // edge r2.1: T = the closed 4H's body colour (doji 0)
        else if (trendOn) s.T = judgeTrend(s.T, s.pO != null ? { o: s.pO, c: s.pC } : null, { o: s.O, c: s.lastC }, p.etol);
        s.pO = s.O; s.pH = s.H; s.pL = s.L; s.pC = s.lastC;
      }
      s.O = b.o; s.H = b.h; s.L = b.l; s.dir = 0; s.ph = 1; s.ext = s.rcl = s.rtX = null; s.nR = 0; s.cont = 0; s.tS = win.start; s.tE = win.end; s.away = false; s.drvL = 0; s.wick = false; s.rcHi = s.rcLo = s.rcT = null;
    } else if (s.O != null) { s.H = Math.max(s.H, b.h); s.L = Math.min(s.L, b.l); }
    s.lastC = b.c;
    const O = s.O, close = b.c, high = b.h, low = b.l;
    if (O != null) {
      const extPrev = s.ext;
      const cs = close > O + p.tol ? 1 : close < O - p.tol ? -1 : 0;
      if (s.ph === 1 && cs !== 0) {
        if (!trendOn || s.T === 0) { s.dir = -cs; s.ph = 2; }
        else if (cs === -s.T) { s.dir = s.T; s.ph = 2; }
        else {   // Addendum 2: with the trend, the extreme can be a wick
          const wl = s.T === -1 ? s.H - O : O - s.L;
          if (wl >= p.leg0) { s.dir = s.T; s.ph = 3; s.nR += 1; s.rcl = s.T === -1 ? low : high; s.rcHi = high; s.rcLo = low; s.rcT = b.t; s.away = false; s.cont = 0; s.drvL = 0; s.wick = true; }
        }
      }
      if (s.dir !== 0) {
        let d = s.dir;
        s.ext = d === 1 ? s.L : s.H;
        const newExt = extPrev != null && (d === 1 ? low < extPrev : high > extPrev);
        if (s.ph === 2) {
          if (cs === d) {
            if (Math.abs(O - s.ext) >= p.leg0) { s.ph = 3; s.nR += 1; s.rcl = d === 1 ? high : low; s.rcHi = high; s.rcLo = low; s.rcT = b.t; s.wick = false; s.cont = 0; s.away = false; s.drvL = 0; }
            else if (trendOn && s.T !== 0) { s.ph = 1; s.ext = null; s.dir = 0; d = 0; }   // Addendum 1: back to OPEN, never flip against the trend
            else { s.dir = -d; d = s.dir; s.ext = d === 1 ? s.L : s.H; }
          }
        } else if (s.ph >= 3 && s.ph <= 5) {
          if (cs === -d) { s.ph = 6; s.cont = 0; }
          else {
            const touch = s.away && (d === 1 ? low <= O + p.rtz : high >= O - p.rtz);
            if (s.ph === 3) {
              if (d === 1 ? close > s.rcl : close < s.rcl) s.ph = 4;
              else if (touch) { s.ph = 5; s.away = false; s.rtX = d === 1 ? high : low; }
            } else if (s.ph === 4) {
              if (touch) { s.ph = 5; s.away = false; s.rtX = d === 1 ? high : low; }
            } else {
              if (d === 1 ? close > s.rtX : close < s.rtX) { s.ph = 4; s.cont = 1; }
              else s.rtX = d === 1 ? Math.max(s.rtX, high) : Math.min(s.rtX, low);
            }
          }
        } else if (s.ph === 6) {
          if (cs === d) { s.ph = 3; s.nR += 1; s.rcl = d === 1 ? high : low; s.away = false; s.rcHi = high; s.rcLo = low; s.rcT = b.t; s.wick = false; }
          else if (newExt) s.ph = 2;
        }
        if (s.ph >= 3 && s.ph <= 5) s.away = s.away || (d === 1 ? low > O + p.rtz : high < O - p.rtz);
      }
    }
    if (s.ph !== prevPh) s.phT = b.t + M5;
    if (s.ph === 2 && s.pL != null && (s.dir === 1 ? close < s.pL : close > s.pH)) s.drvL = 1;
    s.lastT = b.t;
    const kind = prevPh === 3 && s.ph === 4 ? 'A' : prevPh === 5 && s.ph === 4 && s.cont === 1 ? 'B' : null;
    return { prevPh, ph: s.ph, kind };
  }
  function flags() {   // the indicator's extra outputs at the last bar (display / journal only)
    const bt = s.pO == null ? null : Math.max(s.pO, s.pC), bb = s.pO == null ? null : Math.min(s.pO, s.pC);
    const eng = s.pO == null || s.O == null ? 0 : s.O >= bt - p.etol && s.lastC < bb ? -1 : s.O <= bb + p.etol && s.lastC > bt ? 1 : 0;
    return { eng, drv: s.ph === 2 ? s.drvL : 0 };
  }
  return { step, seed, state: () => ({ ...s }), flags, params: p };
}

// ---------- the adapter core (pure): engine state at the newest closed 5m bar ----------
// candles: closed 4H candles (any history, oldest first) ending at or before the current 4H start; bars5: closed 5m bars (any span) - only those of
// the newest bar's 4H window are stepped. Same inputs = same answer, so a restart gives the phase of no restart.
function evaluate({ candles = [], bars5 = [], params = {} }) {
  if (!bars5.length) return null;
  const last = bars5[bars5.length - 1], win = h4Window(last.t);
  const hist = candles.filter(c => c.end <= win.start);
  const eng = createEngine(params), trendOn = eng.params.trendTemplate === 'on';
  // T at the start of this 4H = the trend judged over the history BEFORE its last candle, then that candle judged by step()'s boundary
  const prev = hist.length ? hist[hist.length - 1] : null, before = hist.slice(0, -1);
  if (prev) {
    eng.seed({ prev: before.length ? before[before.length - 1] : null, T: trendOn ? trendOf(before, eng.params.etol) : 0 });
    // replay the previous candle as one synthetic bar so the boundary logic (trend judge + pO..pC) runs exactly as in the continuous engine
    eng.step({ t: prev.start, o: prev.o, h: prev.h, l: prev.l, c: prev.c }, { start: prev.start, end: prev.end });
  }
  const seq = [];
  for (const b of bars5) { if (b.t < win.start || b.t >= win.end) continue; const r = eng.step(b, win); seq.push({ t: b.t, ...r }); }
  const st = eng.state(), lastStep = seq[seq.length - 1] || null;
  return { win, seq, state: st, flags: eng.flags(), signal: lastStep && lastStep.t === last.t && lastStep.kind ? lastStep.kind : null, params: eng.params };
}

// ---------- levels and targets (the study's level set) ----------
// m1: 1m bars of the trade day up to and including the entry minute (any extra before/after is filtered); prevDay: { H, L, C } of the previous trade day.
function levelsAt({ m1, entryLastT, td, prevDay, st }) {
  const lv = {};
  if (prevDay) { lv.PDH = prevDay.H; lv.PDL = prevDay.L; lv.PDC = prevDay.C; }
  const day = m1.filter(b => tradeDay(b.t) === td);
  if (day.length) lv['Daily Open'] = day[0].o;
  if (st.O != null) lv['4H Open'] = st.O;
  for (const [n, v] of [['P4H High', st.pH], ['P4H Low', st.pL], ['P4H Open', st.pO], ['P4H Close', st.pC]]) if (v != null) lv[n] = v;
  let aH = null, aL = null, lH = null, lL = null, o630 = null, pv = 0, vv = 0;
  for (const x of day) {
    if (x.t > entryLastT) break;
    const m = ptMinutes(x.t);
    if (m >= 900) { aH = aH == null ? x.h : Math.max(aH, x.h); aL = aL == null ? x.l : Math.min(aL, x.l); }
    else if (m < 390) { lH = lH == null ? x.h : Math.max(lH, x.h); lL = lL == null ? x.l : Math.min(lL, x.l); }
    else { if (o630 == null) o630 = x.o; const tp = (x.h + x.l + x.c) / 3; pv += tp * (x.v || 0); vv += x.v || 0; }
  }
  if (aH != null) { lv['Asia High'] = aH; lv['Asia Low'] = aL; }
  if (lH != null) { lv['London High'] = lH; lv['London Low'] = lL; }
  if (o630 != null) lv['06:30 Open'] = o630;
  if (vv > 0) lv.VWAP = pv / vv;
  return lv;
}
const cmpDN = (a, b) => (a[0] - b[0]) || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
function pickTargets({ lv, dir, entry, atr, t1MinPts = DEFAULTS.t1MinPts, t2Atr = DEFAULTS.t2Atr }) {
  const c1 = Object.entries(lv).map(([n, v]) => [(v - entry) * dir, n, v]).filter(x => x[0] >= t1MinPts).sort(cmpDN);
  const t1 = c1.length ? { name: c1[0][1], price: c1[0][2] } : null;
  let t2 = null;
  if (t1 && Number.isFinite(atr)) { const c2 = Object.entries(lv).map(([n, v]) => [(v - t1.price) * dir, n, v]).filter(x => x[0] >= t2Atr * atr).sort(cmpDN); if (c2.length) t2 = { name: c2[0][1], price: c2[0][2] }; }
  return { t1, t2 };
}
// the previous trade day's high / low / close from any bars (15m or 1m) of that day
function prevDayOf(bars, td) {
  const days = new Map(); for (const b of bars) { const k = tradeDay(b.t); if (k >= td) continue; const d = days.get(k); if (!d) days.set(k, { H: b.h, L: b.l, C: b.c, last: b.t }); else { d.H = Math.max(d.H, b.h); d.L = Math.min(d.L, b.l); if (b.t >= d.last) { d.C = b.c; d.last = b.t; } } }
  const ks = [...days.keys()].sort(); if (!ks.length) return null; const d = days.get(ks[ks.length - 1]); return { H: d.H, L: d.L, C: d.C, td: ks[ks.length - 1] };
}

// ---------- the decision for one signal (pure): skip reasons, stop, targets, legs ----------
// sig: { kind, barT (5m start), close }, st: engine state, ctx: { lv, atr, nowMs, entriesThis4h, inPosition }, cfg: params
function decide({ kind, barT, st, lv, atr, entriesThis4h = 0, inPosition = false, params = {} }) {
  const p = { ...DEFAULTS, ...params }, d = st.dir, close = st.lastC, tClose = barT + M5;
  const leg = Math.abs(st.O - st.ext), past = (close - st.O) * d;
  const stop = d === 1 ? st.rcLo - p.stopPadPts : st.rcHi + p.stopPadPts;
  const { t1, t2 } = pickTargets({ lv, dir: d, entry: close, atr, t1MinPts: p.t1MinPts, t2Atr: p.t2Atr });
  const minsLeft = (st.tE - tClose) / 60000;
  const skip = [];
  const levelsIn = levelsBetween(lv, st.O, close, p.dedupePts);   // Addendum 3: levels strictly between the 4H open and the entry, de-duplicated within 2 ticks
  if (levelsIn >= p.late3) skip.push('late3');
  if (minsLeft < p.lateMin) skip.push('late4h');
  if (!t1) skip.push('noT1');
  if (!((close - stop) * d > 0)) skip.push('stop-wrong-side');
  if (inPosition) skip.push('in-position');
  if (entriesThis4h >= p.max4h) skip.push('max2per4h');
  return { kind, dir: d, entry: close, stop, riskPts: Math.round((close - stop) * d * 100) / 100, t1, t2, leg, past, minsLeft, levelsIn, skip, h4Start: st.tS, h4End: st.tE, h4Open: st.O, extreme: st.ext, reclaimLevel: st.rcl, trend: st.T, wick: !!st.wick, phase: st.ph, nR: st.nR };
}
// Addendum 3: count of distinct level prices strictly between a and b (prices within dedupePts of the previous kept one are the same level)
function levelsBetween(lv, a, b, dedupePts = DEFAULTS.dedupePts) {
  const lo = Math.min(a, b), hi = Math.max(a, b), v = Object.values(lv).filter(x => Number.isFinite(x) && x > lo && x < hi).sort((x, y) => x - y);
  let n = 0, last = null; for (const x of v) { if (last == null || x - last > dedupePts + 1e-9) { n++; last = x; } } return n;
}
// legs: leg1 = half (round down, min 1) at T1; with T2 the rest is leg 2 (break-even stop + TP2 limit); without T2 the rest is a break-even runner
function legsFor(n, hasT2) { if (!(n >= 1)) return null; const leg1 = Math.max(1, Math.floor(n / 2)), rest = n - leg1; return hasT2 ? { leg1, leg2: rest, runner: 0 } : { leg1, leg2: 0, runner: rest }; }
// open failure: a closed 5m bar closes more than 1 tick back through the 4H open against the trade
function openFailed({ dir, h4Open, close5m, tol = DEFAULTS.tol }) { return dir === 1 ? close5m < h4Open - tol : close5m > h4Open + tol; }

// ---------- the per-5m 1m read (reviewer SHOULD b): the closed 5m candle is judged only when its LAST 1m bar is in the read ----------
// createBarReader({ fetch1m, onStale }): read(now) -> null (not yet / waiting for the re-read) | { m1, stale, tries, needT }. The fetch is injected (no I/O here).
// First read at >= settleMs after the 5m close; when the closed 5m's last 1m bar (close - 1 min) is missing, ONE re-read at >= retryMs after the close;
// still missing = stale (onStale called once, the caller computes no signal for that candle). A 5m bucket with NO 1m bar after the re-read is a market halt
// (the CME daily break, the weekend): no candle formed, not stale, no row. The result is kept for the rest of the 5m bucket.
function createBarReader({ fetch1m, onStale = null, settleMs = 2000, retryMs = 10000 } = {}) {
  const mem = { bucket: null, data: null, tries: 0 };
  async function read(now) {
    const bucket = Math.floor(now / M5), close = bucket * M5, needT = close - 60000;
    if (mem.bucket === bucket && mem.data) return mem.data;
    if (mem.bucket !== bucket) { mem.bucket = bucket; mem.data = null; mem.tries = 0; }
    if (now - close < settleMs) return null;   // give the closing 1m bar time to settle
    if (mem.tries === 1 && now - close < retryMs) return null;   // missing on the first read: wait for the one re-read
    const raw = await fetch1m();
    if (mem.bucket !== bucket) return null;   // a newer bucket started while this read was out
    mem.tries += 1;
    const all = (Array.isArray(raw) ? raw : []).filter(b => b && Number.isFinite(b.t));
    const m1 = all.filter(b => b.t + 60000 <= now);
    // the feed has already moved past the missing minute (it returns a bar of the new bucket): that minute had no trades, the 5m candle is complete
    const advanced = all.some(b => b.t >= close);
    const present = m1.some(b => b.t === needT) || (advanced && mem.tries >= 2), empty = !m1.some(b => b.t >= close - M5 && b.t < close);
    if (!present && mem.tries < 2) return null;
    const stale = !present && !empty;   // empty after the re-read = no trading in that 5m (halt): nothing to judge, not stale
    mem.data = { m1, stale, empty, tries: mem.tries, needT };
    if (stale && onStale) { try { onStale({ bucket, closeAt: close, needT, tries: mem.tries, lastT: m1.length ? m1[m1.length - 1].t : null, now }); } catch (e) { /* the caller's row only */ } }
    return mem.data;
  }
  return { read, mem };
}

module.exports = { VERSION, createBarReader, DEFAULTS, h4Window, ptMinutes, tradeDay, sessionOf, fiveFromOne, candles4h, mergeCandles, atr14, judgeTrend, trendOf, createEngine, evaluate, levelsAt, pickTargets, prevDayOf, levelsBetween, decide, legsFor, openFailed };
