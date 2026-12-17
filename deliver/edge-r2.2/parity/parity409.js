'use strict';
// edge r2.2 (Mac 12/17 "follow my chart"): the bot's engine (lib/candleEngine.js, rules v409) on every 5m bar of the saved days, for parity409.py
// (a separate Python port written straight from f_rcEng in Mac's chart file). node parity409.js <tree> <rig data dir | tv-h4-5m.json> <out json>
const fs = require('fs'), path = require('path');
const [TREE, DATA, OUT] = process.argv.slice(2);
const R = require(path.resolve(TREE, 'lib/reclaim4h.js')), CE = require(path.resolve(TREE, 'lib/candleEngine.js'));
const b5 = [], M5 = 300000; let cur = null;
if (DATA.endsWith('.json')) {   // TradingView's MNQ1! 5m bars (tv-h4-5m.json, 11/23 to 12/17), the last (forming) bar dropped
  for (const b of JSON.parse(fs.readFileSync(DATA, 'utf8')).slice(0, -1)) b5.push({ t: b.t, o: b.o, h: b.h, l: b.l, c: b.c });
} else {   // the saved rig days, 1m built into 5m
  const m1 = JSON.parse(fs.readFileSync(path.join(DATA, 'm1.json'), 'utf8')).map(b => ({ t: b.t * 1000, o: b.o, h: b.h, l: b.l, c: b.c })).sort((a, b) => a.t - b.t);
  for (const b of m1) { const s = b.t - (b.t % M5); if (!cur || cur.t !== s) { cur = { t: s, o: b.o, h: b.h, l: b.l, c: b.c }; b5.push(cur); } else { cur.h = Math.max(cur.h, b.h); cur.l = Math.min(cur.l, b.l); cur.c = b.c; } }
}
const rows = CE.run(b5, { rules: 'v409', parent: '4H' }).map((x, i) => ({ t: b5[i].t, o: b5[i].o, h: b5[i].h, l: b5[i].l, c: b5[i].c, tS: R.h4Window(b5[i].t).start,
  ph: x.ph, dir: x.dir, O: x.O, ext: x.ext, rcl: x.rcl, rtX: x.rtX, nR: x.nR, cont: x.cont, inZ: x.inZ, drv: x.drv, eng: x.eng, zE: x.zE }));
fs.writeFileSync(OUT, JSON.stringify(rows)); console.log('bars', rows.length);
