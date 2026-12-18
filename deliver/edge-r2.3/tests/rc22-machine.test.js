'use strict';
// edge r2.2: rc21-machine.test.js + r2.2 cases (8: a resting limit yields to a market setup; 9: the trail in LEG3_OPEN; 10: TP1 while down; 11: the retest limit).
// edge r2.1: the real LiveStateMachine with r2.1 reclaim trades (resting L2 limit, 3 legs with TP1/TP2/TP3, the trail, the level-failed exit, restarts)
// against a stateful stub broker. node rc21-machine.test.js <tree> <tmpdir>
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
async function openLimit(x, r = rec()) { await x.sm.openEntry({ dir: r.dir, entryType: 'LIMIT', entryPrice: r.entryLevel.price, stopPrice: r.stop, target1: r.t1, target2: r.t2 ?? r.t1, source: 'reclaim4h', grade: r.setup, contracts: 3, leg1Size: 1, leg2Size: r.t2 != null ? 1 : 0, signalContext: { reclaim4h: r, journalId: 'J21' } }); }
const stops = () => B.orders.filter(o => o.stopPrice != null), lims = () => B.orders.filter(o => o.limitPrice != null && !o.entry);
(async () => {
  // 1 the L2 limit rests AT the level; the pending timer and the stop / TP1-touch rules do not pull it; one ack counted
  { resetB(); const x = mk(); const a0 = x.sm.entryAcks || 0; await openLimit(x);
    const e = B.orders.find(o => o.entry);
    ok(x.sm.phase === 'PENDING_ENTRY' && e && e.limitPrice === 20000 && e.size === 3 && (x.sm.entryAcks || 0) === a0 + 1, '1a L2: a 3x buy LIMIT rests AT the level 20000; the acknowledged-entry counter moved');
    x.sm.entrySignalTime = Date.now() - 3600000; x.sm.notePendingBars([{ t: Date.now() - 60000, o: 20031, h: 20040, l: 20029, c: 20035 }]); await x.sm.tick();
    ok(x.sm.phase === 'PENDING_ENTRY' && B.orders.some(o => o.entry) && !x.codes().includes('ENTRY_EXPIRED'), '1b the 5-min pending timer and the old TP1-touch rule do not cancel it (r2.1 has its own rules)');
    // fill at the level -> stop 3x at the acceptance-candle stop, TP1 1x
    fillEntry(e.id, 20000); await x.sm.tick();
    ok(x.sm.phase === 'LEG1_OPEN' && stops().length === 1 && stops()[0].stopPrice === 19960 && stops()[0].size === 3 && lims().length === 1 && lims()[0].limitPrice === 20030 && lims()[0].size === 1, '1c filled at 20000: stop 3x @ 19960, TP1 1x @ 20030');
    // trail before TP1 (a 15m close beyond a level): the 3x stop moves, the audit keeps it
    const tr = await x.sm.rc4TrailTo(19999, 20035);
    ok(tr === 'ok' && stops().length === 1 && stops()[0].stopPrice === 19999 && x.sm.stopPriceIntended === 19999 && x.sm.rc4.curStop === 19999, '1d trail before TP1: the 3x stop is replaced at 19999 (verified replace)');
    await x.sm.auditStopLadder(20035); ok(stops().length === 1 && stops()[0].stopPrice === 19999, '1e the stop-ladder audit keeps the trailed stop');
    ok((await x.sm.rc4TrailTo(19990, 20035)) === 'noop' && stops()[0].stopPrice === 19999, '1f the trail never loosens');
    // TP1: NO break-even - legs 2 and 3 keep the trailed stop; TP2 and TP3 limits
    fill(lims()[0].id); await x.sm.tick();
    const s2 = stops(), l2 = lims();
    ok(x.sm.phase === 'LEG23_OPEN' && s2.length === 2 && s2.every(o => o.stopPrice === 19999 && o.size === 1) && l2.map(o => o.limitPrice).sort().join() === '20060,20100' && x.sm.leg3TargetOrderId != null, '1g TP1 filled: leg 2 and leg 3 keep the stop 19999 (no break-even), TP2 20060 and TP3 20100 rest');
    ok(x.notif.some(n => /^Target 1 hit :: 1x closed @ 20030\.00 \(T1\)\. The other 2x keep the stop @ 19999\.00/.test(n)), '1h the TP1 push says the stop stays (no break-even text)');
    await x.sm.auditStopLadder(20035); ok(stops().every(o => o.stopPrice === 19999), '1i the audit does not move legs 2 / 3 to break-even');
    const tr2 = await x.sm.rc4TrailTo(20029, 20062); ok(tr2 === 'ok' && stops().length === 2 && stops().every(o => o.stopPrice === 20029), '1j trail after TP1: both leg stops move to 20029');
    // TP2 then TP3: flat, one exit row T1+T2+T3, the leftover leg-3 stop cancelled
    fill(lims().find(o => o.limitPrice === 20060).id); await x.sm.tick();
    ok(x.sm.phase === 'LEG23_OPEN' && x.sm.stopOrderId === null && stops().length === 1 && lims().length === 1, '1k TP2 filled: leg 2 closed (its stop cancelled), leg 3 and TP3 remain');
    fill(lims()[0].id); await x.sm.tick(); const ex = x.rows('reclaim4h_exit')[0];
    ok(x.sm.phase === 'FLAT' && B.orders.length === 0 && ex && ex.exitReason === 'T1+T2+T3' && ex.setupId === 'L2' && ex.levelPrice === 20000 && ex.t3 === 20100 && ex.finalStop === 20029 && ex.trailed.join() === '19999,20029' && ex.aligned === true && ex.switches.engine === 'r21', '1l TP3 filled: flat, no order left, exit row T1+T2+T3 with setup, level, T3, trail history, aligned, switches'); }
  // 2 the reclaim cancel rules: verified cancel + a reclaim4h_cancel row; a fill during the cancel wins
  { resetB(); const x = mk(); await openLimit(x); const r = await x.sm.cancelPendingRc4('next-level'); const row = x.rows('reclaim4h_cancel')[0];
    ok(r === 'cancelled' && x.sm.phase === 'FLAT' && B.orders.length === 0 && row && row.reason === 'next-level' && row.setupId === 'L2' && row.levelPrice === 20000 && row.switches.engine === 'r21', '2a next level reached: the limit is cancelled (verified) with a reclaim4h_cancel row (reason, setup, level, switches)'); }
  { resetB(); const x = mk(); await openLimit(x); const e = B.orders.find(o => o.entry); fillEntry(e.id, 20000); const r = await x.sm.cancelPendingRc4('flip');
    ok(x.sm.phase === 'LEG1_OPEN' && stops().length === 1 && stops()[0].stopPrice === 19960 && !x.rows('reclaim4h_cancel').length, '2b the limit filled before the flip cancel: the fill wins, the trade is protected'); }
  { resetB(); const x = mk({ blackoutFn: () => 'morning hold' }); await openLimit(x);
    ok(x.sm.phase === 'FLAT' && !B.orders.length, '2c an entry window at the send: the limit is not placed (existing time-window rule)'); }
  { resetB(); let w = null; const x = mk({ blackoutFn: () => w }); await openLimit(x); w = 'session close'; await x.sm.tick(); const row = x.rows('reclaim4h_cancel')[0];
    ok(x.sm.phase === 'FLAT' && !B.orders.length && row && /session close/.test(row.reason), '2d an entry window starts: the existing blackout cancel pulls the limit; the reclaim cancel row is written'); }
  // 3 restart while the limit rests: kept (switch on) / cancelled (switch off)
  { resetB(); const x = mk(); await openLimit(x); const y = mk({}, x.stateFile); const out = await y.sm.recoverSavedPendingEntry();
    ok(y.sm.phase === 'PENDING_ENTRY' && B.orders.some(o => o.entry) && y.codes().includes('STARTUP_RECLAIM_LIMIT_KEPT') && y.sm.rc4 && y.sm.rc4.setup === 'L2', '3a restart with a resting L2 limit: kept (keepLimitOnRestart on), the record restored');
    const e = B.orders.find(o => o.entry); fillEntry(e.id, 20000); await y.sm.tick();
    ok(y.sm.phase === 'LEG1_OPEN' && stops()[0].stopPrice === 19960 && lims()[0].limitPrice === 20030, '3b ... and its later fill is managed as usual (stop, TP1)'); }
  { resetB(); const x = mk(); await openLimit(x); const y = mk({ rc4KeepLimitOnRestart: false }, x.stateFile); await y.sm.recoverSavedPendingEntry();
    ok(y.sm.phase === 'FLAT' && !B.orders.length, '3c keepLimitOnRestart off: the restored limit is cancelled at startup (r2.0 rule)'); }
  // 4 restart in each leg phase: LEG1 (trailed stop), LEG23 after TP1 (TP2 + TP3 + stops at the trailed stop), after TP2 (leg 3 + TP3)
  { resetB(); const x = mk(); await openLimit(x); fillEntry(B.orders.find(o => o.entry).id, 20000); await x.sm.tick(); await x.sm.rc4TrailTo(19990, 20010);
    const y = mk({}, x.stateFile); const r = await y.sm.restoreFromState(B.pos);
    ok(r.ok && y.sm.phase === 'LEG1_OPEN' && y.sm.rc4.curStop === 19990 && stops().length === 1 && stops()[0].stopPrice === 19990 && lims().length === 1, '4a restart in LEG1: resumed with the trailed stop 19990 and TP1');
    fill(lims()[0].id); await y.sm.tick();
    const z = mk({}, x.stateFile); const r2 = await z.sm.restoreFromState(B.pos);
    ok(r2.ok && z.sm.phase === 'LEG23_OPEN' && stops().length === 2 && stops().every(o => o.stopPrice === 19990) && lims().map(o => o.limitPrice).sort().join() === '20060,20100' && z.sm.leg3TargetOrderId != null, '4b restart after TP1: both leg stops (19990, no break-even), TP2 and TP3 kept');
    fill(lims().find(o => o.limitPrice === 20060).id); await z.sm.tick();
    const q = mk({}, x.stateFile); const r3 = await q.sm.restoreFromState(B.pos);
    ok(r3.ok && q.sm.phase === 'LEG23_OPEN' && stops().length === 1 && stops()[0].stopPrice === 19990 && lims().length === 1 && lims()[0].limitPrice === 20100, '4c restart after TP2: leg 3 stop and TP3 kept');
    B.orders = B.orders.filter(o => o.limitPrice == null);   // TP3 lost at the broker while down: restore re-places it
    const q2 = mk({}, x.stateFile); const r4 = await q2.sm.restoreFromState(B.pos);
    ok(r4.ok && lims().length === 1 && lims()[0].limitPrice === 20100, '4d a missing TP3 is re-placed on restore'); }
  // 5 no T3 / no T2: the runner(s) ride on the trailed stop; a stop fill closes them
  { resetB(); const x = mk(); await openLimit(x, rec({ t3: null, t3Name: null })); fillEntry(B.orders.find(o => o.entry).id, 20000); await x.sm.tick(); fill(lims()[0].id); await x.sm.tick();
    ok(lims().length === 1 && lims()[0].limitPrice === 20060 && x.sm.leg3TargetOrderId === null && stops().length === 2, '5a no T3: after TP1 only TP2 rests; leg 3 rides on its stop');
    fill(stops().find(o => o.id === x.sm.leg3StopOrderId).id); await x.sm.tick();
    ok(x.sm.phase === 'LEG23_OPEN' && x.sm.leg3StopOrderId === null && x.sm.stopOrderId != null, '5b leg 3 stopped: leg 2 keeps running'); }
  { resetB(); const x = mk(); await openLimit(x, rec({ t2: null, t2Name: null, t3: null, t3Name: null, legs: { leg1: 1, leg2: 0, runner: 2 } })); fillEntry(B.orders.find(o => o.entry).id, 20000); await x.sm.tick(); fill(lims()[0].id); await x.sm.tick();
    ok(x.sm.phase === 'LEG23_OPEN' && lims().length === 0 && stops().length === 1 && stops()[0].size === 2 && stops()[0].stopPrice === 19960, '5c no T2: after TP1 the other 2 ride on one stop (no break-even)'); }
  // 6 the level-failed early exit and the session close; no 4H-close exit is ever started by the machine itself
  { resetB(); const x = mk(); await openLimit(x); fillEntry(B.orders.find(o => o.entry).id, 20000); await x.sm.tick(); B.fillPx = 19990;
    const r = await x.sm.sessionFlatten('a 15m close at 19985 back through PDH 20000', 'level-failed'); await x.sm.tick(); const fl = x.rows('reclaim4h_flatten')[0], ex = x.rows('reclaim4h_exit')[0];
    ok(r === 'sent' && net() === 0 && x.codes().includes('LEVEL_FAILED_EXIT') && fl && fl.kind === 'level-failed' && fl.switches.engine === 'r21' && ex && ex.exitReason === 'level-failed' && x.sm.phase === 'FLAT' && !B.orders.length, '6a level-failed: verified exit, labelled rows (flatten with switches, exit level-failed), nothing left'); }
  { resetB(); const x = mk(); await openLimit(x); fillEntry(B.orders.find(o => o.entry).id, 20000); await x.sm.tick(); fill(lims()[0].id); await x.sm.tick();
    const r = await x.sm.sessionFlatten('session close', 'session'); await x.sm.tick(); const ex = x.rows('reclaim4h_exit')[0];
    ok(r === 'sent' && net() === 0 && !B.orders.length && ex && /^T1\+/.test(ex.exitReason), '6b the session-close flatten after TP1 cancels TP2, TP3 and both stops (no order left)'); }
  // 7 an r2.0 trade is unchanged (break-even at TP1, no TP3)
  { resetB(); const x = mk({ rc4KeepLimitOnRestart: false, rc4LimitExpiry: true }); B.fillPx = 20003;
    const r0 = { kind: 'A', dir: 1, signalBarT: Date.now() - 300000, h4Start: Date.now() - 3600000, h4End: Date.now() + 3600000, h4Open: 19990, stop: 19980, t1: 20030, t1Name: 'PDH', t2: 20060, t2Name: 'X', legs: { leg1: 1, leg2: 1, runner: 1 }, switches: {} };
    await x.sm.openEntry({ dir: 1, entryType: 'MARKET', entryPrice: 20000, stopPrice: 19980, target1: 20030, target2: 20060, source: 'reclaim4h', grade: 'A', contracts: 3, leg1Size: 1, leg2Size: 1, signalContext: { reclaim4h: r0, journalId: 'J0' } }); await x.sm.tick();
    fill(lims()[0].id); await x.sm.tick();
    ok(stops().every(o => o.stopPrice === 20003) && x.sm.leg3TargetOrderId === null, '7 an r2.0 reclaim trade still moves to break-even at TP1 and has no TP3'); }

  // 8 r2.2 (r2.1 review SHOULD 1): the executor cancels a resting L2 limit (verified) when a market setup is taken; then the market entry opens
  { resetB(); const x = mk(); await openLimit(x); const r = await x.sm.cancelPendingRc4('yield to L1'); const row = x.rows('reclaim4h_cancel')[0];
    ok(r === 'cancelled' && x.sm.phase === 'FLAT' && B.orders.length === 0 && row && row.reason === 'yield to L1', '8a yield: the resting L2 limit is cancelled (verified unfilled) with a reclaim4h_cancel row "yield to L1"');
    B.fillPx = 20005; const r1 = rec({ setup: 'L1', kind: 'L1', exitRule: 'open5', entryLevel: { name: '4H Open', price: 19990 }, entryRef: 20005, stop: 19970, curStop: 19970, armT: null });
    await x.sm.openEntry({ dir: 1, entryType: 'MARKET', entryPrice: 20005, stopPrice: 19970, target1: 20030, target2: 20060, source: 'reclaim4h', grade: 'L1', contracts: 3, leg1Size: 1, leg2Size: 1, signalContext: { reclaim4h: r1, journalId: 'J22' } }); await x.sm.tick();
    ok(x.sm.phase === 'LEG1_OPEN' && net() === 3 && stops().length === 1 && x.sm.rc4 && x.sm.rc4.setup === 'L1', '8b the L1 market entry then opens normally (3 long, one stop)'); }
  { resetB(); const x = mk(); await openLimit(x); const e = B.orders.find(o => o.entry); fillEntry(e.id, 20000); const r = await x.sm.cancelPendingRc4('yield to L1');
    ok(x.sm.phase === 'LEG1_OPEN' && !x.rows('reclaim4h_cancel').length, '8c the limit filled before the yield cancel: the fill wins (the executor then skips the market signal as in-position)'); }
  // 9 r2.2 (r2.1 review NIT): the trail also moves the runner stop when the trade is in LEG3_OPEN (the runner alone on stopOrderId: a restored / r2.0-style phase)
  { resetB(); const x = mk(); await openLimit(x, rec({ t2: null, t2Name: null, t3: null, t3Name: null, legs: { leg1: 1, leg2: 0, runner: 2 } })); fillEntry(B.orders.find(o => o.entry).id, 20000); await x.sm.tick(); fill(lims()[0].id); await x.sm.tick();
    const st = stops()[0]; x.sm.phase = 'LEG3_OPEN'; x.sm.stopOrderId = st.id; x.sm.leg3StopOrderId = null;
    const tr = await x.sm.rc4TrailTo(20029, 20040);
    ok(tr === 'ok' && stops().length === 1 && stops()[0].stopPrice === 20029 && stops()[0].size === 2 && x.sm.rc4.curStop === 20029, '9 LEG3_OPEN: the trail replaces the 2-lot runner stop 19960 -> 20029 (r2.1 returned noop here)'); }
  // 10 r2.2 (found by the builder's rig smoke): the bot is down while TP1 fills; on restart the reclaim trade is resumed (not adopted as a foreign position) and TP1 is processed
  { resetB(); const x = mk(); await openLimit(x); fillEntry(B.orders.find(o => o.entry).id, 20000); await x.sm.tick();
    fill(lims()[0].id);   // TP1 fills while the bot is down
    const y = mk({}, x.stateFile); const r = await y.sm.restoreFromState(B.pos); await y.sm.tick(); await y.sm.tick();
    ok(r.ok && y.sm.phase === 'LEG23_OPEN' && net() === 2 && stops().length === 2 && stops().every(o => o.stopPrice === 19960) && lims().map(o => o.limitPrice).sort().join() === '20060,20100' && y.sm.rc4 && y.sm.rc4.setup === 'L2',
      `10 TP1 filled while down: resumed (${r.ok ? 'ok' : r.why}), then LEG23 with both leg stops at 19960 (no break-even), TP2 20060 and TP3 20100 (phase ${y.sm.phase}, stops ${stops().map(o => o.size + '@' + o.stopPrice)}, limits ${lims().map(o => o.limitPrice)})`); }
  // 11 r2.2 full-stop fixes (Mac 12/17 "Both"): the retest limit (an L4 at the swept level + 3, an L1 at the 4H open + 3) in the real machine
  const openRetest = async (x, r) => x.sm.openEntry({ dir: r.dir, entryType: 'LIMIT', entryPrice: r.entryRef, stopPrice: r.stop, target1: r.t1, target2: r.t2 ?? r.t1, source: 'reclaim4h', grade: r.setup, contracts: 3, leg1Size: 1, leg2Size: 1, signalContext: { reclaim4h: r, journalId: 'J23' } });
  const rtL4 = () => rec({ setup: 'L4', kind: 'L4', entryLevel: { name: 'PDL', price: 19997 }, entryRef: 20000, stop: 19980, curStop: 19980, retest: { from: 20012, levelPrice: 19997, offset: 3, expireAt: Date.now() + 3600000 } });
  { resetB(); const x = mk(); await openRetest(x, rtL4()); const e = B.orders.find(o => o.entry);
    ok(x.sm.phase === 'PENDING_ENTRY' && e && e.limitPrice === 20000 && e.size === 3, '11a L4 retest: a 3x buy LIMIT rests at 20000 (the swept level 19997 + 3), not a market order at the close 20012');
    const r = await x.sm.cancelPendingRc4('expired'); const row = x.rows('reclaim4h_cancel')[0];
    ok(r === 'cancelled' && x.sm.phase === 'FLAT' && !B.orders.length && row && row.reason === 'expired' && row.limitPrice === 20000 && row.retest && row.retest.levelPrice === 19997 && row.levelPrice === 19997, '11b no retest in 60 min: cancelled (verified) with a reclaim4h_cancel row "expired" carrying the limit price and the retest');
    ok(x.journal.some(j => j.type === 'trade_manage' && /limit at 20000 was cancelled \(expired\)/.test(j.text || j.manageText || JSON.stringify(j))), '11c the cancel text names the limit price 20000, not the level'); }
  { resetB(); const x = mk(); const r0 = rtL4(); await openRetest(x, r0); const y = mk({}, x.stateFile); await y.sm.recoverSavedPendingEntry();
    ok(y.sm.phase === 'PENDING_ENTRY' && y.sm.rc4 && y.sm.rc4.retest && y.sm.rc4.retest.expireAt === r0.retest.expireAt && y.sm.rc4.entryRef === 20000, '11d restart while the retest limit rests: kept, with the same expiry time (the 60 min do not restart)');
    fillEntry(B.orders.find(o => o.entry).id, 20000); await y.sm.tick();
    ok(y.sm.phase === 'LEG1_OPEN' && stops().length === 1 && stops()[0].stopPrice === 19980 && lims()[0].limitPrice === 20030, '11e its fill at 20000: stop 19980 and TP1 20030 as at the close'); }
  { resetB(); const x = mk(); const r1 = rec({ setup: 'L1', kind: 'L1', exitRule: 'open5', entryLevel: null, h4Open: 19997, entryRef: 20000, stop: 19970, curStop: 19970, retest: { from: 20020, levelPrice: 19997, offset: 3, expireAt: Date.now() + 3600000 } });
    await openRetest(x, r1); const r = await x.sm.cancelPendingRc4('next-level'); const row = x.rows('reclaim4h_cancel')[0];
    ok(r === 'cancelled' && row && row.reason === 'next-level' && row.levelPrice === null && row.limitPrice === 20000, '11f L1 retest (no entry level, the 4H open): the next-level cancel works, row level null, limit 20000'); }
  console.log(`\n${pass} passed, ${failN} failed`); process.exit(failN ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(2); });
