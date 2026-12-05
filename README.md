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
