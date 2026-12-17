"""edge r2.2 full-stop research (12/17, Mac: "Continue doing research to fix our issue"). OFFLINE estimate from tests/sim22.py on the 11 saved 1m days; tune = first 7 days, check = last 4.
Run: python3 -I research22.py <sim22.py> <rig data dir> <out dir> [configs.json]"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
SIM, DATA, OUT = sys.argv[1:4]
DAYS = ["2026-10-23","2026-10-26","2026-10-27","2026-10-28","2026-10-29","2026-10-30","2026-11-02","2026-11-03","2026-11-04","2026-11-05","2026-11-06"]
TUNE, CHECK = DAYS[:7], DAYS[7:]
BASE = dict(SIM_DIR="priceAction", SIM_FAVOR="on", SIM_LTF="journal", SIM_SWEEP="trade", SIM_YIELD="on", SIM_ASOF="tau", SIM_IND="on", SIM_FAIL5="off", SIM_LATE3="0", SIM_NOSWEEP="off", SIM_RETEST="off", SIM_ENG="v47c", SIM_ROOM="0")   # pinned: the r2.2 build before the full-stop fixes (12/17); the study tables were made on it
E = dict(SIM_FAIL5="on", SIM_LATE3="3"); FEE = 0.74
os.makedirs(OUT, exist_ok=True)
def run(k, over):
    env = dict(os.environ); env.update(BASE); env.update(over); tr = []
    for d in DAYS:
        f = os.path.join(OUT, "r_%s_%s.json" % (k, d))
        if not os.path.exists(f): subprocess.run(["python3", "-I", SIM, DATA, d, f], env=env, check=True, stdout=subprocess.DEVNULL)
        for t in json.load(open(f))["trades"]: tr.append(dict(t, day=d))
    return tr
def stats(tr, base=None, days=None):
    if days: tr = [t for t in tr if t["day"] in days]
    dd_ = {}; c = pk = dd = 0.0
    for t in tr: dd_[t["day"]] = dd_.get(t["day"], 0) + t["usd"]; c += t["usd"]; pk = max(pk, c); dd = min(dd, c - pk)
    net = sum(t["usd"] for t in tr); fees = FEE * sum(t["qty"] for t in tr)
    r = dict(n=len(tr), win=sum(t["usd"] > 0 for t in tr), full=sum(t["full"] for t in tr), full_usd=round(sum(t["usd"] for t in tr if t["full"]), 2),
             worst=min([t["usd"] for t in tr] or [0]), worstday=round(min(dd_.values() or [0]), 2), maxdd=round(dd, 2), net=round(net, 2), after=round(net - fees, 2))
    if base is not None:
        B = [t for t in base if not days or t["day"] in days]; key = lambda t: (t["day"], t["setup"][:1] + t["setup"][1:].rstrip("b"), t["fill_t"])
        m = {key(t): t for t in tr}; bw = [t for t in B if t["usd"] > 0]
        r["win_cut"] = sum(1 for t in bw if key(t) in m and m[key(t)]["usd"] < t["usd"] - 1e-9); r["win_skip"] = sum(1 for t in bw if key(t) not in m)
    return r
if __name__ == "__main__":
    cfgs = json.load(open(sys.argv[4])) if len(sys.argv) > 4 else [["0", {}], ["E", E]]
    with ThreadPoolExecutor(4) as ex: R = dict(zip([c[0] for c in cfgs], ex.map(lambda c: run(c[0], c[1]), cfgs)))
    json.dump(R, open(os.path.join(OUT, "trades.json"), "w"))
    for k in R: print(k, json.dumps(stats(R[k], R.get("E"))), "| tune", json.dumps(stats(R[k], R.get("E"), TUNE)), "| check", json.dumps(stats(R[k], R.get("E"), CHECK)))
