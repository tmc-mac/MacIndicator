'use strict';
// edge r2.3 P4 (account pin, 12/18): boots the REAL live-executor.js (--live, no TTY, as under systemd) against a stub broker
// (acctpin-stub.cjs: the login, the contract and the account list are stubbed; nothing leaves the machine) and checks which
// account it confirms, or that it refuses to start. Stub ids only (1001-1003).
// node acctpin-boot.test.js <tree> <tmpdir>      (Node 18.19.1 on the gate)
const path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const [TREE, TMP] = process.argv.slice(2).map(p => path.resolve(p));
fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
const BOT = path.join(TMP, 'bot'); fs.cpSync(TREE, BOT, { recursive: true });
fs.writeFileSync(path.join(BOT, 'config-local.json'), '{ "pollIntervalMs": 5000 }\n');
const STUB = path.join(__dirname, 'acctpin-stub.cjs');
let pass = 0, failN = 0; const ok = (c, n) => { if (c) { pass++; console.log('ok   ' + n); } else { failN++; console.log('FAIL ' + n); } };
const A = (id, name) => ({ id, name, balance: 50000 });
const PRAC = A(1001, 'PRAC-STUB'), EXPR = A(1002, 'EXPRESS-STUB'), COMB = A(1003, 'COMBINE-STUB');
let N = 0;
function boot(accounts, pin) {
  return new Promise(resolve => {
    const log = path.join(TMP, `stub-${++N}.log`);
    const env = { ...process.env, PTX_USER: 'stub', PTX_KEY: 'stub', PTX_CONFIRM_LIVE: 'LIVE', MACBOT_NEWS_FETCH: '0', STUB_ACCOUNTS: JSON.stringify(accounts), STUB_LOG: log };
    delete env.PTX_ACCOUNT_ID; delete env.NTFY_TOPIC; if (pin !== undefined) env.PTX_ACCOUNT_ID = pin;
    const ch = spawn(process.execPath, ['--max-old-space-size=493', '-r', STUB, 'live-executor.js', 'MNQ', '--live'], { cwd: BOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', done = false, confirmed = null;
    const fin = (code, how) => { if (done) return; done = true; clearTimeout(to);
      let calls = []; try { calls = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean); } catch (e) { /* */ }
      resolve({ code, how, out, confirmed, calls }); };
    const onData = d => { out += d; const m = /Confirmed LIVE mode against account .*\((\d+)\)\./.exec(out);
      if (m && confirmed == null) { confirmed = +m[1]; ch.kill('SIGKILL'); } };
    ch.stdout.on('data', onData); ch.stderr.on('data', onData);
    ch.on('exit', code => fin(code, confirmed != null ? 'confirmed' : 'exit'));
    const to = setTimeout(() => { ch.kill('SIGKILL'); fin(null, 'timeout'); }, 60000);
  });
}
const refused = r => r.how === 'exit' && r.code === 1 && r.confirmed == null && !r.calls.some(c => /^\/api\/Order\//.test(c)) && !/\*\*\* LIVE ORDER MODE \*\*\*/.test(r.out);
(async () => {
  // 1 pin present among several accounts: that account, not the first
  { const r = await boot([PRAC, EXPR, COMB], '1003');
    ok(r.how === 'confirmed' && r.confirmed === 1003, `1 pin 1003 among 1001/1002/1003: confirms LIVE on 1003 (got ${r.confirmed}, ${r.how})`); }
  // 2 pin missing, one account active (the 12/17 case): refuse, exit 1, the "refusing" line, the list printed, no order call
  { const r = await boot([EXPR], '1001');
    ok(refused(r), `2a pin 1001 missing, only 1002 active: exit 1 before LIVE, no order request (code ${r.code}, ${r.how}, confirmed ${r.confirmed})`);
    ok(/PTX_ACCOUNT_ID=1001 is not among this login's active accounts .* refusing to start\. Found:/.test(r.out) && /id=1002 {2}name=EXPRESS-STUB/.test(r.out), '2b ... prints the "refusing to start" line and the active account found');
    ok(!/Confirmed LIVE mode against account EXPRESS-STUB/.test(r.out), '2c ... never confirms the single remaining account (r2.2 did)'); }
  // 3 pin missing, several accounts: refuse
  { const r = await boot([PRAC, EXPR], '1003');
    ok(refused(r) && /PTX_ACCOUNT_ID=1003 is not among this login's active accounts .* refusing to start/.test(r.out) && /id=1001 /.test(r.out) && /id=1002 /.test(r.out), `3 pin 1003 missing among 1001/1002: refuses (exit ${r.code}), lists both`); }
  // 4 pin 0 with one account: the old behaviour, takes it
  { const r = await boot([EXPR], '0');
    ok(r.how === 'confirmed' && r.confirmed === 1002, `4 PTX_ACCOUNT_ID=0, one account: takes it as before (got ${r.confirmed}, ${r.how})`); }
  // 5 no pin, several, non-interactive: refuses as before
  { const r = await boot([PRAC, EXPR], undefined);
    ok(refused(r) && /Non-interactive session with multiple accounts .* set PTX_ACCOUNT_ID/.test(r.out), `5 no pin, two accounts, no TTY: refuses as before (exit ${r.code})`); }
  // 6 no pin, one account: the old behaviour, takes it
  { const r = await boot([PRAC], undefined);
    ok(r.how === 'confirmed' && r.confirmed === 1001, `6 no pin, one account: takes it as before (got ${r.confirmed}, ${r.how})`); }
  // 7 pin present and the only account
  { const r = await boot([PRAC], '1001');
    ok(r.how === 'confirmed' && r.confirmed === 1001, `7 pin 1001, the only account: confirms 1001 (got ${r.confirmed}, ${r.how})`); }
  // 8 empty pin = unset (old behaviour)
  { const r = await boot([PRAC], '');
    ok(r.how === 'confirmed' && r.confirmed === 1001, `8 PTX_ACCOUNT_ID empty, one account: takes it as before (got ${r.confirmed}, ${r.how})`); }
  // 9 pin 0 with several accounts, non-interactive: refuses as before
  { const r = await boot([PRAC, EXPR], '0');
    ok(refused(r) && /Non-interactive session with multiple accounts/.test(r.out), `9 PTX_ACCOUNT_ID=0, two accounts, no TTY: refuses as before (exit ${r.code})`); }
  console.log(`\n${pass} passed, ${failN} failed`); process.exit(failN ? 1 : 0);
})().catch(e => { console.log('CRASH', e && e.stack); process.exit(2); });
