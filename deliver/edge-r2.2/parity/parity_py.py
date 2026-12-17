# the simulator's own engine port (tests/sim22.py class Eng47, Python, from the Pine) vs TradingView, 4H parent: python3 -I parity_py.py <sim22.py> <tv merged json>
import json, sys, re
src = open(sys.argv[1]).read()
cls = src[src.index("class Eng47:"):src.index("PA = {}")]
g = dict(TOL=0.25, RTZ=5.0, LEG0=2.0, LEGPCT=0.05, BANDPCT=0.05); exec(cls, g)
rows = json.load(open(sys.argv[2]))[:-1]
i0 = 1
while rows[i0]["tS"] == rows[i0 - 1]["tS"]: i0 += 1
e = g["Eng47"](); e.avgR = rows[i0]["avgR"]
n = ok = okall = 0
for r in rows[i0:]:
    x = e.step(r, r["tS"]); n += 1
    if x["ph"] == r["ph"] and x["dir"] == r["dir"]: ok += 1
    if all((a is None and b is None) or (a is not None and b is not None and abs(a - b) < 1e-6) for a, b in [(x["O"], r["O"]), (x["ext"], r["ext"]), (x["nR"], r["nR"]), (x["nF"], r["nF"]), (x["avgR"], r["avgR"]), (x["ph"], r["ph"]), (x["dir"], r["dir"]), (x["cont"], r["cont"])]): okall += 1
print(dict(bars=n, phDirAgree=ok, allFieldsAgree=okall))
