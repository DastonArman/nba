// Fact-claim lifecycle: quote check, 2-source confirm, supersession, conflicts, expiry, as-of reads.
// Usage: BASE=http://localhost:8799 node scripts/claims-test.mjs  (needs wrangler dev --local, migrations applied)
import { execSync } from "node:child_process";
const BASE = process.env.BASE ?? "http://localhost:8799", INGEST = process.env.INGEST ?? "testingest";
let fails = 0;
const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const H = { authorization: `Bearer ${INGEST}`, "content-type": "application/json" };
const call = async (url, init) => { for (let i = 0; ; i++) { try { return await fetch(url, init); } catch (e) { if (i > 6) throw e; await new Promise((r) => setTimeout(r, 400)); } } };
const sql = (q) => { const o = execSync(`npx wrangler d1 execute nba-kb --local --json --command "${q.replace(/"/g, '\\"')}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); const a = JSON.parse(o.slice(o.indexOf("["))); return a[a.length - 1].results; };
const run = Date.now().toString(36);
const seg = (b) => call(`${BASE}/api/ingest-segments`, { method: "POST", headers: H, body: JSON.stringify(b) }).then((r) => r.json());
const facts = (f) => call(`${BASE}/api/ingest-claims`, { method: "POST", headers: H, body: JSON.stringify({ facts: f }) }).then((r) => r.json());
const mk = (n, date, text) => ({ source: "Dunc'd On", external_id: `pod:claims-${run}-${n}`, title: `Claims ep ${n}`, url: `https://example.com/c${n}`, published_at: `${date}T12:00:00Z`, via: "whisper", segments: [{ start: 5, speaker: "Nate Duncan", kind: "analysis", text }] });
const T1 = `Zorblax Quillen has signed with the Houston Rockets ${run}.`, T2 = `Sources say Zorblax Quillen is a Rocket now ${run}.`, T3 = `Zorblax Quillen was traded to the Denver Nuggets ${run}.`, T4 = `Zorblax Quillen is out with an ankle sprain ${run}.`;
await seg({ items: [mk(1, "2026-11-01", T1), mk(2, "2026-11-05", T2), mk(3, "2026-11-20", T3)] });
await seg({ items: [mk(4, "2026-11-10", T4)] });
const id = (n) => sql(`SELECT id FROM items WHERE external_id='pod:claims-${run}-${n}'`)[0].id;
const [i1, i2, i3, i4] = [1, 2, 3, 4].map(id);
const F = (item, value, quote, said, pred = "team") => ({ subject: "Zorblax Quillen", predicate: pred, value, item_id: item, speaker: "Nate Duncan", quote, said_at: said });

ok((await call(`${BASE}/api/ingest-claims`, { method: "POST", body: "{}" })).status === 401, "claims ingest needs the token");
let r = await facts([F(i1, "Houston Rockets", "Quillen has signed with the Houston Rockets", "2026-11-01")]);
ok(r.results[0].ok && r.results[0].status === "reported", "one source: reported", JSON.stringify(r));
r = await facts([F(i1, "houston rockets", "ZORBLAX QUILLEN HAS SIGNED with the houston rockets", "2026-11-01")]);
ok(r.results[0].ok && r.results[0].created === false && r.results[0].status === "reported", "same episode again: no double count, case-folded quote ok");
r = await facts([F(i1, "Houston Rockets", "Quillen was released by the Lakers yesterday", "2026-11-01")]);
ok(!r.results[0].ok && /verbatim/.test(r.results[0].reason), "invented quote is dropped");
r = await facts([{ ...F(i1, "x", "Zorblax Quillen has signed", "2026-11-01"), predicate: "hot_take" }]);
ok(!r.results[0].ok, "opinion types are not facts");
r = await facts([F(i2, "Houston Rockets", "Zorblax Quillen is a Rocket now", "2026-11-05")]);
ok(r.results[0].status === "confirmed", "second distinct episode: confirmed", JSON.stringify(r));
r = await facts([F(i3, "Denver Nuggets", "Zorblax Quillen was traded to the Denver Nuggets", "2026-11-20")]);
ok(r.results[0].status === "reported", "newer different value starts as reported");
const rows = sql("SELECT value,status,invalid_at FROM claims WHERE subject='zorblax quillen' AND predicate='team' ORDER BY valid_at");
ok(rows[0].status === "superseded" && rows[0].invalid_at === "2026-11-20" && rows[1].status === "reported", "older team superseded on the new date", JSON.stringify(rows));

// as-of reads go through the MCP-independent function via a session; if no cookie, check via SQL semantics instead
const asOfSql = (d) => sql(`SELECT value FROM claims WHERE subject='zorblax quillen' AND predicate='team' AND valid_at <= '${d}' AND (invalid_at IS NULL OR invalid_at > '${d}')`).map((x) => x.value);
ok(asOfSql("2026-11-10").join() === "houston rockets" && asOfSql("2026-11-25").join() === "denver nuggets", "as-of dates pick the right fact");

// late-arriving OLD claim must not overwrite the newer one
await facts([F(i1, "Boston Celtics", "Zorblax Quillen has signed", "2026-10-01")]);
ok(sql("SELECT status FROM claims WHERE value='boston celtics' AND subject='zorblax quillen'")[0].status === "superseded", "late old claim is born superseded");
ok(sql("SELECT status FROM claims WHERE value='denver nuggets' AND subject='zorblax quillen'")[0].status === "reported", "newest stays current");

// same-day disagreement = conflict, no winner
await facts([F(i3, "Memphis Grizzlies", "Zorblax Quillen was traded", "2026-11-20")]);
const cur = sql("SELECT value,status FROM claims WHERE subject='zorblax quillen' AND predicate='team' AND invalid_at IS NULL AND status!='expired'");
ok(cur.length === 2 && cur.every((x) => x.status !== "superseded"), "same-day disagreement: both stay, conflict", JSON.stringify(cur));

// injury expiry
await facts([F(i4, "ankle sprain", "Zorblax Quillen is out with an ankle sprain", "2026-11-10", "injury_status")]);
const exp = async () => (await (await call(`${BASE}/api/ingest-claims`, { method: "POST", headers: H, body: JSON.stringify({ facts: [] }) })).json()).expired;
sql("UPDATE claims SET last_said_at='2000-01-01' WHERE predicate='injury_status' AND subject='zorblax quillen'");
await exp(); // a fact said 26 days ago already expired inside the ingest call itself
ok(sql("SELECT status FROM claims WHERE predicate='injury_status' AND subject='zorblax quillen'")[0].status === "expired", "status expired");
ok(sql("SELECT status FROM claims WHERE predicate='team' AND value='houston rockets' AND subject='zorblax quillen'")[0].status === "superseded", "team facts do not expire, only get superseded");
r = await facts([F(i4, "ankle sprain", "Zorblax Quillen is out with an ankle sprain", "2026-12-05", "injury_status")]);
ok(r.results[0].ok && sql("SELECT status FROM claims WHERE predicate='injury_status' AND subject='zorblax quillen'")[0].status !== "expired", "fresh mention revives it");
// constraint backstop
let bad = true; try { sql("INSERT INTO claims (subject,predicate,value,valid_at,last_said_at) VALUES ('X','team','y','2026-01-01','2026-01-01')"); } catch { bad = false; }
ok(!bad, "DB rejects un-normalized subject");
process.exit(fails ? 1 : 0);
