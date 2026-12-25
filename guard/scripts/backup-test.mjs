// Backs up, damages, and restores local copies of the databases, through the real Worker code. Run: npm test (in guard/)
import { createTestHarness } from "wrangler";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

let bad = 0; const ok = (name, pass, more = "") => { console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : " " + more}`); if (!pass) bad++; };
const root = new URL("../../", import.meta.url).pathname;
// a tiny entry point that lets the test choose the time and look at the parts
const entry = `import { backupTick, toDelete } from "${root}guard/src/backup"; import { restoreTick } from "${root}guard/src/restore";
export default { async fetch(r, env) { const u = new URL(r.url), t = Number(u.searchParams.get("t")) || Date.now(); try { return Response.json(await ({ "/backup": () => backupTick(env, t), "/restore": () => restoreTick(env, t), "/keep": async () => toDelete(await r.json()) })[u.pathname]() ?? null); } catch (e) { return new Response(String(e.stack), { status: 500 }); } } }`;
const main = mkdtempSync("/tmp/guard-test-") + "/entry.ts"; writeFileSync(main, entry);
const d1 = (binding) => ({ binding, database_name: binding, database_id: binding });
const server = createTestHarness({ workers: [{ config: { name: "guard-test", main, compatibility_date: "2026-12-01", r2_buckets: [{ binding: "BACKUPS", bucket_name: "backups" }], d1_databases: ["KB", "STATS", "KEEP", "RESTORE"].map(d1) } }] });
const { url } = await server.listen(), env = await server.getWorker().getEnv();
const call = async (path, body) => { const r = await server.fetch(new URL(path, url), body ? { method: "POST", body: JSON.stringify(body) } : undefined); const t = await r.text(); if (r.status !== 200) throw new Error(t); return JSON.parse(t); };
const { KB: kb, STATS: stats, KEEP: keep, RESTORE: restore, BACKUPS: r2 } = env;

// the real tables: every migration, applied statement by statement (triggers hold semicolons, so SQLite itself finds the end of each)
const complete = (sql) => { const out = []; let cur = ""; for (const part of sql.replace(/--.*$/gm, "").split(";")) { cur += part + ";"; const trig = /CREATE\s+TRIGGER/i.test(cur); if (!trig || /END\s*;$/i.test(cur.trim())) { if (cur.replace(/[;\s]/g, "")) out.push(cur.trim()); cur = ""; } } return out; };
const migrate = async (db, dir) => { let n = 0; for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) for (const s of complete(readFileSync(dir + f, "utf8"))) { try { await db.prepare(s).run(); n++; } catch (e) { if (process.env.V) console.log(f, String(e).slice(0, 150)); } } return n; };
ok("site tables made", await migrate(kb, root + "migrations/") > 60); ok("stats tables made", await migrate(stats, root + "stats/migrations/") > 10);

// awkward contents: links between rows, gaps, huge and tiny rows, raw bytes, nulls, odd text, a table keyed by text, a search table fed by triggers
await kb.batch([
  "CREATE TABLE t_parent (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE)",
  "CREATE TABLE t_child (id INTEGER PRIMARY KEY, parent INTEGER NOT NULL REFERENCES t_parent(id), up INTEGER REFERENCES t_child(id), v REAL, raw BLOB)",
  `CREATE TABLE "odd name" (k TEXT PRIMARY KEY, "select" TEXT, n)`,
  "CREATE TABLE t_big (id INTEGER PRIMARY KEY, body TEXT)",
  "CREATE TABLE t_doc (id INTEGER PRIMARY KEY, text TEXT)",
  "CREATE VIRTUAL TABLE t_doc_fts USING fts5(text, content='t_doc', content_rowid='id')",
  "CREATE TRIGGER t_doc_ai AFTER INSERT ON t_doc BEGIN INSERT INTO t_doc_fts(rowid, text) VALUES (new.id, new.text); END",
  "CREATE INDEX t_child_p ON t_child(parent)", "CREATE VIEW t_view AS SELECT name FROM t_parent",
].map((s) => kb.prepare(s)));
const many = async (sql, rows) => { const s = kb.prepare(sql); for (let i = 0; i < rows.length; i += 500) await kb.batch(rows.slice(i, i + 500).map((r) => s.bind(...r))); };
await many("INSERT INTO t_parent (id, name) VALUES (?, ?)", [...Array(3000)].map((_, i) => [i * 7 + 1, `P${i}`]));
await kb.prepare("INSERT INTO t_parent (id, name) VALUES (90000, 'gone')").run(); await kb.prepare("DELETE FROM t_parent WHERE id = 90000").run();
await many("INSERT INTO t_child VALUES (?, ?, ?, ?, ?)", [...Array(4000)].map((_, i) => [i + 1, (i % 3000) * 7 + 1, i ? i : null, i % 5 ? i / 3 : null, i % 9 ? null : new Uint8Array([0, 255, i % 256, 10]).buffer]));
await kb.prepare("UPDATE t_child SET up = 4000 WHERE id = 1").run();   // points forward, at a row that comes later
await many(`INSERT INTO "odd name" VALUES (?, ?, ?)`, [["a\nb", "quote ' \" \\ ", 1], ["é😀\u2028", "", 1.5], ["\u0000z", null, "7"], ["c", "x".repeat(10), 9007199254740991]]);
for (let i = 1; i <= 24; i++) await kb.prepare("INSERT INTO t_big VALUES (?, ?)").bind(i, String.fromCharCode(97 + i % 26).repeat(i % 3 ? 1_200_000 : 5)).run();
await many("INSERT INTO t_doc VALUES (?, ?)", [...Array(6000)].map((_, i) => [i * 2 + 1, i % 1000 ? `word${i} plays defense` : `rareword${i} zone`]));
await keep.prepare("CREATE TABLE kept (a TEXT, b INTEGER)").run(); await keep.prepare("INSERT INTO kept VALUES ('x', 1), ('x', 1)").run();

const day = "2099-12-27", at = (h, d = day) => Date.parse(`${d}T${h}:00:00Z`);
ok("nothing before 4 AM", (await call(`/backup?t=${at("08")}`)).length === 0);
const t0 = Date.now(), done = await call(`/backup?t=${at("09")}`);
ok("all three backed up", done.length === 3, JSON.stringify(done)); console.log(`  ${done.join("; ")} (${Date.now() - t0} ms)`);
const m = await (await r2.get(`db/nba-kb/${day}/manifest.json`)).json();
ok("search tables and their inner tables are left out", !m.tables.some((t) => /fts/.test(t.name)) && m.schema.search.some((s) => s.name === "t_doc_fts"));
ok("big table was split into several files", m.tables.find((t) => t.name === "t_big").chunks.length > 1);
ok("rows that point at others are copied first", m.schema.order.indexOf("t_child") < m.schema.order.indexOf("t_parent"));
ok("second run the same day does nothing", (await call(`/backup?t=${at("10", day)}`)).length === 0);

const restoreNow = async (db, day) => { await r2.put("state/restore.json", JSON.stringify({ db, day })); return call("/restore"); };
let rep = await restoreNow("nba-kb", day);
ok("restore: every row identical", rep.ok && rep.rows === m.rows && rep.checked === m.tables.reduce((a, t) => a + t.chunks.length, 0), JSON.stringify(rep).slice(0, 600));
const names = async (db) => (await db.prepare("SELECT type, name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY 1, 2").all()).results.map((r) => r.type + r.name).join();
ok("restore: same tables, indexes, triggers, views", await names(kb) === await names(restore));
const find = async (db) => JSON.stringify((await db.prepare("SELECT rowid FROM t_doc_fts WHERE t_doc_fts MATCH 'zone' ORDER BY rowid").all()).results);
ok("restore: search finds the same rows", await find(kb) === await find(restore) && (await find(kb)).length > 20);
await restore.prepare("INSERT INTO t_parent (name) VALUES ('new')").run();
ok("restore: ids are not reused", (await restore.prepare("SELECT id FROM t_parent WHERE name = 'new'").first()).id === 90001);
ok("restore refuses a database with something in it", await restoreNow("nba-kb", day).then(() => false, (e) => /not empty/.test(e)));

// a damaged backup must be noticed
await r2.delete("state/restore.json"); await r2.delete("state/lease-restore.json");
const fresh = restore; const drop = (await fresh.prepare("SELECT type, name, sql FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'").all()).results;
await fresh.exec("PRAGMA foreign_keys = OFF"); 
for (let pass = 0; pass < 6; pass++) for (const x of drop) try { await fresh.prepare(`DROP ${x.type.toUpperCase()} IF EXISTS "${x.name}"`).run(); } catch {}
const kd = `db/nba-kb-keep/${day}/kept/0001.jsonl.gz`;
const orig = await (await r2.get(kd)).arrayBuffer(), gz = (s) => new Response(new Blob([s]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
await r2.put(kd, await gz(`[1,"x",1]\n[2,"x",2]\n`));
rep = await restoreNow("nba-kb-keep", day);
ok("a changed value in a backup is caught", rep.ok === false && rep.bad.length === 1, JSON.stringify(rep)); await r2.put(kd, orig);

// a run that is cut off carries on, and does not start over
await r2.delete(`done/nba-kb/${day}`); await r2.delete(`db/nba-kb/${day}/manifest.json`);
const half = { started: "x", schema: m.schema, tables: m.tables.slice(0, 5), stored: 1 }; await r2.put(`db/nba-kb/${day}/progress.json`, JSON.stringify(half));
const out = await call(`/backup?t=${at("09")}`);
const m2 = await (await r2.get(`db/nba-kb/${day}/manifest.json`))?.json();
ok("a cut-off backup carries on", m2?.started === "x" && m2.rows === m.rows, JSON.stringify(out));

const all = [...Array(200)].map((_, i) => new Date(Date.UTC(2026, 11, 26) + i * 864e5).toISOString().slice(0, 10)), gone = await call("/keep", all), left = all.filter((d) => !gone.includes(d));
ok("keeps 7 days, 5 Sundays, 6 months", left.length >= 15 && left.length <= 18 && all.slice(-7).every((d) => left.includes(d)), left.join());
ok("never deletes when few exist", (await call("/keep", all.slice(0, 7))).length === 0);
await server.close();
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
