#!/bin/zsh
# Pre-flight for the daily NBA Mac job. Sourced by run_daily.sh. Sets PATH itself (launchd starts with /usr/bin:/bin only:
# the Dec 14-15 'node' crash). Returns 0 when everything is ready, else 1 with one line per problem in $PREFLIGHT_PROBLEMS.
export PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH
PREFLIGHT_PROBLEMS=""
_p() { PREFLIGHT_PROBLEMS+="$1"$'\n'; }
for t in node ffmpeg ffprobe curl python3; do command -v $t >/dev/null 2>&1 || _p "tool missing from PATH: $t"; done
[[ -x ~/.local/share/nba-whisper/ytdlp/bin/yt-dlp ]] || _p "yt-dlp missing: ~/.local/share/nba-whisper/ytdlp/bin/yt-dlp (the prep step calls it by full path)"
for py in ~/.local/share/nba-whisper/diar/venv/bin/python ~/.local/share/nba-whisper/nemo-try/v/bin/python ~/.local/share/nba-whisper/parakeet/bin/python ~/.local/share/nba-whisper/venv/bin/python; do
  [[ -x $py ]] || _p "python env missing: $py"; done
[[ -s ~/.config/nba-whisper/token ]] || _p "Worker token missing: ~/.config/nba-whisper/token"
free_gb=$(df -g ~ | awk 'NR==2{print $4}'); (( free_gb >= 15 )) || _p "disk low: ${free_gb} GB free (need 15)"
curl -sS -m 15 -o /dev/null -I https://feeds.megaphone.fm/ 2>/dev/null || _p "network: cannot reach feeds.megaphone.fm"
code=$(curl -sS -m 20 -o /dev/null -w '%{http_code}' -X POST -H "authorization: Bearer $(cat ~/.config/nba-whisper/token 2>/dev/null)" -H 'content-type: application/json' -d '{}' https://nba-kb.nba-kb-sh4q6.workers.dev/api/heartbeat 2>/dev/null)
[[ $code == 400 ]] || _p "Worker: heartbeat check returned HTTP $code (400 = reachable and token accepted; 401 = token wrong)"
[[ -z $PREFLIGHT_PROBLEMS ]]
