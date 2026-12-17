'use strict';
// edge r2.2 full-stop fixes (Mac 12/17 "Both"; study RESEARCH.md): the late3 count, the session of a close, the retest entry price, the retest expiry,
// and the executor wiring (defaults, switches, the 5m level exit, no option-2 shadow for a retest). node reclaim22-fixes.test.js <tree>
// The scan itself (late3 / no-sweep-session skips and the retest entry price at every close of the 11 saved days) is checked against sim22.py by xcheck22.js.
const path = require('path'), fs = require('fs');
const T = path.resolve(process.argv[2] || '.');
const X = require(path.join(T, 'lib/reclaim21.js'));
let pass = 0, fail = 0; const ok = (c, n) => { if (c) { pass++; console.log('ok   ' + n); } else { fail++; console.log('FAIL ' + n); } };

// 1 late3: levels strictly between the 4H open and the entry, in the trade direction
const G = [{ name: '4H Open', price: 20000 }, { name: 'PDH', price: 20010 }, { name: 'Asia High', price: 20020 }, { name: 'IB High', price: 20030 }, { name: 'PWH', price: 20050 }, { name: 'PDL', price: 19980 }];
ok(X.levelsIn21(G, 1, 20040) === 3, '1a long at 20040 above the 4H open 20000: PDH, Asia High, IB High in between = 3 (late3)');
ok(X.levelsIn21(G, 1, 20025) === 2, '1b long at 20025: 2 levels in (not late)');
ok(X.levelsIn21(G, 1, 20030) === 2, '1c a level AT the entry does not count (strictly between)');
ok(X.levelsIn21(G, 1, 19990) === 0, '1d long below the 4H open: 0 (the entry is not beyond the open)');
ok(X.levelsIn21(G, -1, 19970) === 1, '1e short at 19970: PDL in between = 1');
ok(X.levelsIn21(G.slice(1), 1, 20040) === 0, '1f no 4H Open group: 0');
ok(X.levelsIn21([{ name: '4H Open/PDH', price: 20000 }, { name: 'X', price: 20005 }], 1, 20010) === 1, '1g a merged group named "4H Open/PDH" is the 4H open');

// 2 the session of a close (PT): london 00:00-05:30, ny 05:30-15:00, asia 15:00-24:00 (11/05 is PST, UTC-8)
const pt = (h, m) => Date.UTC(2026, 10, 5, h + 8, m);
ok(X.sessionOf21(pt(5, 30)) === 'london', '2a the 05:30 PT close (the 05:25 bar) is London');
ok(X.sessionOf21(pt(5, 35)) === 'ny', '2b the 05:35 PT close is NY');
ok(X.sessionOf21(pt(12, 0)) === 'ny', '2c noon PT is NY');
ok(X.sessionOf21(pt(15, 0)) === 'ny' && X.sessionOf21(pt(15, 5)) === 'asia', '2d 15:00 PT closes NY, 15:05 is Asia');
ok(X.sessionOf21(pt(2, 0)) === 'london', '2e 02:00 PT is London');

// 3 the retest price: the reclaimed level + 3 pts in the trade direction, only between the stop and the close
ok(X.retestOf21({ dir: 1, closeEntry: 20020, stop: 19990, levelPrice: 20000, offset: 3 }) === 20003, '3a long: close 20020, level 20000 -> limit 20003');
ok(X.retestOf21({ dir: -1, closeEntry: 19980, stop: 20010, levelPrice: 20000, offset: 3 }) === 19997, '3b short: close 19980, level 20000 -> limit 19997');
ok(X.retestOf21({ dir: 1, closeEntry: 20002, stop: 19990, levelPrice: 20000, offset: 3 }) === null, '3c the close is already within 3 pts of the level: null (market entry at the close stands)');
ok(X.retestOf21({ dir: 1, closeEntry: 20020, stop: 20005, levelPrice: 20000, offset: 3 }) === null, '3d the limit would be at or past the stop: null');
ok(X.retestOf21({ dir: 1, closeEntry: 20020, stop: 19990, levelPrice: null, offset: 3 }) === null, '3e no level price: null');
ok(X.D21.retestOffsetPts === 3 && X.D21.retestMaxMin === 60, '3f defaults: 3 pts past the level, 60 min');

// 4 the retest expiry in the pending rules (next-level first, then expired, then flip, then late4h)
const now = Date.UTC(2026, 10, 5, 18, 0), base = { dir: 1, t1: 20030, hiLo: { h: 20020, l: 20001 }, dirNow: 1, now, h4End: now + 3600000 };
ok(X.pendingCancel21({ ...base, expireAt: now + 1 }) === null, '4a before the expiry: resting');
ok(X.pendingCancel21({ ...base, expireAt: now }) === 'expired', '4b at the expiry: expired');
ok(X.pendingCancel21({ ...base, expireAt: now, hiLo: { h: 20030, l: 20001 } }) === 'next-level', '4c T1 reached and expired together: next-level (as before)');
ok(X.pendingCancel21({ ...base, expireAt: now, dirNow: -1 }) === 'expired', '4d expired before flip');
ok(X.pendingCancel21({ ...base }) === null && X.pendingCancel21({ ...base, dirNow: -1 }) === 'flip', '4e no expiry (an L2 / L3 limit): the r2.1 rules unchanged');

// 5 the executor: defaults, switches, validation, the 5m level exit, the retest record, no option-2 shadow for a retest
const ex = fs.readFileSync(path.join(T, 'live-executor.js'), 'utf8'), sh = fs.readFileSync(path.join(T, 'tools/set-reclaim4h.sh'), 'utf8');
ok(/late3: 'off'/.test(ex) && /levelExit5m: 'on', noSweepSessions: 'ny', retestEntry: 'off', retestOffsetPts: 3, retestMaxMin: 60/.test(ex), '5a defaults (12/17 night, Mac\'s chart rules): late3 off, levelExit5m on, noSweepSessions ny, retestEntry off, +3 pts, 60 min');
ok(/'reclaim4h\.levelExit5m': \['on', 'off'\]/.test(ex) && /'reclaim4h\.noSweepSessions': \['ny', 'off'\]/.test(ex) && /'reclaim4h\.retestEntry': \['on', 'off'\]/.test(ex), '5b each fix is its own switch (config enums)');
ok(/retestOffsetPts .*\(0 to 50\)/.test(ex) && /retestMaxMin .*1 to 240/.test(ex), '5c the numbers are checked at startup (offset 0-50, minutes 1-240)');
ok(/expireAt: r\.retest \? r\.retest\.expireAt : null/.test(ex) && /why === 'expired'/.test(ex), '5d the pending check passes the retest expiry and cancels on expired');
ok(/expireAt: closeT \+ \(Number\(r\.retestMaxMin\)/.test(ex), '5e the expiry is stored in the trade record (it survives a restart with the record)');
ok(/const lvl5 = r\.exitRule === 'level15' && r\.entryLevel && CONFIG\.reclaim4h\.levelExit5m === 'on'/.test(ex) && /decideExit\('level-failed', `a 5m close at/.test(ex), '5f L2-L5: a 5m close back through the level exits (level-failed, tf 5m)');
ok(/placed && !x\.market && !x\.retest && CONFIG\.reclaim4h\.shadow === 'on'/.test(ex), '5g no option-2 shadow for a retest limit');
ok(/x\.retest \? x\.trailFrom : x\.entry/.test(ex), '5h a retest keeps the close\'s trail levels');
ok(!/reclaim4hLib\.levelsBetween/.test(ex), '5i the executor no longer counts late3 itself (one rule, in the lib, before a retest moves the entry)');
ok(/late3='off'/.test(sh) && /retestEntry='off'/.test(sh), '5j set-reclaim4h.sh resets late3 and retestEntry to off (its default list)');
ok(/levelExit5m/.test(sh) && /noSweepSessions/.test(sh) && /retestEntry/.test(sh) && /retestOffsetPts/.test(sh) && /retestMaxMin/.test(sh), '5k set-reclaim4h.sh knows the new switches');

console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
