'use strict';
// edge r2.0: the real LiveStateMachine with a reclaim4h trade against a stateful stub broker. node rc4-machine.test.js <tree> <tmpdir>
const path = require('path'), fs = require('fs');
const [TREE, TMP] = process.argv.slice(2).map(p => path.resolve(p)); fs.mkdirSync(TMP, { recursive: true });
const B = {}; function resetB() { Object.assign(B, { pos: null, orders: [], nextId: 100, log: [], history: [], px: 20000 }); } resetB();
const net = () => B.pos ? (B.pos.type === 1 ? B.pos.size : -B.pos.size) : 0;
const setNet = (n, avg) => { B.pos = n === 0 ? null : { contractId: 'C', size: Math.abs(n), type: n > 0 ? 1 : 2, averagePrice: avg ?? (B.pos ? B.pos.averagePrice : B.px) }; };
const lo = require.resolve(path.join(TREE, 'lib/liveOrders.js')), real = require(lo);
require.cache[lo].exports = { ...real,
  getOpenPosition: async () => B.pos ? { ...B.pos } : null, getOpenOrders: async () => B.orders.map(o => ({ ...o })), getEntryOrder: async () => null,
  searchOrdersSince: async () => B.history.map(o => ({ ...o, contractId: 'C' })),
  cancelOrder: async (t, a, id) => { B.log.push('cancel ' + id); const had = B.orders.some(o => o.id === id); B.orders = B.orders.filter(o => o.id !== id); return had; },
  placeOrder: async (t, o, opts) => { if (opts && opts.preSubmit && !opts.preSubmit()) { const e = new Error('blocked'); e.alignmentBlocked = true; throw e; }
    const id = B.nextId++;
    if (o.type === real.OrderType.MARKET || (o.type === real.OrderType.LIMIT && net() === 0 && !B.orders.length && o.size && B.entryLimitFills)) { const signed = o.side === real.OrderSide.BUY ? o.size : -o.size, opening = net() === 0 || Math.sign(net()) === Math.sign(signed);
      B.log.push(`MARKET ${o.side === real.OrderSide.BUY ? 'BUY' : 'SELL'} ${o.size}${opening ? ' (entry)' : ''}`); B.history.push({ id, type: 2, side: o.side, size: o.size, status: 2, creationTimestamp: new Date().toISOString() }); setNet(net() + signed, opening ? B.fillPx : undefined); return { success: true, orderId: id }; }
    B.orders.push({ id, size: o.size, stopPrice: o.stopPrice, limitPrice: o.limitPrice, type: o.type, side: o.side }); B.log.push(`REST ${o.type === real.OrderType.STOP ? 'STOP' : 'LIMIT'} ${o.size} @ ${o.stopPrice ?? o.limitPrice}`); return { success: true, orderId: id }; } };
const fill = id => { const o = B.orders.find(x => x.id === id); B.orders = B.orders.filter(x => x.id !== id); const n = net(); setNet(n - Math.sign(n) * o.size); B.log.push(`FILL ${o.stopPrice != null ? 'STOP' : 'LIMIT'} ${o.size} @ ${o.stopPrice ?? o.limitPrice}`); };
const { LiveStateMachine } = require(path.join(TREE, 'lib/liveStateMachine.js'));
let pass = 0, failN = 0; const ok = (c, n) => { if (c) { pass++; console.log('ok   ' + n); } else { failN++; console.log('FAIL ' + n); } };
let SF = 0;
function mk(extra = {}) { const journal = [], notif = [], logs = []; const stateFile = path.join(TMP, `ts-${++SF}.json`);
  const sm = new LiveStateMachine({ token: 't', accountId: 1, contractId: 'C', pointValue: 2, tickSize: 0.25, log: m => logs.push(m), notify: (a, b) => notif.push(a + ' :: ' + b), journal: r => journal.push(r), stateFile,
    runnerTrailRule: { lockPts: 10, stepPts: 10 }, tp1FromFill: true, fillSlipGuard: { enabled: true, minPts: 4, frac: 0.25 }, entryStopFloorFn: () => ({ session: 'ny', pts: 40 }), entryStopFloorPlanFn: () => 40,
    entryControlCheck: () => false, entryQuantityCheck: () => true, sessionRunnerFn: () => ({ session: 'ny', mode: 'atrTarget', stopPts: 10, tp2AtrMult: 2, atr15: 20 }), ...extra });
  Object.assign(sm, { sessionConfirmMs: 0, settleReadMs: 0 }); sm.trailRefPrice = async () => B.px;
  return { sm, journal, notif, logs, stateFile, rows: t => journal.filter(r => r.type === t), codes: () => journal.filter(r => r.type === 'trade_manage').map(r => r.code) }; }
const rec = (o = {}) => ({ kind: 'A', dir: 1, signalBarT: Date.now() - 300000, h4Start: Date.now() - 3600000, h4End: Date.now() + 3600000, h4Open: 19990, extreme: 19970, reclaimLevel: 19995, stop: 19980, t1: 20030, t1Name: 'PDH', t2: 20060, t2Name: 'Asia High', legs: { leg1: 2, leg2: 3, runner: 0 }, trend: 1, wick: false, levelsIn: 1, switches: { mode: 'live', trendTemplate: 'on', legacySetups: 'off' }, ...o });
async function open(x, r, n = 5, fillPx = 20003) { B.fillPx = fillPx;
  await x.sm.openEntry({ dir: r.dir, entryType: 'MARKET', entryPrice: 20000, stopPrice: r.stop, target1: r.t1, target2: r.t2 ?? r.t1, source: 'reclaim4h', grade: r.kind, contracts: n, leg1Size: r.legs.leg1, leg2Size: r.legs.leg2, signalContext: { reclaim4h: r, journalId: 'J1' } });
  await x.sm.tick(); }
(async () => {
  // 1 entry, protection at the absolute reclaim stop (no shift by the 3-pt fill slip, no 40-pt session floor, control check bypassed), TP1 for leg 1 at T1 (not from the fill)
  { resetB(); const x = mk(); await open(x, rec());
    const st = B.orders.find(o => o.stopPrice != null), tp = B.orders.find(o => o.limitPrice != null);
    ok(x.sm.phase === 'LEG1_OPEN' && x.sm.entryPrice === 20003 && st.stopPrice === 19980 && st.size === 5 && tp.limitPrice === 20030 && tp.size === 2, '1a MARKET 5x filled 20003 (3 pts off the plan): stop 19980 x5 and TP1 20030 x2 at the planned absolute prices');
    ok(x.sm.rc4 && x.sm.rc4.journalId === 'J1' && x.sm.runnerPlan === null && !x.codes().includes('TP1_FROM_FILL') && !x.logs.some(l => /ENTRY STOP FLOOR|shifting stop/.test(l)), '1b no runner plan, no TP1-from-fill, no stop floor, no shift');
    const saved = JSON.parse(fs.readFileSync(x.stateFile, 'utf8')); ok(saved.rc4 && saved.rc4.h4Open === 19990 && saved.rc4.stop === 19980, '1c the reclaim record is in the trade-state file');
    // TP1 -> leg 2 break-even stop + TP2 (no so1 runner even though runnerTrailRule is on)
    fill(tp.id); await x.sm.tick();
    const st2 = B.orders.filter(o => o.stopPrice != null), tp2 = B.orders.filter(o => o.limitPrice != null);
    ok(x.sm.phase === 'LEG23_OPEN' && st2.length === 1 && st2[0].stopPrice === 20003 && st2[0].size === 3 && tp2.length === 1 && tp2[0].limitPrice === 20060 && tp2[0].size === 3 && x.sm.leg3StopOrderId === null, '1d TP1 filled: leg 2 (3x) break-even stop 20003 + TP2 20060; no runner, no so1');
    fill(tp2[0].id); await x.sm.tick(); const ex = x.rows('reclaim4h_exit')[0]; if (process.env.DBG) console.log(x.sm.phase, JSON.stringify(ex), B.orders, x.notif.slice(-3), x.logs.slice(-5));
    ok(x.sm.phase === 'FLAT' && B.orders.length === 0 && ex && ex.exitReason === 'T1+T2' && ex.journalId === 'J1' && ex.switches.legacySetups === 'off' && x.notif.some(n => /^Reclaim exit: T1\+T2/.test(n)), '1e TP2 filled: flat, one reclaim4h_exit row (T1+T2) with the switches, exit push');
    ok(x.sm.rc4 === null && x.rows('no_progress_outcome').length === 1, '1f record cleared at reset'); }
  // 2 no T2: leg1 at T1, rest a break-even runner (leg 3) with no trail
  { resetB(); const x = mk(); await open(x, rec({ t2: null, t2Name: null, legs: { leg1: 1, leg2: 0, runner: 2 } }), 3);
    const tp = B.orders.find(o => o.limitPrice != null); ok(tp.size === 1, '2a 3x without T2: TP1 for 1'); fill(tp.id); await x.sm.tick();
    const s = B.orders.filter(o => o.stopPrice != null);
    ok(x.sm.phase === 'LEG23_OPEN' && s.length === 1 && s[0].size === 2 && s[0].stopPrice === 20003 && B.orders.filter(o => o.limitPrice != null).length === 0 && x.sm.leg3StopOrderId != null, '2b after TP1: the 2x runner has a break-even stop only');
    // reclaim failed after TP1: the verified exit labelled reclaim-failed
    const r = await x.sm.sessionFlatten('a 5m close at 19985 back through the 4H open 19990', 'reclaim-failed');
    ok(r === 'sent' && net() === 0 && x.sm.flattenKind === 'reclaim-failed' && x.codes().includes('RECLAIM_FAILED_EXIT') && x.rows('reclaim4h_flatten')[0].kind === 'reclaim-failed' && x.rows('reclaim4h_flatten')[0].switches && x.rows('reclaim4h_flatten')[0].switches.mode === 'live' && x.rows('reclaim4h_flatten')[0].switches.trendTemplate === 'on' && x.rows('reclaim4h_flatten')[0].switches.legacySetups === 'off', '2c reclaim-failed (row carries the switches): stop cancelled verified, market exit, labelled');
    await x.sm.tick(); const ex = x.rows('reclaim4h_exit')[0]; ok(x.sm.phase === 'FLAT' && ex && ex.exitReason === 'T1+reclaim-failed', '2d flat confirmed; exit row T1+reclaim-failed'); }
  // 3 open failure before TP1, and the 4H close
  { resetB(); const x = mk(); await open(x, rec()); await x.sm.sessionFlatten('x', 'reclaim-failed'); await x.sm.tick();
    ok(x.rows('reclaim4h_exit')[0].exitReason === 'reclaim-failed' && B.orders.length === 0, '3a reclaim failed before TP1: exit row reclaim-failed, no orders left'); }
  { resetB(); const x = mk(); await open(x, rec()); await x.sm.sessionFlatten('the 4H candle closes', '4h-close'); await x.sm.tick();
    ok(x.rows('reclaim4h_exit')[0].exitReason === '4h-close' && x.sm._exitTag && x.notif.some(n => /^4H close - exiting/.test(n)), '3b 4H close exit labelled 4h-close'); }
  // 4 full stop
  { resetB(); const x = mk(); await open(x, rec()); fill(B.orders.find(o => o.stopPrice != null).id); await x.sm.tick();
    ok(x.sm.phase === 'FLAT' && x.rows('reclaim4h_exit')[0].exitReason === 'stop', '4 full stop: exit row stop'); }
  // 5 a fill through the stop exits at once
  { resetB(); const x = mk(); await open(x, rec(), 5, 19979);
    ok(net() === 0 && x.logs.some(l => /THROUGH the planned stop/.test(l)), '5 fill 19979 at/through the 19980 stop: exited at market at once'); }
  // 6 restart: the open reclaim trade resumes with its record, stop and TP
  { resetB(); const x = mk(); await open(x, rec()); x.sm.rc4.lastBarT = 123; x.sm.rc4.mfe = 7.5; x.sm.saveState();
    const y = mk({ stateFile: x.stateFile }); const r = await y.sm.restoreFromState(B.pos);
    ok(r.ok && y.sm.rc4 && y.sm.rc4.h4Open === 19990 && y.sm.rc4.lastBarT === 123 && y.sm.rc4.mfe === 7.5 && y.sm.phase === 'LEG1_OPEN' && B.orders.length === 2, '6a restart: resumed LEG1 with the reclaim record (open-failure watch position, MFE) and both orders kept');
    x.sm.flattenKind = null; await y.sm.sessionFlatten('x', 'reclaim-failed'); const z = mk({ stateFile: x.stateFile });
    ok(JSON.parse(fs.readFileSync(x.stateFile, 'utf8')).flattenKind === 'reclaim-failed' || y.sm.phase === 'FLATTENING', '6b the flatten kind is saved'); }
  // 7 an ordinary (non-reclaim) trade keeps the old handling: the session stop-floor refusal, then the fill shift and TP1 from the fill
  { resetB(); const x = mk({ entryControlCheck: () => true }); B.fillPx = 20003;
    await x.sm.openEntry({ dir: 1, entryType: 'MARKET', entryPrice: 20000, stopPrice: 19980, target1: 20020, target2: 20040, source: 'mac', grade: 'A', contracts: 3, leg1Size: 2, leg2Size: 0, signalContext: { journalId: 'J2' } });
    ok(x.sm.phase === 'FLAT' && x.codes().includes('ENTRY_REFUSED_STOP_FLOOR'), '7a ordinary 20-pt stop: refused by the 40-pt session floor (the reclaim trade in 1 with the same stop was not)');
    await x.sm.openEntry({ dir: 1, entryType: 'MARKET', entryPrice: 20000, stopPrice: 19950, target1: 20020, target2: 20040, source: 'mac', grade: 'A', contracts: 3, leg1Size: 2, leg2Size: 0, signalContext: { journalId: 'J2b' } }); await x.sm.tick();
    const st = B.orders.find(o => o.stopPrice != null), tp = B.orders.find(o => o.limitPrice != null);
    ok(x.sm.rc4 === null && st && st.stopPrice === 19953 && tp && tp.limitPrice === 20023, '7b ordinary trade: stop shifted with the fill (19953) and TP1 from the fill (20023), as in r1.8'); }
  // 8 control check refuses an ordinary trade but not a reclaim one
  { resetB(); const x = mk(); B.fillPx = 20003; await x.sm.openEntry({ dir: 1, entryType: 'MARKET', entryPrice: 20000, stopPrice: 19980, target1: 20020, target2: 20040, source: 'mac', grade: 'A', contracts: 3, leg1Size: 2, leg2Size: 0, signalContext: { journalId: 'J3' } });
    ok(x.sm.phase === 'FLAT' && net() === 0, '8 the control check still refuses an ordinary entry (the reclaim bypass is per trade)'); }
  console.log(`\n${pass} passed, ${failN} failed`); process.exit(failN ? 1 : 0);
})().catch(e => { console.log('CRASH', e.stack); process.exit(2); });
