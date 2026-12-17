'use strict';
// edge r1.8: per-source lockout after repeated WRONG keys (a key was sent and it was wrong). Never applied to loopback (the caller decides). Bounded memory.
// Spec string (env PROXY_AUTH_LOCKOUT): "off", or "fails:windowSec:lockSec" (default 10:60:120): that many wrong keys inside the window lock the source out for lockSec.
// A locked source gets 429 for every request until the lock ends. A correct key before the limit clears the count. State: one Map, at most MAX entries (oldest dropped).
const MAX = 2000;
function create(spec, now) {
  const clock = now || Date.now;
  if (spec === 'off') return { enabled: false };
  let fails = 10, win = 60, lock = 120;
  if (spec) {
    const m = /^(\d{1,4}):(\d{1,5}):(\d{1,6})$/.exec(spec); if (!m || +m[1] < 1 || +m[2] < 1 || +m[3] < 1) throw new Error('PROXY_AUTH_LOCKOUT must be "off" or fails:windowSec:lockSec');
    fails = +m[1]; win = +m[2]; lock = +m[3];
  }
  const map = new Map();   // source -> { n, t0 (window start), until }
  function drop() { const t = clock(); for (const [k, v] of map) { if (v.until <= t && t - v.t0 > win * 1000) map.delete(k); if (map.size < MAX * 0.9) break; } if (map.size >= MAX) map.delete(map.keys().next().value); }
  return {
    enabled: true,
    locked(src) { const v = map.get(src); return !!v && v.until > clock(); },
    retryAfterSec(src) { const v = map.get(src); return v ? Math.max(1, Math.ceil((v.until - clock()) / 1000)) : 1; },
    fail(src) {
      const t = clock(); let v = map.get(src);
      if (!v || (v.until <= t && t - v.t0 > win * 1000)) { if (!v && map.size >= MAX) drop(); v = { n: 0, t0: t, until: 0 }; map.delete(src); map.set(src, v); }
      v.n++; if (v.n >= fails && v.until <= t) { v.until = t + lock * 1000; v.n = 0; v.t0 = t; }
    },
    ok(src) { const v = map.get(src); if (v && v.until <= clock()) map.delete(src); },
    size() { return map.size; },
  };
}
module.exports = { create, MAX };
