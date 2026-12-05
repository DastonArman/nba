# NBA knowledge chat

Private NBA library. Milestone 1 (skeleton) and 2 (Gmail text ingest) done; chat comes next.

- `src/` Cloudflare Worker (TypeScript, no runtime deps). `migrations/` D1 schema (sources, items, chunks + FTS5 search).
- `scripts/gmail-sync.gs` Google Apps Script that pushes NBA newsletters from Gmail to `POST /api/ingest` (Bearer token). Used instead of Cloudflare Email Routing, which needs a domain on Cloudflare.
- Secrets (set in Cloudflare, never committed): `APP_PASSWORD`, `SESSION_SECRET`, `INGEST_TOKEN`.
- `npm run typecheck && npm run build`. Deploy: `wrangler deploy` (needs a Cloudflare token), or upload `dist/worker.js` via the API.

## Local test loop
1. `printf 'APP_PASSWORD=pw\nSESSION_SECRET=s\nINGEST_TOKEN=tok\nGEMINI_API_KEY=<your key>\n' > .dev.vars` (gitignored)
2. `npx wrangler d1 migrations apply nba-kb --local && npx wrangler dev`
3. `node scripts/ask-tests.mjs --seed` (synthetic fixtures; set `BASE`/`PASSWORD` to run against the live site instead).
Without a key the "answer" case fails with the missing-key error; retrieval and the "not in library" path still work.

## Milestone 4: show transcripts (YouTube captions now, Whisper pluggable)
- Worker: `POST /api/ingest-items` (max 20 items) and `POST /api/known` (skip already-held ids), both Bearer `INGEST_TOKEN`. Sources auto-create by name.
- `scripts/transcripts/sync.mjs` runs on a machine that can reach YouTube/podcast hosts (your Mac; the cloud sandbox can't). Shows/feeds in `shows.json` (feeds verified Dec 5 2026; none publish transcripts). Window: 365 days.
- Order per episode: YouTube captions (free) -> Whisper only with `--whisper` + `WHISPER_CMD` (prints `{"segments":[{"start":sec,"text":""}]}`). Cloudflare Workers AI is not wired up: spend not approved. No transcript = skipped and reported, never invented.
- Tests: `node scripts/transcripts/test.mjs` (parsing, no network). Endpoints tested locally with `wrangler dev`.
- NOT yet tested: live YouTube caption fetch, feed fetch, live deploy (no browser/network from the sandbox).

### Podcast audio -> Whisper (decided Dec 5: Mac first, Cloudflare fallback)
- Queue lives in D1 `whisper_jobs` (migration 0002). `POST /api/whisper/scan {shows:[{name,feed}],days}` fills it from RSS (Worker fetches feeds).
- Mac (free): `node scripts/transcripts/mac-worker.mjs` claims jobs (`/api/whisper/next`), runs mlx-whisper locally, posts `/api/whisper/complete`. Needs `pip install mlx-whisper`, `brew install ffmpeg`.
- Cloudflare fallback: cron step + `[ai]` binding, off until `WHISPER_MAX_USD` is set (server enforces the cap).
- `scripts/transcripts/sync.mjs` (YouTube captions) is a dead end: YouTube caption links return empty without a token (tested Dec 5 2026).

### NBA name accuracy for Whisper
- `names.json` (5,159 all-time players from nba_api's bundled list + `extra.json`), `vocab.json` (terms + known mishearings). Rebuild: `python3 scripts/transcripts/build-names.py <nba_api/stats/library/data.py>`.
- `mac-worker.mjs` passes an `--initial-prompt` (terms + names found in the episode title) and runs a conservative correction pass (aliases, then unambiguous near-miss full names). Every fix is printed so it can be audited. Static list lacks 2026-27 rookies: add them to `extra.json` from live ESPN rosters.
- Test: `node scripts/transcripts/test.mjs`.
