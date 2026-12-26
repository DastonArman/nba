// The Mac script against the real storage code: transcripts up, backup down, damage noticed. Run: npm test (in guard/)
import { createTestHarness } from "wrangler";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";

let bad = 0; const ok = (name, pass, more = "") => { console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : " " + more}`); if (!pass) bad++; };
const root = new URL("../../", import.meta.url).pathname, tmp = mkdtempSync("/tmp/guard-copies-");
writeFileSync(tmp + "/site.ts", `import { putArtifact } from "${root}src/kbchange"; import { recordHeartbeat, macCopyAlerts } from "${root}src/kbwatch";
export default { async fetch(r, env) { const u = new URL(r.url); if (r.headers.get("authorization") !== "Bearer t0k") return new Response("no", { status: 401 });
  if (u.pathname === "/api/kb/artifact") return Response.json(await putArtifact(env, u.searchParams.get("id"), u.searchParams.get("kind"), await r.arrayBuffer()));
  if (u.pathname === "/api/heartbeat") return Response.json(await recordHeartbeat(env, await r.json()));
  if (u.pathname === "/alerts") { const h = await env.DB.prepare("SELECT value FROM kb_report WHERE key = 'hb:mac-copy-" + u.searchParams.get("job") + "'").first(); return Response.json(macCopyAlerts(u.searchParams.get("job"), h && JSON.parse(h.value), Math.floor(Date.now() / 1000) + 86400 * Number(u.searchParams.get("days")))); }
  const key = u.searchParams.get("key"); if (!key) return Response.json({ files: await env.COPIES.list() }); const f = await env.COPIES.file(key); return f ? new Response(f) : new Response("", { status: 404 }); } }`);
writeFileSync(tmp + "/guard.ts", `export { Copies } from "${root}guard/src/index"; import { backupTick } from "${root}guard/src/backup"; export default { async fetch(r, env) { return Response.json(await backupTick(env, Number(new URL(r.url).searchParams.get("t")))); } }`);
const d1 = (binding) => ({ binding, database_name: binding, database_id: binding }), date = "2026-12-01";
const server = createTestHarness({ workers: [
  { config: { name: "site", main: tmp + "/site.ts", compatibility_date: date, d1_databases: [d1("DB")], r2_buckets: [{ binding: "ASR", bucket_name: "asr-files" }], services: [{ binding: "COPIES", service: "guard", entrypoint: "Copies" }] } },
  { config: { name: "guard", main: tmp + "/guard.ts", compatibility_date: date, d1_databases: ["KB", "STATS", "KEEP"].map(d1), r2_buckets: [{ binding: "BACKUPS", bucket_name: "backups" }] } }] });
const { url } = await server.listen(), site = await server.getWorker("site").getEnv(), guard = await server.getWorker("guard").getEnv();
const py = (...a) => new Promise((done) => execFile("python3", [root + "guard/mac/copies.py", ...a], { env: { ...process.env, NO_PROXY: "*", no_proxy: "*", NBA_BASE: url.origin, NBA_TOKEN: "t0k" } }, (e, out, err) => done({ code: e?.code ?? 0, out, err, j: (() => { try { return JSON.parse(out); } catch { return null; } })() })));

await site.DB.prepare(readFileSync(root + "migrations/0005_jobs.sql", "utf8").replace(/--.*/g, "").match(/CREATE TABLE jobs[^;]*/)[0]).run();
await site.DB.prepare("CREATE TABLE kb_artifacts (external_id TEXT, kind TEXT, r2_key TEXT, bytes INT, sha256 TEXT, created_at INT, PRIMARY KEY (external_id, kind))").run();
const alerts = (days, job = "down") => server.getWorker("site").fetch(`http://x/alerts?days=${days}&job=${job}`, { headers: { authorization: "Bearer t0k" } }).then((x) => x.json()).then((a) => a.map((x) => x.key + " " + x.msg).join());
const pilot = tmp + "/pilot", put = (d, files) => { mkdirSync(`${pilot}/${d}/out`, { recursive: true }); for (const [f, v] of Object.entries(files)) writeFileSync(`${pilot}/${d}/${f}`, v); };
const stored = async (k) => (await site.ASR.get(k))?.text();
put("a", { "posted.json": "{}", "meta.json": '{"external_id":"show:1 é"}', "whisper.json": '"w1"', "out/labeled.checked.json": "[1]", "ingest.json": "{}" });
put("b", { "posted.json": "{}", "meta.json": '{"external_id":"show:2"}', "whisper.json": '"w2"', "parakeet.json": '"p2"', "engine.txt": "parakeet-fix1\n", "overrides.json": '{"o":1}' });
put("c", { "meta.json": '{"external_id":"show:3"}', "whisper.json": '"not posted yet"' });
let r = await py("up", pilot, "--dry-run"); ok("a dry run sends nothing", r.j?.sent === 5 && (await site.ASR.list()).objects.length === 0, r.out + r.err);
ok("a missing file is named", /missing b\/ingest.json/.test(r.err) && !/overrides/.test(r.err), r.err);
r = await py("up", pilot); ok("the files of posted episodes go up", r.j?.sent === 5 && (await site.ASR.list()).objects.length === 5, r.out + r.err);
ok("the transcript that was posted is the one kept", await stored("show:2/asr.json") === '"p2"' && (await site.DB.prepare("SELECT COUNT(*) n FROM kb_artifacts WHERE kind = 'asr'").first()).n === 2);
r = await py("up", pilot); ok("a second run sends nothing", r.j?.sent === 0 && r.j.already_there === 5, r.out);
writeFileSync(pilot + "/a/whisper.json", "{}"); r = await py("up", pilot); ok("a changed file is sent again", r.j?.sent === 1, r.out);

const down = tmp + "/copies"; mkdirSync(down);
r = await py("down", down); ok("no backup yet: says so", r.code === 1 && /no finished backup/.test(r.err), r.err);
let a = await alerts(0); ok("a failed copy raises an alert with the reason", /mac_copy_failed:down .*no finished backup/.test(a), a + r.err);
await guard.KB.prepare("CREATE TABLE t (a TEXT)").run(); await guard.KB.prepare("INSERT INTO t VALUES ('é😀'), (NULL)").run();
const at = (d) => server.getWorker("guard").fetch(`http://x/?t=${Date.parse(d + "T09:00:00Z")}`).then((x) => x.text());
await at("2099-01-01"); r = await py("down", down); ok("the backup comes down, checked", r.j?.day === "2099-01-01" && r.j.rows === 2 && r.j.checked === 1, r.out + r.err);
a = [await alerts(0), await alerts(8), await alerts(9)]; ok("a good copy clears it, a missed week raises it", a[0] === "" && a[1] === "" && /mac_copy_silent:down .*9 days/.test(a[2]), a.join("|"));
a = [await alerts(2, "up"), await alerts(4, "up")]; ok("new episodes not copied for 4 days raises it", a[0] === "" && /mac_copy_silent:up/.test(a[1]), a.join("|"));
ok("again: nothing to do", (await py("down", down)).j?.already_here === true);
await at("2099-01-08"); const key = "db/nba-kb/2099-01-08/t/0001.jsonl.gz", good = await (await guard.BACKUPS.get(key)).arrayBuffer();
await guard.BACKUPS.put(key, await new Response(new Blob(["[1,\"x\"]\n"]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
r = await py("down", down); ok("a damaged file is refused", r.code === 1 && /damaged/.test(r.err) && !existsSync(down + "/2099-01-08"), r.err); await guard.BACKUPS.put(key, good); rmSync(down + "/2099-01-08.part", { recursive: true });
for (const d of ["2099-01-08", "2099-01-15", "2099-01-22", "2099-01-29"]) { await at(d); r = await py("down", down); }
ok("keeps the last 4", readdirSync(down).sort().join() === "2099-01-08,2099-01-15,2099-01-22,2099-01-29", readdirSync(down).join());
await server.close(); rmSync(tmp, { recursive: true });
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
