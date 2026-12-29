# nba-guard

Backs up every database each night, and mails when something breaks. It is its own Worker, with no public address, so a bad release of the site cannot stop it.

## Backups

- **When:** from 09:00 UTC (4 AM ET), one run every 10 minutes until all databases are done. A run that is cut off carries on in the next one.
- **Where:** private R2 bucket `nba-backups`. `done/<database>/<day>` exists only when that day's backup is complete. The files and `manifest.json` (tables, counts, fingerprints) are under `db/<database>/<day>/`.
- **When a table can't be read:** everything else is still saved, and after three failed tries (half an hour) an email names the table. Tables made `WITHOUT ROWID` are read by their key.
- **Kept:** the last 7 backups, 5 Sundays and 6 first-of-the-months.
- **Back up now:** put any object at `state/backup-now`. It starts within 10 minutes, if today has no backup yet.

## Copies outside Cloudflare

`mac/copies.py` runs on the Mac: `up` sends each posted episode's transcript, speaker labels, posted text and hand fixes to the private bucket `nba-kb-asr`, `down` brings the newest backup to the Mac once a week, checks every file and keeps the last 4. It uses the site's `/api/kb/artifact` and `/api/kb/backup`, and the Mac's existing token. The site can only read backups (`Copies` in `src/index.ts`). Each run reports to `/api/heartbeat`; a failed one, or no good `up` for 3 days or `down` for 8, becomes an alert email (`macCopyAlerts` in `src/kbwatch.ts`).

## Alerts

`src/watch.ts`, every 10 minutes. One email when something new breaks, a reminder every 3 days while it lasts, and one line on Mondays so silence is never mistaken for health.

- **Errors:** the other Workers name this one in `tail_consumers`, so it sees what they log. A crash is mailed at once; an error that was caught and logged (`caught()` in `src/log.ts`) the third time in a day. The same error is not mailed again for 7 days.
- **Phones:** a script error on Daston's or Deanna's phone (`src/phone.ts`) is mailed the first time. Visitors' errors come as one fixed line; the details are in the site's logs.
- **The site's own checks:** every alert in `kb_report` `watch:latest`. Add new checks there (`src/kbwatch.ts`), not here.
- **What only an outsider can see:** the site does not answer, its schedule stopped, a backup is late.

It sends from `alerts.dastonarman.com` (Cloudflare Email Sending) to the secret `ALERT_TO`. What was mailed is in the bucket at `state/alerts.json`.

## Restore

1. Create an empty D1 database and bind it as `RESTORE` in `wrangler.toml`. Merge, so it deploys.
2. Put `{"db":"nba-kb","day":"2026-12-26"}` at `state/restore.json` in the bucket.
3. Read `state/restore-report.json`. `ok: true` means every row was read back and matched. `skipped` and `bad` say what did not.
4. Point the site's `DB` binding at the new database.

Not in the backup: the Vectorize indexes. They are made from the text: empty `kb_embedded` in the restored database and the site embeds everything again.

For a mistake noticed within 30 days, D1 Time Travel is quicker: `npx wrangler d1 time-travel restore nba-kb --timestamp=...`.

## Tests

`npm run typecheck && npm test`: backs up, damages and restores local databases built from the real migrations, and checks what gets mailed and what does not.
