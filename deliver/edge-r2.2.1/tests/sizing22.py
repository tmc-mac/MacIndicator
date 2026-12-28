"""edge r2.2 sizing study (12/17, Mac: "Run the test with $150"). OFFLINE estimate from tests/sim22.py on the 11 saved days, expansion close on, targets as built.
Run: nice -n 19 python3 -I sizing22.py <sim22.py> <rig data dir> <out dir> [versions e.g. 1234]"""
import json, os, subprocess, sys
SIM, DATA, OUT = sys.argv[1:4]
DAYS = ["2026-10-23","2026-10-26","2026-10-27","2026-10-28","2026-10-29","2026-10-30","2026-11-02","2026-11-03","2026-11-04","2026-11-05","2026-11-06"]
BASE = dict(SIM_DIR="priceAction", SIM_FAVOR="on", SIM_LTF="journal", SIM_SWEEP="trade", SIM_YIELD="on", SIM_ASOF="tau", SIM_IND="on", SIM_FAIL5="off", SIM_LATE3="0", SIM_NOSWEEP="off", SIM_RETEST="off", SIM_ENG="v47c", SIM_ROOM="0")   # pinned: the r2.2 build before the full-stop fixes (12/17); the study tables were made on it
CFG = [("1 as built: 3 contracts", {}),
       ("2 3 contracts, skip stops > 50 pts", dict(SIM_MAXSTOP="50")),
       ("3 $300 risk per trade", dict(SIM_SIZE="risk", SIM_RISK="300")),
       ("4 $150 risk, skip > 75 pts, $500 daily stop", dict(SIM_SIZE="risk", SIM_RISK="150", SIM_MAXSTOP="75", SIM_DAYSTOP="500"))]
if len(sys.argv) > 4: CFG = [c for c in CFG if c[0][0] in sys.argv[4]]
os.makedirs(OUT, exist_ok=True); res = []
for i, (name, over) in enumerate(CFG):
    env = dict(os.environ); env.update(BASE); env.update(over); tr = []
    for d in DAYS:
        f = os.path.join(OUT, "v%s_%s.json" % (name[0], d))
        subprocess.run(["python3", "-I", SIM, DATA, d, f], env=env, check=True, stdout=subprocess.DEVNULL)
        for t in json.load(open(f))["trades"]: tr.append(dict(t, day=d))
    days = {}
    for t in tr: days[t["day"]] = days.get(t["day"], 0) + t["usd"]
    q = sum(t["qty"] for t in tr)
    res.append(dict(name=name, n=len(tr), win=sum(t["usd"] > 0 for t in tr), full=sum(t["full"] for t in tr), net=round(sum(t["usd"] for t in tr), 2),
        worst=min(t["usd"] for t in tr), best=max(t["usd"] for t in tr), worstday=min(days.values()), bestday=max(days.values()), redays=sum(v < 0 for v in days.values()),
        contracts=q, le25=sum(t["dist"] <= 25 for t in tr), qtys={k: sum(t["qty"] == k for t in tr) for k in sorted({t["qty"] for t in tr})},
        days={k: round(v, 2) for k, v in sorted(days.items())}, dists=sorted(t["dist"] for t in tr)))
json.dump(res, open(os.path.join(OUT, "sizing.json"), "w"), indent=1)
for r in res: print(json.dumps({k: v for k, v in r.items() if k != "dists"}))
