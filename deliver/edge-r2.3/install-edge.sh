#!/bin/bash
# install-edge.sh <edge-tree-dir>   (edge r2.3)
# Moves the live bot from ONE of TWO live baselines to the edge r2.3 tree:
#   the exact edge r2.2 build (executor 399d3a78, FROM-edge-r2.2.sha256) or edge r1.6 (executor 26089560, FROM-edge-r1.6.sha256).
#   Anything else = STOP, nothing changed. The backup folder records which baseline it replaced; rollback restores exactly that one.
# (edge r2.3 = edge r2.2 + two safety fixes, no trading-logic change: the account pin (PTX_ACCOUNT_ID set and not active = refuse to start)
#  and the 60 s cancel of an unfilled market reclaim entry. From r1.6 it is also the whole r2.2 trading change: the reclaim setups trade from the first start.)
# From r1.6 THIS INSTALL ALSO RESTARTS THE PHONE SERVER (mac-bot-proxy.service). From r2.2 the phone server file is unchanged and is not restarted.
# It only happens after YES, with the bot flat.
# Service units, heap drop-ins, /etc/mac-bot.env and config-local.json are never touched.
#   1. the edge tree must match its SHA256SUMS, list exactly the files it ships, pass node --check, and ship no config-local.json / mobile.html
#   2. the installed files must match one of the two FROM lists (FROM-edge-r2.2 / r1.6.sha256) exactly, else STOP (nothing changed)
#   3. the flat check go.sh uses (flatcheck.sh, when present), then you type YES
#   4. stop the service, back up the WHOLE bot dir to a timestamped folder next to it, verify the backup
#   5. copy ALL the edge files in together; remove only baseline files the edge tree does not ship (normally none); nothing else
#   6. verify the tree and every other file; restart the phone server if its file changed and check its start line; start the bot; the session stamp must show the NEW executor sha8
# Any failure after the stop = automatic rollback from that backup (rollback-edge.sh --auto), which also restarts the phone server when its file was changed.
# EXCEPT the account pin: when the new bot refuses to start because PTX_ACCOUNT_ID is not an active account, the install does NOT roll back (the old build would
# take the single active account, the 12/17 incident). edge r2.3 stays installed, the bot is stopped (not trading), exit 2; fix the pin and start it.
# config-local.json is never written. Env: MACBOT_DIR (required; no default), MACBOT_BACKUP_ROOT (default: the parent of MACBOT_DIR).
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
[ -n "${1:-}" ] || { echo "usage: bash install-edge.sh <botfix-tree-dir>"; exit 1; }
SRC=$(cd "$1" && pwd) || { echo "STOP: no such folder: $1"; exit 1; }
D=${MACBOT_DIR:?set MACBOT_DIR to the bot directory on the host}; SVC=mac-bot-live.service
BACKROOT=${MACBOT_BACKUP_ROOT:-$(dirname "$D")}
NEW8=e65f24c5; PSVC=mac-bot-proxy.service; FROMF=""; BASE8=""; BASEN=""
WANT=$(sha256sum < "$SRC/live-executor.js" 2>/dev/null | cut -c1-8)
line() { echo; echo "==================== $1 ===================="; }
die() { echo "STOP: $1. Nothing changed."; exit 1; }

line "1/6 check the edge tree (read-only)"
[ -f "$HERE/FROM-edge-r2.2.sha256" ] && [ -f "$HERE/FROM-edge-r1.6.sha256" ] || die "a FROM list (FROM-edge-r2.2.sha256 or FROM-edge-r1.6.sha256) is missing next to this script"
[ -f "$HERE/rollback-edge.sh" ] || die "rollback-edge.sh is missing next to this script"
[ -f "$SRC/SHA256SUMS" ] || die "the edge tree has no SHA256SUMS"
(cd "$SRC" && sha256sum -c SHA256SUMS --quiet) || die "the edge tree is damaged (SHA256SUMS)"
diff <(awk '{print $2}' "$SRC/SHA256SUMS" | sort) <(cd "$SRC" && find . -type f ! -name SHA256SUMS | sed 's|^\./||' | sort) >/dev/null \
  || die "the edge tree has files its SHA256SUMS does not list, or the reverse"
for f in config-local.json mobile.html; do [ -e "$SRC/$f" ] && die "the edge tree ships $f, which this install never writes"; done
while IFS= read -r f; do case "$f" in *.js|*.cjs) node --check "$SRC/$f" >/dev/null 2>&1 || die "syntax check failed: $f";; esac
done < <(cd "$SRC" && find . -type f | sed 's|^\./||')
[ "$WANT" = "$NEW8" ] || die "the edge tree is not the edge r2.3 build (its executor is ${WANT:-none}, this installer expects $NEW8)"
echo "edge tree OK: $(wc -l < "$SRC/SHA256SUMS") files, executor $WANT"

line "2/6 check the installed bot (read-only)"
[ -f "$D/live-executor.js" ] || die "no bot found at $D"
if (cd "$D" && sha256sum -c "$HERE/FROM-edge-r2.2.sha256" --status 2>/dev/null); then FROMF="$HERE/FROM-edge-r2.2.sha256"; BASE8=399d3a78; BASEN=r2.2
elif (cd "$D" && sha256sum -c "$HERE/FROM-edge-r1.6.sha256" --status 2>/dev/null); then FROMF="$HERE/FROM-edge-r1.6.sha256"; BASE8=26089560; BASEN=r1.6
else
  if (cd "$D" && sha256sum -c "$SRC/SHA256SUMS" --status 2>/dev/null); then die "the bot is already on edge r2.3 (executor $NEW8, every file matches): do nothing"; fi
  if [ "$(sha256sum < "$D/live-executor.js" 2>/dev/null | cut -c1-8)" = "$NEW8" ]; then die "the executor is edge r2.3 ($NEW8) but other files are not: a partial install. Do not run this again; send these lines to your assistant (the rollback line printed by the interrupted install puts the old build back)"; fi
  echo "vs the edge r2.2 list:"; (cd "$D" && sha256sum -c "$HERE/FROM-edge-r2.2.sha256" 2>/dev/null | grep -v ': OK$' | head -12)
  echo "vs the edge r1.6 list:"; (cd "$D" && sha256sum -c "$HERE/FROM-edge-r1.6.sha256" 2>/dev/null | grep -v ': OK$' | head -12)
  die "the installed files are not exactly the edge r2.2 build (executor 399d3a78) or the edge r1.6 build (executor 26089560); the lines above differ"
fi
[ "$(sha256sum < "$D/live-executor.js" | cut -c1-8)" = "$BASE8" ] || die "the baseline list matched but the executor is not $BASE8 (the FROM list is wrong)"
echo "installed bot = edge $BASEN build (executor $BASE8): all $(wc -l < "$FROMF") files match $(basename "$FROMF")"
SPTS=$(python3 -I - "$D/config-local.json" <<'PY'
import json, sys
try: d = json.load(open(sys.argv[1]))
except Exception: d = {}
t = d.get('sessionRunnerNy') if isinstance(d, dict) else None
v = t.get('stopPts') if isinstance(t, dict) else None
print('BAD' if isinstance(v, (int, float)) and not isinstance(v, bool) and v >= 25 else 'OK')
PY
)
[ "$SPTS" = OK ] || die "config-local.json sets sessionRunnerNy.stopPts to 25 or more; edge r1.6 to r2.3 refuse to start with their default profit lock (first lock +25) over a runner stop that high. Tell your assistant first"
MANAGED=$(awk '{print $2}' "$FROMF" | sort)
TARGET=$(awk '{print $2}' "$SRC/SHA256SUMS" | sort)
REMOVE=$(comm -23 <(echo "$MANAGED") <(echo "$TARGET") | sed '/^$/d' | while IFS= read -r f; do [ -e "$D/$f" ] && echo "$f"; done)
echo "to be removed (edge $BASEN files the edge tree does not ship): ${REMOVE:-none}"
NEW=0; CHG=0; SAME=0; PROXYCHG=0
while IFS= read -r f; do
  S=$(sha256sum < "$SRC/$f" | cut -c1-64)
  if [ ! -e "$D/$f" ]; then NEW=$((NEW+1)); echo "  added:   $f"; [ "$f" = tmc-proxy.js ] && PROXYCHG=1
  elif [ "$(sha256sum < "$D/$f" | cut -c1-64)" = "$S" ]; then SAME=$((SAME+1))
  else CHG=$((CHG+1)); echo "  changed: $f"; [ "$f" = tmc-proxy.js ] && PROXYCHG=1; fi
done < <(cd "$SRC" && find . -type f ! -name SHA256SUMS | sed 's|^\./||' | sort)
echo "edge files: $SAME same, $CHG changed, $NEW added; removed: $(echo "$REMOVE" | sed '/^$/d' | wc -l)"

line "3/6 flat check and disk (read-only)"
if [ -f "$D/flatcheck.sh" ]; then bash "$D/flatcheck.sh" "$D" || die "the bot is not flat (or cannot tell). Run this again when flat"; fi
NEED=$(( $(du -sb "$D" | cut -f1) + $(du -sb "$SRC" | cut -f1) ))
FREE=$(df -PB1 "$BACKROOT" | awk 'NR==2{print $4}')
[ $((FREE - NEED)) -ge 1073741824 ] || die "not enough disk: the backup needs about $NEED bytes and 1 GB must stay free ($FREE free)"
echo "flat check ok (or no flatcheck.sh); disk ok ($FREE bytes free)"
echo; echo "Look at TopstepX now: NO open MNQ position and NO working MNQ orders (cancel any resting MNQ entry/stop/target first)."
if [ "$BASEN" = r2.2 ]; then echo "EDGE r2.3 over r2.2 is SAFETY ONLY: the same trading as r2.2; the bot refuses to start when PTX_ACCOUNT_ID is set and not an active account, and an unfilled market reclaim entry is cancelled 60 s after its close."
else echo "EDGE r2.3 over $BASEN IS A TRADING CHANGE: from its first start the bot trades the reclaim setups (direction from price action like the 4H Live Model v4.0.9 on your chart, L1-L4, 3 contracts, T1/T2/T3) and the old setups place no order (switches: tools/set-reclaim4h.sh)."; fi
echo "ACCOUNT PIN: with PTX_ACCOUNT_ID set (not 0) in the bot's env file, edge r2.3 trades ONLY that account and refuses to start if it is not active. Check it is the account you want BEFORE YES."
if [ "$PROXYCHG" = 1 ]; then echo "THIS INSTALL RESTARTS THE PHONE SERVER ($PSVC); the bot restarts with it (its service requires it). Only do this when flat."; PQ=" and restart the phone server"; else echo "The phone server file is unchanged: the phone server is NOT restarted."; PQ=""; fi
read -r -p "Type YES to stop the bot, install edge r2.3 over the edge $BASEN build$PQ (anything else = stop here, nothing changed): " a
[ "$a" = YES ] || { echo "Nothing changed."; exit 1; }

line "4/6 stop, back up the whole bot dir"
systemctl stop "$SVC" || die "could not stop $SVC"
BK="$BACKROOT/.edge23-backup-$(date -u +%Y%m%d-%H%M%S)-$$"
case "$BK" in "$D"/*) echo "STOP: backup folder would be inside the bot dir."; systemctl start "$SVC"; exit 1;; esac
restart_only() { echo "STOP: $1. Nothing was changed on disk except the backup folder; the bot is started again."; systemctl start "$SVC"; exit 1; }
[ -e "$BK" ] && restart_only "backup name already exists"
mkdir -p "$BK" && cp -a "$D" "$BK/bot" || restart_only "backup copy failed (partial backup at $BK)"
(cd "$D" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$BK/PRE-INSTALL.sha256" || restart_only "backup list failed"
(cd "$BK/bot" && find . -type f -print0 | sort -z | xargs -0 sha256sum) | cmp -s - "$BK/PRE-INSTALL.sha256" || restart_only "backup does not match the bot dir"
cp "$FROMF" "$BK/$(basename "$FROMF")"; cp "$SRC/SHA256SUMS" "$BK/EDGE.SHA256SUMS"
cp "$HERE/rollback-edge.sh" "$BK/rollback-edge.sh"
printf '%s\n' "$D" > "$BK/META.dir"; printf '%s\n' "$SVC" > "$BK/META.svc"; printf '%s\n' "$PSVC" > "$BK/META.psvc"; printf '%s\n' "$BASE8" > "$BK/META.base8"; printf '%s\n' "$BASEN" > "$BK/META.base"; echo "this backup replaced the edge $BASEN build (executor $BASE8)" > "$BK/BASELINE.txt"
{ (cd "$SRC" && find . -type f ! -name SHA256SUMS | sed 's|^\./||'); echo "$REMOVE"; } | sed '/^$/d' | sort -u > "$BK/TOUCHED.list"
cp "$BK/TOUCHED.list" "$BK/skip.list"
echo "backup OK: $BK ($(wc -l < "$BK/PRE-INSTALL.sha256") files)"
echo "BACKUP FOLDER: $BK (baseline replaced: edge $BASEN, executor $BASE8)"

undo() { echo; echo "UNDO: rolling back from $BK ..."; bash "$BK/rollback-edge.sh" "$BK" --auto
  echo "The install did not complete (see above). The bot is back on the edge $BASEN build it had before (executor $BASE8) if the last line says DONE."; exit 1; }

line "5/6 install"
OWN=$(stat -c %U "$D/live-executor.js"); GRP=$(stat -c %G "$D/live-executor.js")
while IFS= read -r f; do [ -n "$f" ] || continue
  install -D -m "$(stat -c %a "$SRC/$f")" -o "$OWN" -g "$GRP" "$SRC/$f" "$D/$f" || { echo "install failed: $f"; undo; }
done < <(cd "$SRC" && find . -type f ! -name SHA256SUMS | sed 's|^\./||' | sort)
while IFS= read -r f; do [ -n "$f" ] || continue; rm -f "$D/$f" || { echo "remove failed: $f"; undo; }; done <<< "$REMOVE"
(cd "$D" && sha256sum -c "$SRC/SHA256SUMS" --quiet) || { echo "the installed tree does not match the edge SHA256SUMS"; undo; }
(cd "$D" && find . -type f -print0 | sort -z | xargs -0 sha256sum) | sed 's|  \./|  |' | sort > "$BK/.post.n" || undo
{ sed 's|  \./|  |' "$BK/PRE-INSTALL.sha256" | awk 'NR==FNR{skip[$0]=1; next} !($2 in skip)' "$BK/skip.list" -; cat "$SRC/SHA256SUMS"; } | sort > "$BK/.exp.n"
cmp -s "$BK/.post.n" "$BK/.exp.n" || { echo "files other than the edge set changed:"; diff "$BK/.exp.n" "$BK/.post.n" | head -20; undo; }
echo "installed: $(wc -l < "$SRC/SHA256SUMS") edge files match; $(echo "$REMOVE" | sed '/^$/d' | wc -l) files removed; every other file unchanged (config-local.json, state, flatcheck.sh, etc.)"

line "6/6 restart the phone server, start the bot, verify"
T0=$(date '+%Y-%m-%d %H:%M:%S')
if [ "$PROXYCHG" = 1 ]; then
  echo "Restarting the phone server ($PSVC). The bot's service requires it, so the bot restarts with it (here the bot is stopped and is started right after)."
  systemctl restart "$PSVC" || { echo "FAIL: could not restart $PSVC."; undo; }
  for i in $(seq 1 6); do sleep 5; PLOG=$(journalctl -u "$PSVC" --since "$T0" --no-pager 2>/dev/null)
    echo "$PLOG" | grep -q "TMC proxy listening\|FATAL" && break; systemctl is-active --quiet "$PSVC" || break; done
  systemctl is-active --quiet "$PSVC" || { echo "$PLOG" | tail -20; echo "FAIL: the phone server is not running."; undo; }
  echo "$PLOG" | grep -q "FATAL" && { echo "$PLOG" | tail -20; echo "FAIL: the phone server printed FATAL."; undo; }
  echo "$PLOG" | grep -q "TMC proxy listening" || { echo "$PLOG" | tail -20; echo "FAIL: no 'TMC proxy listening' line from the phone server."; undo; }
  echo "$PLOG" | grep "TMC proxy listening\|\[readonly\]\|\[guard\]" | head -5
  echo "phone server: active"
fi
systemctl is-active --quiet "$SVC" || systemctl start "$SVC" || undo
for i in $(seq 1 12); do sleep 10; LOG=$(journalctl -u "$SVC" --since "$T0" --no-pager 2>/dev/null)
  echo "$LOG" | grep -q "session stamp\|FATAL\|ERROR\|refusing to start" && break; systemctl is-active --quiet "$SVC" || break; done
if echo "$LOG" | grep -q "is not among this login's active accounts"; then
  systemctl stop "$SVC" 2>/dev/null
  echo "$LOG" | grep -A12 "is not among this login's active accounts" | head -14
  echo
  echo "ACCOUNT PIN: edge r2.3 is installed and REFUSED TO START: PTX_ACCOUNT_ID in the bot's env file is not an active account of this login."
  echo "NOT rolled back on purpose: the old build would take the single active account (the 12/17 incident). The bot is STOPPED and places no order."
  echo "Fix: put the id of the account you want traded in PTX_ACCOUNT_ID (the 'Found:' lines above list the active ones), then: systemctl start $SVC"
  echo "Rollback to edge $BASEN (executor $BASE8), only with the pin fixed first: bash $BK/rollback-edge.sh $BK"
  exit 2
fi
systemctl is-active --quiet "$SVC" || { echo "$LOG" | tail -30; echo "FAIL: the bot is not running."; undo; }
STAMP=$(echo "$LOG" | grep "session stamp" | tail -1)
if echo "$STAMP" | grep -q "executor $WANT"; then echo "$STAMP"; else echo "$LOG" | tail -30; echo "FAIL: no session stamp with executor $WANT."; undo; fi
echo
echo "DONE: edge r2.3 installed (executor $WANT) over edge $BASEN; $([ "$PROXYCHG" = 1 ] && echo "the phone server was restarted and ")the bot started. Rollback to edge $BASEN (executor $BASE8): bash $BK/rollback-edge.sh $BK"
exit 0
