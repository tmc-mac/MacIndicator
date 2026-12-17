#!/bin/bash
# edge r1.8: check that the phone link is READ-ONLY. Run it on the bot laptop, any time (it changes nothing: every control probe below is a request that the
# bot's own proxy would reject with 400/404 even if the read-only gate were off, and it never prints a key).
#   READONLY_KEY=...  bash check-readonly.sh http://TAILNET-ADDRESS-OF-THIS-LAPTOP:8787
#   (optional) FULL_KEY=...   the full PROXY_SECRET: proves it is refused from the tailnet address
# Put the keys in the environment, not on the command line (a command line is visible to other programs and to the shell history).
# Use the laptop's OWN tailnet address (100.x.y.z): the request then arrives from a tailnet source address, exactly like the phone's.
# Prints one line per check: PASS or STOP. Exit 0 only if every line is PASS.
set -u
BASE=${1:-}; RKEY=${READONLY_KEY:-}; FKEY=${FULL_KEY:-}
# CURL_SOURCE (optional, for testing only): the local address curl sends from, e.g. 127.0.0.2 in the test rig. Not needed on the laptop.
CX=(); [ -n "${CURL_SOURCE:-}" ] && CX=(--interface "$CURL_SOURCE")
[ -n "$BASE" ] || { echo "usage: READONLY_KEY=... bash check-readonly.sh http://TAILNET-ADDRESS:8787"; exit 2; }
command -v curl >/dev/null 2>&1 || { echo "STOP: curl is not installed"; exit 2; }
[ -n "$RKEY" ] || echo "NOTE: READONLY_KEY is not set: only the address rule is tested (use the key too if PROXY_READONLY_KEY is set on the proxy)."
FAIL=0
# code METHOD PATH KEYVALUE -> prints the HTTP status (000 = no answer). The key goes to curl on stdin, never on its command line.
code() { local m=$1 p=$2 k=${3:-}
  if [ -n "$k" ]; then printf 'header = "x-proxy-key: %s"\n' "$k" | curl -s -o /dev/null -w '%{http_code}' --max-time 15 ${CX[@]+"${CX[@]}"} -X "$m" -K - "$BASE$p"
  else curl -s -o /dev/null -w '%{http_code}' --max-time 15 ${CX[@]+"${CX[@]}"} -X "$m" "$BASE$p"; fi; }
want() { local label=$1 got=$2 ok=$3   # ok = space-separated acceptable statuses
  case " $ok " in *" $got "*) echo "PASS: $label (HTTP $got)";; *) echo "STOP: $label (HTTP $got, wanted $ok)"; FAIL=1;; esac; }
# mode: the proxy says which class this caller is in
M=$(if [ -n "$RKEY" ]; then printf 'header = "x-proxy-key: %s"\n' "$RKEY" | curl -s --max-time 15 ${CX[@]+"${CX[@]}"} -K - "$BASE/mode"; else curl -s --max-time 15 ${CX[@]+"${CX[@]}"} "$BASE/mode"; fi)
case "$M" in *'"mode":"readonly"'*) echo "PASS: this address is in the READ-ONLY class";; *) echo "STOP: this address is NOT read-only class (answer: ${M:-none}). Do not use this link for the phone."; FAIL=1;; esac
want "view page allowed"                 "$(code GET /mobile.html "$RKEY")" "200"
want "status snapshot allowed"           "$(code GET /bias "$RKEY")" "200"
want "trade list allowed"                "$(code GET '/trade-list?limit=1' "$RKEY")" "200"
want "pause request REFUSED"             "$(code POST '/pause?minutes=bogus' "$RKEY")" "403"
want "cancel-entry request REFUSED"      "$(code POST '/cancel-entry?target=null' "$RKEY")" "403"
want "flatten (GET form) REFUSED"        "$(code GET '/flatten' "$RKEY")" "403"
want "flag (GET form) REFUSED"           "$(code GET '/flag' "$RKEY")" "403"
want "broker relay /api REFUSED"         "$(code GET '/api/' "$RKEY")" "403"
want "desktop terminal page REFUSED"     "$(code GET /terminal.html "$RKEY")" "403"
want "preflight of a control route REFUSED" "$(code OPTIONS /flatten "$RKEY")" "403"
if [ -n "$FKEY" ]; then
  M2=$(printf 'header = "x-proxy-key: %s"\n' "$FKEY" | curl -s --max-time 15 ${CX[@]+"${CX[@]}"} -K - "$BASE/mode")
  case "$M2" in *'"mode":"full"'*) echo "STOP: the FULL key is accepted as full control from this address (answer: $M2)"; FAIL=1;; *) echo "PASS: the full key does not give full control from this address";; esac
  want "full key from this address cannot pause" "$(code POST '/pause?minutes=bogus' "$FKEY")" "403"
fi
if [ "$FAIL" = 0 ]; then echo "ALL PASS: the phone link is read-only."; else echo "STOP: at least one check failed. Remove the phone's access until it is fixed."; fi
exit $FAIL
