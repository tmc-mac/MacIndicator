"""edge r2.2 OFFLINE comparison (an estimate from the independent simulator tests/sim22.py on the 11 saved 1m days, not a P&L result).
Run: nice -n 19 python3 -I compare22.py <sim22.py> <rig data dir> <out dir>
BASE = the shipped r2.2 switches; every other row changes the switches shown. 3 contracts (one leg each at T1 / T2 / T3), MNQ $2 / pt / contract, gross (no fees), the 2-pt marketable-limit buffer on market fills, the shipped windows.
full stop = every leg left at the original stop."""
import json, os, subprocess, sys
SIM, DATA, OUT = sys.argv[1:4]
DAYS = ["2026-10-23", "2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06"]
BASE = dict(SIM_DIR="priceAction", SIM_FAVOR="on", SIM_LTF="journal", SIM_SWEEP="trade", SIM_YIELD="on", SIM_ASOF="tau", SIM_IND="on", SIM_FAIL5="off", SIM_LATE3="0", SIM_NOSWEEP="off", SIM_RETEST="off", SIM_ENG="v47c", SIM_ROOM="0")   # pinned: the r2.2 build before the full-stop fixes (12/17)
CONFIGS = [
    ("BASE r2.2 (priceAction, ltfOpens journal, favor ON (Mac 12/17), sweeps trade)", {}),
    ("directionSource p4h", dict(SIM_DIR="p4h")),
    ("entryOnFavorClose off (L1 at the reclaim close, the 2080cb6 default)", dict(SIM_FAVOR="off")),
    ("ltfOpens trade", dict(SIM_LTF="trade")),
    ("sweepSetups record (variant)", dict(SIM_SWEEP="record")),
    ("indicatorLevels off", dict(SIM_IND="off")),
    ("r2.1 + review fixes (p4h, ltf trade, r2.1 levels, as-of tau, limit yields)", dict(SIM_DIR="p4h", SIM_FAVOR="off", SIM_LTF="trade", SIM_IND="off")),
    ("r2.1 levels / as-of / limit (p4h, ltf trade, r2.1 levels, as-of tau-1, limit blocks; T1 > 4 ticks)", dict(SIM_DIR="p4h", SIM_FAVOR="off", SIM_LTF="trade", SIM_IND="off", SIM_ASOF="tp", SIM_YIELD="off")),
]
os.makedirs(OUT, exist_ok=True)
def fam(s): return s.replace("S", "L", 1)[:2] if not s.endswith("b") else s.replace("S", "L", 1)
res = []
for name, over in CONFIGS:
    env = dict(os.environ); env.update(BASE); env.update(over); trades = []
    for d in DAYS:
        f = os.path.join(OUT, "c%d_%s.json" % (CONFIGS.index((name, over)), d))
        subprocess.run(["python3", "-I", SIM, DATA, d, f], env=env, check=True, stdout=subprocess.DEVNULL)
        for t in json.load(open(f))["trades"]: trades.append(dict(t, day=d))
    per = {}
    for t in trades:
        k = fam(t["setup"]); x = per.setdefault(k, dict(n=0, full=0, usd=0.0, win=0))
        full = all(e["why"] == "stop" for e in t["exits"]) and len(t["exits"]) == 3
        x["n"] += 1; x["full"] += full; x["usd"] += t["usd"]; x["win"] += t["usd"] > 0
    tot = dict(n=len(trades), full=sum(v["full"] for v in per.values()), usd=round(sum(v["usd"] for v in per.values()), 2), win=sum(v["win"] for v in per.values()))
    res.append(dict(name=name, switches={**BASE, **over}, total=tot, per={k: dict(v, usd=round(v["usd"], 2)) for k, v in sorted(per.items())}, days=len(DAYS)))
json.dump(res, open(os.path.join(OUT, "compare22.json"), "w"), indent=1)
L = ["OFFLINE estimate (sim22.py, 11 saved days 10/23-11/06, 3 lots, gross $, n = trades). Not a P&L result.", ""]
setups = sorted({k for r in res for k in r["per"]})
L.append("| config | trades | full stops | net $ | win % | " + " | ".join("%s n / full / $" % s for s in setups) + " |")
L.append("|" + "---|" * (5 + len(setups)))
for r in res:
    t = r["total"]
    L.append("| %s | %d | %d | %+.0f | %.0f | " % (r["name"], t["n"], t["full"], t["usd"], 100.0 * t["win"] / max(1, t["n"])) + " | ".join(("%d / %d / %+.0f" % (r["per"][s]["n"], r["per"][s]["full"], r["per"][s]["usd"])) if s in r["per"] else "-" for s in setups) + " |")
open(os.path.join(OUT, "compare22.md"), "w").write("\n".join(L) + "\n"); print("\n".join(L))
