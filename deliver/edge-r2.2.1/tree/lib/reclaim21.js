'use strict';
// edge r2.1: Mac's reclaim-bot spec (office/reviews/plans/2026-12-11-reclaim-bot-spec.md) on top of the r2.0 engine (lib/reclaim4h.js). Pure: no I/O.
// Direction = the P4H body colour (doji = no trade) with one intrabar engulf flip per 4H; setups L1 / L1b (5m, the 4H open reclaim), L2 / L3 (15m acceptance
// of a level -> a resting limit AT the level), L4 (15m sweep and reclaim), L5 (the engulf flip close); L6 = the 'aligned' tag. Levels are read AS OF the
// start of the trigger candle (fixed while it forms). Times are ms; bars { t (start), o, h, l, c }.
const R = require('./reclaim4h'), CE = require('./candleEngine');
const VERSION = 'reclaim21-r2.2.1';   // edge r2.2.1 (12/28): label only; the reclaim logic is r2.2's
const M1 = 60000, M5 = 300000, M15 = 900000, H1 = 3600000;
const D21 = Object.freeze({ tol: 0.25, pad: 1.0, capPts: 150, dojiPct: 0.10, lateMin: 15, t1MinPts: 1.0, dedupePts: 0.5, contracts: 3, maxRiskUsd: 900, pointValue: 2, retestOffsetPts: 3, retestMaxMin: 60 });

// ---------- bars ----------
function aggregate(m1, ms, nowMs = Infinity) {   // closed buckets of ms built from 1m bars (bucket end <= nowMs)
  const out = []; let cur = null;
  for (const b of m1 || []) {
    if (!b || !Number.isFinite(b.t)) continue;
    const k = b.t - (b.t % ms);
    if (!cur || cur.t !== k) { cur = { t: k, o: b.o, h: b.h, l: b.l, c: b.c }; out.push(cur); }
    else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; }
  }
  return out.filter(x => x.t + ms <= nowMs);
}

// ---------- direction ----------
function p4hOf(candles, winStart) { let p = null; for (const c of candles || []) if (c.end <= winStart && (!p || c.start > p.start)) p = c; return p; }
function dirInfo(p4h, dojiPct = D21.dojiPct) {
  if (!p4h) return { dir0: 0, doji: false, why: 'no-p4h', body: null, range: null };
  const body = Math.abs(p4h.c - p4h.o), range = p4h.h - p4h.l, doji = !(range > 0) || body <= dojiPct * range + 1e-9;
  return { dir0: doji ? 0 : p4h.c > p4h.o ? 1 : -1, doji, why: doji ? 'doji' : null, body: Math.round(body * 100) / 100, range: Math.round(range * 100) / 100, dojiPct };
}
// the engulf flip in one 4H: bars15 = the CLOSED 15m bars of that 4H (oldest first). dir0 -1: a low below the P4H low, then (same or later bar) a close above
// the P4H high + tol -> +1 from that close; mirror for +1. One flip per 4H. Returns { k (index of the flip bar) | -1, tradedK }.
function flipScan(bars15, p4h, dir0, tol = D21.tol) {
  if (!p4h || !dir0) return { k: -1, tradedK: -1 };
  let traded = -1;
  for (let i = 0; i < bars15.length; i++) {
    const b = bars15[i];
    if (traded < 0 && (dir0 === -1 ? b.l < p4h.l : b.h > p4h.h)) traded = i;
    if (traded >= 0 && (dir0 === -1 ? b.c > p4h.h + tol : b.c < p4h.l - tol)) return { k: i, tradedK: traded };
  }
  return { k: -1, tradedK: traded };
}
// the direction at the close of 15m bar index k (or before any 15m bar when k < 0) of a 4H
function directionAt({ candles, bars15Win, winStart, k, dojiPct = D21.dojiPct, tol = D21.tol, flipOn = true }) {
  const p4h = p4hOf(candles, winStart), di = dirInfo(p4h, dojiPct);
  const f = flipOn ? flipScan(bars15Win, p4h, di.dir0, tol) : { k: -1, tradedK: -1 };
  const flipped = f.k >= 0 && k >= f.k;
  return { ...di, p4h, flipK: f.k, flipT: f.k >= 0 ? bars15Win[f.k].t + M15 : null, flipped, dir: flipped ? -di.dir0 : di.dir0, source: flipped ? 'flip' : 'p4h' };
}

// ---------- levels AS OF tau (the trigger candle's start): only 1m bars that ended by tau ----------
// refs: { PDH, PDL, PDC, 'Daily Open', PWH, PWL, 'Week Open', MO, PMH, PML } (the bot's levelsPro board + levelEvent.htfLevels; any may be missing)
// edge r2.2 (r2.1 reviewer MUST P1): every period is the one that CONTAINS tau. At a period start (tau = its first minute) its open is the trigger candle's own open,
// known at tau (SHOULD 2), and is marked own: true - a candle never arms (L2 / L3 / L4) on its own open (groups21 forArm), it can still be a target / trail level.
function levelsAsOf({ m1 = [], candles = [], refs = {}, tau }) {
  const L = [];
  const add = (name, price, own = false) => { if (Number.isFinite(price)) L.push(own ? { name, price, own: true } : { name, price }); };
  for (const [n, v] of Object.entries(refs || {})) add(n, v);
  const bars = m1.filter(b => b && Number.isFinite(b.t) && b.t + M1 <= tau);
  const firstIn = (a, z) => { for (const b of bars) if (b.t >= a && b.t < z) return b; return null; };
  const hl = (a, z) => { let h = null, l = null; for (const b of bars) if (b.t >= a && b.t < z) { h = h == null ? b.h : Math.max(h, b.h); l = l == null ? b.l : Math.min(l, b.l); } return h == null ? null : { h, l }; };
  const ownBar = m1.find(b => b && b.t === tau) || null;   // the trigger candle's first minute
  const openOf = s => s === tau ? (ownBar ? ownBar.o : null) : (firstIn(s, tau) || {}).o;
  const w = R.h4Window(tau);
  add('4H Open', openOf(w.start), w.start === tau);
  for (const [n, ms] of [['1H Open', H1], ['30m Open', 1800000], ['15m Open', M15]]) { const s = tau - (tau % ms); add(n, openOf(s), s === tau); }
  { const hs = tau - (tau % H1), x = hl(hs - H1, hs); if (x) { add('1H High', x.h); add('1H Low', x.l); } }   // the last COMPLETED 1H before tau (Mac 12/11)
  { const p = p4hOf(candles, w.start); if (p) { add('P4H High', p.h); add('P4H Low', p.l); add('P4H Open', p.o); add('P4H Close', p.c); } }
  const td = R.tradeDay(tau), sess = { Asia: null, London: null, NY: null };
  for (const b of bars) {
    if (R.tradeDay(b.t) !== td) continue;
    const m = R.ptMinutes(b.t), s = m >= 900 ? 'Asia' : m < 390 ? 'London' : m < 780 ? 'NY' : null;
    if (!s) continue;
    const x = sess[s]; if (!x) sess[s] = { o: b.o, h: b.h, l: b.l }; else { x.h = Math.max(x.h, b.h); x.l = Math.min(x.l, b.l); }
  }
  for (const s of ['Asia', 'London', 'NY']) if (sess[s]) { add(s + ' Open', sess[s].o); add(s + ' High', sess[s].h); add(s + ' Low', sess[s].l); }
  // edge r2.2 (the indicator's level set, Levels PRO): the initial balance = the 06:30-07:30 PT range of the trade day, once complete
  if (R.ptMinutes(tau) >= 450 && R.ptMinutes(tau) < 900) { let h = null, l = null, n = 0; for (const b of bars) { if (R.tradeDay(b.t) !== td) continue; const m = R.ptMinutes(b.t); if (m >= 390 && m < 450) { n++; h = h == null ? b.h : Math.max(h, b.h); l = l == null ? b.l : Math.min(l, b.l); } }
    if (n) { add('IB High', h); add('IB Low', l); } }
  return L;
}
// one price per group of levels within dedupePts (ascending; the group keeps its lowest price, names joined)
function dedupe(levels, pts = D21.dedupePts) {
  const v = levels.filter(x => Number.isFinite(x.price)).slice().sort((a, b) => a.price - b.price || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)), out = [];
  for (const x of v) { const g = out[out.length - 1]; if (g && x.price - g.price <= pts + 1e-9) { if (!g.names.includes(x.name)) g.names.push(x.name); } else out.push({ price: x.price, names: [x.name] }); }
  return out.map(g => ({ price: g.price, name: g.names.join('/') }));
}
// T1..T3: the nearest distinct levels at least t1MinPts beyond the entry in dir
// edge r2.2: as the indicator's target picker (f_tgtLv): a level counts only when it is MORE than 4 ticks (t1MinPts) beyond the entry (r2.1: at least)
function targets(groups, dir, entry, t1MinPts = D21.t1MinPts) {
  const c = groups.filter(g => (g.price - entry) * dir > t1MinPts + 1e-9).sort((a, b) => (a.price - b.price) * dir);
  return [c[0] || null, c[1] || null, c[2] || null];
}
// edge r2.2 full-stop fixes (Mac 12/17 "Both"; study RESEARCH.md):
// late3: the levels strictly between the 4H open and the entry in the trade direction (the 4H open = the group named '4H Open'; 0 when the entry is not beyond it)
function levelsIn21(groups, dir, entry, tol = D21.tol) {
  const o = (groups || []).find(g => String(g.name).split('/').includes('4H Open')); if (!o) return 0;
  if (!((entry - o.price) * dir > 0)) return 0;
  const lo = Math.min(o.price, entry), hi = Math.max(o.price, entry);
  return groups.filter(g => g.price > lo + tol && g.price < hi - tol).length;
}
// the session of a close (PT): asia 15:00-24:00, london 00:00-05:30, ny 05:30-15:00 (the entry windows block 13:05-15:00 anyway)
function sessionOf21(closeT) { const m = R.ptMinutes(closeT - 1); return m >= 900 ? 'asia' : m < 330 ? 'london' : 'ny'; }
// retest entry: an L1 / L1b / L4 rests a limit retestOffsetPts past the reclaimed level (the 4H open / the swept level) instead of entering at the close; stop, T1-T3
// and the trail levels stay as at the close. null when that price is not between the stop and the close (the market entry stands).
function retestOf21({ dir, closeEntry, stop, levelPrice, offset = D21.retestOffsetPts }) {
  if (!Number.isFinite(levelPrice)) return null;
  const e = levelPrice + dir * offset;
  if (!((closeEntry - e) * dir > 0) || !((e - stop) * dir > 0)) return null;
  return e;
}
function capStop(dir, entry, raw, cap = D21.capPts) { return dir === 1 ? Math.max(raw, entry - cap) : Math.min(raw, entry + cap); }
function legsFor3(t) { const has2 = !!t[1], has3 = !!(t[1] && t[2]); return { leg1: 1, leg2: has2 ? 1 : 0, runner: has2 ? 1 : 2, t3: has3 }; }

// ---------- L6: the current 1H has reclaimed its own open in dir ----------
function alignedAt({ m1 = [], tau, dir }) {
  const tp = tau - 1, hs = tp - (tp % H1); let o = null, h = null, l = null, c = null;
  for (const b of m1) { if (!b || b.t < hs || b.t + M1 > tau) continue; if (o == null) o = b.o; h = h == null ? b.h : Math.max(h, b.h); l = l == null ? b.l : Math.min(l, b.l); c = b.c; }
  if (o == null) return false;
  return dir === 1 ? l < o && c > o : dir === -1 ? h > o && c < o : false;
}

// ---------- L1 / L1b from the r2.0 engine (direction 'p4h'): the newest closed 5m step ----------
// L1 = the step INTO the reclaimed phases 3-5 from OPEN / EXTREME / NO TRADE (Mac: "dipped below the 4H open, then a 5m candle closes back above it"); L1b = RETEST -> CONTINUATION (5 -> 4).
function l1Kind(ev) {
  const s = ev && ev.seq && ev.seq[ev.seq.length - 1]; if (!s) return null;
  const prev = ev.seq.length > 1 ? s.prevPh : 1;   // the first 5m of a 4H starts from OPEN (the engine's prevPh there belongs to the previous 4H)
  const rc = ph => ph >= 3 && ph <= 5;   // RECLAIM / EXPANSION / RETEST: a wick reclaim can go OPEN -> EXPANSION in one 5m step (the close also clears the reclaim candle)
  if (rc(s.ph) && !rc(prev)) return 'L1';
  if (s.prevPh === 5 && s.ph === 4 && ev.state.cont === 1) return 'L1b';
  return null;
}

// ---------- 15m setups at the close of bars15[k] (k >= 1): groups = de-duplicated levels as of bars15[k].t ----------
// L4 (sweep and reclaim) and the L2 / L3 arm. Each returns null or { level: { name, price }, ... }.
function sweepAt(bars15, k, groups, dir, tol = D21.tol) {
  const b = bars15[k], p = bars15[k - 1]; if (!b || !p) return null;
  const c = groups.filter(g => (dir === 1 ? p.c > g.price + tol && b.l < g.price - tol && b.c > g.price + tol : p.c < g.price - tol && b.h > g.price + tol && b.c < g.price - tol));
  if (!c.length) return null;
  const g = c.sort((x, y) => (y.price - x.price) * dir)[0];   // the swept level nearest the close
  return { level: g, extreme: dir === 1 ? b.l : b.h };
}
function acceptAt(bars15, k, groups, dir, tol = D21.tol) {
  const b = bars15[k], p = bars15[k - 1]; if (!b || !p) return null;
  const c = groups.filter(g => (dir === 1 ? p.c <= g.price + tol && b.c > g.price + tol : p.c >= g.price - tol && b.c < g.price - tol));
  if (!c.length) return null;
  const g = c.sort((x, y) => (y.price - x.price) * dir)[0];   // the highest level accepted (long) / lowest (short)
  return { level: g, far: dir === 1 ? b.l : b.h };
}
// the 4H is still making its extreme: bar k set a new 4H low (long) / high (short) below / above every earlier 15m bar of the 4H (k > first bar)
function extremeZone(bars15Win, k, dir) {
  if (k <= 0) return false; const b = bars15Win[k], prev = bars15Win.slice(0, k);
  return dir === 1 ? b.l < Math.min(...prev.map(x => x.l)) : b.h > Math.max(...prev.map(x => x.h));
}

// ---------- one decision (pure): stop (capped), T1-T3, skip reasons ----------
function decide21({ setup, dir, entry, rawStop, level = null, groups, h4End, closeT, cfg = {} }) {
  const p = { ...D21, ...cfg }, stopRaw = dir === 1 ? rawStop - p.pad : rawStop + p.pad, stop = capStop(dir, entry, stopRaw, p.capPts);
  const t = targets(groups, dir, entry, p.t1MinPts), minsLeft = (h4End - closeT) / 60000, skip = [];
  if (minsLeft <= p.lateMin + 1e-9) skip.push('late4h');
  if (!t[0]) skip.push('noT1');
  if (!((entry - stop) * dir > 0)) skip.push('stop-wrong-side');
  return { setup, dir, entry, stop, stopRaw, capped: stop !== stopRaw, riskPts: Math.round((entry - stop) * dir * 100) / 100, level, t1: t[0], t2: t[1], t3: t[2], legs: legsFor3(t), minsLeft: Math.round(minsLeft * 10) / 10, skip };
}

// ---------- management ----------
// trail: the tightest 'level - pad' over the entry snapshot's levels strictly beyond the entry that this 15m close is beyond by more than tol; only tighter than cur
function trail21({ dir, entry, trailLevels = [], close, curStop, tol = D21.tol, pad = D21.pad }) {
  let best = null, lvl = null;
  for (const y of trailLevels) { if (!((y - entry) * dir > 0) || !((close - y) * dir > tol)) continue; const s = y - dir * pad; if (best == null || (s - best) * dir > 0) { best = s; lvl = y; } }
  return best != null && (curStop == null || (best - curStop) * dir > 1e-9) ? { stop: best, level: lvl } : null;
}
function levelFailed({ dir, level, close, tol = D21.tol }) { return dir === 1 ? close < level - tol : close > level + tol; }
// a resting L2 / L3 limit: cancel reason or null. hiLo = { h, l } traded since the arm (1m bars + the live price)
function pendingCancel21({ dir, t1, hiLo, dirNow, now, h4End, lateMin = D21.lateMin, expireAt = null }) {
  if (t1 != null && hiLo && (dir === 1 ? hiLo.h >= t1 : hiLo.l <= t1)) return 'next-level';
  if (expireAt != null && now >= expireAt) return 'expired';   // edge r2.2: a retest limit rests retestMaxMin at most
  if (dirNow !== dir) return 'flip';
  if (h4End - now <= lateMin * 60000) return 'late4h';
  return null;
}

// ---------- a 3-leg trade on 1m bars (shadow outcomes; the offline simulator in tests/ is an independent Python twin) ----------
// exitRule: { kind: 'level15', level } | { kind: 'open5', h4Open }. Stops are checked before targets inside a minute (conservative). Session close: 13:05 PT.
function simulate21({ dir, entry, entryT, stop, tgts = [], trailLevels = [], exitRule, m1 = [], tol = D21.tol, pad = D21.pad }) {
  const legs = [{ n: 1, tp: tgts[0] }, { n: 1, tp: tgts[1] }, { n: 1, tp: tgts[1] ? tgts[2] : null }].map(x => ({ ...x, out: null }));
  let cur = stop; const ev = [];
  const outAll = (px, t, why) => { for (const L of legs) if (!L.out) L.out = { px, t, why }; };
  const hit = tp => tp != null && (dir === 1 ? b => b.h >= tp : b => b.l <= tp);
  for (const b of m1) {
    if (b.t < entryT) continue;
    if (legs.every(L => L.out)) break;
    if (dir === 1 ? b.l <= cur : b.h >= cur) { outAll(cur, b.t + M1, 'stop'); break; }
    // TP1 rests from the fill; TP2 / TP3 are placed when TP1 fills (the order machine), so they can fill from that minute on
    if (!legs[0].out && hit(legs[0].tp) && hit(legs[0].tp)(b)) legs[0].out = { px: legs[0].tp, t: b.t + M1, why: 'target' };
    if (legs[0].out) for (const L of legs.slice(1)) if (!L.out && hit(L.tp) && hit(L.tp)(b)) L.out = { px: L.tp, t: b.t + M1, why: 'target' };
    const end = b.t + M1;
    if (end % M5 === 0 && exitRule && exitRule.kind === 'open5' && levelFailed({ dir, level: exitRule.h4Open, close: b.c, tol })) { outAll(b.c, end, 'early'); break; }
    if (end % M15 === 0) {
      if (exitRule && exitRule.kind === 'level15' && levelFailed({ dir, level: exitRule.level, close: b.c, tol })) { outAll(b.c, end, 'early'); break; }
      const tr = trail21({ dir, entry, trailLevels, close: b.c, curStop: cur, tol, pad }); if (tr) { cur = tr.stop; ev.push({ t: end, trail: cur }); }
    }
    if (R.ptMinutes(b.t) === 13 * 60 + 4) { outAll(b.c, end, 'session-close'); break; }
  }
  const done = legs.every(L => L.out), pts = done ? legs.reduce((a, L) => a + (L.out.px - entry) * dir, 0) : null;
  return { done, legs: legs.map(L => L.out), pts: pts == null ? null : Math.round(pts * 100) / 100, trail: ev };
}

// ---------- the option-2 shadow (journal only): the confirmed-retest market entry on the same armed level ----------
// sh = { dir, X, t1, armT, levels: [prices], status: 'armed' }; called once per CLOSED 15m bar after the arm with that bar and the 1m bars inside it.
// Returns the events of that bar: { kind: 'touch' | 'no-retest' | 'level-lost' | 'enter', ... }. Mutates sh.
function shadowStep21(sh, { b15, m1In = [], tol = D21.tol, pad = D21.pad, capPts = D21.capPts, t1MinPts = D21.t1MinPts }) {
  const out = [], d = sh.dir;
  if (sh.status === 'armed') {
    for (const b of m1In) {
      if (d === 1 ? b.l <= sh.X : b.h >= sh.X) { sh.status = 'touched'; sh.touchT = b.t; sh.ext = d === 1 ? b.l : b.h; out.push({ kind: 'touch', t: b.t }); break; }
      if (sh.t1 != null && (d === 1 ? b.h >= sh.t1 : b.l <= sh.t1)) { sh.status = 'done'; sh.end = 'no-retest'; out.push({ kind: 'no-retest', t: b.t + M1 }); return out; }
    }
  }
  if (sh.status === 'touched') {
    for (const b of m1In) if (b.t >= sh.touchT) sh.ext = d === 1 ? Math.min(sh.ext, b.l) : Math.max(sh.ext, b.h);
    if ((b15.c - sh.X) * d > tol) {
      const entry = b15.c, stop = capStop(d, entry, sh.ext - d * pad, capPts), groups = (sh.levels || []).map(p => ({ price: p, name: String(p) }));
      const t = targets(groups, d, entry, t1MinPts);
      Object.assign(sh, { status: 'entered', entry, entryT: b15.t + M15, stop, tgts: t.map(x => x ? x.price : null), trailLevels: (sh.levels || []).filter(p => (p - entry) * d > 0) });
      out.push({ kind: 'enter', t: b15.t + M15, entry, stop, retestExtreme: sh.ext, t1: sh.tgts[0], t2: sh.tgts[1], t3: sh.tgts[2] });
    } else if ((sh.X - b15.c) * d > tol) { sh.status = 'done'; sh.end = 'level-lost'; out.push({ kind: 'level-lost', t: b15.t + M15, close: b15.c }); }
  }
  return out;
}

// ---------- one close, everything pure: the context and the setup candidates with their decisions (the executor adds the I/O skips) ----------
// cfg: { direction 'p4h'|'trend', engulfFlip, l1, l2, l4, l5 ('on'|'off'), l1Stop 'extreme'|'reclaimCandle', stopCapPts, dojiPct, levels 'full'|'study', alignedTag }
const STUDY = new Set(['PDH', 'PDL', 'PDC', 'Daily Open', '4H Open', 'P4H High', 'P4H Low', 'P4H Open', 'P4H Close', 'Asia High', 'Asia Low', 'London High', 'London Low', 'NY Open']);
// edge r2.2 (Mac 12/17: "only use the high time frame reclaims as relevant opens (monthly, weekly, 4hr, 1hr, & institutional levels)"): the 15m and 30m opens are
// journal reference only (ltfOpens 'journal', shipped): never a T1-T3, an L2 / L3 / L4 level, a trail level or a late3 count. ltfOpens 'trade' = r2.1 exactly.
const LTF_OPENS = new Set(['15m Open', '30m Open']);
// edge r2.2: the levels the indicator's target picker has that r2.1 did not (indicatorLevels 'on', shipped; 'off' = r2.1's set). VWAP is not included (a moving level).
const IND_LEVELS = new Set(['IB High', 'IB Low', 'PWO', 'PMO', 'MH', 'ML']);
function groups21({ m1, candles, refs, tau, levels = 'full', ltfOpens = 'journal', forArm = false, indicatorLevels = 'on' }) { let L = levelsAsOf({ m1, candles, refs, tau }); if (levels === 'study') L = L.filter(x => STUDY.has(x.name)); if (indicatorLevels === 'off') L = L.filter(x => !IND_LEVELS.has(x.name)); if (ltfOpens !== 'trade') L = L.filter(x => !LTF_OPENS.has(x.name)); if (forArm) L = L.filter(x => !x.own); return dedupe(L); }
// the 15m / 30m opens as of tau, for the journal row only ({ '15m Open': p, '30m Open': p }; missing = null)
function ltfOpenRef({ m1, tau }) { const o = { '15m Open': null, '30m Open': null }; for (const x of levelsAsOf({ m1, candles: [], refs: {}, tau })) if (LTF_OPENS.has(x.name)) o[x.name] = x.price; return o; }
// edge r2.2 (Mac 12/17): directionSource 'priceAction' (shipped) = the 4H Live Model engine (lib/candleEngine.js, dmode 0; rules v409 = Mac's chart, or v47c) on the 5m bars: the direction is its dir while it
// shows a reclaim (phases 3-5 RECLAIM / EXPANSION / RETEST), none in OPEN / EXTREME / NO TRADE. 'p4h' = r2.1 (the P4H body colour + one engulf flip). The other read is
// always computed (paRead / p4hRead) for the journal.
function paRead({ candles, bars5, closeT }) {
  const ev = CE.evaluate({ candles, bars5: bars5.filter(b => b.t + M5 <= closeT), parent: '4H' }), st = ev && ev.state;
  if (!st) return { dir: 0, ph: 0, ev: null };
  return { dir: st.ph >= 3 && st.ph <= 5 ? st.dir : 0, ph: st.ph, engineDir: st.dir, O: st.O, ext: st.ext, nR: st.nR, nF: st.nF, avgR: st.avgR, legE: st.legE, band: st.band, ev };
}
function p4hRead({ candles, b15, closeT, cfg }) {
  const win = R.h4Window(closeT - 1), w15 = b15.filter(b => b.t >= win.start && b.t + M15 <= closeT);
  return directionAt({ candles, bars15Win: w15, winStart: win.start, k: w15.length - 1, dojiPct: cfg.dojiPct, flipOn: cfg.engulfFlip === 'on' });
}
function ctx21({ candles, bars5, b15, closeT, cfg }) {
  const win = R.h4Window(closeT - 1), w15 = b15.filter(b => b.t >= win.start && b.t + M15 <= closeT);
  if (cfg.directionSource === 'priceAction') {
    const pa = paRead({ candles, bars5, closeT }), pr = p4hRead({ candles, b15, closeT, cfg });
    return { win, w15, dir0: pa.dir, doji: false, why: pa.dir ? null : 'pa-phase-' + pa.ph, dir: pa.dir, flipK: -1, flipT: null, flipped: false, source: 'priceAction', p4h: p4hOf(candles, win.start),
      pa, shadowDir: { source: 'p4h', dir: pr.dir, doji: pr.doji, flipped: pr.flipped } };
  }
  if (cfg.direction === 'trend') { const ev = R.evaluate({ candles, bars5: bars5.filter(b => b.t + M5 <= closeT), params: { trendTemplate: 'on' } }); const T = ev ? ev.state.T : 0; return { win, w15, dir0: T, doji: false, why: T ? null : 'no-trend', dir: T, flipK: -1, flipT: null, flipped: false, source: 'trend', p4h: p4hOf(candles, win.start) }; }
  const pa = paRead({ candles, bars5, closeT });
  return { win, w15, ...directionAt({ candles, bars15Win: w15, winStart: win.start, k: w15.length - 1, dojiPct: cfg.dojiPct, flipOn: cfg.engulfFlip === 'on' }), pa, shadowDir: { source: 'priceAction', dir: pa.dir, ph: pa.ph } };
}
// edge r2.2: the 5m entry points of the price-action engine at its newest step s (prevPh -> ph): 'reclaim' (a new reclaim: nR rose, a flip included), 'expansion' (the
// step INTO EXPANSION other than a retest continuation), 'continuation' (RETEST -> EXPANSION past the retest extreme = L1b). entryOnFavorClose 'on' takes L1 at 'expansion'.
function paPoints(st) {
  if (!st) return [];
  const out = [];
  if (st.reclaimed) out.push('reclaim');
  if (st.ph === 4 && st.prevPh === 5 && st.cont === 1) out.push('continuation');
  else if (st.ph === 4 && st.prevPh !== 4 && st.nR > 0) out.push('expansion');
  return out;
}
function scanClose21({ m1, candles, bars5, b15, closeT, refs = {}, cfg, new5 = true, is15 = false }) {
  const c = ctx21({ candles, bars5, b15, closeT, cfg }), out = [], lab = (b, d) => d === 1 ? b : b.replace(/^L/, 'S');
  if (is15 && cfg.l5 === 'on' && cfg.directionSource !== 'priceAction' && cfg.direction === 'p4h' && cfg.engulfFlip === 'on' && c.flipT === closeT) {
    const last = b15[b15.length - 1], lvl = c.dir === 1 ? { name: 'P4H High', price: c.p4h.h } : { name: 'P4H Low', price: c.p4h.l };
    out.push({ setup: lab('L5', c.dir), dir: c.dir, entry: last.c, rawStop: c.dir === 1 ? last.l : last.h, level: lvl, exitRule: 'level15', tau: last.t, market: true });
  }
  const shadows = [];
  if (new5 && cfg.directionSource === 'priceAction') {   // the price-action L1 / L1b; both entry points are returned as shadows whatever entryOnFavorClose says
    const last5 = bars5[bars5.length - 1], st = c.pa && c.pa.ev && c.pa.ev.state;
    if (st && st.t === last5.t && st.dir) {
      const pts = paPoints(st), fav = cfg.entryOnFavorClose === 'on';
      const raw = cfg.l1Stop === 'extreme' ? st.ext : (st.dir === 1 ? st.rcLo : st.rcHi);
      for (const pt of pts) if (pt !== 'continuation') shadows.push({ point: pt, dir: st.dir, entry: last5.c, rawStop: raw, h4Open: st.O, ph: st.ph, prevPh: st.prevPh, nR: st.nR, nF: st.nF, tau: last5.t, taken: cfg.l1 === 'on' && (fav ? pt === 'expansion' : pt === 'reclaim') });
      const k = pts.includes('continuation') ? 'L1b' : (fav ? pts.includes('expansion') : pts.includes('reclaim')) ? 'L1' : null;
      if (k && cfg.l1 === 'on') out.push({ setup: lab(k, st.dir), dir: st.dir, entry: last5.c, rawStop: raw, level: { name: '4H Open', price: st.O }, exitRule: 'open5', h4Open: st.O, tau: last5.t, market: true, l1: true,
        wick: st.reclaimed && st.prevPh === 1, point: k === 'L1b' ? 'continuation' : fav ? 'expansion' : 'reclaim', flip: !!st.flipped });
    }
  }
  if (new5 && cfg.l1 === 'on' && cfg.directionSource !== 'priceAction') {
    const last5 = bars5[bars5.length - 1], ev = R.evaluate({ candles, bars5, params: { trendTemplate: 'on', direction: cfg.direction === 'p4h' ? 'p4h' : 'trend', dojiPct: cfg.dojiPct } });
    const k = ev && ev.seq.length && ev.seq[ev.seq.length - 1].t === last5.t ? l1Kind(ev) : null;
    if (k) { const s = ev.state, raw = cfg.l1Stop === 'extreme' ? s.ext : (s.dir === 1 ? s.rcLo : s.rcHi);
      out.push({ setup: lab(k, s.dir), dir: s.dir, entry: last5.c, rawStop: raw, level: { name: '4H Open', price: s.O }, exitRule: 'open5', h4Open: s.O, tau: last5.t, market: true, l1: true, wick: !!s.wick }); }
  }
  if (is15 && c.dir) {
    const k = b15.length - 1, last = b15[k], g = groups21({ m1, candles, refs, tau: last.t, levels: cfg.levels, ltfOpens: cfg.ltfOpens, indicatorLevels: cfg.indicatorLevels, forArm: true });   // never its own open
    if (cfg.l4 === 'on') { const sw = sweepAt(b15, k, g, c.dir); if (sw) out.push({ setup: lab('L4', c.dir), dir: c.dir, entry: last.c, rawStop: sw.extreme, level: sw.level, exitRule: 'level15', tau: last.t, market: true, sweep: true }); }
    if (cfg.l2 === 'on') { const ac = acceptAt(b15, k, g, c.dir); if (ac) out.push({ setup: lab('L2', c.dir), dir: c.dir, entry: ac.level.price, rawStop: ac.far, level: ac.level, exitRule: 'level15', tau: last.t, market: false, ez: extremeZone(c.w15, c.w15.length - 1, c.dir) }); }
  }
  for (const x of out) {
    x.groups = groups21({ m1, candles, refs, tau: x.tau, levels: cfg.levels, ltfOpens: cfg.ltfOpens, indicatorLevels: cfg.indicatorLevels });
    const d = decide21({ setup: x.setup, dir: x.dir, entry: x.entry, rawStop: x.rawStop, level: x.level, groups: x.groups, h4End: c.win.end, closeT, cfg: { capPts: cfg.stopCapPts } });
    d.ltfOpens = cfg.ltfOpens === 'trade' ? 'trade' : 'journal'; d.ltfRef = ltfOpenRef({ m1, tau: x.tau });
    d.aligned = cfg.alignedTag === 'on' ? alignedAt({ m1, tau: closeT, dir: x.dir }) : null;
    if (c.doji) d.skip.push('doji');
    if (x.dir !== c.dir) d.skip.push('counter');
    if (x.l1 && c.flipped) d.skip.push('after-flip');
    if (x.ez) d.skip.push('extreme-zone');
    if (x.sweep && cfg.sweepSetups === 'record') d.skip.push('sweep-record');   // edge r2.2: reclaim4h.sweepSetups 'record' = the L4 / S4 row, no order
    // edge r2.2 full-stop fixes (Mac 12/17 "Both"): late3 at the close, no sweeps in the listed sessions, the retest entry
    if (cfg.late3 === 'on') { d.levelsIn = levelsIn21(x.groups, x.dir, x.entry); if (d.levelsIn >= 3) d.skip.push('late3'); }
    // edge r2.2 (Mac 12/17 "follow my chart"): roomMinR > 0 = the chart's 'WAIT · TOO FAR / don't chase' at the close: skip when the room to T1 is under roomMinR x the stop distance
    if (Number(cfg.roomMinR) > 0 && d.t1 && d.riskPts > 0) { d.room = Math.round((d.t1.price - x.entry) * x.dir / d.riskPts * 100) / 100; if (d.room < cfg.roomMinR - 1e-9) d.skip.push('room'); }
    if (x.sweep && cfg.noSweepSessions && cfg.noSweepSessions !== 'off' && String(cfg.noSweepSessions).split(',').includes(sessionOf21(closeT))) d.skip.push('no-sweep-session');
    if (cfg.retestEntry === 'on' && (x.l1 || x.sweep)) {
      const lv = x.l1 ? x.h4Open : x.level && x.level.price, e = retestOf21({ dir: x.dir, closeEntry: x.entry, stop: d.stop, levelPrice: lv, offset: Number.isFinite(cfg.retestOffsetPts) ? cfg.retestOffsetPts : D21.retestOffsetPts });
      if (e != null) {
        x.retest = { from: x.entry, levelPrice: lv, offset: e - lv };
        x.trailFrom = x.entry; x.entry = e; x.market = false;
        d.entry = e; d.riskPts = Math.round((e - d.stop) * x.dir * 100) / 100; d.retest = x.retest;
      }
    }
    d.dirSource = c.source; d.shadowDir = c.shadowDir || null; d.point = x.point || null;
    x.d = d;
  }
  for (const sh of shadows) {   // the entry-point shadows: stop and T1-T3 as an L1 there would have them
    const g = groups21({ m1, candles, refs, tau: sh.tau, levels: cfg.levels, ltfOpens: cfg.ltfOpens, indicatorLevels: cfg.indicatorLevels });
    sh.d = decide21({ setup: lab('L1', sh.dir), dir: sh.dir, entry: sh.entry, rawStop: sh.rawStop, level: { name: '4H Open', price: sh.h4Open }, groups: g, h4End: c.win.end, closeT, cfg: { capPts: cfg.stopCapPts } });
  }
  return { ctx: c, cands: out, shadows };
}

module.exports = { levelsIn21, sessionOf21, retestOf21, VERSION, LTF_OPENS, IND_LEVELS, ltfOpenRef, paRead, p4hRead, paPoints, shadowStep21, groups21, ctx21, scanClose21, D21, aggregate, p4hOf, dirInfo, flipScan, directionAt, levelsAsOf, dedupe, targets, capStop, legsFor3, alignedAt, l1Kind, sweepAt, acceptAt, extremeZone, decide21, trail21, levelFailed, pendingCancel21, simulate21 };
