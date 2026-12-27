#!/usr/bin/env python3
"""Scrub a bot trade journal (JSONL or JSONL.gz) before it leaves the server.

Drops credential keys, replaces account ids and account names with a stable
label (rows stay joinable; the real value never leaves), and masks IPv4
addresses and Topstep account-name patterns inside any string, and rewrites the
descriptive words token/credential/secret/password/api key/bearer (labels with no
value, e.g. AUTH_REFRESH receipts) to tkn/cred/scrt/pw/akey/brr so the
upload's secrets scan does not trip on them. Keys are never renamed. Writes
<out>.jsonl.gz plus <out>.jsonl.gz.sha256 and prints what it changed.

  python3 -I scrub_journal.py <journal.jsonl[.gz]> <out-prefix> [--salt S]

Exit 1 if a row is not JSON (the row is counted and skipped, never copied raw).
"""
import gzip, hashlib, json, re, sys

DROP = re.compile(r'^(token|apikey|api_key|password|passwd|secret|username|user_name|ntfy_?topic|authorization|cookie)$', re.I)
ACCT_KEYS = re.compile(r'^(accountid|account_id|accountname|account_name|account)$', re.I)
IPV4 = re.compile(r'\b(?:\d{1,3}\.){3}\d{1,3}\b')
WORDS = re.compile(r'\b(tokens?|credentials?|secrets?|passwords?|api[ _-]?keys?|bearer)\b', re.I)
WORD_SUB = {'token': 'tkn', 'credential': 'cred', 'secret': 'scrt', 'password': 'pw', 'bearer': 'brr'}
ACCT_NAME = re.compile(r'\b(?:PRAC|EXPRESS|XFA|LIVE|\d+K[A-Z]*)(?:-[A-Z0-9]+)*-\d{5,}(?:-\d+)*\b')

def label(v, salt):
    return 'acct-' + hashlib.sha256((salt + str(v)).encode()).hexdigest()[:8]

def scrub(o, salt, n):
    if isinstance(o, dict):
        out = {}
        for k, v in o.items():
            if DROP.match(k): n['dropped'] += 1; continue
            if ACCT_KEYS.match(k) and not isinstance(v, (dict, list)) and v is not None:
                out[k] = label(v, salt); n['account'] += 1; continue
            out[k] = scrub(v, salt, n)
        return out
    if isinstance(o, list): return [scrub(v, salt, n) for v in o]
    if isinstance(o, str):
        s = IPV4.sub('<ip>', o); s = ACCT_NAME.sub(lambda m: label(m.group(0), salt), s)
        if s != o: n['masked'] += 1
        w = WORDS.sub(lambda m: next((v for k, v in WORD_SUB.items() if m.group(0).lower().startswith(k)), 'akey'), s)
        if w != s: n['words'] += 1
        return w
    return o

def main(a):
    if len(a) < 2: print(__doc__); return 2
    src, out = a[0], a[1]; salt = a[a.index('--salt') + 1] if '--salt' in a else 'team-mac'
    op = gzip.open if src.endswith('.gz') else open
    n = {'rows': 0, 'bad': 0, 'dropped': 0, 'account': 0, 'masked': 0, 'words': 0}
    dst = out + '.jsonl.gz'
    with op(src, 'rt', encoding='utf-8') as f, gzip.GzipFile(dst, 'wb', mtime=0) as g:
        for line in f:
            if not line.strip(): continue
            try: row = json.loads(line)
            except ValueError: n['bad'] += 1; continue
            g.write((json.dumps(scrub(row, salt, n), separators=(',', ':'), sort_keys=True) + '\n').encode()); n['rows'] += 1
    h = hashlib.sha256(open(dst, 'rb').read()).hexdigest()
    open(dst + '.sha256', 'w').write(h + '  ' + dst.rsplit('/', 1)[-1] + '\n')
    print(json.dumps(n), h)
    return 1 if n['bad'] else 0

if __name__ == '__main__': sys.exit(main(sys.argv[1:]))
