'use strict';
// edge r2.2.1: the three reviewer-found safety fixes (witness22), on the real LiveStateMachine against a stateful stub broker (harness of rc22-machine.test.js).
//   A  level-failed exit, every market attempt rejected: stop/TP put back, HALT + alert, no throw (r2.2: _exitTitle() undefined -> .toLowerCase() threw)
//   B  level-failed exit, the market reply lost: one send only (never repeated after the halt), HALT + alert
//   C  one false-flat read while our stop works (LEG1 / LEG23 / FLATTENING / flattenNow): nothing cancelled, no stop-out booked, no push
//   D  flat reads: a real stop-out (stop gone) books at once; two consecutive flat reads with the stop still listed act on the second (as r2.2)
//   E  control: the reclaim-failed exit, rejected 3x, is unchanged (same sends, put-backs, halt)
//   F  startup with a reclaim limit kept on purpose: no STARTUP_ENTRY_UNRESOLVED row or push; an unresolved startup cancel still reports
// node r221-safety.test.js <tree> <tmpdir>
const path = require('path'), fs = require('fs');
const [TREE, TMP] = process.argv.slice(2).map(p => path.resolve(p)); fs.mkdirSync(TMP, { recursive: true });
const B = {}; function resetB() { Object.assign(B, { pos: null, orders: [], nextId: 100, log: [], history: [], px: 20000, mkt: 'fill', ffNext: 0, cancelFail: false }); } resetB();
const net = () => B.pos ? (B.pos.type === 1 ? B.pos.size : -B.pos.size) : 0;
const setNet = (n, avg) => { B.pos = n === 0 ? null : { contractId: 'C', size: Math.abs(n), type: n > 0 ? 1 : 2, averagePrice: avg ?? (B.pos ? B.pos.averagePrice : B.px) }; };
const lo = require.resolve(path.join(TREE, 'lib/liveOrders.js')), real = require(lo);
require.cache[lo].exports = { ...real,
  getOpenPosition: async () => { if (B.ffNext > 0 && B.pos) { B.ffNext--; B.log.push('FALSE-FLAT read'); return null; } return B.pos ? { ...B.pos } : null; },
  getOpenOrders: async () => B.orders.map(o => ({ ...o, contractId: 'C' })),
  getEntryOrder: async (t, a, c, id) => { const h = B.history.find(o => String(o.id) === String(id)); return h ? { ...h } : { id, status: 1, fillVolume: 0 }; },
  searchOrdersSince: async () => B.history.map(o => ({ ...o, contractId: 'C' })),
  cancelOrder: async (t, a, id) => { B.log.push('cancel ' + id); if (B.cancelFail) throw new Error('cancel failed (stub)'); const o = B.orders.find(x => x.id === id); B.orders = B.orders.filter(x => x.id !== id); if (o) B.history.push({ ...o, status: 3, fillVolume: 0 }); return !!o; },
  placeOrder: async (t, o, opts) => { if (opts && opts.preSubmit && !opts.preSubmit()) { const e = new Error('blocked'); e.alignmentBlocked = true; throw e; }
    const id = B.nextId++;
    if (o.type === real.OrderType.MARKET) { B.log.push(`MARKET ${o.side === real.OrderSide.BUY ? 'BUY' : 'SELL'} ${o.size} (${B.mkt})`);
      if (B.mkt === 'reject') { const e = new Error('Order/place failed: rejected (stub)'); e.orderRejected = true; throw e; }
      if (B.mkt === 'lost') { B.orders.push({ id, size: o.size, type: 2, side: o.side }); throw new Error('The operation was aborted due to timeout (stub)'); }   // accepted, reply lost, still working
      const signed = o.side === real.OrderSide.BUY ? o.size : -o.size; B.history.push({ id, type: 2, side: o.side, size: o.size, status: 2, fillVolume: o.size }); setNet(net() + signed); return { success: true, orderId: id }; }
    B.orders.push({ id, size: o.size, stopPrice: o.stopPrice, limitPrice: o.limitPrice, type: o.type, side: o.side, entry: net() === 0 && !B.orders.length }); B.log.push(`REST ${o.type === real.OrderType.STOP ? 'STOP' : 'LIMIT'} ${o.size} @ ${o.stopPrice ?? o.limitPrice}`); return { success: true, orderId: id }; } };
const fill = id => { const o = B.orders.find(x => x.id === id); B.orders = B.orders.filter(x => x.id !== id); const n = net(); setNet(n - Math.sign(n) * o.size); B.history.push({ ...o, status: 2, fillVolume: o.size }); B.log.push(`FILL ${o.stopPrice != null ? 'STOP' : 'LIMIT'} ${o.size} @ ${o.stopPrice ?? o.limitPrice}`); };
const fillEntry = (id, px) => { const o = B.orders.find(x => x.id === id); B.orders = B.orders.filter(x => x.id !== id); setNet(o.side === real.OrderSide.BUY ? o.size : -o.size, px ?? o.limitPrice); B.history.push({ ...o, status: 2, fillVolume: o.size }); };
const { LiveStateMachine } = require(path.join(TREE, 'lib/liveStateMachine.js'));
let pass = 0, failN = 0; const ok = (c, n) => { if (c) { pass++; console.log('ok   ' + n); } else { failN++; console.log('FAIL ' + n); } };
let SF = 0;
function mk(extra = {}, file = null) { const journal = [], notif = [], logs = []; const stateFile = file || path.join(TMP, `s221-${++SF}.json`);
  const sm = new LiveStateMachine({ token: 't', accountId: 1, contractId: 'C', pointValue: 2, tickSize: 0.25, log: m => logs.push(m), notify: (a, b, o) => notif.push({ title: a, body: b, prio: o && o.priority }), journal: r => journal.push(r), stateFile,
    runnerTrailRule: { lockPts: 10, stepPts: 10 }, tp1FromFill: true, fillSlipGuard: { enabled: true, minPts: 4, frac: 0.25 }, entryStopFloorFn: () => ({ session: 'ny', pts: 40 }), entryStopFloorPlanFn: () => 40,
    entryControlCheck: () => false, entryQuantityCheck: () => true, pendingExpireMs: 300000, pendingCancelOnStopTouch: true, rc4KeepLimitOnRestart: true, rc4LimitExpiry: false, ...extra });
  Object.assign(sm, { sessionConfirmMs: 0, settleReadMs: 0 }); sm.trailRefPrice = async () => B.px;
  return { sm, journal, notif, logs, stateFile, codes: () => journal.filter(r => r.type === 'trade_manage').map(r => r.code) }; }
const SW = { engine: 'r21', mode: 'live', legacySetups: 'off', trail: 'on' };
const rec = (o = {}) => ({ v21: true, setup: 'L2', kind: 'L2', dir: 1, signalBarT: Date.now() - 900000, closeAt: Date.now(), armT: Date.now(), h4Start: Date.now() - 3600000, h4End: Date.now() + 3600000, h4Open: 19950,
  entryLevel: { name: 'PDH', price: 20000 }, exitRule: 'level15', entryRef: 20000, stop: 19960, curStop: 19960, t1: 20030, t1Name: 'Asia High', t2: 20060, t2Name: 'PWH', t3: 20100, t3Name: 'MO', trailLevels: [20030, 20060, 20100],
  trailed: [], aligned: true, dirSource: 'p4h', legs: { leg1: 1, leg2: 1, runner: 1 }, last15T: null, lastBarT: null, switches: SW, ...o });
async function openLimit(x, r = rec()) { await x.sm.openEntry({ dir: r.dir, entryType: 'LIMIT', entryPrice: r.entryLevel.price, stopPrice: r.stop, target1: r.t1, target2: r.t2 ?? r.t1, source: 'reclaim4h', grade: r.setup, contracts: 3, leg1Size: 1, leg2Size: r.t2 != null ? 1 : 0, signalContext: { reclaim4h: r, journalId: 'J221' } }); }
async function open3(x) { await openLimit(x); fillEntry(B.orders.find(o => o.entry).id, 20000); await x.sm.tick(); }
const stops = () => B.orders.filter(o => o.stopPrice != null), lims = () => B.orders.filter(o => o.limitPrice != null && !o.entry);
const mkts = () => B.log.filter(l => l.startsWith('MARKET')).length, cancels = () => B.log.filter(l => l.startsWith('cancel')).length;
async function tryit(f) { try { return { r: await f() }; } catch (e) { return { err: e.constructor.name + ': ' + String(e.message).split('\n')[0] }; } }
async function drive(x, kind, n) { const out = []; for (let i = 0; i < n; i++) { const t = await tryit(() => { if (i) x.sm.exitRetryAt = 0; return x.sm.phase === 'FLATTENING' ? x.sm.tick() : x.sm.sessionFlatten('a 5m close back through the level', kind); }); out.push(t); if (t.err || x.sm.desynced) break; } return out; }
(async () => {
  // A level-failed, market rejected every time
  { resetB(); const x = mk(); await open3(x); B.log = []; B.mkt = 'reject'; const n0 = x.notif.length;
    const out = await drive(x, 'level-failed', 5); const halts = x.notif.slice(n0).filter(m => m.prio === 'urgent');
    ok(out.every(t => !t.err), 'A1 level-failed exit rejected: no call throws (' + out.map(t => t.err || t.r).join(' ; ') + ')');
    ok(x.sm.desynced === true && x.codes().includes('EXIT_HALT') && mkts() === 3, 'A2 ... HALT after the cap of 3 market sends');
    ok(stops().length === 1 && stops()[0].size === 3 && stops()[0].stopPrice === 19960 && lims().some(o => o.limitPrice === 20030) && net() === 3, 'A3 ... the 3x stop and TP1 are back at the broker');
    ok(halts.some(m => /Level-failed exit/.test(m.title) && /FLATTEN IN TOPSTEPX/.test(m.title)), 'A4 ... one urgent alert names the level-failed exit: ' + (halts.map(m => m.title).join(' | ') || 'none'));
    const t = await tryit(() => x.sm.sessionFlatten('again', 'level-failed')), t2 = await tryit(() => x.sm.tick());
    ok(!t.err && !t2.err && mkts() === 3 && stops().length === 1, 'A5 ... after the halt: no throw, no further market send, the stop stays'); }
  // B level-failed, the market reply lost
  { resetB(); const x = mk(); await open3(x); B.log = []; B.mkt = 'lost'; const n0 = x.notif.length;
    const out = await drive(x, 'level-failed', 3);
    for (let i = 0; i < 3; i++) { out.push(await tryit(() => x.sm.sessionFlatten('again', 'level-failed'))); out.push(await tryit(() => x.sm.tick())); }
    ok(out.every(t => !t.err), 'B1 level-failed exit, reply lost: no call throws (' + out.map(t => t.err || t.r).join(' ; ') + ')');
    ok(mkts() === 1, 'B2 ... exactly one market send (never repeated while unknown or halted), sends=' + mkts());
    ok(x.sm.desynced === true && x.codes().includes('EXIT_OUTCOME_UNKNOWN') && x.codes().includes('EXIT_HALT'), 'B3 ... HALT');
    ok(x.notif.slice(n0).some(m => m.prio === 'urgent' && /Level-failed exit/.test(m.title)), 'B4 ... urgent alert names the level-failed exit'); }
  // C1 LEG1_OPEN: one false-flat read
  { resetB(); const x = mk(); await open3(x); B.log = []; const n0 = x.notif.length, s0 = stops().map(o => o.id).join(); B.ffNext = 1;
    const t = await tryit(() => x.sm.tick());
    ok(!t.err && x.sm.phase === 'LEG1_OPEN' && cancels() === 0 && stops().map(o => o.id).join() === s0 && lims().length === 1, 'C1a LEG1 false flat: nothing cancelled, phase kept');
    ok(!x.codes().includes('STOP_FILLED') && !x.sm.lastExit && x.notif.length === n0, 'C1b ... no stop-out booked, no push');
    ok(x.codes().filter(c => c === 'FLAT_READ_UNCONFIRMED').length === 1, 'C1c ... one FLAT_READ_UNCONFIRMED journal row');
    await x.sm.tick(); ok(x.sm.phase === 'LEG1_OPEN' && (x.sm._flatSeen || 0) === 0 && cancels() === 0, 'C1d ... the next true read: still LEG1_OPEN, the counter cleared');
    B.ffNext = 1; await x.sm.tick(); ok(x.sm.phase === 'LEG1_OPEN' && cancels() === 0, 'C1e ... a later single false flat (not consecutive) is again not trusted'); }
  // C2 LEG23_OPEN: one false-flat read after TP1
  { resetB(); const x = mk(); await open3(x); fill(lims()[0].id); await x.sm.tick(); const ph = x.sm.phase; B.log = []; const n0 = x.notif.length; B.ffNext = 1;
    await x.sm.tick();
    ok(ph === 'LEG23_OPEN' && x.sm.phase === 'LEG23_OPEN' && cancels() === 0 && stops().length === 2 && lims().length === 2 && x.notif.length === n0 && !x.codes().includes('POSITION_CLOSED'), 'C2 LEG23 false flat: both leg stops and TP2/TP3 kept, no close booked, no push'); }
  // C3 FLATTENING entered on zero reads (no market sent): a third false flat must not sweep the stops; the true read resumes the exit
  { resetB(); const x = mk(); await open3(x); B.log = []; B.ffNext = 2; const r = await x.sm.sessionFlatten('a 5m close back through the level', 'level-failed');
    const ph = x.sm.phase; B.ffNext = 1; await x.sm.tick();
    ok(r === 'sent' && ph === 'FLATTENING' && x.sm.phase === 'FLATTENING' && cancels() === 0 && stops().length === 1 && net() === 3, 'C3a FLATTENING on stale zeros + one more false flat: the stop is not swept, no reset');
    const r2 = await x.sm.sessionFlatten('a 5m close back through the level', 'level-failed'); await x.sm.tick();
    ok(net() === 0 && x.sm.phase === 'FLAT' && mkts() === 1 && !B.orders.length, 'C3b ... the next true read resumes the exit: one market send, flat, no order left (' + r2 + ')'); }
  // C4 flattenNow (phone / daily floor): one false flat must not reset over a live 3x
  { resetB(); const x = mk(); await open3(x); B.log = []; B.ffNext = 1; const r = await tryit(() => x.sm.flattenNow()); await x.sm.tick();
    ok(!r.err && mkts() === 1 && net() === 0 && x.sm.phase === 'FLAT' && !B.orders.length, 'C4 flattenNow on a false flat: goes on to the safe exit, the 3x is closed at market (' + (r.err || r.r) + ')'); }
  // D1 a real stop-out (stop filled, gone) books on the first flat read
  { resetB(); const x = mk(); await open3(x); B.log = []; const n0 = x.notif.length; fill(stops()[0].id); await x.sm.tick();
    ok(x.sm.phase === 'FLAT' && x.codes().includes('STOP_FILLED') && !x.codes().includes('FLAT_READ_UNCONFIRMED') && !B.orders.length && x.notif.slice(n0).some(m => m.title === 'Stopped out'), 'D1 real stop-out: booked at once, swept, one Stopped out push'); }
  // D2 the stop fills but the order list still shows it on the first read (lag): booked on the second consecutive flat read
  { resetB(); const x = mk(); await open3(x); B.log = []; const st = stops()[0]; setNet(0); B.history.push({ ...st, status: 2, fillVolume: 3 });
    await x.sm.tick(); const ph1 = x.sm.phase; await x.sm.tick();
    ok(ph1 === 'LEG1_OPEN' && x.sm.phase === 'FLAT' && x.codes().filter(c => c === 'STOP_FILLED').length === 1 && !B.orders.length, 'D2 flat twice with the stop still listed: nothing on the 1st read, normal stop-out booking on the 2nd'); }
  // E control: reclaim-failed rejected 3x
  { resetB(); const x = mk(); await open3(x); B.log = []; B.mkt = 'reject'; const out = await drive(x, 'reclaim-failed', 5);
    const c = x.codes(); ok(out.every(t => !t.err) && x.sm.desynced && mkts() === 3 && c.includes('RECLAIM_FAILED_EXIT') && c.filter(k => k === 'SESSION_FLATTEN_RETRY').length === 3 && c.includes('EXIT_HALT') && stops().length === 1 && stops()[0].stopPrice === 19960 && lims().some(o => o.limitPrice === 20030),
      'E reclaim-failed control: 3 rejected sends, stop + TP put back each time, HALT (as r2.2)'); }
  // F startup: kept reclaim limit -> no unresolved push; an unresolved startup cancel still reports
  { resetB(); const x = mk(); await openLimit(x); const y = mk({}, x.stateFile); const out = await y.sm.recoverSavedPendingEntry();
    ok(out.phase === 'PENDING_ENTRY' && y.codes().includes('STARTUP_RECLAIM_LIMIT_KEPT') && !y.codes().includes('STARTUP_ENTRY_UNRESOLVED') && !y.notif.some(m => /not confirmed cancelled/.test(m.title)), 'F1 restart with a kept reclaim limit: no STARTUP_ENTRY_UNRESOLVED row, no urgent push (' + y.notif.map(m => m.title).join(' | ') + ')'); }
  { resetB(); const x = mk(); await openLimit(x); B.cancelFail = true; const y = mk({ rc4KeepLimitOnRestart: false }, x.stateFile); const out = await y.sm.recoverSavedPendingEntry();
    ok(out.phase === 'PENDING_ENTRY' && y.codes().includes('STARTUP_ENTRY_UNRESOLVED') && y.notif.some(m => /not confirmed cancelled/.test(m.title) && m.prio === 'urgent'), 'F2 control: a startup cancel that is not confirmed still reports (row + urgent push)'); }
  console.log(`\n${pass} passed, ${failN} failed`); process.exit(failN ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(2); });
