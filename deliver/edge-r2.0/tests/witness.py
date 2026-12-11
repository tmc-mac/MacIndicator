# witness report: python3 -I witness.py <run dir> <per_trade csv> <td>
import json, sys, csv
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
PT = ZoneInfo("America/Los_Angeles")
run, csvf, td = sys.argv[1:4]
pt = lambda iso: datetime.fromisoformat(iso.replace('Z', '+00:00')).astimezone(PT).strftime('%m-%d %H:%M:%S')
gw = [json.loads(l) for l in open(run + '/gw.log') if l.strip()]
print('BROKER (fake gateway) order events:')
for e in gw:
    if e['ev'] == 'place': print(f"  {pt(e['at'])} PT place #{e['id']} {'BUY' if e['side']==0 else 'SELL'} {e['size']} {({1:'LIMIT',2:'MARKET',4:'STOP',3:'STOPLIMIT'}).get(e['type'])} {e.get('limit') or e.get('stop') or ''}")
    elif e['ev'] == 'fill': print(f"  {pt(e['at'])} PT FILL  #{e['id']} {'BUY' if e['side']==0 else 'SELL'} {e['size']} @ {e['px']} -> position {e['pos']}")
    elif e['ev'] == 'cancel': print(f"           cancel #{e['id']}")
rows = [json.loads(l) for l in open(run + '/bot/trade-journal-MNQ.jsonl') if '"reclaim4h_' in l]
print('\nJOURNAL reclaim4h rows:')
for r in rows:
    t = datetime.fromtimestamp(r['t'] / 1000, PT).strftime('%m-%d %H:%M:%S')
    if r['type'] == 'reclaim4h_signal':
        print(f"  {t} signal {r['kind']} {'L' if r['dir']==1 else 'S'} taken={r['taken']} skip={r['skip']} entry={r['entry']} stop={r['stop']} T1={r['t1']} {r['t1Name']} T2={r['t2']} {r['t2Name']} levelsIn={r['levelsIn']} T={r['trend']} wick={r['wick']} minsLeft={r['minsLeft']} contracts={r.get('contracts')}")
    elif r['type'] == 'reclaim4h_exit':
        print(f"  {t} EXIT {r['exitReason']} entry={r['entry']} contracts={r['contracts']} legs={r['legs']} MFE={r['mfePts']} MAE={r['maePts']}")
    else: print(f"  {t} {r['type']} {r.get('kind')} {r.get('reason') or r.get('close5m') or ''}")
print('\nEXPECTED (study, stop b, half T1 / runner T2):')
for x in csv.DictReader(open(csvf)):
    if x['stop_rule'] == 'b_reclaimbar' and x['variant'] == 'ii' and x['td'] == td:
        print(f"  {x['entry_time_pt']} {x['kind']} {'L' if x['dir']=='1' else 'S'} entry {x['entry']} stop {x['stop']} T1 {x['t1']} {x['t1_name']} T2 {x['t2']} {x['t2_name']} -> {x['exit']} {x['exit_time_pt']} pts {x['pts']}")
