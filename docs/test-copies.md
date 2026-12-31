# Private test copies

Every pull request gets its own copy of the site, at a stable address that Cloudflare posts on the pull request. Its browser tab says `[Test]`. Merging to `main` is still what changes the real site.

## What a copy has

- **Data:** the databases `nba-kb-preview` and `nba-stats-preview`, made from a real backup and shared by all copies. Sign-ins, chats, usage records and the raw model packs are taken out.
- **Nothing live:** `scripts/preview-test.mjs` (part of `npm test`) fails if a copy would use a live database, bucket or index, or if a new binding is missing from `[previews]` in `wrangler.toml`.
- **No schedule:** Cloudflare runs no cron in a copy. Background work has to be tried locally (`wrangler dev --test-scheduled`).
- **No meaning search:** the two test Vectorize indexes start empty, so search finds words, not meanings.
- **No paid model keys:** a chat question ends in "ANTHROPIC_API_KEY not set" until a key is added to the Previews base settings.
- **Trying the morning writer:** put event ids (with commas) in `jobs_settings` `story_try` of `nba-kb-preview`, then open `/api/story-try?id=<event id>` on the copy: it writes that explanation (`src/gamestory.ts`) from the copy's own $2 a month. Read it in `game_stories` there, and empty the setting afterwards.
- **Its own chat objects:** Cloudflare makes and deletes them with the copy.

A copy takes its secrets (session, ingest) from the Previews base settings once, when it is first made. After changing one there, delete the copy on Cloudflare and push again. A sign-in that answers 500 means the secrets are missing.

The address is public, so the site's own login guards it. Sign in as Daston with the test password (in the project's files, not here). It is saved in `chat_users` of `nba-kb-preview`, like a real one: a copy no longer reads it from a secret.

## A change to the database

Run the new statement on `nba-kb-preview` first, try the copy, then run it on `nba-kb`. All copies share the test database, so keep changes additive.

## Refresh the data

1. Make two empty D1 databases and put their ids in `[previews]`.
2. Fill each with the restore in `guard/README.md`.
3. Run `scripts/preview-clean.sql` on the `nba-kb` one before any copy uses it.
4. Cleaning takes out every password. Set the test one again: `POST /api/chat/password` on a copy with its ingest token, body `{"user":"daston","password":...}`.
