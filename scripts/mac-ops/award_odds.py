"""Once a day: ESPN's odds for the season awards (DraftKings' prices), kept on this Mac and sent to the nba-kb Worker. Daston's pick and typed OK, Dec 29 2026: ESPN refuses the site itself, so his Mac reads it.
One small read a day, and again at the later runs only while an award is missing (ESPN takes some down overnight; his card "Yes, recheck when missing", Dec 30 2026): at most 8 reads a day. A later read adds what was missing and never changes a price already kept. No lock, no model, about two seconds, so it can run beside anything. Stdlib only; never stops the job that calls it (always exit 0, prints why).
Every day is a file in ~/ClaudeNBA/award-odds. A day the Worker hasn't taken yet is sent again next time, so nothing is lost while the site can't take it.
usage: award_odds.py [--read-only]      (--read-only keeps the file and sends nothing)"""
import sys, os, re, json, datetime, urllib.request
D = os.path.expanduser('~/ClaudeNBA/award-odds'); now = datetime.datetime.now(); day = now.strftime('%Y-%m-%d'); f = f'{D}/{day}.json'
season = now.year + 1 if now.month >= 8 else now.year  # ESPN calls 2026-27 "2027"
AWARDS = [r'\bMVP\b|most valuable', 'rookie', 'defensive player', 'most improved', 'sixth man|6th man', 'coach', 'clutch']  # as in src/awards.ts
OTHER = r'finals|conference|\bcup\b|all.?star|tournament|series'
def name(i): return str(i.get('displayName') or i.get('name') or '')
def has(i, a): return bool(re.search(a, name(i), re.I)) and not re.search(OTHER, name(i), re.I)
def missing(items): return [a for a in AWARDS if not any(has(i, a) for i in items)]
def read():
    url = f'https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/{season}/futures?lang=en&region=us&limit=100'
    j = json.loads(urllib.request.urlopen(url, timeout=30).read())
    if not j.get('items'): raise ValueError('ESPN sent no odds')
    return j
def keep(d):
    with open(f + '.part', 'w') as o: json.dump(d, o)
    os.replace(f + '.part', f)
def recheck():
    d = json.load(open(f)); gone = missing(d['espn']['items'])
    if not gone or d.get('reads', 1) >= 8: return
    d['reads'] = d.get('reads', 1) + 1; keep(d)  # counted before asking, so a failure counts too
    new = [i for i in read()['items'] if any(has(i, a) for a in gone)]
    if new:
        d['espn']['items'] += new; keep(d)
        if os.path.isfile(f + '.sent'): os.remove(f + '.sent')  # the day goes to the site again, whole
    print('award odds rechecked, added:', ', '.join(map(name, new)) or 'nothing')
try:
    os.makedirs(D, exist_ok=True)
    if not os.path.isfile(f):
        j = read(); keep({'at': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'espn': j}); print('award odds read:', len(j['items']), 'markets')
    else:
        try: recheck()
        except Exception as e: print('award odds recheck NOT done:', e)  # what is kept still goes
    if '--read-only' in sys.argv: sys.exit(0)
    tok = open(os.path.expanduser('~/.config/nba-whisper/token')).read().strip()
    for n in sorted(x for x in os.listdir(D) if x.endswith('.json') and not os.path.isfile(f'{D}/{x}.sent')):
        req = urllib.request.Request('https://nba-kb.nba-kb-sh4q6.workers.dev/api/ingest-awards', data=open(f'{D}/{n}', 'rb').read(), headers={'authorization': 'Bearer ' + tok, 'content-type': 'application/json', 'user-agent': 'nba-pilot/1'})
        print('award odds sent', n, urllib.request.urlopen(req, timeout=30).read().decode()[:200]); open(f'{D}/{n}.sent', 'w').close()
except Exception as e:
    print('award odds NOT done:', e)
