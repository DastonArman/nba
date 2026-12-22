#!/bin/zsh
# One-time: make launchd run run_daily.sh every 3 h (2:30, 5:30, 8:30, 11:30, 14:30, 17:30, 20:30, 23:30 local) instead of once at 8:30.
# His card Dec 22: new episodes answerable within a few hours. Backup of the old plist: <plist>.bak_daily
set -e
PL=~/Library/LaunchAgents/com.dastonarman.nba-daily.plist
[[ -f $PL ]] || { echo "no plist at $PL"; exit 1; }
cp -n $PL $PL.bak_daily || true
plutil -remove StartCalendarInterval $PL 2>/dev/null || true
plutil -insert StartCalendarInterval -json '[{"Hour":2,"Minute":30},{"Hour":5,"Minute":30},{"Hour":8,"Minute":30},{"Hour":11,"Minute":30},{"Hour":14,"Minute":30},{"Hour":17,"Minute":30},{"Hour":20,"Minute":30},{"Hour":23,"Minute":30}]' $PL
plutil -lint $PL
grep -q run_daily.sh $PL || echo "WARNING: plist does not run ops/run_daily.sh"
launchctl bootout gui/$(id -u) $PL 2>/dev/null || true
launchctl bootstrap gui/$(id -u) $PL
launchctl print gui/$(id -u)/com.dastonarman.nba-daily | grep -E 'state|program|run interval|Hour' | head -20
plutil -p $PL | grep -A30 StartCalendarInterval | head -40
echo "installed: every 3 h"
