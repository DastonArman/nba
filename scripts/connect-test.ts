/** Connecting an app through Cloudflare's own library (src/connect.ts): the whole way in, every wrong turn, cutting an app off at the worst moment, and that nothing of our older code still opens the door. Run: npm run test:connect */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { endEverything, setPassword } from "../src/auth";
import { mcpRoute } from "../src/mcp";
import { appsOf, disconnect, testKey } from "../src/connect";
import { oauthRoutes, ownerOf } from "../src/oauth";
let bad = 0, n = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { bad++; console.error("FAIL", m, got); } };

const db = new DatabaseSync(":memory:"), st = (sql: string, b: any[] = []): any => ({ bind: (...x: any[]) => st(sql, x), run: async () => { const r = db.prepare(sql).run(...b); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }, all: async () => ({ results: db.prepare(sql).all(...b) }), first: async () => db.prepare(sql).get(...b) ?? null });
db.exec(readFileSync("migrations/0003_oauth.sql", "utf8")); /* the tables of our own older code, still there and read by nothing */ db.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT)");
/** A KV namespace. `slow` = a place that still sees what was there before: what KV may do for up to a minute. */
const kv = new Map<string, { v: string; m?: unknown }>(); let stale: Map<string, { v: string; m?: unknown }> | null = null, hold: (() => Promise<unknown>) | null = null;
const OAUTH_KV = {
  get: async (k: string, o?: any) => { const r = (stale ?? kv).get(k); return r ? ((o?.type ?? o) === "json" ? JSON.parse(r.v) : r.v) : null; },
  put: async (k: string, v: string, o?: any) => { if (hold && k.startsWith("grant:")) { const h = hold; hold = null; await h(); } kv.set(k, { v, m: o?.metadata }); },
  delete: async (k: string) => { kv.delete(k); },
  list: async ({ prefix = "" }: any) => ({ keys: [...kv].filter(([k]) => k.startsWith(prefix)).map(([name, r]) => ({ name, metadata: r.m })), list_complete: true }),
};
const env = { SESSION_SECRET: "s", OAUTH_KV, DB: { prepare: (s: string) => st(s), batch: async (xs: any[]) => { const o = []; for (const x of xs) o.push(await x.run()); return o; } } } as any;

const B = "https://x.test", CB = "https://claude.ai/api/mcp/auth_callback", v = "v".repeat(43), ch = createHash("sha256").update(v).digest("base64url");
const go = async (path: string, init: any = {}) => (await oauthRoutes(new Request(B + path, init), env))!;
const form = (o: Record<string, string>) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o) });
const reg = async (o: unknown) => { const r = await go("/oauth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) }); return { s: r.status, j: (await r.json().catch(() => ({}))) as any }; };
const D = { user: "daston", pw: "daston-pass-1" }, M = { user: "deanna", pw: "deanna-pass-1" };
const ask = (id: string, o = {}) => ({ response_type: "code", client_id: id, redirect_uri: CB, code_challenge: ch, code_challenge_method: "S256", state: "st", resource: `${B}/mcp`, ...o });
const press = (id: string, who: Record<string, string>, o = {}) => go("/oauth/authorize", form({ ...ask(id, o), decision: "allow", ...who }));
const codeOf = (r: Response) => new URL(r.headers.get("location") ?? "http://none/").searchParams.get("code") ?? "";
const tok = async (o: Record<string, string>) => { const r = await go("/oauth/token", form(o)); return { s: r.status, j: (await r.json()) as any }; };
const swap = (id: string, code: string, o = {}) => tok({ grant_type: "authorization_code", code, client_id: id, redirect_uri: CB, code_verifier: v, ...o }), renew = (id: string, t: string) => tok({ grant_type: "refresh_token", refresh_token: t, client_id: id });
const connect = async (id: string, who: Record<string, string>) => (await swap(id, codeOf(await press(id, who)))).j as { access_token: string; refresh_token: string };
const who = async (t: string, origin = B) => (await ownerOf(new Request(`${origin}/mcp`, { headers: { authorization: `Bearer ${t}` } }), env))?.who ?? null;

const main = async () => {
  await setPassword(env, "daston", D.pw); await setPassword(env, "deanna", M.pw);
  const oldId = "an-app-of-before-1", oldTok = "o".repeat(43), hex = (x: string) => createHash("sha256").update(x).digest("hex"), T = Math.floor(Date.now() / 1000);
  db.prepare("INSERT INTO oauth_clients (client_id, client_name, redirect_uris, created_at) VALUES (?, 'Claude', ?, ?)").run(oldId, JSON.stringify([CB]), T); for (const [t, kind] of [[oldTok, "access"], [`${oldTok}r`, "refresh"]]) db.prepare("INSERT INTO oauth_tokens (token_hash, kind, client_id, family, expires_at) VALUES (?, ?, ?, 'f', ?)").run(hex(t), kind, oldId, T + 9999);
  ok((await who(oldTok)) === null && (await ownerOf(new Request(`${B}/mcp`, { headers: { authorization: `Bearer ${oldTok}` } }), env)) === null && (await renew(oldId, `${oldTok}r`)).s >= 400 && !codeOf(await press(oldId, D)), "a connection our own code made opens nothing any more, and can't renew itself");
  const other = (await reg({ redirect_uris: [CB], client_name: "Claude" })).j.client_id as string; const first = await connect(other, D); ok((await who(first.access_token)) === "daston", "connecting again works at once");

  // ---- what an app reads first ----
  { const m = (await (await go("/.well-known/oauth-authorization-server")).json()) as any, p = (await (await go("/.well-known/oauth-protected-resource")).json()) as any;
    ok(m.issuer === B && m.authorization_endpoint === `${B}/oauth/authorize` && m.token_endpoint === `${B}/oauth/token` && m.registration_endpoint === `${B}/oauth/register` && m.code_challenge_methods_supported.join() === "S256" && m.token_endpoint_auth_methods_supported.join() === "none", "the same addresses as before", m); ok(p.resource === `${B}/mcp` && p.authorization_servers[0] === B, "and the same library"); }

  // ---- registering ----
  for (const u of [["https://evil.example/cb"], [CB, "https://evil.example/cb"], ["https://claude.ai.evil.example/api/mcp/auth_callback"], ["http://10.0.0.1/cb"], ["javascript:alert(1)"], [], [CB, CB, CB, CB, CB, CB]]) ok((await reg({ redirect_uris: u })).s === 400, "an app may only send people to Claude or their own computer", u);
  ok((await reg({ redirect_uris: [CB], token_endpoint_auth_method: "client_secret_basic" })).s === 400 && (await reg("x")).s === 400 && (await reg(null)).s === 400, "no secrets, no nonsense");
  const c = await reg({ redirect_uris: [CB], client_name: "Claude <b>" }), id = c.j.client_id as string; ok(c.s === 201 && id && !c.j.client_secret && c.j.token_endpoint_auth_method === "none", "Claude registers without a secret", c); ok((await reg({ redirect_uris: ["http://localhost:53682/callback"], client_name: "Claude Code" })).s === 201, "so does an app on your own computer");

  // ---- the page that asks ----
  const page = async (o = {}) => { const r = await go(`/oauth/authorize?${new URLSearchParams(ask(id, o) as any)}`); return { s: r.status, to: r.headers.get("location"), t: await r.text() }; };
  { const p = await page(); ok(/Claude &lt;b&gt;/.test(p.t) && !/Claude <b>/.test(p.t) && /type="password"/.test(p.t) && /back to claude\.ai/.test(p.t), "it names the app, safely, and where it goes"); }
  for (const [o, m] of [[{ client_id: "nobody-here-12" }, "an app nobody registered"], [{ client_id: "" }, "no app"], [{ client_id: "https://evil.example/app" }, "an app described on someone's website"], [{ redirect_uri: "https://evil.example/cb" }, "another address"], [{ redirect_uri: "https://claude.com/api/mcp/auth_callback" }, "an allowed address it didn't register"], [{ code_challenge: "short" }, "no PKCE"], [{ code_challenge_method: "plain" }, "plain PKCE"], [{ response_type: "token" }, "a token straight away"], [{ resource: "https://other.example/mcp" }, "another library"]] as [object, string][]) { const p = await page(o); ok(!p.to && /Cannot connect/.test(p.t) && !/type="password"/.test(p.t), `refused on our own page: ${m}`, p.t.slice(-300)); ok(!codeOf(await press(id, D, o)), `and can't be pressed through: ${m}`); }
  ok(!codeOf(await press(id, { user: "daston", pw: "wrong" })) && !codeOf(await press(id, {})) && !codeOf(await press(id, { user: "v:f:sam", pw: "x" })) && !codeOf(await press(id, { user: "daston", face: "{}" })), "nothing without proof"); db.exec("DELETE FROM auth_tries");
  { const r = await go("/oauth/authorize", form({ ...ask(id), decision: "deny", ...D })), u = new URL(r.headers.get("location")!); ok(u.origin === "https://claude.ai" && u.searchParams.get("error") === "access_denied" && u.searchParams.get("state") === "st", "Don't allow says so to the app"); }
  ok((db.prepare("SELECT COUNT(*) n FROM apps").get() as any).n === 1, "none of it left anything behind");

  // ---- connected ----
  const back = await press(id, D), u = new URL(back.headers.get("location")!); ok(back.status === 302 && u.origin + u.pathname === CB && u.searchParams.get("state") === "st" && u.searchParams.get("iss") === B, "Allow goes back to Claude with its own marks", u.href);
  const code = codeOf(back); ok((await swap(id, code, { code_verifier: "w".repeat(43) })).s === 400 && (await swap(other, code)).s >= 400 && (await swap(id, code, { redirect_uri: "http://localhost:1/x" })).s === 400, "a code is worth nothing to anyone else");
  const a = await swap(id, code); ok(a.s === 200 && a.j.token_type.toLowerCase() === "bearer" && a.j.expires_in === 3600 && a.j.refresh_token, "a code is swapped for tokens", a); ok((await who(a.j.access_token)) === "daston", "which are his");
  ok((await who(a.j.refresh_token)) === null && (await who(code)) === null && (await who("a:b:c")) === null && (await who(`daston:${"x".repeat(400)}`)) === null && (await who(a.j.access_token.replace("daston", "deanna"))) === null, "nothing else opens the library, and nobody becomes someone else"); ok((await who(a.j.access_token, "https://other.test")) === null, "nor at another address");
  { const all = JSON.stringify([...kv]); ok(!all.includes(a.j.access_token.split(":")[2]) && !all.includes(a.j.refresh_token.split(":")[2]) && !all.includes(code.split(":")[2]), "no token or code is saved as it is"); }
  { const r = await mcpRoute(new Request(`${B}/mcp`, { method: "POST", headers: { authorization: `Bearer ${a.j.access_token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) }), env), t = ((await r.json()) as any).result.tools.map((x: any) => x.name); ok(t.includes("mark_game"), "and can mark games in his name"); }
  const b = await renew(id, a.j.refresh_token); ok(b.s === 200 && b.j.refresh_token !== a.j.refresh_token && (await who(b.j.access_token)) === "daston", "it renews itself"); const b2 = await renew(id, b.j.refresh_token); ok(b2.s === 200 && (await renew(id, a.j.refresh_token)).s === 400, "a used one stops working once the new one has been used"); ok((await renew(other, b2.j.refresh_token)).s >= 400, "and another app can't use it");

  // ---- a code used twice ----
  { const c2 = codeOf(await press((await reg({ redirect_uris: [CB] })).j.client_id, M)); void c2; const i2 = (await reg({ redirect_uris: [CB] })).j.client_id, k = codeOf(await press(i2, M)), one = await swap(i2, k); ok(one.s === 200 && (await who(one.j.access_token)) === "deanna", "(hers)"); ok((await swap(i2, k)).s === 400 && (await who(one.j.access_token)) === null, "a code used twice ends what the first use got"); }

  // ---- the list on the Account page ----
  { const l = await appsOf(env, "daston"); ok(l.length === 2 && l.some((x) => x.name === "Claude <b>") && l.some((x) => x.name === "Claude"), "both are on his list", l); ok(!(await appsOf(env, "deanna")).some((x) => l.some((y) => y.ref === x.ref)), "and none on hers");
    const mine = l.find((x) => x.name === "Claude <b>")!.ref; ok(!(await disconnect(env, "deanna", mine)) && (await who(b2.j.access_token)) === "daston", "she can't cut his off"); const again = await connect(id, D); ok((await who(b2.j.access_token)) === null && (await who(again.access_token)) === "daston" && (await appsOf(env, "daston")).length === 2, "connecting the same app again replaces it");
    const ref = (await appsOf(env, "daston")).find((x) => x.name === "Claude <b>")!.ref; ok((await disconnect(env, "daston", ref)) && (await who(again.access_token)) === null && (await appsOf(env, "daston")).length === 1, "cut off is off the list and out at once, though the library still knows its token"); const r = await renew(id, again.refresh_token); ok(r.s !== 200 || (await who(r.j.access_token)) === null, "renewing brings nothing back"); }

  // ---- signed out everywhere, at the worst moments ----
  { const x = await connect(id, D), y = await connect(id, M); stale = new Map(kv); await endEverything(env, "daston"); ok((await who(x.access_token)) === null, "at once, even where KV hasn't heard yet"); stale = null; ok((await who(y.access_token)) === "deanna", "hers goes on"); ok((await who(first.access_token)) === null, "his other one is out too"); await setPassword(env, "daston", D.pw);
    const z = await connect(id, D); hold = () => endEverything(env, "daston"); const r = await renew(id, z.refresh_token); ok(!hold && (r.s !== 200 || (await who(r.j.access_token)) === null), "while an app renews itself: what it gets opens nothing", r.s); await setPassword(env, "daston", D.pw);
    hold = () => endEverything(env, "daston"); const c3 = codeOf(await press(id, D)), t = c3 ? await swap(id, c3) : null; ok(!hold && (!t || t.s !== 200 || (await who(t.j.access_token)) === null), "or in the moment Allow is pressed"); await setPassword(env, "daston", D.pw); }

  // ---- the key our own tests of the library use ----
  { const k = await testKey(env), o = (t: string) => ownerOf(new Request(`${B}/mcp`, { headers: { authorization: `Bearer ${t}` } }), env); const w = await o(k.token); ok(w && w.who === null, "it reads, and belongs to nobody", w); ok((await o("rp_")) === null && (await o(`rp_${"x".repeat(43)}`)) === null && !JSON.stringify(db.prepare("SELECT * FROM test_keys").all()).includes(k.token), "a made-up one doesn't, and it isn't saved as it is");
    db.exec("UPDATE test_keys SET until = unixepoch() - 1"); ok((await o(k.token)) === null, "it ends by itself"); const k2 = await testKey(env); ok(!!(await o(k2.token)), "(another)"); await k2.end(); ok((await o(k2.token)) === null, "and when the test is over"); }

  // ---- without the library's storage ----
  { await setPassword(env, "daston", D.pw); const z = await connect(id, D); ok((await who(z.access_token)) === "daston", "(his again)"); delete env.OAUTH_KV; ok((await who(z.access_token)) === null && (await go("/oauth/register", { method: "POST", body: "{}" })).status === 503 && (await go("/oauth/token", form({ grant_type: "refresh_token" }))).status === 503 && /Cannot connect/.test(await (await go(`/oauth/authorize?${new URLSearchParams(ask(id) as any)}`)).text()), "nobody gets in, and it says so"); }
  console.log(bad ? `${bad} of ${n} FAILED` : `connect: ${n}/${n} ok`); process.exit(bad ? 1 : 0);
};
void main();
