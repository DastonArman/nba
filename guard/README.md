# nba-guard

Backs up every database each night and proves the backup can be read back. It is its own Worker, with no public address, so a bad release of the site cannot stop it.

- **When:** from 09:00 UTC (4 AM ET), one run every 10 minutes until all databases are done. A run that is cut off carries on in the next one.
- **Where:** private R2 bucket `nba-backups`. `done/<database>/<day>` exists only when that day's backup is complete. The files and `manifest.json` (tables, counts, fingerprints) are under `db/<database>/<day>/`.
- **Kept:** the last 7 backups, 5 Sundays and 6 first-of-the-months.
- **Back up now:** put any object at `state/backup-now`. It starts within 10 minutes, if today has no backup yet.

## Restore

1. Create an empty D1 database and bind it as `RESTORE` in `wrangler.toml`. Merge, so it deploys.
2. Put `{"db":"nba-kb","day":"2026-12-26"}` at `state/restore.json` in the bucket.
3. Read `state/restore-report.json`. `ok: true` means every row was read back and matched. `skipped` and `bad` say what did not.
4. Point the site's `DB` binding at the new database.

Not in the backup: the Vectorize indexes. They are made from the text: empty `kb_embedded` in the restored database and the site embeds everything again.

For a mistake noticed within 30 days, D1 Time Travel is quicker: `npx wrangler d1 time-travel restore nba-kb --timestamp=...`.

## Tests

`npm run typecheck && npm test`: backs up, damages and restores local databases built from the real migrations.
