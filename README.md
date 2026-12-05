# NBA knowledge chat

Private NBA library. Milestone 1 (skeleton) and 2 (Gmail text ingest) done; chat comes next.

- `src/` Cloudflare Worker (TypeScript, no runtime deps). `migrations/` D1 schema (sources, items, chunks + FTS5 search).
- `scripts/gmail-sync.gs` Google Apps Script that pushes NBA newsletters from Gmail to `POST /api/ingest` (Bearer token). Used instead of Cloudflare Email Routing, which needs a domain on Cloudflare.
- Secrets (set in Cloudflare, never committed): `APP_PASSWORD`, `SESSION_SECRET`, `INGEST_TOKEN`.
- `npm run typecheck && npm run build`. Deploy: `wrangler deploy` (needs a Cloudflare token), or upload `dist/worker.js` via the API.
