# nba gotchas

One trap per bullet: date, what broke, what to do instead.

- 2026-12-05: NBA CDN returns 403 from cloud machines. Use ESPN keyless endpoints (`site.api.espn.com`).
- 2026-12-05: The cloud sandbox could not reach ESPN, so PR 1's parsing has not run on live data. Run `npm run dev` on the Mac and check real payloads.
- 2026-12-05: `wrangler.toml` in PR 1 has a placeholder D1 `database_id`. Run `npx wrangler d1 create nba-board` and paste the id before deploying.
- 2026-12-05: `/api/vote` has no sign-in. Put the Worker behind Cloudflare Access before sharing the URL.
