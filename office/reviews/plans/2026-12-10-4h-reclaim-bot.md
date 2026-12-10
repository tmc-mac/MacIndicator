# Plan: the bot trades the 4H reclaim (Mac, 12/10)

Mac, 12/10: "I want the bot to focus on trading the 4hr reclaims. I think we can find some serious success here. Let's plan it out."

## What the evidence says now (offline, small n, not a result)
These figures come from the 11/30 studies ledger: 20 TradeDays (10/22 to 11/23), n=376 bot trades, grouped by the level the bot traded.

| Entry level | n | Net | Win % | Full stops |
|---|---|---|---|---|
| 4H Open | 47 | +$389 | 70% | 10 |
| 30m Open | 79 | -$614 | 57% | 15 |
| 1H Open | 73 | -$693 | 59% | 14 |
| all others | 177 | -$793 | - | 35 |

- This supports Mac's read: the 4H open pays and the 30m / 1H opens do not.
- But these are the bot's current "trade at the level" entries, not the 4H reclaim as the indicator defines it. The sample is too small for a confidence claim.
- The journal has been empty since 11/23 (R-10), so there is no live data after that.

## The freeze
- R-05 freezes edge r1.6's trading logic until 10 complete TradeDays are measured.
- Changing what the bot trades is a live change that Mac orders. It restarts the count. This plan does not change the bot.
- The steps below follow the evidence ladder (CLAUDE.md): expectation written, offline measure with n, record-only for 20 cases, live behind a switch on Mac's go, then keep or kill at 20 live cases.

## The strategy, taken from the indicator (v4.0.9), so the bot and Mac's chart agree
The bot uses the indicator's 4H engine (`f_rcEng`), run on closed 5m candles.
- **Template:** the side of the first 5m close away from the 4H open. A close below means a low first, which is the bullish template.
- **RECLAIM:** a 5m candle closes back beyond the open, after an extreme leg of at least 2 points.
- **Entry A, EXPANSION:** a 5m close past the reclaim candle's high (long) or low (short).
- **Entry B, RETEST-CONTINUATION:** price returns to within 5 points of the open after it has left it. Then a 5m close past the retest's high or low.
- **Entry C, REVERSAL (phase 2, record-only first):**
  - Trigger: the 4H engulfs the previous 4H body, or drives through its far side.
  - The trade is in the drive direction, entered on a retest of the last broken level.
- **No entry when:**
  - a 5m close goes back through the open (NO TRADE);
  - price is more than 1 extreme leg past the open, or 3 levels into the move (late);
  - the 4H has less than 15 minutes left;
  - the reward to T1 is below the minimum R.
- **Stop:** beyond the 4H extreme plus 4 ticks. A trade is skipped if that stop is wider than a cap; the offline study sets the cap.
- **Targets:**
  - T1 = the next level from Mac's set, including the P4H body open and close.
  - T2 = the next level at least 0.35 × ATR beyond T1.
  - The current TP1 / runner management stays as it is.
- **Gates kept:**
  - the HTF_ALIGN gate (S1 showed it earns its keep);
  - the session rules;
  - the health alerts.

## Bot changes (one build, every rule behind a switch)
1. Port `f_rcEng` to the bot's signal library (`lib/signal.js`). Add a parity test: the same 5m bars must give the same phases as the Pine engine on a fixed day.
2. Add a new setup `reclaim4h` with modes `off | record | live`. In `record` it writes one journal row per signal (phase, entry, stop, T1, T2, levels in, minutes left in the 4H) and places no order.
3. Add a switch for the 30m / 1H Open entries (`levelOpens30m1h: on | off`). It stays on until Mac decides; the plan is to turn it off when `reclaim4h` goes live.
4. Ship gate as always, done by the reviewer desk:
   - Mac-box run;
   - restart soak;
   - trade witness on a known reclaim day;
   - install path twice plus rollback;
   - health alerts.

## Order of work
| Step | Who | Needs Mac? |
|---|---|---|
| 1. Offline replay of the engine on the saved 1m days (10/23 to 11/06, plus the journal's price paths): signals, wins, full stops, net per trade, against the 4H Open trades the bot actually took | study desk, starts now | no |
| 2. Write expectation X-11 with its kill rule (EXPERIMENTS.md) | MacArthur | no |
| 3. Build `reclaim4h` in record mode (edge r1.9-rec) | builder desk, plus a reviewer desk in parallel | install: Mac, when flat |
| 4. Record 20 signals | bot | journal upload must be on |
| 5. Live behind the switch, 30m / 1H opens off | - | Mac's go |
| 6. Keep or kill at 20 live trades | office | Mac decides |

## Account reset: steps for Mac at home, when flat
Office-side steps are done here. Bot-side steps are Mac's; the office never touches the server, the bot or the account.
1. Point the bot at the new practice account: change the account setting in the bot's config on the server, then restart. No account ids go in this repo or on the team line.
2. Clear the bot's carried day state: today's P&L, daily-loss counter, trailing-drawdown high-water mark. They must start from the new account balance. Confirm with MacMillionz which state file holds them before deleting anything; keep a copy.
3. Turn the journal upload back on (R-10). Without it the office cannot measure steps 1, 4 and 6.
4. Check health: TIDE LIVE, the warm-up done, one heartbeat alert received.
5. Office side, after Mac confirms the new start: reset the virtual combine tracker (office/state) to the new start date and balance, and start a fresh TradeDay count.
