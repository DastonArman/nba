// The Mac script against the real storage code: transcripts up, backup down, damage noticed. Run: npm test (in guard/)
import { createTestHarness } from "wrangler";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";

let bad = 0; const ok = (name, pass, more = "") => { console.log(`${pass ? "PASS" : "FAIL"} ${name}${pass ? "" : " " + more}`); if (!pass) bad++; };
const root = new URL("../../", import.meta.url).pathname, tmp = mkdtempSync("/tmp/guard-copies-");
writeFileSync(tmp + "/site.ts", `import { putArtifact } from "${root}src/kbchange";
export default { async fetch(r, env) { const u = new URL(r.url); if (r.headers.get("authorization") !== "Bearer t0k") return new Response("no", { status: 401 });
  if (u.pathname === "/api/kb/artifact") return Response.json(await putArtifact(env, u.searchParams.get("id"), u.searchParams.get("kind"), await r.arrayBuffer()));
  const key = u.searchParams.get("key"); if (!key) return Response.json({ files: await env.COPIES.list() }); const f = await env.COPIES.file(key); return f ? new Response(f) : new Response("", { status: 404 }); } }`);
writeFileSync(tmp + "/guard.ts", `export { Copies } from "${root}guard/src/index"; import { backupTick } from "${root}guard/src/backup"; export default { async fetch(r, env) { return Response.json(await backupTick(env, Number(new URL(r.url).searchParams.get("t")))); } }`);
const d1 = (binding) => ({ binding, database_name: binding, database_id: binding }), date = "2026-12-01";
const server = createTestHarness({ workers: [
  { config: { name: "site", main: tmp + "/site.ts", compatibility_date: date, d1_databases: [d1("DB")], r2_buckets: [{ binding: "ASR", bucket_name: "asr-files" }], services: [{ binding: "COPIES", service: "guard", entrypoint: "Copies" }] } },
  { config: { name: "guard", main: tmp + "/guard.ts", compatibility_date: date, d1_databases: ["KB", "STATS", "KEEP"].map(d1), r2_buckets: [{ binding: "BACKUPS", bucket_name: "backups" }] } }] });
const { url } = await server.listen(), site = await server.getWorker("site").getEnv(), guard = await server.getWorker("guard").getEnv();
const py = (...a) => new Promise((done) => execFile("python3", [root + "guard/mac/copies.py", ...a], { env: { ...process.env, NO_PROXY: "*", no_proxy: "*", NBA_BASE: url.origin, NBA_TOKEN: "t0k" } }, (e, out, err) => done({ code: e?.code ?? 0, out, err, j: (() => { try { return JSON.parse(out); } catch { return null; } })() })));

await site.DB.prepare("CREATE TABLE kb_artifacts (external_id TEXT, kind TEXT, r2_key TEXT, bytes INT, sha256 TEXT, created_at INT, PRIMARY KEY (external_id, kind))").run();
const pilot = tmp + "/pilot"; for (const [d, id] of [["a", "show:1 é"], ["b", "show:2"]]) { mkdirSync(`${pilot}/${d}`, { recursive: true }); writeFileSync(`${pilot}/${d}/posted.json`, JSON.stringify({ external_id: id })); writeFileSync(`${pilot}/${d}/asr.json`, `{"w":"${id}"}`); }
mkdirSync(pilot + "/c"); writeFileSync(pilot + "/c/asr.json", "not posted yet"); writeFileSync(pilot + "/b/labels.json", "[1]");
let r = await py("up", pilot, "--dry-run"); ok("a dry run sends nothing", r.j?.sent === 3 && (await site.ASR.list()).objects.length === 0, r.err);
r = await py("up", pilot); ok("transcripts go up", r.j?.sent === 3 && (await site.ASR.list()).objects.length === 3 && await (await site.ASR.get("show:2/asr.json")).text() === '{"w":"show:2"}', r.out + r.err);
r = await py("up", pilot); ok("a second run sends nothing", r.j?.sent === 0 && r.j.already_there === 3, r.out);
writeFileSync(pilot + "/a/asr.json", "{}"); r = await py("up", pilot); ok("a changed file is sent again", r.j?.sent === 1, r.out);

const down = tmp + "/copies"; mkdirSync(down);
r = await py("down", down); ok("no backup yet: says so", r.code === 1 && /no finished backup/.test(r.err), r.err);
await guard.KB.prepare("CREATE TABLE t (a TEXT)").run(); await guard.KB.prepare("INSERT INTO t VALUES ('é😀'), (NULL)").run();
const at = (d) => server.getWorker("guard").fetch(`http://x/?t=${Date.parse(d + "T09:00:00Z")}`).then((x) => x.text());
await at("2099-01-01"); r = await py("down", down); ok("the backup comes down, checked", r.j?.day === "2099-01-01" && r.j.rows === 2 && r.j.checked === 1, r.out + r.err);
ok("again: nothing to do", (await py("down", down)).j?.already_here === true);
await at("2099-01-08"); const key = "db/nba-kb/2099-01-08/t/0001.jsonl.gz", good = await (await guard.BACKUPS.get(key)).arrayBuffer();
await guard.BACKUPS.put(key, await new Response(new Blob(["[1,\"x\"]\n"]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
r = await py("down", down); ok("a damaged file is refused", r.code === 1 && /damaged/.test(r.err) && !existsSync(down + "/2099-01-08"), r.err); await guard.BACKUPS.put(key, good); rmSync(down + "/2099-01-08.part", { recursive: true });
for (const d of ["2099-01-08", "2099-01-15", "2099-01-22", "2099-01-29"]) { await at(d); r = await py("down", down); }
ok("keeps the last 4", readdirSync(down).sort().join() === "2099-01-08,2099-01-15,2099-01-22,2099-01-29", readdirSync(down).join());
await server.close(); rmSync(tmp, { recursive: true });
console.log(bad ? `${bad} FAILED` : "all passed"); process.exit(bad ? 1 : 0);
