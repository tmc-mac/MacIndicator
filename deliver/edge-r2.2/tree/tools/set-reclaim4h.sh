#!/bin/bash
# edge r2.1: the 4H reclaim switches. Run it ONLY when FLAT (show is read-only and can run any time). One restart. In config-local.json:
#   bash set-reclaim4h.sh show        -> prints the settings in force (config-local.json, or the shipped defaults) and whether the installed bot knows them. No restart.
#   bash set-reclaim4h.sh live | record | off   -> reclaim4h.mode: trade the reclaim setups (shipped) | journal rows only, NO order | nothing at all.
#   bash set-reclaim4h.sh legacy-on | legacy-off -> legacySetups "live" (the old level-touch setups trade again, as edge r1.8) | "off" (shipped: no order from them).
#   bash set-reclaim4h.sh set KEY VALUE         -> one edge r2.1 switch (reclaim4h.KEY), checked before anything is written:
#        engine r21|r20 (r20 = edge r2.0 exactly)   direction p4h|trend   engulfFlip / l1 / l2 / l4 / l5 / trail / holdPast4h / limitExpiry / keepLimitOnRestart /
#        shadow / alignedTag / late3  on|off   l1Stop extreme|reclaimCandle   levels full|study   stopCapPts (1-500)   fixedContracts (0-5)   maxRiskUsd (> 0)
#        max4h (0-20)   dojiPct (0 to below 1)   trendTemplate on|off (engine r20 only)
#        edge r2.2: directionSource priceAction|p4h   entryOnFavorClose on|off   sweepSetups trade|record   ltfOpens journal|trade   controlRead on|off   indicatorLevels on|off
#        edge r2.2 full-stop fixes: late3 on|off (shipped off)   levelExit5m on|off (on)   noSweepSessions ny|off (ny)   retestEntry on|off (off)   retestOffsetPts (0-50)   retestMaxMin (1-240)
#        edge r2.2 Mac's chart (12/17): engineRules v409|v47c (shipped v409 = the 4H Live Model v4.0.9 on Mac's chart)   roomMinR (0 = off, shipped; up to 5)
#        fixedContracts 1 or 2 is refused (the T1 / T2 / T3 plan needs 3 or more; 0 = sized by maxRiskPerTradeUsd)
#   bash set-reclaim4h.sh clear       -> removes the reclaim4h and legacySetups lines: the shipped defaults apply. Run it BEFORE rolling back to r1.8 or older
#                                        (those builds REFUSE TO START with a reclaim4h or legacySetups line).
# The bot prints "[reclaim4h] ... switches={...}" at startup; this script checks the asked values in it after the restart, or puts the file back.
set -u
D=${MACBOT_DIR:-/opt/mac-bot}; SVC=mac-bot-live.service; CFG="$D/config-local.json"; WANT=${1:-}; TAG=reclaim4h
USAGE='usage: bash set-reclaim4h.sh show | live | record | off | legacy-on | legacy-off | set KEY VALUE | clear'
case "$WANT" in show|live|record|off|trend-on|trend-off|legacy-on|legacy-off|clear) [ -z "${2:-}" ] || { echo "$USAGE"; exit 1; };; set) [ -n "${2:-}" ] && [ -n "${3:-}" ] && [ -z "${4:-}" ] || { echo "$USAGE"; exit 1; };; *) echo "$USAGE"; exit 1;; esac
# the settings after the change (mode, trend, legacy) and the edits, from the current file
PLAN=$(python3 -I - "$CFG" "$WANT" "${2:-}" "${3:-}" <<'PY'
import json, os, sys
path, want, key, val = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
ONOFF = ['engulfFlip', 'l1', 'l2', 'l4', 'l5', 'trail', 'holdPast4h', 'limitExpiry', 'keepLimitOnRestart', 'shadow', 'alignedTag', 'late3', 'trendTemplate', 'levelExit5m', 'retestEntry']
ENUM = dict({k: ['on', 'off'] for k in ONOFF}, engine=['r21', 'r20'], direction=['p4h', 'trend'], l1Stop=['extreme', 'reclaimCandle'], levels=['full', 'study'],
            directionSource=['priceAction', 'p4h'], noSweepSessions=['ny', 'off'], entryOnFavorClose=['off', 'on'], sweepSetups=['trade', 'record'], ltfOpens=['journal', 'trade'], controlRead=['on', 'off'], indicatorLevels=['on', 'off'], engineRules=['v409', 'v47c'])
NUM = dict(stopCapPts=(1, 500, False), fixedContracts=(0, 5, True), maxRiskUsd=(1, 100000, False), max4h=(0, 20, True), dojiPct=(0, 0.99, False), retestOffsetPts=(0, 50, False), retestMaxMin=(1, 240, True), roomMinR=(0, 5, False))
DEF = dict(mode='live', engine='r21', direction='p4h', engulfFlip='on', l1='on', l2='on', l4='on', l5='on', l1Stop='extreme', stopCapPts=150, fixedContracts=3, maxRiskUsd=900, trail='on', holdPast4h='on',
           limitExpiry='off', keepLimitOnRestart='on', shadow='on', alignedTag='on', levels='full', late3='off', max4h=0, dojiPct=0.10, trendTemplate='on',
           directionSource='priceAction', entryOnFavorClose='on', sweepSetups='trade', ltfOpens='journal', controlRead='on', indicatorLevels='on',
           levelExit5m='on', noSweepSessions='ny', retestEntry='off', retestOffsetPts=3, retestMaxMin=60, engineRules='v409', roomMinR=0)
try: d = json.load(open(path)) if os.path.exists(path) else {}
except Exception: print('BAD'); sys.exit(0)
if not isinstance(d, dict): print('BAD'); sys.exit(0)
r = d.get('reclaim4h') if isinstance(d.get('reclaim4h'), dict) else {}
leg = d.get('legacySetups', 'off')
if want == 'show':
    for k in DEF: print('reclaim4h.%s: %s%s' % (k, json.dumps(r.get(k, DEF[k])), '' if k in r else ' (shipped default)'))
    print('legacySetups: %s%s' % (json.dumps(leg), '' if 'legacySetups' in d else ' (shipped default)')); sys.exit(0)
if want == 'clear': print(json.dumps({'mode': 'live', 'legacySetups': 'off', 'engine': 'r21'})); print('del reclaim4h del legacySetups'); sys.exit(0)
if want in ('live', 'record', 'off'): key, v = 'mode', want
elif want.startswith('trend-'): key, v = 'trendTemplate', want[6:]
elif want.startswith('legacy-'): key, v = None, None
else:
    if key in ENUM:
        if val not in ENUM[key]: print('ERR reclaim4h.%s must be one of %s' % (key, '|'.join(ENUM[key]))); sys.exit(0)
        v = val
    elif key in NUM:
        lo, hi, whole = NUM[key]
        try: v = int(val) if whole else float(val)
        except Exception: print('ERR reclaim4h.%s must be a number' % key); sys.exit(0)
        if whole and str(v) != val.strip(): print('ERR reclaim4h.%s must be a whole number' % key); sys.exit(0)
        if not (lo <= v <= hi): print('ERR reclaim4h.%s must be from %s to %s' % (key, lo, hi)); sys.exit(0)
        if key == 'fixedContracts' and v in (1, 2): print('ERR reclaim4h.fixedContracts %s is refused: the reclaim plan puts one contract at each of T1, T2 and T3, so it needs 3 or more (or 0 = sized by maxRiskPerTradeUsd)' % v); sys.exit(0)
    else: print('ERR unknown switch %s' % key); sys.exit(0)
if want.startswith('legacy-'):
    leg = 'live' if want == 'legacy-on' else 'off'; print(json.dumps({'legacySetups': leg})); print('set legacySetups ' + json.dumps(leg)); sys.exit(0)
r = dict(r); r[key] = v
eng = r.get('engine', 'r21')
if eng == 'r21':
    fc, cap, mr = r.get('fixedContracts', 3), r.get('stopCapPts', 150), r.get('maxRiskUsd', 900)
    if fc > 0 and mr < fc * cap * 2: print('ERR reclaim4h.maxRiskUsd %s cannot cover %s contracts at the %s-pt stop cap ($%s): the bot would refuse to start' % (mr, fc, cap, fc * cap * 2)); sys.exit(0)
exp = {key: v, 'legacySetups': leg}
if key == 'trendTemplate': exp = {'engine': 'r20', 'trendTemplate': v, 'legacySetups': leg} if eng == 'r20' else {'legacySetups': leg}
if key == 'engine': exp = {'engine': v, 'legacySetups': leg}
print(json.dumps(exp)); print('set reclaim4h ' + json.dumps(r, separators=(',', ':')))
PY
)
[ "$PLAN" = BAD ] && { echo "STOP: config-local.json is not a JSON object. Nothing changed."; exit 1; }
case "$PLAN" in ERR*) echo "STOP: ${PLAN#ERR }. Nothing changed."; exit 1;; esac
if [ "$WANT" = show ]; then
  echo "4H reclaim settings in $CFG:"; echo "$PLAN"
  if grep -q "engineRules" "$D/live-executor.js" 2>/dev/null; then echo "installed bot: edge r2.2 on Mac's chart rules or newer (knows every switch above)"
  elif grep -q "retestEntry" "$D/live-executor.js" 2>/dev/null; then echo "installed bot: edge r2.2 with the full-stop fixes (knows every switch above except engineRules, roomMinR; its defaults differ: late3 on, retestEntry on, v4.7c engine)"
  elif grep -q "candleEngineLib" "$D/live-executor.js" 2>/dev/null; then echo "installed bot: edge r2.2 before the full-stop fixes (knows every switch above except levelExit5m, noSweepSessions, retestEntry, retestOffsetPts, retestMaxMin)"
  elif grep -q "reclaim21Lib" "$D/live-executor.js" 2>/dev/null; then echo "installed bot: edge r2.1 (knows every switch above except directionSource, entryOnFavorClose, sweepSetups, ltfOpens, controlRead, indicatorLevels)"
  elif grep -q "reclaim4hLib" "$D/live-executor.js" 2>/dev/null; then echo "installed bot: edge r2.0 (knows mode, trendTemplate and legacySetups only)"
  else echo "installed bot: does NOT know reclaim4h / legacySetups (older than r2.0): such a line in config-local.json would stop it from starting"; fi
  exit 0
fi
case "${2:-}" in engineRules|roomMinR) grep -q "engineRules" "$D/live-executor.js" 2>/dev/null || { echo "STOP: reclaim4h.${2} needs edge r2.2 on Mac's chart rules (12/17 night) or newer installed. Nothing changed."; exit 1; };; esac
case "${2:-}" in levelExit5m|noSweepSessions|retestEntry|retestOffsetPts|retestMaxMin) grep -q "retestEntry" "$D/live-executor.js" 2>/dev/null || { echo "STOP: reclaim4h.${2} needs edge r2.2 with the full-stop fixes (12/17 evening) or newer installed. Nothing changed."; exit 1; };; esac
case "${2:-}" in directionSource|entryOnFavorClose|sweepSetups|ltfOpens|controlRead|indicatorLevels) grep -q "candleEngineLib" "$D/live-executor.js" 2>/dev/null || { echo "STOP: reclaim4h.${2} needs edge r2.2 or newer installed. Nothing changed."; exit 1; };; esac
grep -q "reclaim21Lib" "$D/live-executor.js" 2>/dev/null || { echo "STOP: the installed bot is not edge r2.1 (install edge r2.1 first; for clear on an older bot edit the lines out by hand). Nothing changed."; exit 1; }
EXPJ=$(echo "$PLAN" | sed -n 1p); read -r -a EDITS <<< "$(echo "$PLAN" | sed -n 2p)"
read -r -p "Is the bot FLAT (no MNQ position, no working MNQ orders)? Type YES: " A
[ "$A" = YES ] || { echo "Nothing changed."; exit 1; }
[ "$WANT" != clear ] && { echo; echo "NOTE: this leaves a reclaim4h / legacySetups line in config-local.json. Edge r1.8 and older refuse to start with it: run  bash set-reclaim4h.sh clear  before a rollback."; }

# ---- r13.6.1 shared core (byte-identical in set-open.sh, set-retest.sh and set-samedir.sh; tests/tools.r1361.test.cjs checks that) ----
# config-local.json is never written in place. A temp file in the same folder (same owner and mode) is written, fsynced, read back and parsed, then renamed over
# config-local.json and the folder is fsynced. A failure before that rename leaves config-local.json byte for byte as it was. After the rename, ANY failure
# (the write not confirmed, CONFIG-LOCAL ERROR, FATAL, the service not active, no startup line within 2 min, the startup line showing another value) puts the
# backup back the same way, checks its sha256, restarts the bot and checks that start too. "Nothing changed" is printed only when the file's sha256 equals the
# one read before the change (and, after a restart, the bot is active and printed its [lv1] startup line).
h16() { if [ -e "$1" ]; then sha256sum < "$1" | cut -c1-16; else echo ABSENT; fi; }
cfgpy() { python3 -I - "$@" <<'PY'
import errno, hashlib, json, os, sys, tempfile
op, path = sys.argv[1], sys.argv[2]
folder = os.path.dirname(os.path.abspath(path))
def die(code, why): print(why); sys.exit(code)
def load():
    try: d = json.load(open(path)) if os.path.exists(path) else {}
    except Exception: die(1, 'not JSON')
    if not isinstance(d, dict): die(1, 'not a JSON object')
    return d
def edits(d, a):
    while a:
        if a[0] == 'set': d[a[1]] = json.loads(a[2]); a = a[3:]
        elif a[0] == 'del': d.pop(a[1], None); a = a[2:]
        else: die(5, 'bad edit ' + a[0])
    return d
def fsync_folder():
    fd = os.open(folder, os.O_RDONLY)
    try: os.fsync(fd)
    finally: os.close(fd)
def stage(data, like):
    st = os.stat(like) if like and os.path.exists(like) else None
    um = os.umask(0); os.umask(um)
    try: fd, tmp = tempfile.mkstemp(dir=folder, prefix='.config-local.json.', suffix='.tmp')
    except Exception as e: die(2, f'no temp file: {e}')
    try:
        try:
            if st and (st.st_uid, st.st_gid) != (os.geteuid(), os.getegid()): os.fchown(fd, st.st_uid, st.st_gid)
            os.fchmod(fd, st.st_mode & 0o7777 if st else 0o666 & ~um)
            view, off = memoryview(data), 0
            while off < len(data): off += os.write(fd, view[off:])
            os.fsync(fd)
        finally: os.close(fd)
        with open(tmp, 'rb') as f: back = f.read()
        if back != data: raise OSError(errno.EIO, 'the temp file does not read back as written')
        if not isinstance(json.loads(back.decode('utf-8')), dict): raise ValueError('the temp file is not a JSON object')
        t = os.stat(tmp)
        if st and (t.st_uid, t.st_gid, t.st_mode & 0o7777) != (st.st_uid, st.st_gid, st.st_mode & 0o7777): raise OSError(errno.EPERM, 'owner / mode could not be kept')
    except Exception as e:
        try: os.unlink(tmp)
        except OSError: pass
        die(2, f'{type(e).__name__}: {e}')
    return tmp
def swap(tmp):
    try: os.rename(tmp, path)
    except Exception as e:
        try: os.unlink(tmp)
        except OSError: pass
        die(2, f'rename failed: {e}')
    try: fsync_folder()
    except Exception as e: die(3, f'the folder could not be fsynced after the rename: {e}')
if op == 'edit': swap(stage((json.dumps(edits(load(), sys.argv[3:]), indent=2) + '\n').encode(), path))
elif op == 'verify':
    d, a = load(), sys.argv[3:]
    while a:
        if a[0] == 'set' and (a[1] not in d or d[a[1]] != json.loads(a[2])): die(4, f'{a[1]} is not {a[2]}')
        if a[0] == 'del' and a[1] in d: die(4, f'{a[1]} is still there')
        a = a[3:] if a[0] == 'set' else a[2:]
elif op == 'restore':
    try: data = open(sys.argv[3], 'rb').read()
    except Exception as e: die(2, f'the backup cannot be read: {e}')
    if hashlib.sha256(data).hexdigest()[:16] != sys.argv[4]: die(2, 'the backup is not the file read before the change')
    swap(stage(data, sys.argv[3]))
elif op == 'remove':
    try:
        if os.path.lexists(path): os.unlink(path)
    except Exception as e: die(2, f'remove failed: {e}')
    try: fsync_folder()
    except Exception as e: die(3, f'the folder could not be fsynced after the remove: {e}')
else: die(5, 'bad op')
PY
}
backup() {   # BK = a verified copy of config-local.json (none when there is no file); H0 = its sha256 (ABSENT when there is no file)
  [ -L "$CFG" ] && { echo "STOP: $CFG is a symbolic link; this script only replaces a plain file. Nothing changed."; exit 1; }
  H0=$(h16 "$CFG"); BK=""
  if [ -e "$CFG" ]; then BK="$CFG.bak-$TAG-$(date +%Y%m%d-%H%M%S)"; [ -e "$BK" ] && BK="$BK-$$"
    { cp -a "$CFG" "$BK" && cmp -s "$CFG" "$BK" && { sync "$BK" 2>/dev/null || sync; }; } || { echo "STOP: could not back up $CFG. Nothing changed."; exit 1; }; fi
}
write_cfg() {   # the staged write of the EDITS; returns only when config-local.json holds them (else exits, or restores and exits)
  WHY=$(cfgpy edit "$CFG" "${EDITS[@]}" 2>&1); RC=$?
  if [ "$RC" != 0 ] && [ "$RC" != 3 ]; then
    if [ "$(h16 "$CFG")" = "$H0" ]; then
      if [ "$RC" = 1 ]; then echo "STOP: config-local.json could not be read as JSON. Nothing changed."; else echo "STOP: config-local.json could not be written safely ($WHY). Nothing changed."; fi; exit 1; fi
    RC=3; WHY="the write failed ($WHY) but config-local.json is no longer the file read before"; fi
  if [ "$RC" = 0 ]; then VW=$(cfgpy verify "$CFG" "${EDITS[@]}" 2>&1) || { RC=3; WHY="it does not read back as written: $VW"; }; fi
  if [ "$RC" != 0 ]; then echo "The new config-local.json could not be confirmed ($WHY): putting it back as it was ..."; restore_cfg
    if [ "$RS" = ok ]; then echo "config-local.json put back as it was (sha256 $H0 verified). The bot was not restarted."; echo "FAIL: nothing changed. Send these lines to your assistant."
    else echo "CHECK: config-local.json could NOT be put back as it was ($RWHY). The bot was not restarted and still runs with what it loaded at its last start.${BK:+ The backup is $BK.} Send these lines to your assistant."; fi; exit 1; fi
}
restore_cfg() {   # RS=ok only when config-local.json's sha256 is again H0 (or it is absent again when there was none)
  if [ -n "$BK" ]; then RWHY=$(cfgpy restore "$CFG" "$BK" "$H0" 2>&1); else RWHY=$(cfgpy remove "$CFG" 2>&1); fi
  if [ "$(h16 "$CFG")" = "$H0" ]; then RS=ok; else RS=fail; RWHY="${RWHY:+$RWHY; }sha256 now $(h16 "$CFG"), before $H0"; fi
}
start_and_read() {   # restart and read the start: ST = ok | refused | fatal | not-active | timeout (no [lv1] startup line within 12 x 10 s)
  T0=$(date '+%Y-%m-%d %H:%M:%S'); systemctl stop "$SVC"; systemctl start "$SVC"; LOG=""
  for i in $(seq 1 12); do sleep 10; LOG=$(journalctl -u "$SVC" --since "$T0" --no-pager 2>/dev/null); echo "$LOG" | grep -q "\[lv1\] levels-triggered\|CONFIG-LOCAL ERROR\|FATAL" && break; systemctl is-active --quiet "$SVC" || break; done
  if echo "$LOG" | grep -q "CONFIG-LOCAL ERROR"; then ST=refused; elif echo "$LOG" | grep -q "FATAL"; then ST=fatal; elif ! systemctl is-active --quiet "$SVC"; then ST=not-active
  elif ! echo "$LOG" | grep -q "\[lv1\] levels-triggered"; then ST=timeout; else ST=ok; fi
}
why_of() { case "$ST" in refused) echo "the bot refused the file";; fatal) echo "the bot stopped with FATAL";; not-active) echo "the service is not active";; timeout) echo "no [lv1] startup line within 2 min";; *) echo "the startup line does not show the new value";; esac; }
restart_or_restore() {   # $1 = 1 when the startup line shows what was asked; on ANY failure: the backup is put back, verified, and the bot restarted and checked
  [ "$ST" = ok ] && [ "$1" = 1 ] && return 0
  W=$(why_of); echo "$LOG" | grep -A3 "CONFIG-LOCAL ERROR\|FATAL" | head -6; [ "$ST" = ok ] && echo "$LOG" | grep "\[lv1\] levels-triggered" | tail -1
  restore_cfg
  if [ "$RS" != ok ]; then echo "CHECK: $W, and config-local.json could NOT be put back as it was ($RWHY). The bot was not restarted again (service: $(systemctl is-active "$SVC" 2>/dev/null)).${BK:+ The backup is $BK.} Send these lines to your assistant."; exit 1; fi
  echo "The bot did not start as asked ($W): config-local.json put back as it was (sha256 $H0 verified), restarting ..."; start_and_read
  if [ "$ST" = ok ]; then echo "$LOG" | grep "\[lv1\] levels-triggered" | tail -1; echo "FAIL: nothing changed (the bot is running again with the previous config-local.json). Send these lines to your assistant."
  else echo "CHECK: config-local.json is back as it was, but the restart with it did not come up cleanly ($(why_of)); the bot may be stopped (service: $(systemctl is-active "$SVC" 2>/dev/null)). Send these lines to your assistant."; fi
  exit 1
}
# ---- end of the shared core ----
backup
write_cfg
start_and_read
ok=0
AL=$(echo "$LOG" | grep -F "[reclaim4h] " | grep -F "switches=" | tail -1)
python3 -I -c 'import json,sys; line, exp = sys.argv[1], json.loads(sys.argv[2]); sw = json.loads(line.split("switches=", 1)[1].strip()); sys.exit(0 if all(sw.get(k) == v for k, v in exp.items()) else 1)' "$AL" "$EXPJ" 2>/dev/null && ok=1
restart_or_restore "$ok"
echo "$LOG" | grep -F "[config-local]" | grep -E "reclaim4h|legacySetups" | tail -3; echo "$AL" | cut -c1-300
[ "$WANT" != clear ] && echo "REMINDER: run  bash set-reclaim4h.sh clear  before rolling back to r1.8 or older."
echo "DONE reclaim4h $WANT${2:+ $2}${3:+ $3}: the startup line shows $EXPJ.${BK:+ (backup: $BK)}"
