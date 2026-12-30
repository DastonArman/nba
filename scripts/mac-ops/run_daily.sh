#!/bin/zsh
# What launchd (com.dastonarman.nba-daily) runs, every 3 h. Self-healing wrapper around daily_v2.sh; daily_v2.sh itself is unchanged.
#  1. pre-flight (PATH, tools, python envs, token, disk, network, Worker) with retries at +5 and +15 min for transient problems
#  2. heartbeat "start", then daily_v2.sh under caffeinate (a sleeping Mac killed Stage 0)
#  3. on failure: wait 10 min and rerun once (daily_v2 skips posted episodes, so a rerun only redoes what failed)
#  4. heartbeat "ok" or "failed" + the log tail. The Worker watchdog alerts on "failed", and on silence > 26h.
O=~/ClaudeNBA/speaker-fix/pipe/ops; P=~/ClaudeNBA/pilot; LOG=$P/daily.log
source $O/preflight.sh
hb() { python3 -I $O/heartbeat.py "$@" >> $LOG 2>&1; }
note() { osascript -e "display notification \"$1\" with title \"NBA daily check\"" 2>/dev/null; }
echo "== $(date) run_daily start" >> $LOG
for wait in 300 900; do
  source $O/preflight.sh && break
  echo "preflight problems (retrying in ${wait}s):"$'\n'"$PREFLIGHT_PROBLEMS" >> $LOG; hb retrying "preflight: $PREFLIGHT_PROBLEMS"; sleep $wait
done
if ! source $O/preflight.sh; then
  echo "FAILED: preflight: $PREFLIGHT_PROBLEMS" | tee $P/DAILY_FAILED.txt >> $LOG
  hb failed "preflight: $PREFLIGHT_PROBLEMS"; note "Pre-flight failed: ${PREFLIGHT_PROBLEMS%%$'\n'*}"; exit 1
fi
python3 -I $O/award_odds.py >> $LOG 2>&1  # the season awards' odds, once a day, and again only while an award is missing; before the lock, so a long transcription never costs a day
touch $P/.daily.wanted; trap 'rm -f $P/.daily.wanted' EXIT  # tells backfill chains to pause between batches so this run can take the lock
# Runs every 3 h (his card Dec 22: new episodes answerable within a few hours). A backfill batch may hold the lock for up to ~40 min:
# wait up to 75 min. If still held, skip QUIETLY (the next run is <3 h away) unless no run has succeeded for 12 h; then report FAILED so the watchdog alerts.
for i in {1..75}; do
  [[ -d $P/.daily.lock && -n $(find $P/.daily.lock -maxdepth 0 -mmin -900) ]] || break
  (( i == 1 )) && echo "daily lock held by another run; waiting up to 75 min" >> $LOG; sleep 60
done
if [[ -d $P/.daily.lock && -n $(find $P/.daily.lock -maxdepth 0 -mmin -900) ]]; then
  if [[ -f $P/.last_ok && -n $(find $P/.last_ok -maxdepth 0 -mmin -720) ]]; then
    echo "skipped: lock still held after 75 min; last ok run < 12 h ago, next run in 3 h" >> $LOG; exit 0
  fi
  echo "SKIPPED: daily lock held; no successful run for 12 h" | tee $P/DAILY_FAILED.txt >> $LOG
  hb failed "SKIPPED (not run): another run held the lock and no run has succeeded for 12 h"; note "NBA runs skipped for 12 h: lock held"; exit 1
fi
hb start
for attempt in 1 2; do
  caffeinate -dims ~/ClaudeNBA/speaker-fix/pipe/daily_v2.sh && [[ ! -f $P/DAILY_FAILED.txt ]] && { touch $P/.last_ok; hb ok "$(tail -3 $LOG)"; exit 0; }
  (( attempt == 1 )) && { echo "== $(date) run_daily: daily_v2 failed, retrying once in 10 min" >> $LOG; hb retrying "$(cat $P/DAILY_FAILED.txt 2>/dev/null)"; sleep 600; source $O/preflight.sh; }
done
hb failed "$(tail -40 $LOG | grep -v -E 'it/s\]|Diarizing|NeMo [IW]')"; exit 1
