'use strict';
// edge r2.3 (P4 boot test): preload for live-executor.js. Replaces global fetch with a stub broker that answers the login,
// the contract search and the account search (STUB_ACCOUNTS = JSON list of { id, name, balance }). Every other call gets an
// empty success, so a start that gets past the account choice runs on until the test stops it. Each request path is appended
// to STUB_LOG, so the test can prove a refused start sent no order request.
const fs = require('fs');
const ACCTS = JSON.parse(process.env.STUB_ACCOUNTS || '[]');
const LOG = process.env.STUB_LOG;
const body = o => ({ ok: true, status: 200, statusText: 'OK', headers: { get: () => 'application/json' },
  json: async () => o, text: async () => JSON.stringify(o) });
globalThis.fetch = async (url, opts) => {
  const p = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
  try { if (LOG) fs.appendFileSync(LOG, p + '\n'); } catch (e) { /* */ }
  switch (p) {
    case '/api/Auth/loginKey': return body({ success: true, errorCode: 0, token: 'stub-token' });
    case '/api/Auth/validate': return body({ success: true, errorCode: 0, newToken: 'stub-token' });
    case '/api/Contract/search': return body({ success: true, errorCode: 0, contracts: [{ id: 'CON.F.US.MNQ.Z26', name: 'MNQZ6', description: 'Micro E-mini Nasdaq-100', tickSize: 0.25, tickValue: 0.5, activeContract: true, symbolId: 'F.US.MNQ' }] });
    case '/api/Account/search': return body({ success: true, errorCode: 0, accounts: ACCTS.map(a => ({ canTrade: true, isVisible: true, simulated: true, ...a })) });
    default: return body({ success: true, errorCode: 0, bars: [], positions: [], orders: [], trades: [] });
  }
};
