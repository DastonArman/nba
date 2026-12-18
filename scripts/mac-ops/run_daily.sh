#!/bin/zsh
# What launchd (com.dastonarman.nba-daily) runs. Self-healing wrapper around daily_v2.sh; daily_v2.sh itself is unchanged.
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
[[ -d $P/.daily.lock && -n $(find $P/.daily.lock -maxdepth 0 -mmin -900) ]] && { echo "another run is active; not starting" >> $LOG; hb ok "skipped: another daily run is active"; exit 0; }
hb start
for attempt in 1 2; do
  caffeinate -dims ~/ClaudeNBA/speaker-fix/pipe/daily_v2.sh && [[ ! -f $P/DAILY_FAILED.txt ]] && { hb ok "$(tail -3 $LOG)"; exit 0; }
  (( attempt == 1 )) && { echo "== $(date) run_daily: daily_v2 failed, retrying once in 10 min" >> $LOG; hb retrying "$(cat $P/DAILY_FAILED.txt 2>/dev/null)"; sleep 600; source $O/preflight.sh; }
done
hb failed "$(tail -40 $LOG | grep -v -E 'it/s\]|Diarizing|NeMo [IW]')"; exit 1
