"""edge r2.1 witness check: the bot's trades on the rig gateway (gw.log fills + the reclaim4h_exit rows) vs the independent simulator's expected trades (sim21.py).
Run: python3 -I witness21.py <run dir> <sim json> [from-iso] [to-iso]"""
import json, sys
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
PT = ZoneInfo("America/Los_Angeles")
run, simf = sys.argv[1], sys.argv[2]
lo = sys.argv[3] if len(sys.argv) > 3 else None; hi = sys.argv[4] if len(sys.argv) > 4 else None
sim = json.load(open(simf))["trades"]
def pt(ts): return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(PT).strftime("%m/%d %H:%M")
ev = [json.loads(l) for l in open(run + "/gw.log") if l.strip()]
orders = {e["id"]: e for e in ev if e["ev"] == "place"}
fills = [e for e in ev if e["ev"] == "fill"]
# bot trades: an entry fill opens (pos from 0), then every fill until pos 0
trades, cur = [], None
for f in fills:
    o = orders.get(f["id"], {}); prev = 0 if cur is None else cur["pos"]
    if cur is None:
        cur = dict(t=pt(f["at"]), dir=1 if f["pos"] > 0 else -1, entry=f["px"], size=abs(f["pos"]), exits=[], pos=f["pos"])
        cur["stop"] = None; cur["limits"] = []
        continue
    for _ in range(int(f.get("size", 1))): cur["exits"].append((pt(f["at"]), "stop" if o.get("type") == 4 else "limit" if o.get("type") == 1 else "market", f["px"]))   # one row per contract
    cur["pos"] = f["pos"]
    if f["pos"] == 0: trades.append(cur); cur = None
for t in trades:   # the first stop placed after the entry = the initial stop; limits = TP1 then TP2 / TP3
    pass
first_stop = {}
for e in ev:
    if e["ev"] == "place" and e["type"] == 4:
        k = pt(e["at"]); first_stop.setdefault(k, e["stop"])
rows = []
for l in open(run + "/bot/trade-journal-MNQ.jsonl", "rb").readlines()[-30000:]:
    try: d = json.loads(l)
    except Exception: continue
    if d.get("type") == "reclaim4h_exit": rows.append(d)
def inwin(t):
    return (lo is None or t >= lo) and (hi is None or t <= hi)
S = [s for s in sim if inwin(s["fill_t"])]; B = [b for b in trades if inwin(b["t"])]
print(f"expected (simulator) {len(S)} trades, bot {len(B)} trades, exit rows {len(rows)}")
ok = 0
for i in range(max(len(S), len(B))):
    s = S[i] if i < len(S) else None; b = B[i] if i < len(B) else None
    se = (s["setup"], s["fill_t"], s["dir"], s["entry"], [ (e["px"], e["t"]) for e in s["exits"] ]) if s else None
    be = (b["t"], b["dir"], b["entry"], b["size"], [ (x[2], x[0]) for x in b["exits"] ]) if b else None
    m = bool(s and b and s["fill_t"] == b["t"] and s["dir"] == b["dir"] and abs(s["entry"] - b["entry"]) < 1e-6 and b["size"] == 3
             and sorted(round(e["px"], 2) for e in s["exits"]) == sorted(round(x[2], 2) for x in b["exits"]))
    ok += m
    print(("MATCH " if m else "DIFF  ") + json.dumps(dict(sim=se, bot=be)))
print(f"{ok} of {len(S)} expected trades matched (setup time, side, entry, 3 contracts, every leg exit price)")
