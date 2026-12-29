"""Once a day: ESPN's odds for the season awards (DraftKings' prices), kept on this Mac and sent to the nba-kb Worker. Daston's pick and typed OK, Dec 29 2026: ESPN refuses the site itself, so his Mac reads it.
One small read a day, no lock, no model, about two seconds, so it can run beside anything. Stdlib only; never stops the job that calls it (always exit 0, prints why).
Every day is a file in ~/ClaudeNBA/award-odds. A day the Worker hasn't taken yet is sent again next time, so nothing is lost while the site can't take it.
usage: award_odds.py [--read-only]      (--read-only keeps the file and sends nothing)"""
import sys, os, json, datetime, urllib.request
D = os.path.expanduser('~/ClaudeNBA/award-odds'); now = datetime.datetime.now(); day = now.strftime('%Y-%m-%d'); f = f'{D}/{day}.json'
season = now.year + 1 if now.month >= 8 else now.year  # ESPN calls 2026-27 "2027"
try:
    os.makedirs(D, exist_ok=True)
    if not os.path.isfile(f):
        url = f'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/{season}/futures?lang=en&region=us&limit=100'
        j = json.loads(urllib.request.urlopen(url, timeout=30).read())
        if not j.get('items'): raise ValueError('ESPN sent no odds')
        with open(f + '.part', 'w') as o: json.dump({'at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'espn': j}, o)
        os.replace(f + '.part', f); print('award odds read:', len(j['items']), 'markets')
    if '--read-only' in sys.argv: sys.exit(0)
    tok = open(os.path.expanduser('~/.config/nba-whisper/token')).read().strip()
    for n in sorted(x for x in os.listdir(D) if x.endswith('.json') and not os.path.isfile(f'{D}/{x}.sent')):
        req = urllib.request.Request('https://nba-kb.nba-kb-sh4q6.workers.dev/api/ingest-awards', data=open(f'{D}/{n}', 'rb').read(), headers={'authorization': 'Bearer ' + tok, 'content-type': 'application/json', 'user-agent': 'nba-pilot/1'})
        print('award odds sent', n, urllib.request.urlopen(req, timeout=30).read().decode()[:200]); open(f'{D}/{n}.sent', 'w').close()
except Exception as e:
    print('award odds NOT done:', e)
