// Login and connector protection. Local only: never point BASE at the live site.
// Setup as in chat-test.mjs (fresh local D1), then: node scripts/security-test.mjs
import { createHash, randomBytes } from "node:crypto";
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const BASE = process.env.BASE ?? "http://localhost:8799", PW = "first-pass-1", INGEST = "testingest";
if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(BASE)) throw new Error("local only");
let fails = 0; const ok = (c, m, x = "") => { if (!c) { fails++; console.error("FAIL", m, x); } else console.log("ok  ", m); };
const sql = (q) => { writeFileSync("/tmp/sec.sql", q + ";"); return JSON.parse(execSync("python3 scripts/local-sql.py /tmp/sec.sql", { encoding: "utf8" })); };
const form = (path, body, ip, headers = {}) => fetch(BASE + path, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": ip, ...headers }, body: new URLSearchParams(body) });
/** The last cookie set is the new sign-in; the ones before it forget old ones. */
const cookieOf = (r) => r.headers.getSetCookie().pop()?.split(";")[0] ?? "";
const login = async (user, pw, ip) => { const r = await form("/login", { user, pw }, ip); return r.status === 302 ? cookieOf(r) : null; };
const setPw = (user, password) => fetch(`${BASE}/api/chat/password`, { method: "POST", headers: { authorization: `Bearer ${INGEST}`, "content-type": "application/json" }, body: JSON.stringify({ user, password }) });
const signedIn = async (cookie) => (await (await fetch(`${BASE}/account`, { headers: { cookie } })).text()).includes("/account/devices");
await setPw("daston", "first-pass-1"); await setPw("deanna", "deanna-pass-1");
sql("DELETE FROM auth_tries");

// 1. a stranger's bad tries stop the stranger, not the real person on another connection
for (let i = 0; i < 12; i++) await login("daston", "guess" + i, "203.0.113.9");
ok(!(await login("daston", "first-pass-1", "203.0.113.9")), "guesser is stopped after 8 tries, even with the right password");
ok(!!(await login("daston", "first-pass-1", "198.51.100.7")), "Daston can still sign in from his own connection");

// 2. a burst of parallel guesses cannot slip past the limit
sql("DELETE FROM auth_tries");
await Promise.all(Array.from({ length: 30 }, (_, i) => login("deanna", "burst" + i, "203.0.113.10")));
const checked = sql("SELECT COUNT(*) n FROM auth_tries WHERE who='deanna' AND ok=0")[0].n;
ok(checked <= 8, "at most 8 of 30 parallel guesses are checked", String(checked));

// 3. the connector consent page has the same limit
const CB = "https://claude.ai/api/mcp/auth_callback", verifier = randomBytes(40).toString("base64url"), challenge = createHash("sha256").update(verifier).digest("base64url");
const client = await (await fetch(`${BASE}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: [CB] }) })).json();
const consent = (pw, ip, headers) => form("/oauth/authorize", { response_type: "code", client_id: client.client_id, redirect_uri: CB, code_challenge: challenge, code_challenge_method: "S256", state: "s", resource: `${BASE}/mcp`, decision: "allow", user: "daston", pw }, ip, headers);
sql("DELETE FROM auth_tries");
for (let i = 0; i < 8; i++) await consent("guess" + i, "203.0.113.11");
ok((await consent(PW, "203.0.113.11")).status !== 302, "connector: guesser is stopped after 8 tries");
ok((await consent(PW, "198.51.100.7")).status === 302, "connector: right password still works from another connection");

// a flood from many connections hits the total limit, but a connection that signed in before still works
sql("DELETE FROM auth_tries");
ok(!!(await login("daston", "first-pass-1", "198.51.100.7")), "home connection signs in once");
await Promise.all(Array.from({ length: 70 }, (_, i) => login("daston", "flood" + i, "192.0.2." + i)));
ok(!(await login("daston", "first-pass-1", "192.0.2.200")), "a new connection is refused during a flood");
ok(!!(await login("daston", "first-pass-1", "198.51.100.7")), "the home connection still signs in during a flood");
// one IPv6 customer owns a whole /64
sql("DELETE FROM auth_tries");
for (let i = 1; i <= 8; i++) await login("daston", "v6" + i, `2001:db8:1:2::${i}`);
ok(!(await login("daston", "first-pass-1", "2001:db8:1:2:aaaa::9")) && !!(await login("daston", "first-pass-1", "2001:db8:1:3::1")), "IPv6 tries count per /64");

// 4. changing a password signs out every older session of that person only
sql("DELETE FROM auth_tries");
const old = await login("daston", "first-pass-1", "198.51.100.7"), dee = await login("deanna", "deanna-pass-1", "198.51.100.7");
ok(await signedIn(old) && await signedIn(dee), "both signed in");
ok((await consent("", "203.0.113.11", { cookie: old })).status === 200, "connector: one tap by someone signed in is not enough");
await new Promise((r) => setTimeout(r, 1100)); // session times are whole seconds
await setPw("daston", "second-pass-2");
ok(!(await signedIn(old)), "old session ends when the password changes");
ok(await signedIn(dee), "the other person stays signed in");
const fresh = await login("daston", "second-pass-2", "198.51.100.7"); ok(!!fresh && await signedIn(fresh), "new password gives a working session");
for (const f of [{ for: "daston", pw: "taken-over-1" }, { for: "deanna", now: "a guess", pw: "taken-over-1" }]) await form("/account/password", f, "198.51.100.7", { cookie: fresh });
ok(await signedIn(fresh) && await signedIn(dee) && !(await login("daston", "taken-over-1", "198.51.100.7")), "without the password in use, a signed-in phone changes nobody's");
const own = await form("/account/password", { for: "daston", now: "second-pass-2", pw: "third-pass-33" }, "198.51.100.7", { cookie: fresh });
ok(await signedIn(cookieOf(own)), "changing your own password keeps this browser signed in");
// 5. signing out ends the sign-in itself, so a cookie copied earlier is dead too
const mine2 = await login("deanna", "deanna-pass-1", "198.51.100.7"), other = await login("deanna", "deanna-pass-1", "198.51.100.7");
const out = await fetch(`${BASE}/logout`, { redirect: "manual", headers: { cookie: mine2 } });
ok(out.status === 302 && out.headers.getSetCookie().filter((c) => !c.startsWith("seen=")).every((c) => c.includes("Max-Age=0")) && !(await signedIn(mine2)) && await signedIn(other), "a copied cookie is dead after signing out, the other phone stays signed in");

// 6. another website can't act for a signed-in person
const evil = { cookie: other, "sec-fetch-site": "cross-site", origin: "https://evil.example" };
for (const [path, body] of [["/account/password", { for: "deanna", pw: "stolen-pass-9" }], ["/login", { user: "deanna", pw: "deanna-pass-1" }], ["/admin/visitors", { asking: "paused" }], ["/oauth/authorize", { decision: "allow" }]]) ok((await form(path, body, "198.51.100.7", evil)).status === 403, `${path}: refused when another website asks`);
for (const path of ["/api/chat", "/api/taps", "/api/live/ask", "/api/alerts", "/api/visitor/check"]) ok((await fetch(BASE + path, { method: "POST", headers: { ...evil, "content-type": "text/plain" }, body: "{}" })).status === 403, `${path}: refused when another website asks`);
await fetch(`${BASE}/logout`, { redirect: "manual", headers: evil }); ok(await signedIn(other), "a link on another website can't sign anyone out");
ok(!!(await login("deanna", "deanna-pass-1", "198.51.100.7")), "her password is still the same");

// 7. a flood of new apps is slowed, and doesn't stop a real one later
const many = await Promise.all(Array.from({ length: 60 }, () => fetch(`${BASE}/oauth/register`, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.77" }, body: JSON.stringify({ redirect_uris: [CB] }) }).then((r) => r.status)));
ok(many.includes(429) && many.filter((s) => s === 201).length < 40, "registering 60 apps at once is refused after a few", String(many.filter((s) => s === 201).length));
console.log(fails ? `${fails} FAILED` : "all passed"); process.exit(fails ? 1 : 0);
