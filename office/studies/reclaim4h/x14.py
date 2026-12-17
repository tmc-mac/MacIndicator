"""X-11 offline study: 4H reclaim (f_rcEng port of 4H-Live-Model v4.0) on saved MNQ1! 1m days.
Run: nice -n 19 python3 -I study.py <dir with MNQ1-1m-*.json> <per_trade.json> <out dir>
Offline estimate only."""
import json, os, sys, glob, random, csv
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York"); PT = ZoneInfo("America/Los_Angeles")
TICK = 0.25
TOL, RTZ, LEG0, ETOL = 1 * TICK, 5.0, 2.0, 4 * TICK
ZP = 0.35
PV, FEE = 2.0, 1.24
MIN_R, LATE_MIN, T1_MIN, T2_ATR = 1.5, 15, 4 * TICK, 0.35
CAPS = [20, 30, 40, None]

datadir, ptfile, outdir = sys.argv[1], sys.argv[2], sys.argv[3]

# ---------- load 1m ----------
days = []  # (tradeday, bars)
for f in sorted(glob.glob(os.path.join(datadir, "MNQ1-1m-*.json"))):
    td = os.path.basename(f)[8:18]
    bars = json.load(open(f))
    bars.sort(key=lambda b: b["t"])
    days.append((td, bars))
m1 = []
for td, bars in days:
    for b in bars:
        m1.append(dict(b, td=td))
idx_by_t = {b["t"]: i for i, b in enumerate(m1)}

def h4_window(t):
    """TradingView CME 4H bar: anchored at 18:00 ET session open; returns (start, end) unix s."""
    dt = datetime.fromtimestamp(t, ET)
    s = dt.replace(hour=18, minute=0, second=0, microsecond=0)
    if dt.hour < 18:
        s -= timedelta(days=1)
    k = int((dt - s).total_seconds() // 14400)
    st = s + timedelta(hours=4 * k)
    en = min(st + timedelta(hours=4), s + timedelta(hours=23))
    return int(st.timestamp()), int(en.timestamp())

# ---------- 5m candles from 1m ----------
m5 = []
cur = None
for i, b in enumerate(m1):
    bk = b["t"] - b["t"] % 300
    if cur is None or cur["t"] != bk:
        cur = dict(t=bk, o=b["o"], h=b["h"], l=b["l"], c=b["c"], v=b["v"], i0=i, i1=i, td=b["td"])
        m5.append(cur)
    else:
        cur["h"] = max(cur["h"], b["h"]); cur["l"] = min(cur["l"], b["l"]); cur["c"] = b["c"]; cur["v"] += b["v"]; cur["i1"] = i

# ATR14 (Wilder, as ta.atr) on 5m
prevc = None; atr = None; trs = []
for k, b in enumerate(m5):
    tr = b["h"] - b["l"] if prevc is None else max(b["h"] - b["l"], abs(b["h"] - prevc), abs(b["l"] - prevc))
    trs.append(tr)
    if len(trs) == 14:
        atr = sum(trs) / 14
    elif len(trs) > 14:
        atr = (atr * 13 + tr) / 14
    b["atr"] = atr
    prevc = b["c"]

# ---------- f_rcEng port ----------
class Eng:
    def __init__(s):
        s.O = s.H = s.L = None; s.dir = 0; s.ph = 0; s.ext = s.rcl = s.rtX = None
        s.nR = 0; s.cont = 0; s.pO = s.pC = s.pH = s.pL = None; s.tS = None; s.lastC = None
        s.away = False; s.drvL = 0; s.rcHi = s.rcLo = None; s.T = 0; s.flips = []; s.wick = False
    def step(s, b, t4e):
        prevPh = s.ph
        if t4e != s.tS:
            if s.O is not None:
                # X-13 trend: judge the 4H candle that just closed (O, lastC) against the one before (pO, pC), bodies
                cO, cC = s.O, s.lastC
                oldT = s.T
                if s.pO is not None:
                    bt, bb = max(s.pO, s.pC), min(s.pO, s.pC)
                    if cO >= bt - ETOL and cC < bb: s.T = -1
                    elif cO <= bb + ETOL and cC > bt: s.T = 1
                    elif s.T == 0: s.T = 1 if cC > cO else -1 if cC < cO else 0
                elif s.T == 0:
                    s.T = 1 if cC > cO else -1 if cC < cO else 0
                if oldT != 0 and s.T != oldT: s.flips.append((s.tS, oldT, s.T))
                s.pO, s.pH, s.pL, s.pC = s.O, s.H, s.L, s.lastC
            s.O, s.H, s.L = b["o"], b["h"], b["l"]
            s.dir = 0; s.ph = 1; s.ext = s.rcl = s.rtX = None; s.nR = 0; s.cont = 0
            s.tS = t4e; s.away = False; s.drvL = 0
        elif s.O is not None:
            s.H = max(s.H, b["h"]); s.L = min(s.L, b["l"])
        s.lastC = b["c"]
        O, close, high, low = s.O, b["c"], b["h"], b["l"]
        if O is not None:
            extPrev = s.ext
            cs = 1 if close > O + TOL else -1 if close < O - TOL else 0
            if s.ph == 1 and cs != 0:
                if s.T == 0:
                    s.dir = -cs; s.ph = 2
                elif cs == -s.T:
                    s.dir = s.T; s.ph = 2
                else:
                    # X-13 wick rule (Mac 12/10): with the trend, the extreme can be a wick
                    wl = (s.H - O) if s.T == -1 else (O - s.L)
                    if wl >= LEG0:
                        s.dir = s.T; s.ph = 3; s.nR += 1
                        s.rcl = low if s.T == -1 else high; s.rcHi = high; s.rcLo = low
                        s.away = False; s.cont = 0; s.drvL = 0; s.wick = True
            if s.dir != 0:
                d = s.dir
                s.ext = s.L if d == 1 else s.H
                newExt = extPrev is not None and (low < extPrev if d == 1 else high > extPrev)
                if s.ph == 2:
                    if cs == d:
                        if abs(O - s.ext) >= LEG0:
                            s.ph = 3; s.nR += 1; s.rcl = high if d == 1 else low; s.rcHi = high; s.rcLo = low; s.wick = False
                            s.cont = 0; s.away = False; s.drvL = 0
                        else:
                            if s.T != 0:
                                s.ph = 1; s.ext = None; s.dir = 0; d = 0
                            else:
                                s.dir = -d; d = s.dir
                                s.ext = s.L if d == 1 else s.H
                elif 3 <= s.ph <= 5:
                    if cs == -d:
                        s.ph = 6; s.cont = 0
                    else:
                        touch = s.away and (low <= O + RTZ if d == 1 else high >= O - RTZ)
                        if s.ph == 3:
                            if (close > s.rcl if d == 1 else close < s.rcl):
                                s.ph = 4
                            elif touch:
                                s.ph = 5; s.away = False; s.rtX = high if d == 1 else low
                        elif s.ph == 4:
                            if touch:
                                s.ph = 5; s.away = False; s.rtX = high if d == 1 else low
                        else:
                            if (close > s.rtX if d == 1 else close < s.rtX):
                                s.ph = 4; s.cont = 1
                            else:
                                s.rtX = max(s.rtX, high) if d == 1 else min(s.rtX, low)
                elif s.ph == 6:
                    if cs == d:
                        s.ph = 3; s.nR += 1; s.rcl = high if d == 1 else low; s.away = False; s.rcHi = high; s.rcLo = low; s.wick = False
                    elif newExt:
                        s.ph = 2
                if 3 <= s.ph <= 5:
                    s.away = s.away or (low > O + RTZ if d == 1 else high < O - RTZ)
        return prevPh

# ---------- day structures ----------
tds = [td for td, _ in days]
dayinfo = {}
for td, bars in days:
    dayinfo[td] = dict(H=max(b["h"] for b in bars), L=min(b["l"] for b in bars), C=bars[-1]["c"], O=bars[0]["o"])
# TradeDay 10/23 prior-day levels are not in the 1m archive; taken from the bot's levels-minute file (first row of TD 10/23)
PREV_FIRST = dict(H=29996.0, L=29033.25, C=29092.25)

def pt_min(t):
    d = datetime.fromtimestamp(t, PT); return d.hour * 60 + d.minute

def levels_at(i_last, t_close, eng):
    """Level set known at the close of 1m bar index i_last (entry time t_close)."""
    b = m1[i_last]; td = b["td"]; k = tds.index(td)
    lv = {}
    pd = dayinfo[tds[k - 1]] if k > 0 else PREV_FIRST
    lv["PDH"], lv["PDL"], lv["PDC"] = pd["H"], pd["L"], pd["C"]
    lv["Daily Open"] = dayinfo[td]["O"]
    lv["4H Open"] = eng.O
    for nm, v in (("P4H High", eng.pH), ("P4H Low", eng.pL), ("P4H Open", eng.pO), ("P4H Close", eng.pC)):
        if v is not None: lv[nm] = v
    # walk today's bars up to i_last
    j = i_last
    while j > 0 and m1[j - 1]["td"] == td: j -= 1
    aH = aL = lH = lL = None; o630 = None; pv = vv = 0.0
    for q in range(j, i_last + 1):
        x = m1[q]; m = pt_min(x["t"])
        if m >= 15 * 60:
            aH = x["h"] if aH is None else max(aH, x["h"]); aL = x["l"] if aL is None else min(aL, x["l"])
        elif m < 6 * 60 + 30:
            lH = x["h"] if lH is None else max(lH, x["h"]); lL = x["l"] if lL is None else min(lL, x["l"])
        else:
            if o630 is None: o630 = x["o"]
            tp = (x["h"] + x["l"] + x["c"]) / 3; pv += tp * x["v"]; vv += x["v"]
    if aH is not None: lv["Asia High"], lv["Asia Low"] = aH, aL
    if lH is not None: lv["London High"], lv["London Low"] = lH, lL
    if o630 is not None: lv["06:30 Open"] = o630
    if vv > 0: lv["VWAP"] = pv / vv
    return lv

def session_of(t):
    m = pt_min(t)
    if m >= 15 * 60: return "Asia"
    if m < 6 * 60 + 30: return "London"
    if m < 13 * 60: return "NY"
    return "Late(13-14 PT)"

# ---------- engine run, collect signals ----------
eng = Eng(); signals = []
for k, b in enumerate(m5):
    st, en = h4_window(b["t"])
    prev = eng.step(b, st)
    e = eng
    kind = None
    if prev == 3 and e.ph == 4: kind = "A"
    elif prev == 5 and e.ph == 4 and e.cont == 1: kind = "B"
    if not kind: continue
    d = e.dir; close = b["c"]; tclose = b["t"] + 300; i_last = b["i1"]
    leg = abs(e.O - e.ext)
    past = (close - e.O) * d
    stop = e.ext - d * 4 * TICK
    risk = (close - stop) * d
    lv = levels_at(i_last, tclose, e)
    above = sorted([(v - close) * d, n, v] for n, v in lv.items() if (v - close) * d >= T1_MIN)
    t1 = above[0] if above else None
    t2 = None
    if t1 and b["atr"]:
        c2 = sorted([(v - t1[2]) * d, n, v] for n, v in lv.items() if (v - t1[2]) * d >= T2_ATR * b["atr"])
        t2 = c2[0] if c2 else None
    mins_left = (en - tclose) / 60
    skip = []
    # X-14 late3: distinct levels (de-duplicated within 2 ticks) strictly between the 4H open and the entry
    lo_, hi_ = min(e.O, close), max(e.O, close)
    inside = sorted(v for v in lv.values() if v is not None and lo_ < v < hi_)
    ded = []
    for v in inside:
        if not ded or v - ded[-1] > 2 * TICK: ded.append(v)
    levelsIn = len(ded)
    if levelsIn >= 3: skip.append("late3")
    if mins_left < LATE_MIN: skip.append("<15min")
    if t1 is None: skip.append("noT1")
    elif (t1[2] - close) * d < MIN_R * risk: skip.append("R<1.5")
    signals.append(dict(t=tclose, kind=kind, dir=d, entry=close, O=e.O, ext=e.ext, leg=leg, past=past, stop=stop,
                        risk=risk, t1=t1[2] if t1 else None, t1n=t1[1] if t1 else None,
                        t2=t2[2] if t2 else None, t2n=t2[1] if t2 else None, atr=b["atr"], h4s=st, h4e=en,
                        mins_left=mins_left, skip=skip, i_next=i_last + 1, td=b["td"], session=session_of(tclose),
                        nR=e.nR, rcLo=e.rcLo, rcHi=e.rcHi, T=e.T, wick=e.wick, levelsIn=levelsIn))

# ---------- stats ----------
ALLDAYS = tds
def stats(rows, seed=1210):
    n = len(rows)
    if n == 0: return dict(n=0)
    net = sum(r["net"] for r in rows)
    byday = {d: 0.0 for d in ALLDAYS}
    for r in rows: byday[r["td"]] += r["net"]
    rnd = random.Random(seed); bs = []
    dv = [byday[d] for d in ALLDAYS]
    for _ in range(5000):
        bs.append(sum(dv[rnd.randrange(len(dv))] for _ in dv))
    bs.sort()
    return dict(n=n, win=100 * sum(r["net"] > 0 for r in rows) / n, net=net, npt=net / n,
                fs=sum(r["full_stop"] for r in rows), worst_day=min(byday.values()),
                worst_day_d=min(byday, key=byday.get), ci=(bs[124], bs[4874]))

# ================= X-12 simulation =================
from collections import Counter
def sim(sg, variant, stop):
    d, en, O, t1, t2 = sg["dir"], sg["entry"], sg["O"], sg["t1"], sg["t2"]
    i = sg["i_next"]; last = None
    adv = lambda x, p: (x["l"] <= p) if d == 1 else (x["h"] >= p)
    fav = lambda x, p: (x["h"] >= p) if d == 1 else (x["l"] <= p)
    tp1 = False; leg1 = None; rstop = stop; mae = 0.0; mae_t1 = None
    def done(pts, ex, fs, xi):
        return dict(pts=pts, exit=ex, fs=fs, xt=m1[xi]["t"] + 60, t1hit=tp1 or ex == "T1",
                    mae=mae, mae_t1=mae_t1)
    while i < len(m1) and m1[i]["t"] + 60 <= sg["h4e"]:
        x = m1[i]; last = i
        if not tp1:
            if adv(x, stop):
                mae = max(mae, (en - stop) * d)
                return done((stop - en) * d, "full-stop", True, i)
            mae = max(mae, (en - (x["l"] if d == 1 else x["h"])) * d)
            if fav(x, t1):
                mae_t1 = mae
                if variant == "i":
                    return dict(pts=(t1 - en) * d, exit="T1", fs=False, xt=x["t"] + 60, t1hit=True, mae=mae, mae_t1=mae_t1)
                tp1 = True; leg1 = (t1 - en) * d; rstop = en
                i += 1; continue
        else:
            if adv(x, rstop):
                return done(0.5 * leg1 + 0.5 * (rstop - en) * d, "T1+BE", False, i)
            if t2 is not None and fav(x, t2):
                return done(0.5 * leg1 + 0.5 * (t2 - en) * d, "T1+T2", False, i)
        # 5m close back through the 4H open (NO TRADE): exit at that close
        if (x["t"] + 60) % 300 == 0 and (x["c"] < O - TOL if d == 1 else x["c"] > O + TOL):
            c = x["c"]
            if tp1: return done(0.5 * leg1 + 0.5 * (c - en) * d, "T1+open-fail", False, i)
            return done((c - en) * d, "open-fail", False, i)
        i += 1
    if last is None: return None
    c = m1[last]["c"]
    if tp1: return done(0.5 * leg1 + 0.5 * (c - en) * d, "T1+4Hclose", False, last)
    return done((c - en) * d, "4Hclose", False, last)

T = []; invalid = Counter()
STOPS = {"a_4Hextreme": lambda s: s["ext"] - s["dir"] * 4 * TICK,
         "b_reclaimbar": lambda s: (s["rcLo"] if s["dir"] == 1 else s["rcHi"]) - s["dir"] * 4 * TICK}
elig = [s for s in signals if not [k for k in s["skip"] if k != "R<1.5"]]
for sn, sf in STOPS.items():
    for v in ("i", "ii"):
        busy = 0
        for sg in elig:
            stp = sf(sg)
            if (sg["entry"] - stp) * sg["dir"] <= 0: invalid[sn] += 1; continue
            if sg["t"] < busy: continue
            r = sim(sg, v, stp)
            if r is None: continue
            busy = r["xt"]
            T.append(dict(stop_rule=sn, variant=v, trend_T=sg["T"], wick=sg["wick"], levelsIn=sg["levelsIn"], td=sg["td"], entry_time_pt=datetime.fromtimestamp(sg["t"], PT).strftime("%Y-%m-%d %H:%M"),
                          session=sg["session"], kind=sg["kind"], dir=sg["dir"], h4_open=sg["O"], entry=sg["entry"], stop=stp,
                          risk_pts=round((sg["entry"] - stp) * sg["dir"], 2), t1=round(sg["t1"], 2), t1_name=sg["t1n"],
                          t1_dist=round((sg["t1"] - sg["entry"]) * sg["dir"], 2), t2=sg["t2"], t2_name=sg["t2n"],
                          exit=r["exit"], exit_time_pt=datetime.fromtimestamp(r["xt"], PT).strftime("%H:%M"),
                          pts=round(r["pts"], 2), net=round(r["pts"] * PV - FEE, 2), full_stop=r["fs"], t1_hit=r["t1hit"],
                          open_fail=r["exit"].endswith("open-fail"), mae_pts=round(r["mae"], 2),
                          mae_before_t1=None if r["mae_t1"] is None else round(r["mae_t1"], 2)))

def pct(a, q):
    a = sorted(a); return a[min(len(a) - 1, int(q * len(a)))] if a else float("nan")
def row(rows):
    s = stats(rows)
    if s["n"] == 0: return "| 0 |"
    n = s["n"]; t1 = sum(r["t1_hit"] for r in rows); of = sum(r["open_fail"] for r in rows)
    return (f"| {n} | {100*t1/n:.0f}% | {s['win']:.0f}% | {s['net']:+,.0f} | {s['npt']:+,.1f} | {s['fs']} ({100*s['fs']/n:.0f}%) | "
            f"{of} | {s['worst_day']:+,.0f} ({s['worst_day_d'][5:]}) | [{s['ci'][0]:+,.0f}, {s['ci'][1]:+,.0f}] |")
O_ = []; P = O_.append
P("X-14 (trend + wick, late3 replaces late>1leg) OFFLINE ESTIMATE, 11 TradeDays 10/23-11/06, 1 MNQ $2/pt, $1.24 fees, no slippage, fill at 5m close, one position at a time")
P(f"trend flips (T changed sign) over the 11 days: {len(eng.flips)}; signals by T: {dict(Counter(s['T'] for s in signals))}")
P(f"signals from the wick rule: raw {sum(s['wick'] for s in signals)}, eligible {sum(s['wick'] for s in elig)}")
P(f"levelsIn of raw signals: {dict(sorted(Counter(s['levelsIn'] for s in signals).items()))}")
P(f"raw signals {len(signals)}; eligible (not late, >=15 min left, has T1) {len(elig)} (A {sum(s['kind']=='A' for s in elig)}, B {sum(s['kind']=='B' for s in elig)}); stop on wrong side of entry (skipped): {dict(invalid)}")
P("| stop | mgmt | n | T1-hit | win | net | $/trade | full stops | open-fail exits | worst day | 95% CI net |")
for sn in STOPS:
    for v in ("i", "ii"):
        P(f"| {sn} | {v} " + row([r for r in T if r["stop_rule"] == sn and r["variant"] == v]))
P("")
for sn in STOPS:
    for v in ("i", "ii"):
        rows = [r for r in T if r["stop_rule"] == sn and r["variant"] == v]
        P(f"SPLIT {sn} / {v}   (n | T1-hit | win | net | $/tr | FS | open-fail | worst day | CI)")
        for key, vals in (("session", ["Asia", "London", "NY", "Late(13-14 PT)"]), ("kind", ["A", "B"]), ("wick", [True, False]), ("dir", [1, -1])):
            for val in vals:
                P(f"| {key}={val} " + row([r for r in rows if r[key] == val]))
        P("exits: " + str(dict(Counter(r["exit"] for r in rows))))
        m_hit = [r["mae_before_t1"] for r in rows if r["mae_before_t1"] is not None]
        m_all = [r["mae_before_t1"] if r["mae_before_t1"] is not None else r["mae_pts"] for r in rows]
        P(f"adverse excursion before T1 (pts): T1-hit trades n={len(m_hit)} median {pct(m_hit,.5):.2f} p90 {pct(m_hit,.9):.2f}; "
          f"all trades (to T1 or exit) median {pct(m_all,.5):.2f} p90 {pct(m_all,.9):.2f}")
        rs = [r["risk_pts"] for r in rows]; td_ = [r["t1_dist"] for r in rows]
        P(f"stop width median {pct(rs,.5):.1f} p90 {pct(rs,.9):.1f}; T1 distance median {pct(td_,.5):.1f} p90 {pct(td_,.9):.1f}")
        P("")
for sn in STOPS:
    rows = sorted([r for r in T if r["stop_rule"] == sn and r["variant"] == "i"], key=lambda r: r["net"])[:10]
    P(f"BIGGEST LOSERS {sn} / i")
    for r in rows:
        P(f"| {r['entry_time_pt']} PT | {r['session']} | {r['kind']} | {'L' if r['dir']==1 else 'S'} | entry {r['entry']} | stop {r['stop']} ({r['risk_pts']}) | T1 {r['t1']} {r['t1_name']} | {r['exit']} {r['exit_time_pt']} | {r['net']:+.0f} |")
txt = "\n".join(O_); print(txt)
open(os.path.join(outdir, "results_x14.txt"), "w").write(txt + "\n")
with open(os.path.join(outdir, "per_trade_x14.csv"), "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(T[0].keys())); w.writeheader(); w.writerows(T)

json.dump(dict(signals=signals, trend_flips=eng.flips), open(os.path.join(outdir, "signals_x14.json"), "w"), default=str)
