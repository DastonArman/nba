// Unit tests for the assistant-facing contract helpers. Run: npm run test:contract
import { spendDb } from "./fixtures/spend-db";
import { clampLimit, decodeCursor, encodeCursor, pendingNotes, rankClaims, type ClaimResult, type Grade } from "../src/contract";
let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.error("FAIL", m); } else console.log("ok  ", m); };
const person = (g: Grade) => ({ name: "x", probably: false, profile: null, ratings: { basketball_iq: g, trade_cap: g, insider: g, off_court: g, analytics: g } });
const claim = (id: string, as_of: string, status: ClaimResult["status"], g?: Grade): ClaimResult => ({
  id, quote: "q", claim: "c", type: "evaluation", status, speaker: g ? person(g) : null, relaying: null, as_of, context: null, superseded_by: null,
  show: "s", episode: "e", link: null, entities: [] });

ok(clampLimit() === 8 && clampLimit(500) === 20 && clampLimit(0) === 8 && clampLimit(-3) === 1 && clampLimit(NaN) === 8, "limit defaults to 8, caps at 20");
ok(decodeCursor(encodeCursor(16)) === 16 && decodeCursor("garbage") === 0 && decodeCursor(btoa("o:-5")) === 0 && decodeCursor() === 0, "cursor round-trips, bad input is page one");
const r = rankClaims([claim("old-gold", "2026-10-01", "confirmed", "Gold"), claim("new-avg", "2026-12-01", "hot_take", "Average"),
  claim("new-gold", "2026-12-01", "hot_take", "Gold"), claim("new-gold-confirmed", "2026-12-01", "confirmed", "Gold")], "analytics");
ok(r.map((c) => c.id).join() === "new-gold-confirmed,new-gold,new-avg,old-gold", "rank: recency, then rating, then status");
ok(rankClaims([claim("a", "2026-12-01", "hot_take"), claim("b", "2026-12-01", "hot_take", "Below Average")], "insider")[0].id === "a", "unrated counts as Average, above Below Average");
(async () => { // Dec 29 2026: the old transcription list still counted 96 episodes the Mac had brought in since, so the Claude app was told 129 Dunc'd On episodes were missing
  const DB: any = spendDb(), run = (q: string) => DB.prepare(q).run();
  for (const t of ["whisper_jobs", "items"]) await run(`DROP TABLE IF EXISTS ${t}`);
  await run("CREATE TABLE whisper_jobs (source TEXT, title TEXT, published_at TEXT, status TEXT)"); await run("CREATE TABLE items (title TEXT, ep_status TEXT)");
  await run("INSERT INTO whisper_jobs VALUES ('Dunc''d On', 'In', '2026-09-01T00:00:00Z', 'pending'), ('Dunc''d On', 'Out', '2026-01-02T00:00:00Z', 'pending'), ('Dunc''d On', 'Out 2', '2026-05-03T00:00:00Z', 'pending'), ('T', 'Hidden', '2025-12-10T00:00:00Z', 'pending'), ('T', 'Done', '2025-12-11T00:00:00Z', 'done')");
  await run("INSERT INTO items VALUES ('In', 'live'), ('Hidden', 'retired')");
  const n = (await pendingNotes({ DB } as any)).join("; "); ok(n === "Dunc'd On: 2 episodes from 2026-01-02 to 2026-05-03 are not in the library; T: the episode of 2025-12-10 is not in the library", `only episodes that never came in are called missing (${n})`);
  process.exit(fails ? 1 : 0);
})();
