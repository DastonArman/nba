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
const seen = (at = t) => kb.prepare("INSERT OR REPLACE INTO kb_report VALUES ('guard:seen', ?)").bind(JSON.stringify({ at: new Date(at).toISOString() })).run();
const tick = async (o = {}) => { if (!o.unseen) await seen(); return post("/watch", { t, ...o }); };
const listed = async () => JSON.parse((await kb.prepare("SELECT value FROM kb_report WHERE key = 'guard:latest'").first()).value);

await backup(dayOf(t)); await site();
ok("all well: no email", (await tick()).length === 0);
const mac = [{ key: "mac_failed", msg: "Mac daily run failed", fix: "read the log" }];
await site(mac);
ok("a small problem is not mailed", (await tick()).length === 0);
let l = await listed(), m; ok("it is on the list Claude reads", l.open.length === 1 && l.open[0].key === "watch:mac_failed" && l.open[0].detail === "read the log" && l.open[0].mailed === false, JSON.stringify(l));
t += 2 * D; await site(mac); await backup(dayOf(t)); ok("nor after 2 days", (await tick()).length === 0);
t += D; await site(mac); await backup(dayOf(t)); ok("a failed send is an error, and is tried again", /mail down/.test(await tick({ mailDown: true })));
m = await tick(); ok("still broken after 3 days: mailed, with since when", m.length === 1 && m[0].subject === "NBA site: Mac daily run failed" && /Broken since 2/.test(m[0].text) && m[0].text.includes("read the log") && m[0].to === "me@example.com", JSON.stringify(m));
t += 10 * M; ok("not mailed twice", (await tick()).length === 0);
t += 3 * D; await site(mac); await backup(dayOf(t)); ok("no reminder after 3 days", (await tick()).length === 0);
t += 4 * D; await site(mac); await backup(dayOf(t)); ok("one after a week", (await tick()).length === 1);
await site(); await tick(); await site(mac); ok("fixed and broken again starts the 3 days again", (await tick()).length === 0);
const face = { key: "face:ab", msg: "Face ID sign-in was just set up on an iPhone for Daston.", fix: "x" };
await site([face]); m = await tick(); ok("a new way into an account is mailed at once", m.length === 1 && /Face ID/.test(m[0].subject), JSON.stringify(m));
for (const [key, msg] of [["google:daston:1", "A Google account was just linked to Daston's sign-in"], ["code:ab", "Someone just signed in as Daston with a one-time code"], ["connected:ab", "An app was just connected"]]) { await site([{ key, msg, fix: "x" }]); m = await tick(); ok(`so is ${key.split(":")[0]}, and the one before isn't called fixed`, m.length === 1 && m[0].text.includes(msg) && !/Fixed since/.test(m[0].text), JSON.stringify(m)); }
await site([{ key: "guessing", msg: "Someone is guessing passwords", fix: "x" }]); m = await tick(); ok("so is password guessing, and the sign-in isn't called fixed", m.length === 1 && !/Fixed since/.test(m[0].text), JSON.stringify(m));
const money = [{ key: "spend_auto", msg: "Spending stop", fix: "x" }, { key: "mon:spend # is over", msg: "Daily monitor: spend 38 is over", fix: "x" }];
await site(money); await tick(); t += 4 * D; await site(money); await backup(dayOf(t)); ok("a budget running low is never mailed", (await tick()).length === 0);
await site([{ key: "ai_credit_low", msg: "The credit runs out in about 3 days", fix: "x" }]); ok("credit running low waits for the morning check", (await tick()).length === 0);
await site([{ key: "ai_credit_out", msg: "The prepaid Cloudflare AI credit is used up", fix: "x" }]); m = await tick(); ok("credit used up is mailed at once", m.length === 1 && /used up/.test(m[0].text), JSON.stringify(m)); ok("and once", (await tick()).length === 0);
await site(); await tick();
ok("one bad answer from the site is not an alarm", (await tick({ site: 503 })).length === 0);
m = await tick({ site: 503 }); ok("two in a row is, at once", /not answering/.test(m[0]?.subject)); await tick();
t += 3 * H; m = await tick(); ok("a stopped schedule is mailed at once", /background work has stopped/.test(m[0]?.text)); await site(); await tick();
await seen(t - 4 * D); m = await tick({ unseen: true }); ok("a morning check that stopped is mailed", m.length === 1 && /morning check of the site has not run for 4 days/.test(m[0].text), JSON.stringify(m)); await tick();
t += 27 * H; await site(); ok("a late backup is not mailed", (await tick()).length === 0); l = await listed(); ok("but listed, for all three", l.open.filter((p) => /^backup_late/.test(p.key)).length === 3, JSON.stringify(l));
await backup(dayOf(t)); await tick();
const failing = (tries) => r2.put("state/failing-nba-kb.json", JSON.stringify({ day: dayOf(t), tries, error: "Error: table floor_games: no such column: rowid" }));
await failing(2); await tick(); ok("a backup that failed twice is not listed yet", (await listed()).open.length === 0);
await failing(3); await tick(); l = await listed(); ok("three times is, with the table's name", l.open.length === 1 && l.open[0].key === "backup_failing:nba-kb" && /floor_games/.test(l.open[0].detail), JSON.stringify(l));
await r2.delete("state/failing-nba-kb.json"); await tick();

// errors: tail stamps them with the real clock, so the checks use it too
const ev = (o) => ({ scriptName: "nba-kb", outcome: "ok", logs: [], exceptions: [], ...o }), log = (...message) => ({ level: "error", message, timestamp: 0 });
t = Date.now(); await kb.prepare("DELETE FROM kb_report").run(); await site(); for (const n of ["nba-kb", "nba-stats", "nba-kb-keep"]) for (const o of (await r2.list({ prefix: `done/${n}/` })).objects) await r2.delete(o.key); await backup(dayOf(t));
await r2.put("state/alerts.json", JSON.stringify({ open: { "watch:old": { sent: t - D, text: "from before this rule" } }, errors: {}, siteBad: 0, weekly: dayOf(t) }));
ok("state saved by the old version still reads", Array.isArray(await tick()));
const errs = async () => (await listed()).errors;
await post("/tail", { events: [ev({ logs: [log("cron score:", "Error: job 123 timed out"), { level: "log", message: ["fine"], timestamp: 0 }, { level: "warn", message: ["retry"], timestamp: 0 }] })] });
await tick(); ok("a caught error once is not listed", (await errs()).length === 0);
await post("/tail", { events: [ev({ logs: [log("cron score:", "Error: job 456 timed out")] }), ev({ logs: [log("cron score:", "Error: job 789 timed out")] })] });
m = await tick(); let e = await errs(); ok("the same error three times is one line, and no email", m.length === 0 && e.length === 1 && /keeps failing/.test(e[0].text), JSON.stringify(e));
await post("/tail", { events: [ev({ outcome: "exception", exceptions: [{ name: "TypeError", message: "x is not a function", timestamp: 0 }] }), ev({ outcome: "exceededMemory" })] });
m = await tick(); ok("crashes are listed at once, and not mailed", m.length === 0 && (await errs()).length === 3, JSON.stringify(m));
await tick(); ok("and only once", (await errs()).length === 3);
await post("/tail", { events: [ev({ logs: [log("On a phone, /game: TypeError: x is undefined\nat 7:120, version abc")] })] });
await tick(); e = await errs(); ok("a script error on his phone is listed the first time, with where it was", e.length === 4 && e[3].text === "A page broke on a phone. /game: TypeError: x is undefined" && /at 7:120/.test(e[3].detail), JSON.stringify(e));
for (let i = 0; i < 50; i++) await post("/tail", { events: [ev({ logs: [log("cron score:", `Error: job ${i} timed out`)] })] });
ok("a repeating error does not fill the storage", (await r2.list({ prefix: "errors/" })).objects.length <= 7);
await post("/tail", { events: [ev({ outcome: "canceled" }), ev({ outcome: "ok" })] }); await tick(); ok("a visitor closing the page is not an error", (await errs()).length === 4);

let mon = t; while (new Date(mon).getUTCDay() !== 1 || dayOf(mon) === dayOf(t)) mon += D; t = Date.parse(dayOf(mon) + "T14:05:00Z"); await site(); await backup(dayOf(t));
ok("Monday with all well: no email", (await tick()).length === 0);
await server.close();
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
