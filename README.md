# NBA board — Iteration 1

Cloudflare Worker (TS) + D1 + cron. Tonight's games, live ESPN injuries, 3-tier Watch Score, ▲/▼ votes that adjust scores.

## Run
```
npm i
npx wrangler d1 create nba-board        # paste id into wrangler.toml
npx wrangler d1 migrations apply nba-board --local   # or --remote
npm run dev
npm run typecheck && npm test && npm run build
```

## Notes
- Data: ESPN keyless endpoints only (`site.api.espn.com`). Rosters come from live ESPN team rosters; nothing is hard-coded to teams.
- Cron (every 30 min, game hours UTC) appends raw payloads to `snapshots` (append-only). If live ESPN fails at load, the last snapshot is shown with a banner. If injuries fail, a banner says scores ignore injuries.
- Questionable = half the OUT effect (half draw lost, −7 instead of −15).
- "Rolling" = 7+ wins in last 10 from ESPN team schedule; "strong opponent" = win% ≥ .600; "untracked best player" = ESPN scoreboard points leader.
- Votes: one per game (latest wins); +4 per net upvote per feature, capped ±24.
- No auth on `/api/vote` — put the Worker behind Cloudflare Access before sharing the URL.
