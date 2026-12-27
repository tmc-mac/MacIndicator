import gzip, json, os, subprocess, sys, tempfile, unittest
T = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'scrub_journal.py')
class T1(unittest.TestCase):
    def test_scrub(self):
        d = tempfile.mkdtemp(); src = os.path.join(d, 'j.jsonl')
        rows = [{'type': 'startup', 'accountId': 12345678, 'token': 'abc', 'msg': 'Account: PRAC-V2-157790-12345678 at 10.1.2.3', 'nested': {'apiKey': 'k', 'account_name': '50KTC-SKU-V2-1-2'}},
                {'type': 'journal_receipt', 'note': 'AUTH_REFRESH: Token renewed, no credential or secret stored'},
                {'type': 'exit', 'pnl': -153.2, 'reason': 'TP1', 'accountId': 12345678}]
        open(src, 'w').write('\n'.join(json.dumps(r) for r in rows) + '\nnot json\n')
        r = subprocess.run([sys.executable, '-I', T, src, os.path.join(d, 'out')], capture_output=True, text=True)
        self.assertEqual(r.returncode, 1)  # the bad row is reported
        out = [json.loads(l) for l in gzip.open(os.path.join(d, 'out.jsonl.gz'), 'rt')]
        blob = json.dumps(out)
        for s in ('abc', '12345678', '10.1.2.3', 'PRAC-V2', '50KTC', '"k"'): self.assertNotIn(s, blob)
        self.assertEqual(out[0]['accountId'], out[2]['accountId'])  # still joinable
        self.assertEqual(out[2]['pnl'], -153.2)
        self.assertEqual(out[1]['note'], 'AUTH_REFRESH: tkn renewed, no cred or scrt stored')
        for w in ('oken', 'redential', 'ecret'): self.assertNotIn(w, blob)
        self.assertTrue(os.path.exists(os.path.join(d, 'out.jsonl.gz.sha256')))
if __name__ == '__main__': unittest.main()
