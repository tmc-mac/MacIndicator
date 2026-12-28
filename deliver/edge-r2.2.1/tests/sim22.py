"""edge r2.2 offline simulator = the r2.1 simulator (sim21.py) + the r2.2 switches, env vars (shipped default first):
  SIM_DIR priceAction|p4h   SIM_FAVOR off|on   SIM_LTF journal|trade   SIM_SWEEP trade|record   SIM_YIELD on|off (a market setup cancels a resting limit)   SIM_ASOF tau|tp (r2.1 = tp)
The price-action engine (class Eng47) is ported line by line from f_rcEng of the 4H Live Model v4.7c Pine, not from lib/candleEngine.js; SIM_ENG v409 (default) switches it to the v4.0.9 rules on Mac's chart (Pine of indicators/4H-Live-Model-on-Mac-chart-2026-12-17.pine).
edge r2.1 independent offline simulator (builder desk, written before the witness from Mac's spec + the coordinator's answers; it does not import the bot).
Run: nice -n 19 python3 -I sim21.py <rig data dir with m1.json d1.json> <trade date YYYY-MM-DD> [out.json]
Model (= the bot on the reviewer's fake gateway):
  - closes are acted on at the next minute: market fills at that minute's OPEN; a stop / limit placed then is live from that minute on;
  - a resting limit fills when a later minute trades through it (long: low <= limit) at the limit price; its stop / TP1 are live from the next minute;
  - inside a minute the stop is checked before targets; TP2 / TP3 are placed when TP1 fills (live from the next minute);
  - levels are read as of the trigger candle's start (bars that ended by then); trail levels and T1-T3 are the entry snapshot.
Offline estimate only: it predicts what the bot should do on the rig, it is not a P&L result."""
import json, os, sys
from datetime import datetime, timedelta, timezone, date
from zoneinfo import ZoneInfo

ET = ZoneInfo("America/New_York"); PT = ZoneInfo("America/Los_Angeles")
TOL, PAD, CAP, DOJI, LATE_MIN, T1_MIN, DEDUPE, LEG0, RTZ = 0.25, 1.0, 150.0, 0.10, 15, 1.0, 0.5, 2.0, 5.0
M1, M5, M15, H1 = 60, 300, 900, 3600
MKT_BUF = float(os.environ.get('SIM_MKT_BUF', '2.0'))   # marketableLimitBufferPoints (shipped 2.0)
DIRSRC = os.environ.get('SIM_DIR', 'priceAction'); FAVOR = os.environ.get('SIM_FAVOR', 'on') == 'on'; LTF = os.environ.get('SIM_LTF', 'journal')
SWEEP = os.environ.get('SIM_SWEEP', 'trade'); IND = os.environ.get('SIM_IND', 'on'); YIELD = os.environ.get('SIM_YIELD', 'on') == 'on'; ASOF = os.environ.get('SIM_ASOF', 'tau')
LEGPCT, BANDPCT, ETOL = 0.05, 0.05, 1.0
# sizing study (12/17, Mac "Run the test with $150"; offline only, the bot is unchanged): SIM_SIZE fixed3 (shipped: 3 contracts) | risk (contracts = floor(SIM_RISK / (stop pts x $2)), at most SIM_MAXQTY)
# SIM_MAXSTOP skips a setup whose stop is wider than that many points (0 = off); SIM_DAYSTOP stops new entries once the day's realised loss reaches that many $ (0 = off)
# legs: 3+ contracts split over T1 / T2 / T3 as evenly as possible (the extra contracts go to T1 first); 2 contracts = T1 + T2; 1 contract = T1 only
SIZE = os.environ.get('SIM_SIZE', 'fixed3'); RISK = float(os.environ.get('SIM_RISK', '0')); MAXQTY = int(os.environ.get('SIM_MAXQTY', '15'))
MAXSTOP = float(os.environ.get('SIM_MAXSTOP', '0')); DAYSTOP = float(os.environ.get('SIM_DAYSTOP', '0'))
# stop study (12/17, Mac "Test the stop fixes"):
# SIM_FAIL5 on: L2 / L3 / L4 also exit on a 5m close back through their level (the bot waits for the 15m close); L1 / L1b already exit on a 5m close back through the 4H open
# SIM_BE on: when T1 fills the other contracts' stop moves to the entry fill (the bot has no break-even at T1, Mac 12/11; the 15m trail can still move it further)
# SIM_LATE3 n: skip a setup when n or more distinct levels lie strictly between the 4H open and the entry in the trade direction (the indicator's "levels in / late (3+)", counted from the 4H open)
FAIL5 = os.environ.get('SIM_FAIL5', 'on') == 'on'; BE = os.environ.get('SIM_BE', 'off') == 'on'; LATE3 = int(os.environ.get('SIM_LATE3', '0'))
# research (12/17, Mac "Continue doing research to fix our issue"); defaults = the bot as shipped after Mac's 12/17 "follow my chart": SIM_ENG v409, SIM_FAIL5 on, SIM_LATE3 0, SIM_NOSWEEP ny, SIM_RETEST off, SIM_ROOM 0; the other research options off:
# SIM_SSTOP level|swing5|swing15: a tighter stop instead of beyond the extreme (only when tighter): level = the reclaimed level (4H open for L1 / L1b, the setup level for L2-L4);
#   swing5 / swing15 = the nearest 5m / 15m pivot between the entry and the extreme. SIM_SBUF points beyond it (default 3). SIM_SMIN: keep the old stop when the new one is closer than this to the entry (default 8)
# SIM_TX "N:X": exit at market when the trade is not X points in favour within N minutes of the fill (before T1)
# SIM_RETEST on: L1 / L1b / L4 rest a limit at the reclaimed level (+SIM_RTOFF points, default 1) instead of entering at the close; targets and stop as built; cancel at T1, after SIM_RTMAX minutes (default 60), on a flip or window
# SIM_MAXSTOP (above) is checked on the stop actually used
SWIDE = float(os.environ.get('SIM_SWIDE', '0'))   # SIM_SWIDE x: use SIM_SSTOP only on stops wider than x points
SSTOP = os.environ.get('SIM_SSTOP', 'off'); SBUF = float(os.environ.get('SIM_SBUF', '3')); SMIN = float(os.environ.get('SIM_SMIN', '8'))
TX = os.environ.get('SIM_TX', ''); TXN, TXX = (int(TX.split(':')[0]), float(TX.split(':')[1])) if TX else (0, 0.0)
# SIM_MINSTOP x: widen a stop closer than x points to x points from the entry. SIM_NOSWEEP sessions: skip L4 / S4 whose signal closes in those sessions (comma list of asia, london, ny; NY = 05:30-13:00 PT, London = 00:00-05:30, Asia = 15:00-24:00)
# SIM_H1 with|notagainst: skip a setup unless the 1H engine (same engine on 1H windows) shows the trade direction in reclaim/expansion/retest (with), or skip only when it shows the other direction (notagainst)
MINSTOP = float(os.environ.get('SIM_MINSTOP', '0')); NOSWEEP = [x for x in os.environ.get('SIM_NOSWEEP', 'ny').split(',') if x and x != 'off']; H1F = os.environ.get('SIM_H1', 'off')
def sess_of(t): m = pt_min(t); return "asia" if m >= 900 else "london" if m < 330 else "ny"
# SIM_ENG v409 (default = the bot as shipped after Mac's 12/17 "follow my chart": the engine on his chart, 4H Live Model v4.0.9) | v47c (the r2.2 engine before): extreme leg = rcMinLeg only (no % of average range),
#   no first-close wick extreme, no full-leg flips, expansion only on a close past the reclaim candle (no doji band). Offline study only.
# SIM_ROOM x: skip a setup whose room to T1 is under x times its stop distance, at the signal close (the chart's 'WAIT · TOO FAR / don't chase' = room under minR 1.5); 0 = off
ROOM = float(os.environ.get('SIM_ROOM', '0'))
ENG = os.environ.get('SIM_ENG', 'v409'); V409 = ENG == 'v409'
RETEST = os.environ.get('SIM_RETEST', 'off') == 'on'; RTOFF = float(os.environ.get('SIM_RTOFF', '3')); RTMAX = int(os.environ.get('SIM_RTMAX', '60'))
def levels_in(G, d, entry):
    o = [g[0] for g in G if '4H Open' in g[1].split('/')]
    if not o: return 0
    O = o[0]
    if (entry - O) * d <= 0: return 0
    lo, hi = min(O, entry), max(O, entry)
    return sum(1 for g in G if lo + 0.25 < g[0] < hi - 0.25)
def qty_for(dist):
    if SIZE == 'fixed3': return 3
    return min(MAXQTY, int(RISK // (dist * 2.0 + 1e-9)))
def legs_qty(n):
    if n <= 0: return [0, 0, 0]
    if n == 1: return [1, 0, 0]
    if n == 2: return [1, 1, 0]
    b, r = divmod(n, 3); return [b + (1 if i < r else 0) for i in range(3)]

datadir, tdate = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else None
m1 = sorted(json.load(open(os.path.join(datadir, "m1.json"))), key=lambda b: b["t"])
d1 = sorted(json.load(open(os.path.join(datadir, "d1.json"))), key=lambda b: b["t"])
IDX = {b["t"]: i for i, b in enumerate(m1)}

def ptd(t): return datetime.fromtimestamp(t, PT)
def pt_min(t): d = ptd(t); return d.hour * 60 + d.minute
def trade_day(t):
    d = ptd(t); x = d.date()
    return (x + timedelta(days=1)) if d.hour * 60 + d.minute >= 900 else x
def hm(t): return ptd(t).strftime("%m/%d %H:%M")

def h4_window(t):
    dt = datetime.fromtimestamp(t, ET)
    s = dt.replace(hour=18, minute=0, second=0, microsecond=0)
    if dt.hour < 18: s -= timedelta(days=1)
    k = int((dt - s).total_seconds() // 14400)
    st = s + timedelta(hours=4 * k)
    en = min(st + timedelta(hours=4), s + timedelta(hours=23))
    return int(st.timestamp()), int(en.timestamp())

def agg(bars, sec):
    out = []; cur = None
    for b in bars:
        k = b["t"] - b["t"] % sec
        if cur is None or cur["t"] != k:
            cur = dict(t=k, o=b["o"], h=b["h"], l=b["l"], c=b["c"]); out.append(cur)
        else:
            cur["h"] = max(cur["h"], b["h"]); cur["l"] = min(cur["l"], b["l"]); cur["c"] = b["c"]
    return out
B5, B15 = agg(m1, M5), agg(m1, M15)
I15 = {b["t"]: i for i, b in enumerate(B15)}; I5 = {b["t"]: i for i, b in enumerate(B5)}
# 4H candles from 1m
C4 = {}
for b in m1:
    s, e = h4_window(b["t"])
    c = C4.get(s)
    if c is None: C4[s] = dict(start=s, end=e, o=b["o"], h=b["h"], l=b["l"], c=b["c"])
    else: c["h"] = max(c["h"], b["h"]); c["l"] = min(c["l"], b["l"]); c["c"] = b["c"]
C4L = sorted(C4.values(), key=lambda c: c["start"])
def p4h_of(ws):
    p = None
    for c in C4L:
        if c["end"] <= ws: p = c
        else: break
    return p
def dir_info(p):
    if p is None: return 0, dict(why="no-p4h")
    body, rng = abs(p["c"] - p["o"]), p["h"] - p["l"]
    if not rng > 0 or body <= DOJI * rng + 1e-9: return 0, dict(why="doji", body=body, range=rng)
    return (1 if p["c"] > p["o"] else -1), dict(body=body, range=rng)

# ---------- reference levels (the bot: Levels PRO board + htfLevels, rig weekly / monthly bars) ----------
TDS = {}
for b in m1:
    td = trade_day(b["t"]); x = TDS.get(td)
    if x is None: TDS[td] = dict(o=b["o"], h=b["h"], l=b["l"], c=b["c"])
    else: x["h"] = max(x["h"], b["h"]); x["l"] = min(x["l"], b["l"]); x["c"] = b["c"]
TDK = sorted(TDS)
def monday(t): d = datetime.fromtimestamp(t, timezone.utc).date(); return d - timedelta(days=d.weekday())   # the rig gateway's weekly grouping (UTC date of the daily bar)
def td_month(t): d = datetime.fromtimestamp(t + 3 * 3600, timezone.utc); return d.year * 12 + d.month - 1
def refs_at(tau):
    tp = tau - 1; td = trade_day(tp); r = {}
    prev = [k for k in TDK if k < td]
    if prev: p = TDS[prev[-1]]; r["PDH"], r["PDL"], r["PDC"] = p["h"], p["l"], p["c"]
    if td in TDS: r["Daily Open"] = TDS[td]["o"]   # the first bar of the trade day
    # week: the rig's weekly bar holding the 15m chart bar (forming bar after this close = tau + 15m)
    wk = {}
    for b in d1:
        k = monday(b["t"]); w = wk.get(k)
        if w is None: wk[k] = dict(t=int(datetime(k.year, k.month, k.day, tzinfo=timezone.utc).timestamp()), o=b["o"], h=b["h"], l=b["l"])
        else: w["h"] = max(w["h"], b["h"]); w["l"] = min(w["l"], b["l"])
    ws = sorted(wk.values(), key=lambda w: w["t"]); at = tau + M15
    cur = [i for i, w in enumerate(ws) if w["t"] <= at]
    if cur:
        i = cur[-1]; r["Week Open"] = ws[i]["o"]
        if i > 0: r["PWH"], r["PWL"] = ws[i - 1]["h"], ws[i - 1]["l"]
    nowM = td_month(tau); mo = {}
    for b in d1:
        if b["t"] > tau: continue
        k = td_month(b["t"]); x = mo.get(k)
        if x is None: mo[k] = dict(o=b["o"], h=b["h"], l=b["l"])
        else: x["h"] = max(x["h"], b["h"]); x["l"] = min(x["l"], b["l"])
    if nowM in mo: r["MO"] = mo[nowM]["o"]
    if nowM - 1 in mo: r["PMH"], r["PML"] = mo[nowM - 1]["h"], mo[nowM - 1]["l"]
    # r2.2 (the indicator's level set): PMO, MH / ML (this month's COMPLETED days; today's daily bar never counts), PWO (the previous week's open)
    if nowM - 1 in mo: r["PMO"] = mo[nowM - 1]["o"]
    dd = sorted([b for b in d1 if b["t"] <= tau], key=lambda b: b["t"])
    if dd:
        done = [b for b in dd[:-1] if td_month(b["t"]) == nowM]
        if done: r["MH"], r["ML"] = max(b["h"] for b in done), min(b["l"] for b in done)
    wk2 = sorted(wk.values(), key=lambda w: w["t"]); cur2 = [i for i, w in enumerate(wk2) if w["t"] <= tau]
    if cur2 and cur2[-1] > 0: r["PWO"] = wk2[cur2[-1] - 1]["o"]
    return r

def levels_as_of(tau, for_arm=False):
    L = levels_as_of_all(tau)
    if IND == "off": L = [x for x in L if x[0] not in ("IB High", "IB Low", "PWO", "PMO", "MH", "ML")]
    if LTF != "trade": L = [x for x in L if x[0] not in ("15m Open", "30m Open")]
    if for_arm: L = [x for x in L if not (len(x) > 2 and x[2])]
    return [(n, v) for n, v, *_ in L]
def levels_as_of_all(tau):
    tp = tau - 1; L = [(n, v) for n, v in refs_at(tau).items()]
    ref = tau if ASOF == "tau" else tp   # r2.2 (r2.1 review P1): the period that CONTAINS tau
    i_end = IDX.get(tau - M1)
    if i_end is None:   # the last bar that ended by tau
        i_end = max([i for i, b in enumerate(m1) if b["t"] + M1 <= tau], default=-1)
    lo = max(0, i_end - 2000); bars = m1[lo:i_end + 1]
    def first(a, z):
        for b in bars:
            if a <= b["t"] < z: return b
    def hl(a, z):
        h = l = None
        for b in bars:
            if a <= b["t"] < z: h = b["h"] if h is None else max(h, b["h"]); l = b["l"] if l is None else min(l, b["l"])
        return h, l
    ws, we = h4_window(ref)
    def open_of(st):   # at a period start the trigger candle's own open (flag own: it never arms on it)
        if ASOF == "tau" and st == tau:
            b = m1[IDX[tau]] if tau in IDX else None
            return (b["o"], True) if b else (None, False)
        b = first(st, tau); return (b["o"], False) if b else (None, False)
    v, own = open_of(ws)
    if v is not None: L.append(("4H Open", v, own))
    for n, s in (("1H Open", H1), ("30m Open", 1800), ("15m Open", M15)):
        st = ref - ref % s; v, own = open_of(st)
        if v is not None: L.append((n, v, own))
    hs = ref - ref % H1; h, l = hl(hs - H1, hs)
    if h is not None: L += [("1H High", h), ("1H Low", l)]
    p = p4h_of(ws)
    if p: L += [("P4H High", p["h"]), ("P4H Low", p["l"]), ("P4H Open", p["o"]), ("P4H Close", p["c"])]
    td = trade_day(ref); ss = {}
    for b in bars:
        if trade_day(b["t"]) != td: continue
        m = pt_min(b["t"]); s = "Asia" if m >= 900 else "London" if m < 390 else "NY" if m < 780 else None
        if s is None: continue
        x = ss.get(s)
        if x is None: ss[s] = dict(o=b["o"], h=b["h"], l=b["l"])
        else: x["h"] = max(x["h"], b["h"]); x["l"] = min(x["l"], b["l"])
    for s in ("Asia", "London", "NY"):
        if s in ss: L += [(s + " Open", ss[s]["o"]), (s + " High", ss[s]["h"]), (s + " Low", ss[s]["l"])]
    if 450 <= pt_min(ref) < 900:   # r2.2: the initial balance 06:30-07:30 PT of the trade day, once complete
        ib = [b for b in bars if trade_day(b["t"]) == td and 390 <= pt_min(b["t"]) < 450]
        if ib: L += [("IB High", max(b["h"] for b in ib)), ("IB Low", min(b["l"] for b in ib))]
    return L
def dedupe(L):
    v = sorted([x for x in L if x[1] is not None], key=lambda x: (x[1], x[0])); out = []
    for n, p in v:
        if out and p - out[-1][0] <= DEDUPE + 1e-9:
            if n not in out[-1][1]: out[-1][1].append(n)
        else: out.append([p, [n]])
    return [(p, "/".join(ns)) for p, ns in out]
def targets(G, d, entry):
    c = sorted([g for g in G if (g[0] - entry) * d > T1_MIN + 1e-9], key=lambda g: (g[0] - entry) * d)   # r2.2: more than 4 ticks, as the indicator
    return (c + [None, None, None])[:3]

# ---------- the 4H open engine (study x14 port, T = the P4H body colour) ----------
class Eng:
    def __init__(s):
        s.O = s.H = s.L = None; s.dir = 0; s.ph = 0; s.ext = s.rcl = s.rtX = None; s.cont = 0; s.tS = None; s.lastC = None; s.away = False; s.T = 0
    def step(s, b, t4e):
        prevPh = s.ph
        if t4e != s.tS:
            if s.O is not None:
                body, rng = abs(s.lastC - s.O), s.H - s.L
                s.T = 0 if (not rng > 0 or body <= DOJI * rng + 1e-9) else (1 if s.lastC > s.O else -1)
            s.O, s.H, s.L = b["o"], b["h"], b["l"]; s.dir = 0; s.ph = 1; s.ext = s.rcl = s.rtX = None; s.cont = 0; s.tS = t4e; s.away = False
        elif s.O is not None:
            s.H = max(s.H, b["h"]); s.L = min(s.L, b["l"])
        s.lastC = b["c"]; O, close, high, low = s.O, b["c"], b["h"], b["l"]
        extPrev = s.ext; cs = 1 if close > O + TOL else -1 if close < O - TOL else 0
        if s.ph == 1 and cs != 0:
            if s.T == 0: s.dir = -cs; s.ph = 2
            elif cs == -s.T: s.dir = s.T; s.ph = 2
            else:
                wl = (s.H - O) if s.T == -1 else (O - s.L)
                if wl >= LEG0: s.dir = s.T; s.ph = 3; s.rcl = low if s.T == -1 else high; s.away = False; s.cont = 0
        if s.dir != 0:
            d = s.dir; s.ext = s.L if d == 1 else s.H
            newExt = extPrev is not None and (low < extPrev if d == 1 else high > extPrev)
            if s.ph == 2:
                if cs == d:
                    if abs(O - s.ext) >= LEG0: s.ph = 3; s.rcl = high if d == 1 else low; s.cont = 0; s.away = False
                    elif s.T != 0: s.ph = 1; s.ext = None; s.dir = 0; d = 0
                    else: s.dir = -d; d = s.dir; s.ext = s.L if d == 1 else s.H
            elif 3 <= s.ph <= 5:
                if cs == -d: s.ph = 6; s.cont = 0
                else:
                    touch = s.away and (low <= O + RTZ if d == 1 else high >= O - RTZ)
                    if s.ph == 3:
                        if (close > s.rcl if d == 1 else close < s.rcl): s.ph = 4
                        elif touch: s.ph = 5; s.away = False; s.rtX = high if d == 1 else low
                    elif s.ph == 4:
                        if touch: s.ph = 5; s.away = False; s.rtX = high if d == 1 else low
                    else:
                        if (close > s.rtX if d == 1 else close < s.rtX): s.ph = 4; s.cont = 1
                        else: s.rtX = max(s.rtX, high) if d == 1 else min(s.rtX, low)
            elif s.ph == 6:
                if cs == d: s.ph = 3; s.rcl = high if d == 1 else low; s.away = False
                elif newExt: s.ph = 2
            if d != 0 and 3 <= s.ph <= 5: s.away = s.away or (low > O + RTZ if d == 1 else high < O - RTZ)
        return prevPh

# ---------- the 4H Live Model v4.7c engine (f_rcEng, dmode 0 price action), line by line from the Pine ----------
class Eng47:
    def __init__(s):
        s.O = s.H = s.L = None; s.dir = 0; s.ph = 0; s.ext = s.rcl = s.rtX = None; s.nR = 0; s.cont = 0; s.pO = s.pC = s.pH = s.pL = None
        s.tS = None; s.lastC = None; s.away = False; s.T = 0; s.avgR = None; s.nF = 0; s.rcHi = s.rcLo = None
    def step(s, b, t4e):
        prevPh, nR0, nF0 = s.ph, s.nR, s.nF
        o, high, low, close = b["o"], b["h"], b["l"], b["c"]
        if t4e != s.tS:
            nR0 = nF0 = 0; prevPh = 1   # a new window starts from OPEN
            if s.O is not None:
                s.T = 1 if s.lastC > s.O + TOL else -1 if s.lastC < s.O - TOL else 0
                s.avgR = (s.H - s.L) if s.avgR is None else s.avgR + (s.H - s.L - s.avgR) / 20.0
                s.pO, s.pH, s.pL, s.pC = s.O, s.H, s.L, s.lastC
            s.O, s.H, s.L = o, high, low; s.dir = 0; s.ph = 1; s.ext = s.rcl = s.rtX = None; s.nR = 0; s.cont = 0; s.tS = t4e; s.away = False; s.nF = 0; s.rcHi = s.rcLo = None
        elif s.O is not None:
            s.H = max(s.H, high); s.L = min(s.L, low)
        s.lastC = close
        legE = LEG0 if V409 else (max(LEG0, LEGPCT * s.avgR) if s.avgR is not None else LEG0)
        band = BANDPCT * s.avgR if s.avgR is not None else TOL
        O, H, L = s.O, s.H, s.L
        extPrev = s.ext; cs = 1 if close > O + TOL else -1 if close < O - TOL else 0
        if not V409 and s.ph == 1 and cs != 0 and ((H - O) if cs == -1 else (O - L)) >= legE and ((H - O >= O - L) if cs == -1 else (O - L >= H - O)):
            s.dir = cs; s.ph = 3; s.nR += 1; s.rcl = low if cs == -1 else high; s.away = False; s.cont = 0
        elif s.ph == 1 and cs != 0:
            s.dir = -cs; s.ph = 2
        if s.dir != 0:
            d = s.dir; s.ext = L if d == 1 else H
            newExt = extPrev is not None and (low < extPrev if d == 1 else high > extPrev)
            if s.ph == 2:
                if cs == d:
                    if abs(O - s.ext) >= legE: s.ph = 3; s.nR += 1; s.rcl = high if d == 1 else low; s.cont = 0; s.away = False
                    else: s.dir = -d; s.ext = L if s.dir == 1 else H
            elif 3 <= s.ph <= 5:
                if not V409 and cs == -d and ((H - O) if d == 1 else (O - L)) >= legE:
                    s.nF += 1; s.dir = -d; s.ext = L if s.dir == 1 else H; s.ph = 3; s.nR += 1; s.rcl = high if s.dir == 1 else low; s.away = False; s.cont = 0
                elif cs == -d: s.ph = 6; s.cont = 0
                else:
                    touch = s.away and (low <= O + RTZ if d == 1 else high >= O - RTZ)
                    if s.ph == 3:
                        if (close > s.rcl if d == 1 else close < s.rcl) or (not V409 and ((close - O) if d == 1 else (O - close)) >= band): s.ph = 4
                        elif touch: s.ph = 5; s.away = False; s.rtX = high if d == 1 else low
                    elif s.ph == 4:
                        if touch: s.ph = 5; s.away = False; s.rtX = high if d == 1 else low
                    else:
                        if (close > s.rtX if d == 1 else close < s.rtX): s.ph = 4; s.cont = 1
                        else: s.rtX = max(s.rtX, high) if d == 1 else min(s.rtX, low)
            elif s.ph == 6:
                if not V409 and cs == -d and ((H - O) if d == 1 else (O - L)) >= legE:
                    s.nF += 1; s.dir = -d; s.ext = L if s.dir == 1 else H; s.ph = 3; s.nR += 1; s.rcl = high if s.dir == 1 else low; s.away = False; s.cont = 0
                elif cs == d: s.ph = 3; s.nR += 1; s.rcl = high if d == 1 else low; s.away = False
                elif newExt: s.ph = 2
            if 3 <= s.ph <= 5: s.away = s.away or (low > O + RTZ if s.dir == 1 else high < O - RTZ)
        if s.nR > nR0: s.rcHi, s.rcLo = high, low
        return dict(prevPh=prevPh, ph=s.ph, dir=s.dir, O=s.O, ext=s.ext, nR=s.nR, nF=s.nF, cont=s.cont, reclaimed=s.nR > nR0, flipped=s.nF > nF0, avgR=s.avgR, close=close, h4=None)
PA = {}   # 5m close time -> the engine after that bar (continuous over all the data)
_e47 = Eng47()
for _b in B5:
    _s4, _e4 = h4_window(_b["t"]); _r = _e47.step(_b, _s4); _r["h4"] = (_s4, _e4); PA[_b["t"] + M5] = _r
def h1_window(t): return (t // 3600 * 3600, t // 3600 * 3600 + 3600)
PA1 = {}; _e1 = Eng47()
for _b in B5:
    _s1, _x1 = h1_window(_b["t"]); _r = _e1.step(_b, _s1); PA1[_b["t"] + M5] = dict(dir=_r["dir"], ph=_r["ph"], O=_r["O"])
def pivot(B, I, sec, tc, d, entry, ext, look):
    k = I.get(tc - sec)
    if k is None: return None
    best = None
    for j in range(max(1, k - look), k):
        x, a, z = B[j], B[j - 1], B[j + 1]
        v = x["l"] if d == 1 else x["h"]
        piv = (v < a["l"] and v <= z["l"]) if d == 1 else (v > a["h"] and v >= z["h"])
        if piv and (entry - v) * d > 0 and (v - ext) * d > 0 and (best is None or (v - best) * d > 0): best = v
    return best
def pa_points(r):
    out = []
    if r["reclaimed"]: out.append("reclaim")
    if r["ph"] == 4 and r["prevPh"] == 5 and r["cont"] == 1: out.append("continuation")
    elif r["ph"] == 4 and r["prevPh"] != 4 and r["nR"] > 0: out.append("expansion")
    return out

# ---------- windows (shipped config) ----------
def window(t):
    m = pt_min(t); wd = ptd(t).weekday()
    if 325 <= m < 430: return "morning hold"
    if 390 <= m < 420: return "NY-open"
    if 900 <= m < 1020: return "Asia blackout"
    if wd < 5 and 775 <= m < 900: return "session close"
    return None

# ---------- the day ----------
y, mo_, dd = map(int, tdate.split("-"))
D = date(y, mo_, dd)
day_bars = [b for b in m1 if trade_day(b["t"]) == D]
T0, T1E = day_bars[0]["t"], day_bars[-1]["t"] + M1
eng = Eng(); L1sig = {}   # 5m close time -> (kind, eng snapshot)
for b in B5:
    if b["t"] + M5 > T1E: break
    s4, e4 = h4_window(b["t"])
    newwin = e4 != eng.tS
    pp = eng.step(b, e4); ph = eng.ph
    if newwin: pp = 1   # the first 5m of a 4H starts from OPEN
    kind = "L1" if (3 <= ph <= 5 and not 3 <= pp <= 5) else "L1b" if (pp == 5 and ph == 4 and eng.cont == 1) else None
    if kind: L1sig[b["t"] + M5] = dict(kind=kind, dir=eng.dir, ext=eng.ext, O=eng.O, T=eng.T, close=b["c"], h4=(s4, e4))

def ctx_dir(t_close):
    if DIRSRC == "priceAction":
        ws, we = h4_window(t_close - 1); r = PA.get(t_close); d = r["dir"] if (r and r["h4"][0] == ws and 3 <= r["ph"] <= 5) else 0
        bars = [b for b in B15 if ws <= b["t"] and b["t"] + M15 <= t_close]
        return dict(d0=d, inf={}, p=p4h_of(ws), ws=ws, we=we, flipT=None, dir=d, bars=bars, pa=r)
    return ctx_dir_p4h(t_close)
def ctx_dir_p4h(t_close):
    """direction for the 4H holding the 15m candle that closed at t_close (flip seen through that close)"""
    ws, we = h4_window(t_close - 1); p = p4h_of(ws); d0, inf = dir_info(p)
    bars = [b for b in B15 if ws <= b["t"] and b["t"] + M15 <= t_close]
    traded = None; flipT = None
    if d0:
        for b in bars:
            if traded is None and (b["l"] < p["l"] if d0 == -1 else b["h"] > p["h"]): traded = b["t"]
            if traded is not None and (b["c"] > p["h"] + TOL if d0 == -1 else b["c"] < p["l"] - TOL): flipT = b["t"] + M15; break
    return dict(d0=d0, inf=inf, p=p, ws=ws, we=we, flipT=flipT, dir=(-d0 if flipT else d0), bars=bars)

def aligned(tau, d):
    tp = tau - 1; hs = tp - tp % H1; o = h = l = c = None
    for b in m1:
        if b["t"] < hs or b["t"] + M1 > tau: continue
        if o is None: o = b["o"]
        h = b["h"] if h is None else max(h, b["h"]); l = b["l"] if l is None else min(l, b["l"]); c = b["c"]
    if o is None: return False
    return (l < o and c > o) if d == 1 else (h > o and c < o)

def cap_stop(d, entry, raw): return max(raw, entry - CAP) if d == 1 else min(raw, entry + CAP)

def cands_at(tc, c, is15):
    cands = []
    ws, we = c["ws"], c["we"]
    if is15 and DIRSRC != "priceAction" and c["flipT"] == tc:
        b15 = B15[I15[tc - M15]]; d = c["dir"]; G = dedupe(levels_as_of(b15["t"]))
        lvl = c["p"]["h"] if d == 1 else c["p"]["l"]
        cands.append(decide("L5" if d == 1 else "S5", d, b15["c"], b15["l"] if d == 1 else b15["h"], lvl, G, we, tc))
    r = PA.get(tc) if DIRSRC == "priceAction" else None
    if r and r["dir"] != 0 and r["h4"][0] == ws:
        pts = pa_points(r)
        k = "L1b" if "continuation" in pts else ("L1" if (("expansion" in pts) if FAVOR else ("reclaim" in pts)) else None)
        if k:
            d = r["dir"]; G = dedupe(levels_as_of(tc - M5))
            dc = decide(k if d == 1 else k.replace("L", "S"), d, r["close"], r["ext"], None, G, we, tc, h4o=r["O"]); dc["h4open"] = r["O"]
            if RETEST: dc = retest(dc, r["O"])
            cands.append(dc)
    s1 = L1sig.get(tc) if DIRSRC != "priceAction" else None
    if s1 and c["d0"] != 0 and s1["h4"][0] == ws:
        d = s1["dir"]; G = dedupe(levels_as_of(tc - M5))
        if c["flipT"] is not None: ev(t=hm(tc), what="skip", setup=s1["kind"], why="after-flip")
        elif d == c["dir"]:
            dc = decide(s1["kind"] if d == 1 else s1["kind"].replace("L", "S"), d, s1["close"], s1["ext"], None, G, we, tc); dc["h4open"] = s1["O"]; cands.append(dc)
    if is15 and c["dir"] != 0:
        k = I15[tc - M15]; b15, p15 = B15[k], B15[k - 1]; d = c["dir"]; G = dedupe(levels_as_of(b15["t"])); GA = dedupe(levels_as_of(b15["t"], for_arm=True))
        sw = [g for g in GA if ((p15["c"] > g[0] + TOL and b15["l"] < g[0] - TOL and b15["c"] > g[0] + TOL) if d == 1 else (p15["c"] < g[0] - TOL and b15["h"] > g[0] + TOL and b15["c"] < g[0] - TOL))]
        if sw:
            g = sorted(sw, key=lambda g: -(g[0]) * d)[0]
            cands.append(decide("L4" if d == 1 else "S4", d, b15["c"], b15["l"] if d == 1 else b15["h"], g[0], G, we, tc)); cands[-1]["level_name"] = g[1]
            if RETEST: cands[-1] = retest(cands[-1], g[0])
            if SWEEP == "record": cands[-1]["skip"].append("sweep-record")
        ac = [g for g in GA if ((p15["c"] <= g[0] + TOL and b15["c"] > g[0] + TOL) if d == 1 else (p15["c"] >= g[0] - TOL and b15["c"] < g[0] - TOL))]
        if ac:
            g = sorted(ac, key=lambda g: -(g[0]) * d)[0]
            wb = c["bars"]; kw = [i for i, x in enumerate(wb) if x["t"] == b15["t"]][0]
            ez = kw > 0 and (b15["l"] < min(x["l"] for x in wb[:kw]) if d == 1 else b15["h"] > max(x["h"] for x in wb[:kw]))
            dc = decide("L2" if d == 1 else "S2", d, g[0], b15["l"] if d == 1 else b15["h"], g[0], G, we, tc); dc["level_name"] = g[1]
            if ez: dc["skip"].append("extreme-zone")
            dc["limit"] = True; cands.append(dc)
    return cands

events, trades = [], []
DAY_USD = [0.0]
pos = None; pend = None; queued = None
def ev(**k): events.append(k)

def decide(setup, d, entry, raw_stop, level, G, we, t_close, h4o=None):
    stop_raw = raw_stop - PAD if d == 1 else raw_stop + PAD
    stop = cap_stop(d, entry, stop_raw)
    ext = raw_stop; rlev = h4o if setup[1:] in ("1", "1b") else level
    p5 = pivot(B5, I5, M5, t_close, d, entry, ext, 12); p15 = pivot(B15, I15, M15, t_close - (t_close % M15), d, entry, ext, 8)
    h1 = PA1.get(t_close, {}); h4 = PA.get(t_close, {})
    feat = dict(ext=ext, rlev=rlev, p5=p5, p15=p15, lvin=levels_in(G, d, entry), h1dir=h1.get("dir"), h1ph=h1.get("ph"), h1side=(1 if entry > (h1.get("O") or entry) + TOL else -1 if entry < (h1.get("O") or entry) - TOL else 0),
                h4ph=h4.get("ph"), nR=h4.get("nR"), nF=h4.get("nF"), into=(t_close - (we - 14400)) // 60, raw_dist=round(abs(entry - stop_raw), 2))
    if SSTOP != 'off' and abs(entry - stop) > SWIDE:
        v = rlev if SSTOP == 'level' else p5 if SSTOP == 'swing5' else p15
        if v is not None:
            s2 = v - SBUF if d == 1 else v + SBUF
            if (s2 - stop) * d > 0 and (entry - s2) * d >= SMIN: stop_raw = s2; stop = cap_stop(d, entry, s2)
    if MINSTOP > 0 and abs(entry - stop) < MINSTOP: stop_raw = entry - d * MINSTOP; stop = stop_raw
    t = targets(G, d, entry); skip = []
    if (we - t_close) / 60 <= LATE_MIN + 1e-9: skip.append("late4h")
    if t[0] is None: skip.append("noT1")
    w = window(t_close)
    if w: skip.append("window: " + w)
    dist = abs(entry - stop)
    if MAXSTOP > 0 and dist > MAXSTOP + 1e-9: skip.append("stop-wide")
    q = qty_for(dist)
    if q <= 0: skip.append("size-0")
    if DAYSTOP > 0 and DAY_USD[0] <= -DAYSTOP + 1e-9: skip.append("daily-stop")
    if LATE3 > 0 and levels_in(G, d, entry) >= LATE3: skip.append("late3")
    if ROOM > 0 and t[0] is not None and dist > 0 and (t[0][0] - entry) * d / dist < ROOM - 1e-9: skip.append("room")
    if NOSWEEP and setup[1:] == "4" and sess_of(t_close - 1) in NOSWEEP: skip.append("no-sweep-session")
    h1on = 3 <= (h1.get("ph") or 0) <= 5
    if H1F == "with" and not (h1on and h1.get("dir") == d): skip.append("h1-not-with")
    if H1F == "notagainst" and h1on and h1.get("dir") == -d: skip.append("h1-against")
    return dict(qty=q, setup=setup, dir=d, entry=entry, stop=stop, stop_raw=stop_raw, t=t, level=level, skip=skip, trail=[g[0] for g in G if (g[0] - entry) * d > 0], feat=feat)

def retest(dc, lvl):   # SIM_RETEST: rest a limit at the reclaimed level instead of entering at the close (targets as built)
    d = dc["dir"]; e = lvl + d * RTOFF
    if (dc["entry"] - e) * d <= 0 or (e - dc["stop"]) * d <= 0: return dc
    dist = abs(e - dc["stop"]); sk = [x for x in dc["skip"] if x != "stop-wide"]
    if MAXSTOP > 0 and dist > MAXSTOP + 1e-9: sk.append("stop-wide")
    return dict(dc, entry=e, limit=True, retest=True, skip=sk, feat=dict(dc["feat"], retest_from=dc["entry"]))

def open_pos(dc, fill, t_fill, live_from, kind_entry):
    t = dc["t"]
    legs = [dict(tp=t[0][0] if t[0] else None), dict(tp=t[1][0] if t[1] else None), dict(tp=(t[2][0] if (t[1] and t[2]) else None))]
    for L, q in zip(legs, legs_qty(dc.get("qty", 3))):
        L["q"] = q
        if q == 0: L["out"] = dict(px=fill, t=t_fill, why="unused")
    return dict(setup=dc["setup"], dir=dc["dir"], entry=fill, t_fill=t_fill, stop=dc["stop"], stop0=dc["stop"], live_from=live_from, legs=legs, tp1_at=None,
                trail=dc["trail"], level=dc["level"], h4open=dc.get("h4open"), exits=[], feat=dc.get("feat", {}), mfe=0.0, mae=0.0, t_mfe=None, tgt_names=[x[1] if x else None for x in t], tgt=[x[0] if x else None for x in t])

def close_legs(p, px, t, why):
    for i, L in enumerate(p["legs"]):
        if "out" not in L: L["out"] = dict(px=px, t=t, why=why); p["exits"].append(dict(leg=i + 1, px=px, t=hm(t), why=why))

if os.environ.get("SIM_SIGNALS"):   # every close of the trade day(s), candidates as if flat (no position / pending / queue); refs logged
    out = []; days = [d for d in sorted(TDS) if str(d) >= os.environ.get("SIM_FROM", tdate) and str(d) <= tdate]
    for dday in days:
        bars = [b for b in m1 if trade_day(b["t"]) == dday]
        for b in B5:
            tc = b["t"] + M5
            if tc <= bars[0]["t"] or tc > bars[-1]["t"] + M1: continue
            c = ctx_dir(tc); is15 = tc % M15 == 0
            for dc in cands_at(tc, c, is15):
                tau = tc - (M5 if dc["setup"] in ("L1", "L1b", "S1", "S1b") else M15)
                out.append(dict(tc=tc, setup=dc["setup"], dir=dc["dir"], entry=dc["entry"], stop=dc["stop"], level=dc["level"], T=[x[0] if x else None for x in dc["t"]],
                                skip=sorted(x for x in dc["skip"] if not x.startswith("window")), ez="extreme-zone" in dc["skip"], refs=refs_at(tau), tau=tau))
            if c["d0"] == 0 and (is15 or tc in L1sig): out.append(dict(tc=tc, setup="doji", dir=0, refs={}, tau=tc))
            out.append(dict(tc=tc, setup="refs", dir=0, refs5=refs_at(tc - M5), refs15=refs_at(tc - M15)))
    json.dump(out, open(OUT, "w")); print("signals", len(out)); sys.exit(0)
t = T0
while t < T1E + 2 * H1:
    b = m1[IDX[t]] if t in IDX else None
    # a) the minute opens: queued market actions, time events
    if queued:
        q = queued; queued = None
        if q["kind"] == "enter" and b:
            dc = q["dc"]; px = b["o"]; fill = px + dc["dir"] * MKT_BUF   # the bot sends a marketable limit MKT_BUF past the live price; the rig gateway fills it AT that limit
            stop = cap_stop(dc["dir"], px, dc["stop_raw"])   # the bot caps the stop from the live price at the order
            dc = dict(dc, stop=stop)
            if (px - stop) * dc["dir"] <= 0: ev(t=hm(t), what="skip", setup=dc["setup"], why="stop-passed")
            else:
                pos = open_pos(dc, fill, t, t, "market"); ev(t=hm(t), what="fill", setup=dc["setup"], dir=dc["dir"], px=fill, stop=stop, T=pos["tgt"], names=pos["tgt_names"])
        elif q["kind"] == "exit" and pos and b:
            close_legs(pos, b["o"], t, q["why"])
    m = pt_min(t)
    if pos and b and m in (325, 785):   # morning hold 05:25 / session close 13:05 flatten
        close_legs(pos, b["o"], t, "morning-hold" if m == 325 else "session-close")
    if pend and (window(t) or (pend["we"] - t) <= LATE_MIN * 60):
        ev(t=hm(t), what="cancel", setup=pend["setup"], level=pend["level"], why="window" if window(t) else "late4h"); pend = None
    # b) fills inside the minute
    if b:
        if pend and t >= pend["live_from"]:
            d = pend["dir"]
            if (b["l"] <= pend["entry"] if d == 1 else b["h"] >= pend["entry"]):
                dc = pend["dc"]; pos = open_pos(dc, pend["entry"], t, t + M1, "limit"); ev(t=hm(t), what="fill", setup=dc["setup"], dir=d, px=pend["entry"], stop=dc["stop"], T=pos["tgt"], names=pos["tgt_names"], limit=True); pend = None
            elif (b["h"] >= pend["t1"] if d == 1 else b["l"] <= pend["t1"]):
                ev(t=hm(t + M1), what="cancel", setup=pend["setup"], level=pend["level"], why="next-level"); pend = None
        if pos and t >= pos["live_from"] and any("out" not in L for L in pos["legs"]):
            d = pos["dir"]
            fav = (b["h"] - pos["entry"]) * d if d == 1 else (pos["entry"] - b["l"])
            adv = (pos["entry"] - b["l"]) if d == 1 else (b["h"] - pos["entry"])
            if fav > pos["mfe"]: pos["mfe"] = fav; pos["t_mfe"] = t
            pos["mae"] = max(pos["mae"], adv)
            if (b["l"] <= pos["stop"] if d == 1 else b["h"] >= pos["stop"]):
                close_legs(pos, pos["stop"], t + M1, "stop" if pos["stop"] == pos["stop0"] else "trail-stop")
            else:
                L0 = pos["legs"][0]
                if "out" not in L0 and L0["tp"] is not None and (b["h"] >= L0["tp"] if d == 1 else b["l"] <= L0["tp"]):
                    L0["out"] = dict(px=L0["tp"], t=t + M1, why="T1"); pos["exits"].append(dict(leg=1, px=L0["tp"], t=hm(t + M1), why="T1")); pos["tp1_at"] = t
                    if BE and (pos["entry"] - pos["stop"]) * d > 0: ev(t=hm(t + M1), what="breakeven", setup=pos["setup"], old=pos["stop"], new=pos["entry"]); pos["stop"] = pos["entry"]
                elif pos["tp1_at"] is not None and t > pos["tp1_at"]:
                    for i in (1, 2):
                        L = pos["legs"][i]
                        if "out" not in L and L["tp"] is not None and (b["h"] >= L["tp"] if d == 1 else b["l"] <= L["tp"]):
                            L["out"] = dict(px=L["tp"], t=t + M1, why="T%d" % (i + 1)); pos["exits"].append(dict(leg=i + 1, px=L["tp"], t=hm(t + M1), why="T%d" % (i + 1)))
        if pos and all("out" in L for L in pos["legs"]):
            pts = sum((L["out"]["px"] - pos["entry"]) * pos["dir"] * L["q"] for L in pos["legs"]); DAY_USD[0] += pts * 2
            trades.append(dict(qty=sum(L["q"] for L in pos["legs"]), dist=round(abs(pos["entry"] - pos["stop0"]), 2), full=all(L["out"]["why"] in ("stop", "unused") for L in pos["legs"]), setup=pos["setup"], dir=pos["dir"], fill_t=hm(pos["t_fill"]), entry=pos["entry"], stop=pos["stop0"], feat=pos["feat"], mfe=round(pos["mfe"], 2), mae=round(pos["mae"], 2), mins=(max(L["out"]["t"] for L in pos["legs"]) - pos["t_fill"]) // 60, mfe_min=None if pos["t_mfe"] is None else (pos["t_mfe"] - pos["t_fill"]) // 60, T=pos["tgt"], names=pos["tgt_names"], exits=pos["exits"], pts=round(pts, 2), usd=round(pts * 2, 2)))
            ev(t=hm(t + M1), what="flat", setup=pos["setup"], pts=round(pts, 2)); pos = None
    # c) the minute closes
    tc = t + M1
    if TXN and pos and queued is None and pos["tp1_at"] is None and tc - pos["t_fill"] >= TXN * 60 and pos["mfe"] < TXX and any("out" not in L for L in pos["legs"]):
        queued = dict(kind="exit", why="time-exit")
    if tc % M5 == 0 and b:
        k5 = B5[I5[tc - M5]]
        is15 = tc % M15 == 0
        c = ctx_dir(tc)
        # open-trade management
        if pos and queued is None:
            d = pos["dir"]
            if pos["setup"] in ("L1", "L1b", "S1", "S1b"):
                if (k5["c"] < pos["h4open"] - TOL if d == 1 else k5["c"] > pos["h4open"] + TOL): queued = dict(kind="exit", why="reclaim-failed")
            if FAIL5 and queued is None and pos["setup"] not in ("L1", "L1b", "S1", "S1b") and (k5["c"] < pos["level"] - TOL if d == 1 else k5["c"] > pos["level"] + TOL): queued = dict(kind="exit", why="level-failed-5m")
            if is15 and queued is None:
                b15 = B15[I15[tc - M15]]
                if pos["setup"] not in ("L1", "L1b", "S1", "S1b") and (b15["c"] < pos["level"] - TOL if d == 1 else b15["c"] > pos["level"] + TOL): queued = dict(kind="exit", why="level-failed")
                else:
                    best = None
                    for y in pos["trail"]:
                        if (y - pos["entry"]) * d > 0 and (b15["c"] - y) * d > TOL:
                            s = y - d * PAD
                            if best is None or (s - best) * d > 0: best = s
                    if best is not None and (best - pos["stop"]) * d > 1e-9:
                        ev(t=hm(tc), what="trail", setup=pos["setup"], old=pos["stop"], new=best); pos["stop"] = best
        if pend and is15 and c["dir"] != pend["dir"]:
            ev(t=hm(tc), what="cancel", setup=pend["setup"], level=pend["level"], why="flip"); pend = None
        # new entries (flat, nothing resting, nothing queued)
        if pos is None and (pend is None or YIELD) and queued is None and tc < T1E:
            cands = cands_at(tc, c, is15); ws, we = c["ws"], c["we"]
            for dc in cands:
                dc["aligned"] = aligned(tc, dc["dir"])
                if pend is not None and (dc.get("limit") or not YIELD): dc["skip"].append("in-position")
                if dc["skip"]:
                    ev(t=hm(tc), what="skip", setup=dc["setup"], dir=dc["dir"], entry=dc["entry"], why=",".join(dc["skip"])); continue
                if dc.get("limit"):
                    n = sum(1 for e in events if e.get("what") == "arm" and e.get("h4") == ws)
                    if not dc.get("retest"): dc["setup"] = (("L2" if n == 0 else "L3") if dc["dir"] == 1 else ("S2" if n == 0 else "S3"))
                    pend = dict(setup=dc["setup"], dir=dc["dir"], entry=dc["entry"], level=dc["level"], t1=dc["t"][0][0], we=min(we, tc + RTMAX * 60 + LATE_MIN * 60) if dc.get("retest") else we, live_from=tc, dc=dc)
                    ev(t=hm(tc), what="arm", setup=dc["setup"], dir=dc["dir"], level=dc["level"], name=dc.get("level_name"), stop=dc["stop"], T=[x[0] if x else None for x in dc["t"]], h4=ws, aligned=dc["aligned"])
                else:
                    if pend is not None:   # r2.2 (r2.1 review SHOULD 1): the market setup cancels the resting limit
                        ev(t=hm(tc), what="cancel", setup=pend["setup"], level=pend["level"], why="yield:" + dc["setup"]); pend = None
                    queued = dict(kind="enter", dc=dc)
                    ev(t=hm(tc), what="signal", setup=dc["setup"], dir=dc["dir"], entry=dc["entry"], stop=dc["stop"], T=[x[0] if x else None for x in dc["t"]], aligned=dc["aligned"])
                break
    t += M1

summary = dict(date=tdate, trades=trades, events=events)
print(json.dumps(trades, indent=1))
print("\n".join(f"{e['t']} {e['what']} {e.get('setup','')} {json.dumps({k: v for k, v in e.items() if k not in ('t','what','setup')})}" for e in events))
if OUT: json.dump(summary, open(OUT, "w"), indent=1)
