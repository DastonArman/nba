// End-to-end test of discovery, DCR, PKCE authorize, token, refresh rotation and the MCP tools.
// Usage: BASE=http://localhost:8799 INGEST=testingest node scripts/oauth-test.mjs
// LIB=1 = new connections are made by Cloudflare's library (src/connect.ts): first set jobs_settings oauth_lib = on in the local database. Its rules differ in two places, marked below.
import { createHash, randomBytes } from "node:crypto";
const BASE = process.env.BASE ?? "http://localhost:8799", PW = process.env.PW ?? "connect-pass-1", INGEST = process.env.INGEST ?? "testingest";
const LIB = process.env.LIB === "1";
let fails = 0;
const ok = (c, m, extra = "") => { if (!c) { fails++; console.error("FAIL", m, extra); } else console.log("ok  ", m); };
const b64u = (b) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const verifier = b64u(randomBytes(40)), challenge = b64u(createHash("sha256").update(verifier).digest());
const CB = "https://claude.ai/api/mcp/auth_callback";
const rpc = (token, body, headers = {}) => fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: JSON.stringify(body) });

await fetch(`${BASE}/api/chat/password`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify({ user: "daston", password: PW }) }); // needs TEST_COPY=1
// seed one searchable item
const fx = await (await import("node:fs")).promises.readFile(new URL("../fixtures/sample-items.json", import.meta.url), "utf8");
await fetch(`${BASE}/api/ingest`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: fx });

// 1. unauthenticated /mcp -> 401 + resource_metadata pointer
let r = await rpc(null, { jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
ok(r.status === 401 && /resource_metadata="[^"]+\/\.well-known\/oauth-protected-resource"/.test(r.headers.get("www-authenticate") ?? ""), "401 with WWW-Authenticate resource_metadata");
// 2. discovery
const prm = await (await fetch(`${BASE}/.well-known/oauth-protected-resource`)).json();
ok(prm.resource === `${BASE}/mcp` && prm.authorization_servers[0] === BASE, "protected resource metadata");
const asm = await (await fetch(`${BASE}/.well-known/oauth-authorization-server`)).json();
ok(asm.code_challenge_methods_supported.join() === "S256" && asm.registration_endpoint === `${BASE}/oauth/register` && asm.token_endpoint_auth_methods_supported.join() === "none", "authorization server metadata");
// 3. DCR: evil redirect rejected, Claude + loopback accepted
r = await fetch(`${BASE}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["https://evil.example/cb"] }) });
ok(r.status === 400, "register rejects non-allowlisted redirect");
r = await fetch(`${BASE}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [CB], client_name: "Claude" }) });
const client = await r.json();
ok(r.status === 201 && client.client_id, "register Claude callback");
r = await fetch(`${BASE}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["http://localhost:53682/callback", "http://127.0.0.1:9/cb"] }) });
ok(r.status === 201, "register loopback callbacks (Claude Code)");
// 4. authorize: bad redirect shows error page (no redirect); missing PKCE rejected
const q = (o) => new URLSearchParams({ response_type: "code", client_id: client.client_id, redirect_uri: CB, code_challenge: challenge, code_challenge_method: "S256", state: "xyz", resource: `${BASE}/mcp`, ...o });
r = await fetch(`${BASE}/oauth/authorize?${q({ redirect_uri: "https://evil.example/cb" })}`, { redirect: "manual" });
ok(r.status === 200 && !r.headers.get("location") && /match/.test(await r.text()), "authorize refuses unregistered redirect without redirecting");
r = await fetch(`${BASE}/oauth/authorize?${q({ code_challenge: "short" })}`, { redirect: "manual" });
ok(r.status === 200 && /PKCE/.test(await r.text()), "authorize requires PKCE");
r = await fetch(`${BASE}/oauth/authorize?${q({ code_challenge_method: "plain" })}`, { redirect: "manual" });
ok(/S256/.test(await r.text()), "authorize refuses plain PKCE");
r = await fetch(`${BASE}/oauth/authorize?${q()}`);
const html = await r.text();
ok(r.status === 200 && /type="password"/.test(html) && r.headers.get("x-frame-options") === "DENY", "consent page asks for password, not frameable");
// 5. wrong password, then deny, then allow
const post = (extra) => fetch(`${BASE}/oauth/authorize`, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ ...Object.fromEntries(q()), decision: "allow", user: "daston", ...extra }) });
r = await post({ pw: "nope" });
ok(r.status === 200 && /Wrong name or password/i.test(await r.text()), "wrong password refused");
r = await post({ decision: "deny", pw: PW });
ok(r.status === 302 && new URL(r.headers.get("location")).searchParams.get("error") === "access_denied", "deny returns access_denied");
r = await post({ pw: PW });
const loc = new URL(r.headers.get("location") ?? "http://x/");
const code = loc.searchParams.get("code");
ok(r.status === 302 && loc.origin + loc.pathname === CB && code && loc.searchParams.get("state") === "xyz" && loc.searchParams.get("iss") === BASE, "allow redirects with code, state and iss");
// 6. token: wrong verifier fails (and burns the code), right verifier works on a fresh code
const tok = (o) => fetch(`${BASE}/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(o) });
r = await tok({ grant_type: "authorization_code", code, client_id: client.client_id, redirect_uri: CB, code_verifier: b64u(randomBytes(40)) });
ok(r.status === 400 && (await r.json()).error === "invalid_grant", "wrong PKCE verifier rejected");
r = await tok({ grant_type: "authorization_code", code, client_id: client.client_id, redirect_uri: CB, code_verifier: verifier });
if (LIB) { ok(r.status === 200, "library: a wrong try by someone else doesn't burn the code"); r = await tok({ grant_type: "authorization_code", code, client_id: client.client_id, redirect_uri: CB, code_verifier: verifier }); }
ok(r.status === 400, "code is single use");
r = await post({ pw: PW });
const code2 = new URL(r.headers.get("location")).searchParams.get("code");
r = await tok({ grant_type: "authorization_code", code: code2, client_id: client.client_id, redirect_uri: "https://claude.com/api/mcp/auth_callback", code_verifier: verifier });
ok(r.status === 400, "redirect_uri must match the authorize request");
r = await post({ pw: PW });
const code3 = new URL(r.headers.get("location")).searchParams.get("code");
r = await tok({ grant_type: "authorization_code", code: code3, client_id: client.client_id, redirect_uri: CB, code_verifier: verifier });
const t1 = await r.json();
ok(r.status === 200 && t1.access_token && t1.refresh_token && t1.token_type.toLowerCase() === "bearer" && t1.expires_in === 3600, "token exchange");
// 7. MCP over the token
r = await rpc(t1.access_token, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
let j = await r.json();
ok(r.status === 200 && j.result.protocolVersion === "2025-06-18" && j.result.serverInfo.name === "nba-kb" && j.result.capabilities.tools, "initialize");
r = await rpc(t1.access_token, { jsonrpc: "2.0", method: "notifications/initialized" });
ok(r.status === 202, "initialized notification gets 202");
r = await rpc(t1.access_token, { jsonrpc: "2.0", id: 2, method: "tools/list" });
j = await r.json();
ok(j.result.tools.map((t) => t.name).join() === "search_segments,source_status,lookup_entity,query_positions,search_corpus,get_context,browse,flag_position,query_stats,log_answer,tonight_games,mark_game" && j.result.tools.every((t) => t.annotations.readOnlyHint === !["flag_position", "log_answer", "mark_game"].includes(t.name)), "tools/list (read-only except the three that save)");
r = await rpc(t1.access_token, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "search_segments", arguments: { query: "Wembanyama rim protection", limit: 3 } } });
j = await r.json();
const sc = j.result.structuredContent;
ok(!j.result.isError && sc.returned >= 1 && /Wembanyama/i.test(sc.results[0].text) && sc.results[0].show, "search_segments returns cited passages", JSON.stringify(j).slice(0, 300));
r = await rpc(t1.access_token, { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "source_status", arguments: {} } });
j = await r.json();
ok(j.result.structuredContent.sources.length >= 1, "source_status");
r = await rpc(t1.access_token, { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "search_segments", arguments: {} } });
ok((await r.json()).result.isError === true, "missing query is a tool error, not a crash");
r = await rpc(t1.access_token, { jsonrpc: "2.0", id: 6, method: "nope" });
ok((await r.json()).error.code === -32601, "unknown method");
r = await rpc("garbage", { jsonrpc: "2.0", id: 1, method: "ping" });
ok(r.status === 401, "bad token rejected");
r = await rpc(t1.access_token, { jsonrpc: "2.0", id: 1, method: "ping" }, { origin: "https://evil.example" });
ok(r.status === 403, "foreign Origin rejected");
r = await fetch(`${BASE}/mcp`, { method: "GET", headers: { authorization: `Bearer ${t1.access_token}` } });
ok(r.status === 405, "GET /mcp is 405");
// 8. refresh rotation and reuse detection
r = await tok({ grant_type: "refresh_token", refresh_token: t1.refresh_token, client_id: client.client_id });
const t2 = await r.json();
ok(r.status === 200 && t2.access_token !== t1.access_token && t2.refresh_token !== t1.refresh_token, "refresh rotates both tokens");
if (LIB) { const t = await (await tok({ grant_type: "refresh_token", refresh_token: t2.refresh_token, client_id: client.client_id })).json(); ok(t.access_token, "library: the one before stays good until the new one is used"); }
r = await tok({ grant_type: "refresh_token", refresh_token: t1.refresh_token, client_id: client.client_id });
ok(r.status === 400, "spent refresh token rejected");
r = await rpc(t2.access_token, { jsonrpc: "2.0", id: 1, method: "ping" });
if (!LIB) ok(r.status === 401, "reuse of a spent refresh token revoked the whole family");
// 8b. replaying a spent code is refused and revokes what it issued
r = await post({ pw: PW });
const code4 = new URL(r.headers.get("location")).searchParams.get("code");
r = await tok({ grant_type: "authorization_code", code: code4, client_id: client.client_id, redirect_uri: CB, code_verifier: verifier });
const t3 = await r.json();
r = await tok({ grant_type: "authorization_code", code: code4, client_id: client.client_id, redirect_uri: CB, code_verifier: verifier });
ok(r.status === 400, "replayed code rejected");
r = await rpc(t3.access_token, { jsonrpc: "2.0", id: 1, method: "ping" });
ok(r.status === 401, "replayed code revoked the tokens it had issued");
// 9. the rest of the site is still behind the password
r = await fetch(`${BASE}/library`, { redirect: "manual" });
ok(/Password/i.test(await r.text()), "library still requires sign-in");
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
