'use strict';
// edge r1.8: SERVER-ENFORCED READ-ONLY MODE for the phone server (tmc-proxy.js). No dependencies, no trading logic.
//
// Why: a phone on a private link (Tailscale) may only VIEW (dashboards, positions, fills, P&L). It must never place, modify, cancel,
// flatten or close orders, or change a setting. A hidden button is not enough: this gate refuses, in the server, every request of the
// read-only class that is not on the allowlist below. Default deny.
//
// Switch: with neither PROXY_READONLY_KEY nor PROXY_READONLY_CIDRS set, create() returns { enabled: false } and tmc-proxy.js behaves exactly as r1.7.
//
// A request is READ-ONLY CLASS ("ro") when EITHER
//   (a) it arrives from a non-loopback source address inside PROXY_READONLY_CIDRS (default: the Tailscale ranges 100.64.0.0/10 and fd7a:115c:a1e0::/48), OR
//   (b) it presents PROXY_READONLY_KEY (header x-proxy-key or ?key=), from any source, loopback included.
// The class only ever RESTRICTS: a request that matches (a) or (b) can never reach the full-control path, even if it also carries the full PROXY_SECRET.
// Authentication inside the class: when PROXY_READONLY_KEY is set, an allowlisted route needs the read-only key (401 without it), also for a tailnet
// address (key AND range: the range forces read-only, the key says who may read). With only PROXY_READONLY_CIDRS set, the address alone is enough.
// Everything that is not read-only class keeps the r1.7 path byte for byte (PROXY_SECRET for non-loopback, loopback exempt).
//
// Order of checks for the ro class: (1) the request line and method (GET only; OPTIONS only as a preflight of an allowlisted route),
// (2) the allowlist (403), (3) the key (401). Source addresses come ONLY from the TCP socket: X-Forwarded-For / Forwarded / Host / method-override
// headers are never read.
const crypto = require('crypto');

const DEFAULT_CIDRS = '100.64.0.0/10,fd7a:115c:a1e0::/48';

// The allowlist: exact raw path (before '?') -> true. Every one is a GET that only reads (a file already written by the bot, or a static page).
// Anything else, including every route that relays to the broker, queues a request file or writes anything, is NOT here. See ROUTES.md.
const ALLOW = new Map([
  ['/', true], ['/mobile.html', true], ['/mode', true],
  ['/bias', true], ['/signal-journal', true], ['/trade-why', true], ['/trade-blocks', true], ['/trade-stats', true], ['/trade-list', true],
  ['/trade-journal-download', true], ['/levels-minute-download', true],
]);

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);   // the SAME exact set tmc-proxy.js has always used for its key exemption

function parseV4(s) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s); if (!m) return null;
  const o = [+m[1], +m[2], +m[3], +m[4]]; if (o.some(x => x > 255)) return null;
  return o;
}
// 8 groups of 16 bits, or null. Accepts '::' compression and a trailing dotted IPv4; a '%zone' suffix is dropped.
function parseV6(s) {
  const z = s.indexOf('%'); if (z >= 0) s = s.slice(0, z);
  if (!/^[0-9a-fA-F:.]+$/.test(s) || s.indexOf(':') < 0) return null;
  let tail = [];
  const dot = s.lastIndexOf('.');
  if (dot >= 0) {
    const c = s.lastIndexOf(':'); const v4 = parseV4(s.slice(c + 1)); if (!v4) return null;
    tail = [(v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]]; s = s.slice(0, c + 1) + '0:0';
  }
  const parts = s.split('::'); if (parts.length > 2) return null;
  const grp = t => (t === '' ? [] : t.split(':'));
  const head = grp(parts[0]), rest = parts.length === 2 ? grp(parts[1]) : [];
  if (parts.length === 1 && head.length !== 8) return null;
  if (parts.length === 2 && head.length + rest.length > 7) return null;
  const all = parts.length === 1 ? head : head.concat(new Array(8 - head.length - rest.length).fill('0'), rest);
  if (all.length !== 8) return null;
  const out = [];
  for (const g of all) { if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null; out.push(parseInt(g, 16)); }
  if (tail.length) { out[6] = tail[0]; out[7] = tail[1]; }
  return out;
}
// -> { v: 4|6, g: number[] } ; an IPv4-mapped IPv6 address is an IPv4 address.
function parseIp(s) {
  if (typeof s !== 'string') return null;
  const v4 = parseV4(s); if (v4) return { v: 4, g: v4 };
  const v6 = parseV6(s); if (!v6) return null;
  if (v6[0] === 0 && v6[1] === 0 && v6[2] === 0 && v6[3] === 0 && v6[4] === 0 && v6[5] === 0xffff) return { v: 4, g: [v6[6] >> 8, v6[6] & 255, v6[7] >> 8, v6[7] & 255] };
  return { v: 6, g: v6 };
}
function parseCidrs(text) {
  const out = [];
  for (const raw of String(text).split(',')) {
    const t = raw.trim(); if (!t) continue;
    const m = /^([^/]+)\/(\d{1,3})$/.exec(t); if (!m) throw new Error('PROXY_READONLY_CIDRS: "' + t + '" is not address/prefix');
    const ip = parseIp(m[1]); if (!ip) throw new Error('PROXY_READONLY_CIDRS: "' + m[1] + '" is not an IP address');
    const bits = +m[2]; if (bits > (ip.v === 4 ? 32 : 128)) throw new Error('PROXY_READONLY_CIDRS: prefix /' + bits + ' is too long');
    out.push({ v: ip.v, g: ip.g, bits });
  }
  if (!out.length) throw new Error('PROXY_READONLY_CIDRS has no entries');
  return out;
}
function inCidr(ip, c) {
  if (ip.v !== c.v) return false;
  const w = c.v === 4 ? 8 : 16; let bits = c.bits;
  for (let i = 0; bits > 0; i++, bits -= w) {
    const n = Math.min(bits, w), mask = ((1 << n) - 1) << (w - n);
    if ((ip.g[i] & mask) !== (c.g[i] & mask)) return false;
  }
  return true;
}
function sha(s) { return crypto.createHash('sha256').update(String(s)).digest(); }
function sameKey(a, b) { return typeof a === 'string' && crypto.timingSafeEqual(sha(a), b); }   // b = sha256 of the configured key

// env: process.env-like. fullSecret: PROXY_SECRET (to refuse a read-only key equal to it). log: console-like (warn only).
function create(env, log) {
  const key = env.PROXY_READONLY_KEY || null, cidrText = env.PROXY_READONLY_CIDRS || null;
  if (!key && !cidrText) return { enabled: false };
  if (key && key.length < 16) throw new Error('PROXY_READONLY_KEY must be at least 16 characters');
  if (key && env.PROXY_SECRET && key === env.PROXY_SECRET) throw new Error('PROXY_READONLY_KEY must differ from PROXY_SECRET');
  const cidrs = parseCidrs(cidrText || DEFAULT_CIDRS), keyHash = key ? sha(key) : null;
  let lastLoopWarn = 0;

  // Returns null for the full-control class (the caller keeps the r1.7 path), else { action, ... } for the read-only class:
  //   'serve'      go on to the allowlisted route
  //   'preflight'  answer an OPTIONS preflight with 204
  //   'deny'       403 (not allowed in the read-only view)
  //   'unauth'     401 (allowlisted route, read-only key missing or wrong)
  // keys: every x-proxy-key / ?key= value the request carries (strings).
  function decide(remoteAddress, method, rawUrl, keys) {
    const loop = LOOPBACK.has(remoteAddress);
    let inRange = false;
    if (!loop) { const ip = parseIp(remoteAddress); inRange = !!ip && cidrs.some(c => inCidr(ip, c)); }
    let keyHit = false;
    if (keyHash) for (const k of keys) if (sameKey(k, keyHash)) { keyHit = true; break; }
    if (!inRange && !keyHit) return null;                                  // full-control class: r1.7 behaviour
    if (loop && keyHit) {                                                  // a local forwarder is in the path: it is NOT a defence (see NOTE.md)
      const now = Date.now();
      if (now - lastLoopWarn > 600000) { lastLoopWarn = now; (log || console).warn('[readonly] WARNING: a read-only request arrived from loopback (tailscale serve / portproxy to localhost / ssh -L?). A loopback source is FULL CONTROL by design; this request was restricted only because it presented the read-only key. Do not forward the tailnet through a loopback forwarder.'); }
    }
    const q = typeof rawUrl === 'string' ? rawUrl.indexOf('?') : -1;
    const p = typeof rawUrl === 'string' ? (q < 0 ? rawUrl : rawUrl.slice(0, q)) : '';
    const allowed = ALLOW.get(p) === true;                                 // exact raw path: '//x', '/x/', '%2f', '..', ';', absolute-URI and '*' never match
    if (method === 'OPTIONS') return { action: allowed ? 'preflight' : 'deny', range: inRange };
    if (method !== 'GET' || !allowed) return { action: 'deny', range: inRange };
    if (keyHash && !keyHit) return { action: 'unauth', range: inRange };
    return { action: 'serve', range: inRange };
  }
  // Put the mode marker into the page served to the read-only class (so the page hides its controls from the first paint). The page bytes are otherwise unchanged.
  function injectMode(html) {
    const i = html.indexOf('<head>'); if (i < 0) return html;
    return html.slice(0, i + 6) + '<script>window.__MAC_PROXY_MODE="readonly"</script>' + html.slice(i + 6);
  }
  return { enabled: true, decide, injectMode, hasKey: !!key, cidrs: cidrText || DEFAULT_CIDRS };
}

module.exports = { create, parseCidrs, parseIp, inCidr, ALLOW, DEFAULT_CIDRS };
