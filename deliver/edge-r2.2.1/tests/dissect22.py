# edge r2.2 full-stop dissection (12/17). Run: python3 dissect22.py <out dir>/trades.json (from research22.py)
import json, sys, statistics as st
from datetime import datetime
from zoneinfo import ZoneInfo
R = json.load(open(sys.argv[1]))
def sess(t):
    h, m = map(int, t["fill_t"].split()[1].split(":")); x = h * 60 + m
    return "Asia" if x >= 900 else "London" if x < 330 else "NY"
def fam(s): return {"1": "L1", "1b": "L1b", "2": "L2/3", "3": "L2/3", "4": "L4", "5": "L5"}[s[1:]]
def row(t):
    f = t["feat"]; d = t["dir"]; e = t["entry"]; ext = f["ext"]
    between = lambda v: v is not None and (e - v) * d > 0 and (v - ext) * d > 0
    return dict(fam=fam(t["setup"]), dir="long" if d == 1 else "short", sess=sess(t), dist=t["dist"], mins=t["mins"], mfe=t["mfe"], mfe_min=t["mfe_min"], lvin=f["lvin"],
                h1=("with" if f["h1dir"] == d and 3 <= (f["h1ph"] or 0) <= 5 else "against" if f["h1dir"] == -d and 3 <= (f["h1ph"] or 0) <= 5 else "none"),
                h1side=("with" if f["h1side"] == d else "against" if f["h1side"] == -d else "at"), into=f["into"], nR=f["nR"],
                rlev_gap=None if not between(f["rlev"]) else round(abs(e - f["rlev"]), 2), p5_gap=None if not between(f["p5"]) else round(abs(e - f["p5"]), 2),
                p15_gap=None if not between(f["p15"]) else round(abs(e - f["p15"]), 2), usd=t["usd"], full=t["full"], day=t["day"], fill=t["fill_t"], setup=t["setup"])
def summ(rows, lab):
    n = len(rows)
    if not n: return lab + ": none"
    pct = lambda c: "%d%%" % round(100 * c / n)
    md = lambda k: st.median([r[k] for r in rows if r[k] is not None]) if any(r[k] is not None for r in rows) else None
    cnt = lambda k: {v: sum(1 for r in rows if r[k] == v) for v in sorted(set(r[k] for r in rows))}
    return "%s (%d): fam %s | dir %s | sess %s | stop med %.1f, >50: %s | mins med %s | mfe med %.1f, mfe<10: %s | lvin %s | h1 %s | h1side %s | into med %s | nR %s | struct-between: rlev %s p5 %s p15 %s" % (
        lab, n, cnt("fam"), cnt("dir"), cnt("sess"), md("dist"), pct(sum(r["dist"] > 50 for r in rows)), md("mins"), md("mfe"), pct(sum(r["mfe"] < 10 for r in rows)), cnt("lvin"), cnt("h1"), cnt("h1side"), md("into"), cnt("nR"),
        pct(sum(r["rlev_gap"] is not None for r in rows)), pct(sum(r["p5_gap"] is not None for r in rows)), pct(sum(r["p15_gap"] is not None for r in rows)))
for k in ("0", "E"):
    rows = [row(t) for t in R[k]]
    print("=== %s" % k)
    print(summ([r for r in rows if r["full"]], "FULL"))
    print(summ([r for r in rows if r["usd"] > 0], "WIN"))
    print(summ([r for r in rows if r["usd"] <= 0 and not r["full"]], "OTHER LOSS"))
    if k == "E":
        for r in sorted([r for r in rows if r["full"]], key=lambda r: r["usd"]): print(json.dumps(r))
print("=== family x session (E): n, win, full, usd")
for k in ("0","E"):
    rows = [row(t) for t in R[k]]; g = {}
    for r in rows:
        x = g.setdefault((r["fam"], r["sess"]), [0, 0, 0, 0.0]); x[0] += 1; x[1] += r["usd"] > 0; x[2] += r["full"]; x[3] += r["usd"]
    print(k, {"%s/%s" % a: [v[0], v[1], v[2], round(v[3])] for a, v in sorted(g.items())})
    g = {}
    for r in rows:
        x = g.setdefault(r["h1"], [0, 0, 0, 0.0]); x[0] += 1; x[1] += r["usd"] > 0; x[2] += r["full"]; x[3] += r["usd"]
    print(k, "h1", {a: [v[0], v[1], v[2], round(v[3])] for a, v in g.items()})
    for lo, hi in ((0, 25), (25, 50), (50, 75), (75, 100), (100, 200)):
        s = [r for r in rows if lo <= r["dist"] < hi]; print(k, "stop %d-%d" % (lo, hi), len(s), sum(r["usd"] > 0 for r in s), sum(r["full"] for r in s), round(sum(r["usd"] for r in s)))
