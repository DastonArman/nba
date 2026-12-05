# nba

## Goal
Mobile-first personal NBA analysis web app, checked daily on iPhone. Cloudflare Workers (TypeScript), D1, Cron Triggers.
Iteration 1: Tonight's Games board, live ESPN injuries, 3-tier Watch Score, saved up/down votes.

## Standing Instructions
- Rosters come from live ESPN payloads, DARKO or PBPStats, never model memory. The box score overrides all.
- Confirmed 2026-27 placements (do not "correct"): LaMelo Ball MIN; LeBron James and Jaylen Brown PHI; James Harden CLE; Paul George BOS; DeMar DeRozan DEN; Kevin Huerter, Isaiah Joe, John Collins DET; Yaxel Lendeborg GSW.
- Never fake data. On a missing secret, login wall or blocked endpoint, stop and report it.
- Game and injury data: ESPN keyless endpoints. The NBA CDN returns 403 from cloud machines.
- No paid APIs or paid tiers, and no spending, without explicit approval.
- Whole numbers for ratings and percentages.
- Every stats panel and answer cites source, link and snapshot date.
- Short bullets and tables. No "send recap" share button anywhere.
- r/nba post-game thread titles are not verified facts.
- Not yet in scope: gated scraping (Thinking Basketball, Reddit, newsletters) and calendar writes.
- Branch from `main`, push often, run typecheck, tests and build before calling work done.

## State (2026-12-05)
- Iteration 1 is in [PR 1](https://github.com/DastonArman/nba/pull/1), open and unmerged.
- Its README there has the run commands.

## Before building
Read GOTCHAS.md and the last lines of handoff.md.
