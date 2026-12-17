# Team Mac handoff: start here

Updated 2026-12-17 by MacArthur. Branch: `claude/eloquent-lovelace-onifko`. Standing orders: `CLAUDE.md` (read it first).

## Objective
Pass the Topstep $50K combine with the bot, get funded, take the first payout. Mac trades the 4H reclaim into the body
expansion by hand; the bot is being rebuilt to trade the same model.

## Where things stand

| Item | State | Where |
|---|---|---|
| Live bot | edge r1.6 (old strategy, failed the 30-day combine). Runs on a reset $150K practice account since 12/11. Mac's to install or stop. | not in repo (server) |
| Reclaim bot r2.1 | Built, all builder tests pass. **NOT READY**: independent review + ship gate in progress. | `deliver/edge-r2.1/` (`tree/` = full source, `tests/`, `install-edge.sh`, `rollback-edge.sh`, `review-patches/`) |
| Reclaim bot r2.2 | In build: r2.1 + the indicator's engine as the bot's market reader. Step 1 = port + bar-for-bar parity vs Pine. | brief `office/reviews/plans/2026-12-17-r2.2-indicator-engine-brief.md`; parity Pine `deliver/edge-r2.2-wip/parity/` |
| Bot spec (rules Mac signed off) | Final, with rulings appended through 12/17 | `office/reviews/plans/2026-12-11-reclaim-bot-spec.md` |
| 4H Live Model indicator | v4.7c (Mac's manual-trading tool and the reference the bot must match) | `deliver/4h-live-model/v4.0/4H-Live-Model-v4.0.pine`, notes `deliver/4h-live-model/LATEST.md` |
| Offline reclaim studies | X-11..X-14 scripts + results (11 days, offline only, small n) | `office/studies/reclaim4h/` |
| 1m price archive | 11 TradeDays, 10/23-11/06. 11/09-12/04 lost. | team-mac-line, branch `claude-session/control-display-r1`, `docs/claude-session/data-1m/days/` |
| Trade journals | Upload off since 11/24 (register R-10). Daily loop reports "missing". | team-mac-line branch `agent-line`, `data/<date>/` |
| Office process | Daily/weekly loop, leak register, experiments | `office/README.md`, `office/LOOP.md`, `LOOPHOLES.md`, `EXPERIMENTS.md` |

## Mac's rulings in force (newest last; full text in the spec)
1. 5m close confirms the 4H reclaim; 15m close confirms levels; trade toward the 4H/1H body, hold past the 4H close.
2. Stop on 4H open reclaims beyond the 4H extreme, capped at 150 pts. Fixed 3 MNQ contracts on every trade; one off at T1/T2/T3; trail past each held level.
3. Filters kept: old entry windows, no entry with 15 min or less left in the 4H, daily loss stop, news wait, manual pause, extreme zone, a target must exist. Removed: "too late" (3 levels), max 2 trades per 4H.
4. L2/L3 level entries: resting limit at the level after a 15m close beyond it (confirmed-retest variant recorded as a shadow row).
5. **12/17: direction from price action like the indicator** (first qualifying extreme, the 5m reclaim close sets the side). P4H color kept as a setting and a shadow row.
6. **12/17: only high-timeframe opens count** (monthly, weekly, 4H, 1H) plus the institutional levels (Levels PRO: PDH/PDL, PDC, daily open, previous week high/low, ...). 15m/30m opens are journal reference only.

## Next steps, in order
1. Finish the r2.1 review (8 ship-gate items in `CLAUDE.md`). Its useful fixes carry into r2.2.
2. r2.2 step 1: `lib/candleEngine.js` port of `f_rcEng`, parity 100% on phase and side vs the Pine extract. Then close types, 4H/1H nesting, `entryOnFavorClose` (off), `directionSource` = priceAction, drop 15m/30m opens.
3. Offline comparison over the 11 archive days (label offline, give n). Then the full ship gate, then an install sheet for Mac.
4. Get the journal upload back on (MacMillionz) so the live loop has data.

## House rules a new desk must keep
- Never touch the server, the live bot or the account; installs are Mac's, when flat.
- No credentials, IPs, account ids, usernames or host paths in this repo or in posts (both are public). Install sheets with the server address are kept privately, not here.
- Every bot package passes the ship gate (reviewer desk, not the builder) before it reaches Mac.
- An offline estimate is never reported as a result.
