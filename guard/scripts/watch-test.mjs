// The alarm: what gets mailed, what does not, and that nothing is mailed twice. Run: npm test (in guard/)
import { createTestHarness } from "wrangler";
import { mkdtempSync, writeFileSync } from "node:fs";

let bad = 0; const ok = (name, pass, more = "") => { console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : " " + more}`); if (!pass) bad++; };
const src = new URL("../src/", import.meta.url).pathname, main = mkdtempSync("/tmp/guard-test-") + "/entry.ts";
writeFileSync(main, `import { watchTick, tail, kind } from "${src}watch";
export default { async fetch(r, env) { const u = new URL(r.url), b = await r.json(), sent = [];
  const e = { ...env, ALERT_TO: "me@example.com", EMAIL: { send: async (m) => { if (b.mailDown) throw new Error("mail down"); sent.push(m); } } };
  try { if (u.pathname === "/tail") { await tail(b.events, e); return Response.json(null); }
    await watchTick(e, b.t, async () => new Response("", { status: b.site ?? 200 })); return Response.json(sent); } catch (x) { return Response.json(String(x)); } } }`);
const d1 = (binding) => ({ binding, database_name: binding, database_id: binding });
const server = createTestHarness({ workers: [{ config: { name: "guard-watch-test", main, compatibility_date: "2026-12-01", r2_buckets: [{ binding: "BACKUPS", bucket_name: "backups" }], d1_databases: ["KB", "STATS", "KEEP"].map(d1) } }] });
const { url } = await server.listen(), { KB: kb, BACKUPS: r2 } = await server.getWorker().getEnv();
const post = async (path, body) => (await server.fetch(new URL(path, url), { method: "POST", body: JSON.stringify(body) })).json();

await kb.prepare("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)").run();
const M = 60_000, H = 60 * M, D = 24 * H; let t = Date.parse(new Date().toISOString().slice(0, 10) + "T12:00:00Z"); while (new Date(t).getUTCDay() !== 3) t += D;
const site = (alerts = [], at = t) => kb.prepare("INSERT OR REPLACE INTO kb_report VALUES ('watch:latest', ?)").bind(JSON.stringify({ at: new Date(at).toISOString(), alerts })).run();
const backup = (day) => Promise.all(["nba-kb", "nba-stats", "nba-kb-keep"].map((n) => r2.put(`done/${n}/${day}`, "{}"))), dayOf = (x) => new Date(x).toISOString().slice(0, 10);
const tick = (o = {}) => post("/watch", { t, ...o });

await backup(dayOf(t)); await site();
ok("all well: no email", (await tick()).length === 0);
await site([{ key: "mac_failed", msg: "Mac daily run failed", fix: "read the log" }]);
ok("a failed send is an error, and is tried again", /mail down/.test(await tick({ mailDown: true })));
let m = await tick(); ok("a new problem is mailed", m.length === 1 && m[0].subject === "NBA site: Mac daily run failed" && m[0].text.includes("read the log") && m[0].to === "me@example.com", JSON.stringify(m));
t += 10 * M; ok("not mailed twice", (await tick()).length === 0);
await site(); t += 10 * M; await tick(); await site([{ key: "mac_failed", msg: "Mac daily run failed", fix: "" }]);
ok("mailed again when it comes back", (await tick()).length === 1);
await site(); await tick();
ok("one bad answer from the site is not an alarm", (await tick({ site: 503 })).length === 0);
m = await tick({ site: 503 }); ok("two in a row is", /not answering/.test(m[0]?.subject)); await tick();
t += 3 * H; m = await tick(); ok("a stopped schedule is noticed", /background work has stopped/.test(m[0]?.text)); await site(); await tick();
t += 25 * H; await site(); m = await tick(); ok("a late backup is noticed", m.length === 1 && (m[0].text.match(/did not finish/g) ?? []).length === 3, JSON.stringify(m));
await backup(dayOf(t)); await tick();
const failing = (tries) => r2.put("state/failing-nba-kb.json", JSON.stringify({ day: dayOf(t), tries, error: "Error: table floor_games: no such column: rowid" }));
await failing(2); ok("a backup that failed twice is not mailed yet", (await tick()).length === 0);
await failing(3); m = await tick(); ok("three times is, with the table's name", m.length === 1 && /nba-kb keeps failing/.test(m[0].subject) && /floor_games/.test(m[0].text), JSON.stringify(m));
t += 28 * H; await site(); m = await tick(); ok("and the same database is not mailed again as late", m.length === 1 && (m[0].text.match(/did not finish/g) ?? []).length === 2 && !/nba-kb did not/.test(m[0].text), JSON.stringify(m));
await r2.delete("state/failing-nba-kb.json"); await backup(dayOf(t)); await tick();

// errors: tail stamps them with the real clock, so the checks use it too
const ev = (o) => ({ scriptName: "nba-kb", outcome: "ok", logs: [], exceptions: [], ...o }), log = (...message) => ({ level: "error", message, timestamp: 0 });
t = Date.now(); await kb.prepare("DELETE FROM kb_report").run(); await site(); for (const n of ["nba-kb", "nba-stats", "nba-kb-keep"]) for (const o of (await r2.list({ prefix: `done/${n}/` })).objects) await r2.delete(o.key); await backup(dayOf(t)); await r2.put("state/alerts.json", JSON.stringify({ open: {}, errors: {}, siteBad: 0, weekly: dayOf(t) }));
await post("/tail", { events: [ev({ logs: [log("cron score:", "Error: job 123 timed out"), { level: "log", message: ["fine"], timestamp: 0 }, { level: "warn", message: ["retry"], timestamp: 0 }] })] });
ok("a caught error once is not mailed", (await tick()).length === 0);
await post("/tail", { events: [ev({ logs: [log("cron score:", "Error: job 456 timed out")] }), ev({ logs: [log("cron score:", "Error: job 789 timed out")] })] });
m = await tick(); ok("the same error three times is one line", m.length === 1 && /keeps failing/.test(m[0].text) && m[0].text.split("\n").filter((l) => l.startsWith("- ")).length === 1, JSON.stringify(m));
await post("/tail", { events: [ev({ outcome: "exception", exceptions: [{ name: "TypeError", message: "x is not a function", timestamp: 0 }] }), ev({ outcome: "exceededMemory" })] });
m = await tick(); ok("crashes are mailed at once", /2 new problems/.test(m[0]?.subject), JSON.stringify(m));
ok("and only once", (await tick()).length === 0);
await post("/tail", { events: [ev({ logs: [log("On a phone, /game: TypeError: x is undefined\nat 7:120, version abc")] })] });
m = await tick(); ok("a script error on his phone is mailed the first time, with where it was", m.length === 1 && m[0].subject === "NBA site: A page broke on a phone. /game: TypeError: x is undefined" && /at 7:120/.test(m[0].text), JSON.stringify(m));
await post("/tail", { events: [ev({ logs: [log("On a phone, /game: TypeError: x is undefined\nat 9:9, version def")] })] }); ok("and the same one isn't mailed again", (await tick()).length === 0);
for (let i = 0; i < 50; i++) await post("/tail", { events: [ev({ logs: [log("cron score:", `Error: job ${i} timed out`)] })] });
ok("a repeating error does not fill the storage", (await r2.list({ prefix: "errors/" })).objects.length <= 7);
await post("/tail", { events: [ev({ outcome: "canceled" }), ev({ outcome: "ok" })] }); ok("a visitor closing the page is not an error", (await tick()).length === 0);

let mon = t; while (new Date(mon).getUTCDay() !== 1 || dayOf(mon) === dayOf(t)) mon += D; t = Date.parse(dayOf(mon) + "T14:05:00Z"); await site(); await backup(dayOf(t));
m = await tick(); ok("Monday: one line that all is well", m.length === 1 && m[0].subject === "NBA site: all well this week" && m[0].text.includes(dayOf(t)), JSON.stringify(m));
t += 10 * M; ok("once", (await tick()).length === 0);
await server.close();
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
