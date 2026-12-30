/** The watchdog's "episodes waiting" alarm (src/kbwatch.ts) on a database made from the real migrations, with the clock moved by hand. Run: npm run test:watchdog */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { runMonitors } from "../src/kbmonitor";
import { recordHeartbeat, runWatch } from "../src/kbwatch";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", msg, more); } };
function d1(db: DatabaseSync): any {
  const stmt = (sql: string, args: unknown[] = []): any => ({ bind: (...a: unknown[]) => stmt(sql, a), first: async () => db.prepare(sql).get(...(args as any[])) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...(args as any[])) }), run: async () => { const r = db.prepare(sql).run(...(args as any[])); return { meta: { changes: Number(r.changes) } }; } });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => Promise.all(s.map((x) => x.run())) };
}
const db = new DatabaseSync(":memory:"), env = { DB: d1(db) } as any, H = 3600, T = Math.floor(Date.now() / 1000);
for (const f of fs.readdirSync("migrations").sort()) db.exec(fs.readFileSync("migrations/" + f, "utf8"));
const say = async (h: number) => { const r = await runWatch(env, T + h * H); return { stale: r.alerts.find((a) => a.key === "extract_stale")?.msg ?? "", x: r.checks.extraction as { waiting: number; oldest_wait_h: number } }; };
/** An episode that arrived two weeks ago, in the state a hidden show's episodes have. */
const episode = (id: number, status: string) => {
  db.prepare("INSERT INTO items (id, source_id, external_id, title, published_at, ingested_at, body, ep_status) VALUES (?, 1, ?, 't', '2026-12-10T00:00:00Z', datetime('now', '-372 hours'), 'b', ?)").run(id, `pod:${id}`, status);
  for (let i = 0; i < 10; i++) db.prepare("INSERT INTO segments (item_id, idx, speaker, kind, text) VALUES (?, ?, ?, 'analysis', 'a turn about rim protection')").run(id, i, i % 2 ? "A" : "B");
};

(async () => {
  db.exec("INSERT OR IGNORE INTO sources (id, name, kind) VALUES (1, 'Some Show', 'podcast')");
  episode(1, "retired");
  let r = await say(0); ok(r.x.waiting === 0 && !r.stale, "a hidden episode is not waiting", r);
  db.exec("UPDATE items SET ep_status = 'live'");
  r = await say(1); ok(r.x.waiting === 1 && r.x.oldest_wait_h === 0 && !r.stale, "an old episode made visible now has waited 0 hours", r);
  r = await say(30); ok(r.x.oldest_wait_h === 29 && !r.stale, "under the limit: quiet", r);
  episode(2, "live");
  r = await say(32); ok(r.x.waiting === 2 && /2 episodes.*oldest 31h/.test(r.stale), "left waiting 31 hours: alarm, also when a newer one joins", r);
  db.exec("INSERT INTO kb_done_items (item_id, tranche, done_at) VALUES (1, 5, 0)");
  r = await say(33); ok(r.x.waiting === 1 && r.x.oldest_wait_h === 1 && !r.stale, "the stuck one is processed: the alarm clears", r);
  db.exec("DELETE FROM kb_done_items");
  r = await say(34); ok(r.x.waiting === 2 && r.x.oldest_wait_h === 2 && !r.stale, "its text is replaced: its wait starts again", r);
  r = await say(70); ok(/oldest 38h/.test(r.stale), "and a real stall after that still alarms", r);
  // an episode intake will never take (half its words have no speaker) is not "waiting", but the report counts it
  episode(3, "live"); db.exec("UPDATE segments SET speaker = NULL WHERE item_id = 3 AND idx % 2 = 0");
  const h3 = (await runWatch(env, T + 71 * H)).checks.extraction as { waiting: number; held_back: number; held_back_ids: number[] };
  ok(h3.waiting === 2 && h3.held_back === 1 && h3.held_back_ids[0] === 3, "an episode held back for an unnamed voice shows in the report", h3);
  db.exec("DELETE FROM segments WHERE item_id = 3; DELETE FROM items WHERE id = 3");
  // a short news show: 4 turns, every one named, real talk in it: taken. The same with a guessed speaker, or with almost nothing said: held back
  const short = (id: number, text: string, probably = 0) => {
    db.prepare("INSERT INTO items (id, source_id, external_id, title, published_at, ingested_at, body, ep_status) VALUES (?, 1, ?, 't', '2026-12-10T00:00:00Z', datetime('now'), 'b', 'live')").run(id, `pod:${id}`);
    for (let i = 0; i < 4; i++) db.prepare("INSERT INTO segments (item_id, idx, speaker, probably, kind, text) VALUES (?, ?, ?, ?, 'analysis', ?)").run(id, i, i % 2 ? "A" : "B", probably, text);
  };
  short(4, "a turn about the news of the day ".repeat(30)); short(5, "a turn about the news of the day ".repeat(30), 1); short(6, "hi");
  const h4 = (await runWatch(env, T + 72 * H)).checks.extraction as { waiting: number; held_back_ids: number[] };
  ok(h4.waiting === 3 && String(h4.held_back_ids) === "5,6", "a short, fully named episode is taken; a guessed or empty one is not", h4);
  db.exec("DELETE FROM segments WHERE item_id IN (4,5,6); DELETE FROM items WHERE id IN (4,5,6)");

  // the learning loop: silent until its first run, then two missed days or a failed run raise an alarm
  const learn = async (h: number) => (await runWatch(env, T + h * H)).alerts.find((a) => a.key.startsWith("learn_"))?.msg ?? "";
  ok(!(await learn(500)), "never switched on: quiet");
  await recordHeartbeat(env, { source: "learn", status: "ok" });
  ok(!(await learn(49)), "one missed day: quiet"); ok(/not had a good run for 5[12]h/.test(await learn(52)), "two missed days: alarm", await learn(52));
  await recordHeartbeat(env, { source: "learn", status: "failed", detail: "the project chat could not be read" });
  ok(/failed: the project chat/.test(await learn(0)), "a failed run: alarm");

  // at the door: a few wrong passwords are people, twenty in an hour are not; a newly connected app is told once
  const door = async (h = 0) => (await runWatch(env, T + h * H)).alerts.filter((a) => /^(guessing|connected)/.test(a.key));
  ok(!(await door()).length, "no sign-in tables yet: quiet"); db.exec("CREATE TABLE auth_tries (id INTEGER PRIMARY KEY, at INTEGER, who TEXT, net TEXT, ok INTEGER); CREATE TABLE oauth_people (family TEXT PRIMARY KEY, who TEXT)");
  const guess = (k: number) => { for (let i = 0; i < k; i++) db.prepare("INSERT INTO auth_tries (at, who, net, ok) VALUES (?, 'daston', ?, 0)").run(T - 60, "n" + (i % 3)); };
  guess(12); ok(!(await door()).length, "twelve wrong passwords: quiet"); guess(10); ok((await door())[0]?.key === "guessing", "twenty-two: alarm"); ok(!(await door(2)).length, "over two hours later: quiet again");
  db.exec("DELETE FROM auth_tries"); db.prepare("INSERT INTO oauth_codes (code_hash, client_id, redirect_uri, code_challenge, expires_at, used) VALUES ('abcdef0123456789', 'c', 'r', 'x', ?, 1)").run(T + 500); ok(!(await door()).length, "a renewed old connection says nothing");
  db.exec("INSERT INTO oauth_people VALUES ('abcdef0123456789', 'daston')"); { const a = await door(); ok(a.length === 1 && a[0].key === "connected:abcdef012345" && /Daston's sign-in/.test(a[0].msg), "a new connection is told", a); }
  // the daily monitor's alert: shown while it is true, gone at the next check after the fix, and never a reason to restart reading by itself
  const quote = async () => (await runWatch(env)).alerts.filter((x) => /wrong-speaker/.test(x.msg)).length, setting = (k: string) => (db.prepare("SELECT value FROM jobs_settings WHERE key = ?").get(k) as any)?.value;
  db.exec("INSERT OR IGNORE INTO kb_done_items (item_id, tranche, done_at) VALUES (1, 12, 0)");
  const seg = (db.prepare("SELECT id FROM segments WHERE item_id = 1 AND speaker = 'A' LIMIT 1").get() as any).id;
  db.exec("PRAGMA foreign_keys = OFF; CREATE TABLE IF NOT EXISTS kb_embedded (vec_id TEXT PRIMARY KEY)"); // the take's topic block doesn't matter here
  const pos = Number(db.prepare("INSERT INTO positions (item_id, block_id, speaker, holder_kind, facet, kind, speech_act, stance, conviction, centrality, word_count, summary, said_at, attribution, prompt_version) VALUES (1, 1, 'Someone Else', 'speaker', 'defense', 'evaluation', 'genuine', 'neutral', 'firm', 'segment', 6, 'A take about rim protection', '2026-12-10', 'verified', 't')").run().lastInsertRowid);
  db.prepare("INSERT INTO position_quotes (position_id, segment_id, quote, role) VALUES (?, ?, 'a turn about rim protection', 'thesis')").run(pos, seg);
  const morning = await runMonitors(env); ok((morning.checks.write as any).wrong_speaker_quotes === 1 && setting("intake_paused") === "1", "a quote under the wrong speaker is found and stops new reading", morning);
  ok((await quote()) >= 1, "still wrong: still reported");
  db.prepare("UPDATE positions SET speaker = 'A' WHERE id = ?").run(pos);
  const after = await runWatch(env); ok(!after.alerts.some((x) => x.key.startsWith("mon:write")), "put right: the next check no longer reports it", after.alerts);
  ok(setting("intake_paused") === "1", "and reading stays stopped until someone starts it");
  ok(/1 wrong-speaker/.test((db.prepare("SELECT value FROM kb_report WHERE key = ?").get("mon:" + morning.date) as any).value), "the morning's own report is kept");
  console.log(fails ? `${fails} of ${n} FAILED` : `${n} watchdog checks passed`); process.exit(fails ? 1 : 0);
})();
