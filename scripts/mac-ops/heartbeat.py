"""POST a heartbeat to the nba-kb Worker. usage: heartbeat.py <start|ok|failed|retrying> [detail-file-or-text]. Stdlib only; never raises (exit 0 even on failure, prints why)."""
import sys, os, json, urllib.request
status = sys.argv[1]; d = sys.argv[2] if len(sys.argv) > 2 else ''
detail = open(d, errors='replace').read()[-2000:] if d and os.path.isfile(d) else d[-2000:]
P = os.path.expanduser('~/ClaudeNBA/pilot')
stats = {'held': sum(1 for k in os.listdir(P) if os.path.isfile(f'{P}/{k}/held.json')), 'posted': sum(1 for k in os.listdir(P) if os.path.isfile(f'{P}/{k}/posted.json'))} if os.path.isdir(P) else {}
try:
    tok = open(os.path.expanduser('~/.config/nba-whisper/token')).read().strip()
    req = urllib.request.Request('https://nba-kb.nba-kb-sh4q6.workers.dev/api/heartbeat', data=json.dumps({'source': 'mac-daily', 'status': status, 'detail': detail, 'stats': stats}).encode(),
                                 headers={'authorization': 'Bearer ' + tok, 'content-type': 'application/json', 'user-agent': 'nba-pilot/1'})
    print('heartbeat', status, urllib.request.urlopen(req, timeout=30).read().decode()[:200])
except Exception as e:
    print('heartbeat NOT sent:', e)
