'use strict';
// edge r2.3 P3 (reviewer r2.2 SHOULD): a MARKET reclaim entry is sent as a marketable LIMIT (marketableLimitBufferPoints > 0); when it does not fill at once,
// the executor's rc21Pending cancels it 60 s after its close (reason market-unfilled); a fill before (or during) the cancel wins.
// The REAL rc21Pending is taken from <tree>/live-executor.js (by its text) and run against the REAL LiveStateMachine on the stateful stub broker of rc22-machine.test.js.
// node rc23-machine.test.js <tree> <tmpdir>
const path = require('path'), fs = require('fs');
const [TREE, TMP] = process.argv.slice(2).map(p => path.resolve(p)); fs.mkdirSync(TMP, { recursive: true });
const B = {}; function resetB() { Object.assign(B, { pos: null, orders: [], nextId: 100, log: [], history: [], px: 20000 }); } resetB();
const net = () => B.pos ? (B.pos.type === 1 ? B.pos.size : -B.pos.size) : 0;
const setNet = (n, avg) => { B.pos = n === 0 ? null : { contractId: 'C', size: Math.abs(n), type: n > 0 ? 1 : 2, averagePrice: avg ?? (B.pos ? B.pos.averagePrice : B.px) }; };
const lo = require.resolve(path.join(TREE, 'lib/liveOrders.js')), real = require(lo);
require.cache[lo].exports = { ...real,
  getOpenPosition: async () => B.pos ? { ...B.pos } : null, getOpenOrders: async () => B.orders.map(o => ({ ...o })),
  getEntryOrder: async (t, a, c, id) => { const h = B.history.find(o => String(o.id) === String(id)); return h ? { ...h } : { id, status: 1, fillVolume: 0 }; },
  searchOrdersSince: async () => B.history.map(o => ({ ...o, contractId: 'C' })),
  cancelOrder: async (t, a, id) => { B.log.push('cancel ' + id); const o = B.orders.find(x => x.id === id); B.orders = B.orders.filter(x => x.id !== id); if (o) B.history.push({ ...o, status: 3, fillVolume: 0 }); return !!o; },
  placeOrder: async (t, o, opts) => { if (opts && opts.preSubmit && !opts.preSubmit()) { const e = new Error('blocked'); e.alignmentBlocked = true; throw e; }
    const id = B.nextId++;
    if (o.type === real.OrderType.MARKET || (o.type === real.OrderType.LIMIT && net() === 0 && !B.orders.length && B.marketableFill)) { const signed = o.side === real.OrderSide.BUY ? o.size : -o.size, opening = net() === 0 || Math.sign(net()) === Math.sign(signed);
      B.log.push(`MARKET ${o.side === real.OrderSide.BUY ? 'BUY' : 'SELL'} ${o.size}`); B.history.push({ id, type: 2, side: o.side, size: o.size, status: 2, fillVolume: o.size }); setNet(net() + signed, opening ? B.fillPx : undefined); return { success: true, orderId: id }; }
    B.orders.push({ id, size: o.size, stopPrice: o.stopPrice, limitPrice: o.limitPrice, type: o.type, side: o.side, entry: net() === 0 && !B.orders.length }); B.log.push(`REST ${o.type === real.OrderType.STOP ? 'STOP' : 'LIMIT'} ${o.size} @ ${o.stopPrice ?? o.limitPrice}`); return { success: true, orderId: id }; } };
const fill = id => { const o = B.orders.find(x => x.id === id); B.orders = B.orders.filter(x => x.id !== id); const n = net(); setNet(n - Math.sign(n) * o.size); B.history.push({ ...o, status: 2, fillVolume: o.size }); B.log.push(`FILL ${o.stopPrice != null ? 'STOP' : 'LIMIT'} ${o.size} @ ${o.stopPrice ?? o.limitPrice}`); };
const fillEntry = (id, px) => { const o = B.orders.find(x => x.id === id); B.orders = B.orders.filter(x => x.id !== id); setNet(o.side === real.OrderSide.BUY ? o.size : -o.size, px ?? o.limitPrice); B.history.push({ ...o, status: 2, fillVolume: o.size }); };
const { LiveStateMachine } = require(path.join(TREE, 'lib/liveStateMachine.js'));
let pass = 0, failN = 0; const ok = (c, n) => { if (c) { pass++; console.log('ok   ' + n); } else { failN++; console.log('FAIL ' + n); } };
let SF = 0;
function mk(extra = {}, file = null) { const journal = [], notif = [], logs = []; const stateFile = file || path.join(TMP, `ts21-${++SF}.json`);
  const sm = new LiveStateMachine({ token: 't', accountId: 1, contractId: 'C', pointValue: 2, tickSize: 0.25, log: m => logs.push(m), notify: (a, b) => notif.push(a + ' :: ' + b), journal: r => journal.push(r), stateFile,
    runnerTrailRule: { lockPts: 10, stepPts: 10 }, tp1FromFill: true, fillSlipGuard: { enabled: true, minPts: 4, frac: 0.25 }, entryStopFloorFn: () => ({ session: 'ny', pts: 40 }), entryStopFloorPlanFn: () => 40,
    entryControlCheck: () => false, entryQuantityCheck: () => true, pendingExpireMs: 300000, pendingCancelOnStopTouch: true, rc4KeepLimitOnRestart: true, rc4LimitExpiry: false, ...extra });
  Object.assign(sm, { sessionConfirmMs: 0, settleReadMs: 0 }); sm.trailRefPrice = async () => B.px;
  return { sm, journal, notif, logs, stateFile, rows: t => journal.filter(r => r.type === t), codes: () => journal.filter(r => r.type === 'trade_manage').map(r => r.code) }; }
const SW = { engine: 'r21', mode: 'live', legacySetups: 'off', trail: 'on' };
const rec = (o = {}) => ({ v21: true, setup: 'L2', kind: 'L2', dir: 1, signalBarT: Date.now() - 900000, closeAt: Date.now(), armT: Date.now(), h4Start: Date.now() - 3600000, h4End: Date.now() + 3600000, h4Open: 19950,
  entryLevel: { name: 'PDH', price: 20000 }, exitRule: 'level15', entryRef: 20000, stop: 19960, curStop: 19960, t1: 20030, t1Name: 'Asia High', t2: 20060, t2Name: 'PWH', t3: 20100, t3Name: 'MO', trailLevels: [20030, 20060, 20100],
  trailed: [], aligned: true, dirSource: 'p4h', legs: { leg1: 1, leg2: 1, runner: 1 }, last15T: null, lastBarT: null, switches: SW, ...o });
const stops = () => B.orders.filter(o => o.stopPrice != null), lims = () => B.orders.filter(o => o.limitPrice != null && !o.entry);
async function openLimit(x, r = rec()) { await x.sm.openEntry({ dir: r.dir, entryType: 'LIMIT', entryPrice: r.entryLevel.price, stopPrice: r.stop, target1: r.t1, target2: r.t2 ?? r.t1, source: 'reclaim4h', grade: r.setup, contracts: 3, leg1Size: 1, leg2Size: r.t2 != null ? 1 : 0, signalContext: { reclaim4h: r, journalId: 'J21' } }); }
// the executor's own rc21Pending, as shipped
const EXE = fs.readFileSync(path.join(TREE, 'live-executor.js'), 'utf8');
const i0 = EXE.indexOf('  async function rc21Pending('), i1 = EXE.indexOf('\n  }\n', i0);
const SRC = i0 >= 0 && i1 > i0 ? EXE.slice(i0, i1 + 4) : null;
const reclaim21Lib = require(path.join(TREE, 'lib/reclaim21.js'));
const CONFIG = { reclaim4h: { retestMaxMin: 60 } }, M15R = 900000;
function pendingFn(sm, logs) { return new Function('stateMachine', 'log', 'livePx', 'M15R', 'rc21Ctx', 'reclaim21Lib', 'CONFIG', SRC + '\nreturn rc21Pending;')(sm, m => logs.push(m), null, M15R, () => null, reclaim21Lib, CONFIG); }
const T0 = Date.now() - 1000;   // the signal close
const recM = (o = {}) => rec({ setup: 'L1', kind: 'L1', exitRule: 'open5', entryLevel: null, h4Open: 19990, entryRef: 20000, stop: 19960, curStop: 19960, closeAt: T0, armT: null, ...o });
async function openMarket(x, r = recM()) { await x.sm.openEntry({ dir: r.dir, entryType: 'MARKET', entryPrice: r.entryRef, stopPrice: r.stop, target1: r.t1, target2: r.t2 ?? r.t1, source: 'reclaim4h', grade: r.setup, contracts: 3, leg1Size: 1, leg2Size: r.t2 != null ? 1 : 0, signalContext: { reclaim4h: r, journalId: 'J23' } }); }
const D0 = { m1: [] }, MB = { marketableLimitBufferPoints: 2 };
(async () => {
  ok(!!SRC && /r\.armT == null/.test(SRC) && /60000/.test(SRC) && /'market-unfilled'/.test(SRC), '0 the shipped rc21Pending has the market-entry branch (armT null, 60 s, market-unfilled)');
  // 1 unfilled market entry: resting at +30 s and +59.9 s, cancelled at +60 s with a reclaim4h_cancel row market-unfilled
  { resetB(); const x = mk(MB); await openMarket(x); const e = B.orders.find(o => o.entry); const P = pendingFn(x.sm, x.logs);
    ok(x.sm.phase === 'PENDING_ENTRY' && e && e.type === real.OrderType.LIMIT && e.limitPrice === 20002 && e.size === 3, '1a the MARKET L1 goes out as a 3x marketable buy LIMIT @ 20002 (entry + 2) and does not fill');
    const r30 = await P(T0 + 30000, D0, []), r59 = await P(T0 + 59900, D0, []);
    ok(r30 === 'resting' && r59 === 'resting' && x.sm.phase === 'PENDING_ENTRY' && B.orders.some(o => o.id === e.id), '1b at +30 s and +59.9 s: kept (resting)');
    const r60 = await P(T0 + 60000, D0, []); const row = x.rows('reclaim4h_cancel')[0];
    ok(r60 === 'cancelled' && x.sm.phase === 'FLAT' && !B.orders.length && B.log.includes('cancel ' + e.id), '1c at +60 s: cancelled (verified), no order left, the machine FLAT');
    ok(row && row.reason === 'market-unfilled' && row.setupId === 'L1', `1d a reclaim4h_cancel row with reason market-unfilled (${row && row.reason})`);
    ok(x.logs.some(m => /the L1 market entry @ 20000 did not fill within 60 s of its close: cancelling it, not chased/.test(m)), '1e the log line says why');
    ok(!B.log.some(l => /^MARKET/.test(l)), '1f no market order chases it'); }
  // 2 a fill before 60 s is kept and managed: stop and TP1 placed, no cancel at +61 s
  { resetB(); const x = mk(MB); await openMarket(x); const e = B.orders.find(o => o.entry); const P = pendingFn(x.sm, x.logs);
    ok((await P(T0 + 20000, D0, [])) === 'resting', '2a +20 s: resting');
    fillEntry(e.id, 20001); await x.sm.tick();
    ok(x.sm.phase === 'LEG1_OPEN' && stops().length === 1 && stops()[0].size === 3 && lims().length === 1, '2b filled at +25 s: LEG1_OPEN, 3x stop and TP1 placed');
    const r61 = await P(T0 + 61000, D0, []);
    ok(r61 === null && x.sm.phase === 'LEG1_OPEN' && stops().length === 1 && lims().length === 1 && !x.rows('reclaim4h_cancel').length, '2c +61 s: nothing cancelled, the trade and its orders kept'); }
  // 3 the fill lands just before the 60 s cancel (not yet seen by a tick): the verified cancel finds the fill, the fill wins
  { resetB(); const x = mk(MB); await openMarket(x); const e = B.orders.find(o => o.entry); const P = pendingFn(x.sm, x.logs);
    fillEntry(e.id, 20001); const r = await P(T0 + 60500, D0, []);
    ok(r === 'filled' && x.sm.phase === 'LEG1_OPEN' && stops().length === 1 && stops()[0].size === 3 && lims().length === 1 && x.codes().includes('ENTRY_FILLED') && !x.rows('reclaim4h_cancel').length, `3 filled during the cancel: the fill wins (${r}), LEG1_OPEN with its 3x stop and TP1, no cancel row`); }
  // 4 restart while the unfilled market entry rests: the record (armT null, closeAt) is kept, and the 60 s cancel still applies after the restart
  { resetB(); const x = mk(MB); await openMarket(x); const y = mk(MB, x.stateFile); await y.sm.recoverSavedPendingEntry();
    ok(y.sm.phase === 'PENDING_ENTRY' && y.sm.rc4 && y.sm.rc4.armT == null && y.sm.rc4.closeAt === T0, '4a restart: the pending market entry and its record restored (armT null, closeAt kept)');
    const P = pendingFn(y.sm, y.logs); const r = await P(T0 + 90000, D0, []);
    ok(r === 'cancelled' && y.sm.phase === 'FLAT' && !B.orders.length && (y.rows('reclaim4h_cancel')[0] || {}).reason === 'market-unfilled', '4b +90 s after the restart: cancelled, market-unfilled'); }
  // 5 the resting L2 LIMIT (armT set) is untouched by the 60 s rule: still resting at +10 min when no spec rule applies
  { resetB(); const x = mk(); const r0 = rec({ closeAt: T0, armT: T0 }); await openLimit(x, r0); const P = pendingFn(x.sm, x.logs);
    const r = await P(T0 + 600000, D0, []);
    ok(r === 'resting' && x.sm.phase === 'PENDING_ENTRY' && B.orders.some(o => o.entry) && !x.rows('reclaim4h_cancel').length, `5 an L2 limit at +10 min: still resting (the 60 s rule is for market entries only; got ${r})`); }
  // 6 a resting L2 limit still gets its spec cancels (next level reached)
  { resetB(); const x = mk(); const r0 = rec({ closeAt: T0, armT: T0 }); await openLimit(x, r0); const P = pendingFn(x.sm, x.logs);
    const r = await P(T0 + 600000, { m1: [{ t: T0 + 120000, o: 20010, h: 20031, l: 20005, c: 20020 }] }, []);
    ok(r === 'cancelled' && (x.rows('reclaim4h_cancel')[0] || {}).reason === 'next-level', '6 an L2 limit whose next level is reached: next-level cancel as in r2.2'); }
  // 7 not a reclaim trade / not pending: nothing
  { resetB(); const x = mk(MB); const P = pendingFn(x.sm, x.logs); ok((await P(T0 + 61000, D0, [])) === null && !B.log.length, '7 flat: rc21Pending does nothing'); }
  console.log(`\n${pass} passed, ${failN} failed`); process.exit(failN ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(2); });
