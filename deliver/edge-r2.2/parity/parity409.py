# edge r2.2 (Mac 12/17 "follow my chart"): f_rcEng of Mac's chart (4H Live Model v4.0.9, indicators/4H-Live-Model-on-Mac-chart-2026-12-17.pine) ported to Python
# straight from the Pine, line for line, without reading lib/candleEngine.js or sim22.py; compared with the bot's engine output from parity409.js.
# python3 -I parity409.py <parity409.js out json>
import json, sys
TOL, RTZ, ZP, LEG0, ETOL = 0.25, 5.0, 0.35, 2.0, 1.0   # the chart's inputs: syminfo.mintick, rcRtPts 5, rcZonePct 35, rcMinLeg 2, rcEngTk 4 x mintick
V = dict(O=None, H=None, L=None, dir=0, ph=0, ext=None, rcl=None, rtX=None, nR=0, cont=0, pO=None, pC=None, pH=None, pL=None, tS=None, lastC=None, away=False, drvL=0)
def step(b, t4e):
    v = V; o_, high, low, close = b["o"], b["h"], b["l"], b["c"]
    nb = t4e is not None and t4e != (v["tS"] if v["tS"] is not None else -1)
    if nb:
        if v["O"] is not None: v["pO"], v["pH"], v["pL"], v["pC"] = v["O"], v["H"], v["L"], v["lastC"]
        v.update(O=o_, H=high, L=low, dir=0, ph=1, ext=None, rcl=None, rtX=None, nR=0, cont=0, tS=t4e, away=False, drvL=0)
    elif v["O"] is not None:
        v["H"] = max(v["H"], high); v["L"] = min(v["L"], low)
    v["lastC"] = close
    if v["O"] is not None:
        O = v["O"]; extPrev = v["ext"]
        cs = 1 if close > O + TOL else -1 if close < O - TOL else 0
        if v["ph"] == 1 and cs != 0: v["dir"] = -cs; v["ph"] = 2
        if v["dir"] != 0:
            d = v["dir"]; v["ext"] = v["L"] if d == 1 else v["H"]
            newExt = extPrev is not None and (low < extPrev if d == 1 else high > extPrev)
            if v["ph"] == 2:
                if cs == d:
                    if abs(O - v["ext"]) >= LEG0:
                        v["ph"] = 3; v["nR"] += 1; v["rcl"] = high if d == 1 else low; v["cont"] = 0; v["away"] = False; v["drvL"] = 0
                    else:
                        v["dir"] = -d; v["ext"] = v["L"] if v["dir"] == 1 else v["H"]
            elif 3 <= v["ph"] <= 5:
                if cs == -d: v["ph"] = 6; v["cont"] = 0
                else:
                    touch = v["away"] and (low <= O + RTZ if d == 1 else high >= O - RTZ)
                    if v["ph"] == 3:
                        if (close > v["rcl"] if d == 1 else close < v["rcl"]): v["ph"] = 4
                        elif touch: v["ph"] = 5; v["away"] = False; v["rtX"] = high if d == 1 else low
                    elif v["ph"] == 4:
                        if touch: v["ph"] = 5; v["away"] = False; v["rtX"] = high if d == 1 else low
                    else:
                        if (close > v["rtX"] if d == 1 else close < v["rtX"]): v["ph"] = 4; v["cont"] = 1
                        else: v["rtX"] = max(v["rtX"], high) if d == 1 else min(v["rtX"], low)
            elif v["ph"] == 6:
                if cs == d: v["ph"] = 3; v["nR"] += 1; v["rcl"] = high if d == 1 else low; v["away"] = False
                elif newExt: v["ph"] = 2
            if 3 <= v["ph"] <= 5: v["away"] = v["away"] or (low > O + RTZ if v["dir"] == 1 else high < O - RTZ)
    if v["ph"] == 2 and v["pL"] is not None and (close < v["pL"] if v["dir"] == 1 else close > v["pH"]): v["drvL"] = 1
    d = v["dir"]; O = v["O"]; ext = v["ext"]
    zE = ext + (O - ext) * ZP if d == 1 else ext - (ext - O) * ZP if d == -1 else None
    inZ = 1 if d != 0 and zE is not None and (close <= zE if d == 1 else close >= zE) else 0
    drv = v["drvL"] if v["ph"] == 2 else 0
    if v["pO"] is None or O is None: eng = 0
    else:
        bt, bb = max(v["pO"], v["pC"]), min(v["pO"], v["pC"])
        eng = -1 if O >= bt - ETOL and close < bb else 1 if O <= bb + ETOL and close > bt else 0
    return dict(ph=v["ph"], dir=d, O=O, ext=ext, rcl=v["rcl"], rtX=v["rtX"], nR=v["nR"], cont=v["cont"], inZ=inZ, drv=drv, eng=eng, zE=zE)
rows = json.load(open(sys.argv[1])); n = ok = 0; bad = []
F = ["ph", "dir", "O", "ext", "rcl", "rtX", "nR", "cont", "inZ", "drv", "eng", "zE"]
eq = lambda a, b: (a is None and b is None) or (a is not None and b is not None and abs(a - b) < 1e-6)
for r in rows:
    x = step(r, r["tS"]); n += 1
    diff = [f for f in F if not eq(x[f], r[f])]
    if diff: bad.append((r["t"], diff))
    else: ok += 1
print(json.dumps(dict(bars=n, allFieldsAgree=ok, differ=len(bad), first=bad[:5])))
sys.exit(1 if bad else 0)
