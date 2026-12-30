/** The checks every request and page goes through (src/door.ts). Run: npm run test:door. The running site is attacked by scripts/security-test.mjs and scripts/stranger-test.mjs. */
import { CSP, crossSite, MACHINE, seal, tooFast, wrongDoor } from "../src/door";
import { accountHtml } from "../src/account";
import { oauthRoutes } from "../src/oauth";
import { fakeKv } from "./stubs/kv";
import { emptyPage, loginPage, nav, page } from "../src/ui";
let bad = 0, n = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { bad++; console.error("FAIL", m, got); } };
console.warn = () => undefined;
const S = "https://dastonarman.com", from = (path: string, method = "POST", h: Record<string, string> = {}, at = S) => { const u = new URL(at + path); return crossSite(new Request(u, { method, headers: h }), u); };
async function main() {
  // another website asking on someone's behalf
  for (const p of ["/api/chat", "/api/taps", "/login", "/account/password", "/admin/visitors", "/api/live/ask", "/api/alerts", "/api/phone", "/api/visitor/check", "/oauth/authorize", "/oauth/face", "/account/google", "/account/check", "/account/everywhere", "/account/password/stop", "/login/code"]) {
    ok(from(p, "POST", { "sec-fetch-site": "cross-site" }) && from(p, "POST", { "sec-fetch-site": "same-site" }) && from(p, "POST", { origin: "https://evil.example" }) && from(p, "POST", { origin: "null" }) && from(p, "POST", { "sec-fetch-site": "cross-site", origin: S }), `${p}: refused from another site`);
    ok(!from(p, "POST", { "sec-fetch-site": "same-origin", origin: S }) && !from(p, "POST", { origin: S }), `${p}: fine from our own page, in a new browser and an old one`);
  }
  ok(from("/logout", "GET", { "sec-fetch-site": "cross-site" }) && !from("/logout", "GET", { "sec-fetch-site": "same-origin" }) && !from("/logout", "GET", { "sec-fetch-site": "none" }), "a link on another site can't sign you out");
  ok(!from("/game/401909097", "GET", { "sec-fetch-site": "cross-site" }) && !from("/s/1-a", "GET", { "sec-fetch-site": "cross-site" }), "a texted link opens");
  for (const p of ["/api/ingest", "/api/ingest-segments", "/api/ingest-awards", "/api/known", "/api/heartbeat", "/api/jobs/tick", "/api/kb/artifact", "/api/whisper/next", "/api/chat/export", "/mcp", "/oauth/token", "/oauth/register"]) ok(MACHINE.test(p) && !from(p, "POST", { origin: "https://claude.ai" }), `${p}: a program with its own key gets through`);
  for (const p of ["/api/chat", "/api/chat/run/1", "/api/live/board", "/account", "/admin", "/mcp/x", "/api/ingest/x", "/oauth/authorize", "/"]) ok(!MACHINE.test(p), `${p} is not a program's route`);
  // the other address
  const W = "https://nba-kb.nba-kb-sh4q6.workers.dev", door = (path: string, method = "GET", env = {}) => wrongDoor(new Request(W + path, { method }), env, new URL(W + path));
  ok(door("/game/1?a=b")?.headers.get("location") === `${S}/game/1?a=b` && door("/login", "POST")?.status === 404 && door("//evil.example/x")?.headers.get("location")?.startsWith(`${S}/`), "people are sent to the real address");
  ok(!door("/api/ingest", "POST") && !door("/mcp", "POST") && !door("/.well-known/oauth-protected-resource") && !door("/", "GET", { TEST_COPY: "1" }) && !wrongDoor(new Request(S), {}, new URL(S)), "programs, test copies and the real address are left alone");
  // the counters
  const keys: string[] = [], env = (success: boolean | null) => ({ STRANGERS: { limit: async (o: { key: string }) => { keys.push(o.key); if (success === null) throw Error("down"); return { success }; } } }) as any;
  ok((await tooFast(env(false), "STRANGERS", "net"))?.status === 429 && !(await tooFast(env(true), "STRANGERS", "net")) && !(await tooFast(env(null), "STRANGERS", "net")) && !(await tooFast({} as any, "CONNECT", "net")) && keys[0] === "net", "too many is a 429; a broken or missing counter lets the page open");
  // every script on every kind of page carries that page's nonce, and nothing needs more than the rules allow
  const seen = new Set<string>();
  for (const [k, r] of [["with the bar", page("T", `${nav("games")}<p>x</p>`, { script: "1" })], ["alone", loginPage("no")], ["empty", emptyPage("T", nav("none"))], ["account", accountHtml("Daston", { friends: null, alerts: false, places: 1 })]] as const) {
    const csp = r.headers.get("content-security-policy")!, nonce = /'nonce-([0-9a-f]{32})'/.exec(csp)?.[1] ?? "", h = await r.text(), tags = h.match(/<script\b[^>]*>/g) ?? [];
    ok(nonce && !seen.has(nonce) && csp === CSP(nonce), `${k}: a nonce of its own`); seen.add(nonce);
    ok(tags.length && tags.every((t) => t.includes(`nonce="${nonce}"`)), `${k}: on every script`, tags);
    ok(!/<[^>]+\son[a-z]+\s*=/i.test(h.replace(/<script\b[\s\S]*?<\/script>/g, "")) && !/href="javascript:/i.test(h), `${k}: no script hidden in a tag`);
  }
  ok(!/unsafe-inline|unsafe-eval|\*/.test(/script-src[^;]*/.exec(CSP("x"))![0]) && /default-src 'none'/.test(CSP("x")) && /base-uri 'none'/.test(CSP("x")) && /frame-ancestors 'none'/.test(CSP("x")), "no loose script rule");
  // headers
  const html = seal(loginPage(), new URL(S + "/login"), "abc"), h = html.headers;
  ok(h.get("strict-transport-security")?.includes("max-age=31536000") && h.get("x-frame-options") === "DENY" && h.get("x-content-type-options") === "nosniff" && h.get("referrer-policy") === "same-origin" && h.get("cross-origin-opener-policy") === "same-origin" && h.get("x-who") === "abc" && h.get("permissions-policy")?.includes("camera=()"), "a page's headers");
  const part = seal(Response.json({}), new URL(S + "/api/taps"), null).headers; ok(part.get("content-security-policy")?.startsWith("default-src 'none'") && part.get("cross-origin-resource-policy") === "same-origin" && !part.has("x-who"), "data's headers");
  const mcp = seal(Response.json({}), new URL(S + "/oauth/token"), null).headers; ok(!mcp.has("cross-origin-resource-policy"), "Claude can still read the connector's answers");
  ok(!seal(new Response("", { headers: { "content-type": "text/javascript" } }), new URL(S + "/sw.js"), null).headers.has("content-security-policy"), "the no-signal worker keeps its own rules");
  ok(!seal(new Response(""), new URL("http://localhost/"), null).headers.has("strict-transport-security"), "not on a local copy");
  // connecting an app ends at Claude's address, so that one page has no rule about where its form may go
  { const { OAUTH_KV } = fakeKv(), CB = "https://claude.ai/api/mcp/auth_callback", first = async () => ({ x: 1 }), db = { batch: async () => [], prepare: () => ({ first, bind: () => ({ first }) }) }, q = new URLSearchParams({ client_id: "some-app-1", redirect_uri: CB, code_challenge: "a".repeat(43) });
    await OAUTH_KV.put("client:some-app-1", JSON.stringify({ clientId: "some-app-1", clientName: "<b>x", redirectUris: [CB], grantTypes: ["authorization_code"], responseTypes: ["code"], tokenEndpointAuthMethod: "none", authMethodExplicit: true })); const r = (await oauthRoutes(new Request(`${S}/oauth/authorize?${q}`), { DB: db, OAUTH_KV, SESSION_SECRET: "s" } as any))!, c = r.headers.get("content-security-policy")!, t = await r.text(); ok(!c.includes("form-action") && c.includes("frame-ancestors 'none'") && t.includes("&lt;b&gt;x") && t.includes('name="user"') && !seal(new Response("", { headers: { "content-type": "text/html" } }), new URL(`${S}/oauth/authorize`), null).headers.has("cross-origin-opener-policy"), "the page that connects an app", c); }
}
main().then(() => { console.log(bad ? `${bad} of ${n} failed` : `door: ${n} checks passed`); process.exit(bad ? 1 : 0); }, (e) => { console.error(e); process.exit(1); });
