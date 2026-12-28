"""edge r2.2 stop study (12/17, Mac: "Test the stop fixes"). OFFLINE estimate from tests/sim22.py on the 11 saved days, expansion close on, 3 contracts, targets as built.
Run: nice -n 19 python3 -I stops22.py <sim22.py> <rig data dir> <out dir>"""
import json, os, subprocess, sys
SIM, DATA, OUT = sys.argv[1:4]
DAYS = ["2026-10-23","2026-10-26","2026-10-27","2026-10-28","2026-10-29","2026-10-30","2026-11-02","2026-11-03","2026-11-04","2026-11-05","2026-11-06"]
BASE = dict(SIM_DIR="priceAction", SIM_FAVOR="on", SIM_LTF="journal", SIM_SWEEP="trade", SIM_YIELD="on", SIM_ASOF="tau", SIM_IND="on", SIM_FAIL5="off", SIM_LATE3="0", SIM_NOSWEEP="off", SIM_RETEST="off", SIM_ENG="v47c", SIM_ROOM="0")   # pinned: the r2.2 build before the full-stop fixes (12/17); the study tables were made on it
FEE = 0.74
CFG = [("0", "as built", {}), ("A", "exit on a 5m close back through the level", dict(SIM_FAIL5="on")), ("B", "break-even after T1", dict(SIM_BE="on")),
       ("C", "skip late entries (3+ levels in)", dict(SIM_LATE3="3")), ("D", "A + B + C", dict(SIM_FAIL5="on", SIM_BE="on", SIM_LATE3="3")), ("E", "A + C (no break-even)", dict(SIM_FAIL5="on", SIM_LATE3="3"))]
os.makedirs(OUT, exist_ok=True); runs = {}
for k, name, over in CFG:
    env = dict(os.environ); env.update(BASE); env.update(over); tr = []
    for d in DAYS:
        f = os.path.join(OUT, "s%s_%s.json" % (k, d))
        subprocess.run(["python3", "-I", SIM, DATA, d, f], env=env, check=True, stdout=subprocess.DEVNULL)
        for t in json.load(open(f))["trades"]: tr.append(dict(t, day=d))
    runs[k] = tr
key = lambda t: (t["setup"], t["fill_t"])
base = {key(t): t for t in runs["0"]}
res = []
for k, name, over in CFG:
    tr = runs[k]; m = {key(t): t for t in tr}
    days = {}; c = pk = dd = 0.0
    for t in tr:
        days[t["day"]] = days.get(t["day"], 0) + t["usd"]; c += t["usd"]; pk = max(pk, c); dd = min(dd, c - pk)
    bfull = [x for x, t in base.items() if t["full"]]
    removed = sum(1 for x in bfull if not (x in m and m[x]["full"]))
    removed_skip = sum(1 for x in bfull if x not in m)
    bwin = [x for x, t in base.items() if t["usd"] > 0]
    cut = sum(1 for x in bwin if x in m and m[x]["usd"] < base[x]["usd"] - 1e-9); skipped = sum(1 for x in bwin if x not in m)
    lost_on_cut = sum(base[x]["usd"] - m[x]["usd"] for x in bwin if x in m and m[x]["usd"] < base[x]["usd"]) + sum(base[x]["usd"] for x in bwin if x not in m)
    t1back = sum(1 for t in tr if any(e["why"] == "T1" for e in t["exits"]) and t["usd"] < 0)
    net = sum(t["usd"] for t in tr); fees = FEE * sum(t["qty"] for t in tr)
    res.append(dict(k=k, name=name, n=len(tr), win=sum(t["usd"] > 0 for t in tr), full=sum(t["full"] for t in tr), full_usd=round(sum(t["usd"] for t in tr if t["full"]), 2),
        removed=removed, removed_by_skip=removed_skip, win_cut=cut, win_skipped=skipped, win_given_back=round(lost_on_cut, 2), t1_then_loss=t1back, new_trades=sum(1 for x in m if x not in base),
        worst=min(t["usd"] for t in tr), worstday=round(min(days.values()), 2), maxdd=round(dd, 2), net=round(net, 2), fees=round(fees, 2), after=round(net - fees, 2)))
json.dump(res, open(os.path.join(OUT, "stops.json"), "w"), indent=1)
for r in res: print(json.dumps(r))
