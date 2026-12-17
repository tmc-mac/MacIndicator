# merge TradingView parity pages into one bar table: python3 -I merge_tv.py <out.json> <page.json>...
import json, sys, datetime as D
NAMES = ['t','o','h','l','c','ph','dir','O','ext','nR','nF','avgR','tS','T','rcl','cont','legE','band']
out, pages = sys.argv[1], sys.argv[2:]
rows, conflicts = {}, 0
for f in pages:
    j = json.load(open(f)); v = j['values']; p = v['plots']; n = len(p['plot_0'])
    for i in range(n):
        r = {NAMES[k]: p['plot_%d' % k][i] for k in range(len(NAMES))}
        if r['t'] is None: continue
        t = int(r['t'])
        if t in rows:
            a = rows[t]
            for k in NAMES:
                x, y = a[k], r[k]
                if (x is None) != (y is None) or (x is not None and abs(x - y) > 1e-6): conflicts += 1; print('conflict', f, D.datetime.utcfromtimestamp(t/1000), k, x, y); break
        else: rows[t] = r
ts = sorted(rows); gaps = []
for a, b in zip(ts, ts[1:]):
    if b - a != 300000:
        ga, gb = D.datetime.utcfromtimestamp(a/1000), D.datetime.utcfromtimestamp(b/1000)
        gaps.append((str(ga), str(gb), (b - a) // 60000))
print('bars', len(ts), D.datetime.utcfromtimestamp(ts[0]/1000), '->', D.datetime.utcfromtimestamp(ts[-1]/1000), 'conflicts', conflicts)
for g in gaps: print('gap', g)
json.dump([rows[t] for t in ts], open(out, 'w'))
