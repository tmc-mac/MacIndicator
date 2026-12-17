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
        s.away = False; s.drvL = 0
    def step(s, b, t4e):
        prevPh = s.ph
        if t4e != s.tS:
            if s.O is not None:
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
                s.dir = -cs; s.ph = 2
            if s.dir != 0:
                d = s.dir
                s.ext = s.L if d == 1 else s.H
                newExt = extPrev is not None and (low < extPrev if d == 1 else high > extPrev)
                if s.ph == 2:
                    if cs == d:
                        if abs(O - s.ext) >= LEG0:
                            s.ph = 3; s.nR += 1; s.rcl = high if d == 1 else low
                            s.cont = 0; s.away = False; s.drvL = 0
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
                        s.ph = 3; s.nR += 1; s.rcl = high if d == 1 else low; s.away = False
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
    if past > leg: skip.append("late>1leg")
    if mins_left < LATE_MIN: skip.append("<15min")
    if t1 is None: skip.append("noT1")
    elif (t1[2] - close) * d < MIN_R * risk: skip.append("R<1.5")
    signals.append(dict(t=tclose, kind=kind, dir=d, entry=close, O=e.O, ext=e.ext, leg=leg, past=past, stop=stop,
                        risk=risk, t1=t1[2] if t1 else None, t1n=t1[1] if t1 else None,
                        t2=t2[2] if t2 else None, t2n=t2[1] if t2 else None, atr=b["atr"], h4s=st, h4e=en,
                        mins_left=mins_left, skip=skip, i_next=i_last + 1, td=b["td"], session=session_of(tclose),
                        nR=e.nR))

# ---------- trade simulation on 1m ----------
def simulate(sg, variant):
    d, en, stop, t1, t2 = sg["dir"], sg["entry"], sg["stop"], sg["t1"], sg["t2"]
    i = sg["i_next"]; last = None
    hit = lambda x, p: (x["l"] <= p) if d == 1 else (x["h"] >= p)   # adverse touch
    reach = lambda x, p: (x["h"] >= p) if d == 1 else (x["l"] <= p)  # favourable touch
    tp1done = False; leg1 = None; rstop = stop
    while i < len(m1) and m1[i]["t"] + 60 <= sg["h4e"]:
        x = m1[i]; last = i
        if not tp1done:
            if hit(x, stop):
                pts = (stop - en) * d
                return dict(pts=pts, exit="full-stop", fs=True, xt=x["t"] + 60, xi=i)
            if reach(x, t1):
                if variant == "i":
                    return dict(pts=(t1 - en) * d, exit="T1", fs=False, xt=x["t"] + 60, xi=i)
                tp1done = True; leg1 = (t1 - en) * d; rstop = en
                i += 1; continue
        else:
            if hit(x, rstop):
                return dict(pts=0.5 * leg1 + 0.5 * (rstop - en) * d, exit="T1+BE", fs=False, xt=x["t"] + 60, xi=i)
            if t2 is not None and reach(x, t2):
                return dict(pts=0.5 * leg1 + 0.5 * (t2 - en) * d, exit="T1+T2", fs=False, xt=x["t"] + 60, xi=i)
        i += 1
    if last is None:
        return None
    c = m1[last]["c"]
    if tp1done:
        return dict(pts=0.5 * leg1 + 0.5 * (c - en) * d, exit="T1+4Hclose", fs=False, xt=m1[last]["t"] + 60, xi=last)
    return dict(pts=(c - en) * d, exit="4Hclose", fs=False, xt=m1[last]["t"] + 60, xi=last)

trades = []
DIAG = os.environ.get("DIAG_NO_R") == "1"   # diagnostic only: drop the R>=1.5 skip, keep every other rule
for variant in ("i", "ii"):
    for cap in CAPS:
        busy_until = 0
        for sg in signals:
            sk = [x for x in sg["skip"] if not (DIAG and x == "R<1.5")]
            if sk: continue
            if cap is not None and sg["risk"] > cap: continue
            if sg["t"] < busy_until: continue  # one position at a time
            r = simulate(sg, variant)
            if r is None: continue
            busy_until = r["xt"]
            net = r["pts"] * PV - FEE
            trades.append(dict(variant=variant, cap=cap if cap is not None else "none", td=sg["td"],
                               entry_time_pt=datetime.fromtimestamp(sg["t"], PT).strftime("%Y-%m-%d %H:%M"),
                               session=sg["session"], kind=sg["kind"], dir=sg["dir"], h4_open=sg["O"], ext=sg["ext"],
                               entry=sg["entry"], stop=sg["stop"], risk_pts=sg["risk"], t1=sg["t1"], t1_name=sg["t1n"],
                               t2=sg["t2"], t2_name=sg["t2n"], mins_left_4h=round(sg["mins_left"]),
                               exit=r["exit"], exit_time_pt=datetime.fromtimestamp(r["xt"], PT).strftime("%H:%M"),
                               pts=round(r["pts"], 2), net=round(net, 2), full_stop=r["fs"]))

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

def fmt(s):
    if s["n"] == 0: return "| 0 | - | - | - | - | - | - |"
    return (f"| {s['n']} | {s['win']:.0f}% | {s['net']:+,.0f} | {s['npt']:+,.1f} | {s['fs']} ({100*s['fs']/s['n']:.0f}%) | "
            f"{s['worst_day']:+,.0f} ({s['worst_day_d'][5:]}) | [{s['ci'][0]:+,.0f}, {s['ci'][1]:+,.0f}] |")

out = []
P = out.append
# signal funnel
from collections import Counter
P(f"DAYS {len(ALLDAYS)}: {ALLDAYS[0]}..{ALLDAYS[-1]}; 1m bars {len(m1)}; 5m bars {len(m5)}")
P(f"SIGNALS raw {len(signals)} (A {sum(s['kind']=='A' for s in signals)}, B {sum(s['kind']=='B' for s in signals)})")
P("skip reasons (a signal can have several): " + str(Counter(x for s in signals for x in s["skip"])))
P("passed filters before cap: " + str(sum(not s['skip'] for s in signals)))
riskp = sorted(s["risk"] for s in signals if not s["skip"])
if riskp:
    P("stop width (pts) of passed signals: min %.1f, median %.1f, max %.1f; <=20: %d, <=30: %d, <=40: %d" % (
        riskp[0], riskp[len(riskp)//2], riskp[-1], sum(r<=20 for r in riskp), sum(r<=30 for r in riskp), sum(r<=40 for r in riskp)))
P("")
P("HEADLINE | variant | cap | n | win | net $ | $/trade | full stops | worst day | 95% CI net (day bootstrap) |")
for v in ("i", "ii"):
    for cap in CAPS:
        c = cap if cap is not None else "none"
        rows = [r for r in trades if r["variant"] == v and r["cap"] == c]
        P(f"| {v} | {c} " + fmt(stats(rows)))
P("")
for v in ("i", "ii"):
    for cap in CAPS:
        c = cap if cap is not None else "none"
        rows = [r for r in trades if r["variant"] == v and r["cap"] == c]
        P(f"SPLIT variant {v} cap {c}")
        for key, vals in (("session", ["Asia", "London", "NY", "Late(13-14 PT)"]), ("kind", ["A", "B"])):
            for val in vals:
                sub = [r for r in rows if r[key] == val]
                P(f"| {key}={val} " + fmt(stats(sub)))
        P("exits: " + str(Counter(r["exit"] for r in rows)))
P("")
json.dump(dict(signals=signals), open(os.path.join(outdir, "signals.json"), "w"), default=str)
with open(os.path.join(outdir, "per_trade.csv"), "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(trades[0].keys())); w.writeheader(); w.writerows(trades)

# ---------- bot 4H Open comparison ----------
bot = [r for r in json.load(open(ptfile)) if r["level"] == "4H Open" and r["day"] in ALLDAYS]
h4opens = {(b["td"], b["o"]) for b in m1 if b["t"] == h4_window(b["t"])[0]}
P("4H anchor check: bot 4H Open levels equal to a 1m open at an 18:00-ET-anchored 4H boundary: %d of %d" % (
    sum((r["day"], r["h4o"]) in h4opens for r in bot), len(bot)))
P(f"BOT 4H Open trades on the same {len(ALLDAYS)} days: n={len(bot)}, net {sum(r['net'] for r in bot):+,.0f}, "
  f"win {100*sum(r['net']>0 for r in bot)/max(1,len(bot)):.0f}%, full stops {sum(r['fs'] for r in bot)}")
bb = [dict(td=r["day"], net=r["net"], full_stop=r["fs"]) for r in bot]
P("BOT " + fmt(stats(bb)))
# window match: is there an engine signal (any, and a taken one) in the same 4H (same day and 4H open)?
sigwin = {(s["td"], s["O"]) for s in signals}
okwin = {(s["td"], s["O"]) for s in signals if not s["skip"]}
P("bot 4H Open trades whose 4H window had an engine A/B signal: %d of %d; with a signal passing filters: %d" % (
    sum((r["day"], r["h4o"]) in sigwin for r in bot), len(bot), sum((r["day"], r["h4o"]) in okwin for r in bot)))
for r in bot:
    P(f"  bot {r['day']} dir {r['dir']:+d} h4o {r['h4o']} entry {r['entry']} min_in4h {r['min_in4h']:.0f} net {r['net']:+.0f} fs {r['fs']} "
      f"| engine signal in window: {'yes' if (r['day'], r['h4o']) in sigwin else 'no'}"
      f"{' (passed)' if (r['day'], r['h4o']) in okwin else ''}")
# per day both
P("PER DAY net: day | bot 4H Open | engine i/30 | engine ii/30 | engine i/none | engine ii/none")
for d in ALLDAYS:
    def s_(v, c): return sum(r["net"] for r in trades if r["variant"] == v and r["cap"] == c and r["td"] == d)
    P(f"| {d} | {sum(r['net'] for r in bot if r['day']==d):+.0f} | {s_('i',30):+.0f} | {s_('ii',30):+.0f} | {s_('i','none'):+.0f} | {s_('ii','none'):+.0f} |")
P("")
for v in ("i", "ii"):
    rows = sorted([r for r in trades if r["variant"] == v and r["cap"] == "none"], key=lambda r: r["net"])[:10]
    P(f"BIGGEST LOSERS variant {v}, cap none")
    for r in rows:
        P(f"| {r['entry_time_pt']} PT | {r['session']} | {r['kind']} | {'L' if r['dir']==1 else 'S'} | entry {r['entry']} | stop {r['stop']} ({r['risk_pts']:.1f}) | T1 {r['t1']:.2f} {r['t1_name']} | {r['exit']} {r['exit_time_pt']} | {r['net']:+.0f} |")
print("\n".join(out))
open(os.path.join(outdir, "results.txt"), "w").write("\n".join(out) + "\n")
