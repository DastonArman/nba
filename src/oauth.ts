import { USERS, checkLogin, passwordOn, randomToken, safeEqual, sessionUser, sha256Hex, still, userById, type Proof } from "./auth";
import type { Env } from "./ingest";
import { once } from "./once";
import { bodyOf, FACE_JS, faceAsk, faceCheck, faceName, faceOffered } from "./passkey";
import { esc, page } from "./ui";
import { NAME } from "./appicon";
import { tall, WEL_CSS, WIDE_CSS } from "./signin";
import { allow, askOf, endTheirs, isTheirs, libraryOn, ownerOfTheirs, SCOPE, theirApps, theirs } from "./connect";
import type { AuthRequest } from "@cloudflare/workers-oauth-provider";

/** The page that asks before an app is connected, and our own authorization server from before Dec 30 2026. With `oauth_lib` on, new connections are made by Cloudflare's library (src/connect.ts) and what is here below the page only keeps older ones going until they are connected again; then it goes.
 *  OAuth 2.1 authorization server for the MCP endpoint: DCR (RFC 7591), PKCE S256 only, refresh rotation.
 *  Adding another client later (Gemini) means adding its callback to ALLOWED_REDIRECTS; nothing else changes. */
export const ALLOWED_REDIRECTS = ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"];
const ACCESS_TTL = 3600, REFRESH_TTL = 30 * 86400, CODE_TTL = 600, MAX_CLIENTS = 200;

export function redirectAllowed(uri: string): boolean {
  if (ALLOWED_REDIRECTS.includes(uri)) return true;
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  // RFC 8252 loopback: any port, any path, http only
  return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) && !u.username && !u.password && !u.hash;
}

const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function pkceOk(verifier: string, challenge: string): Promise<boolean> {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return safeEqual(b64u(new Uint8Array(d)), challenge);
}

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization, mcp-protocol-version", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (o: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS, ...extra } });
const oerr = (error: string, description: string, status = 400) => json({ error, error_description: description }, status);

export function metadata(origin: string) {
  return {
    resource: `${origin}/mcp`, authorization_servers: [origin], bearer_methods_supported: ["header"], scopes_supported: [SCOPE],
  };
}
export function asMetadata(origin: string) {
  return {
    issuer: origin, authorization_endpoint: `${origin}/oauth/authorize`, token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`, response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"], scopes_supported: [SCOPE],
  };
}

async function prune(env: Env) {
  const now = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM oauth_codes WHERE expires_at < ?").bind(now - 3600),
    env.DB.prepare("DELETE FROM oauth_tokens WHERE expires_at < ?").bind(now - 86400),
  ]);
}

async function register(req: Request, env: Env): Promise<Response> {
  const d = (await req.json().catch(() => null)) as { redirect_uris?: unknown; client_name?: unknown; token_endpoint_auth_method?: unknown } | null;
  const uris = d?.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 5 || !uris.every((u) => typeof u === "string" && redirectAllowed(u)))
    return oerr("invalid_redirect_uri", "redirect_uris must be the Claude callback or loopback http addresses");
  if (d?.token_endpoint_auth_method && d.token_endpoint_auth_method !== "none") return oerr("invalid_client_metadata", "public clients only (token_endpoint_auth_method none)");
  const n = (await env.DB.prepare("SELECT COUNT(*) n FROM oauth_clients").first<{ n: number }>())?.n ?? 0;
  if (n >= MAX_CLIENTS) await env.DB.prepare("DELETE FROM oauth_clients WHERE client_id NOT IN (SELECT client_id FROM oauth_tokens) AND created_at < ?").bind(Math.floor(Date.now() / 1000) - CODE_TTL).run(); // anyone can register: a flood of clients that never connect is swept up, and one being connected right now is not
  const client_id = randomToken(18), name = String(d?.client_name ?? "MCP client").slice(0, 80);
  await env.DB.prepare("INSERT INTO oauth_clients (client_id, client_name, redirect_uris, created_at) VALUES (?,?,?,?)").bind(client_id, name, JSON.stringify(uris), Math.floor(Date.now() / 1000)).run();
  return json({ client_id, client_name: name, redirect_uris: uris, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", client_id_issued_at: Math.floor(Date.now() / 1000) }, 201);
}

interface AuthReq { client_id: string; redirect_uri: string; code_challenge: string; state: string; resource: string }

/** `lib` = the same request as Cloudflare's library read it, when it makes the connection. */
async function validateAuth(env: Env, p: URLSearchParams | FormData, origin: string): Promise<{ ok: AuthReq; name: string; lib?: { request: AuthRequest; name: string } } | { err: string }> {
  const g = (k: string) => String(p.get(k) ?? "");
  if (await libraryOn(env)) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(g("code_challenge")) || (g("code_challenge_method") && g("code_challenge_method") !== "S256")) return { err: "A valid PKCE S256 code_challenge is required." };
    const ok: AuthReq = { client_id: g("client_id"), redirect_uri: g("redirect_uri"), code_challenge: g("code_challenge"), state: g("state"), resource: g("resource") };
    const lib = await askOf(env, new URLSearchParams(Object.entries({ ...ok, response_type: g("response_type") || "code", code_challenge_method: "S256" }).filter(([, x]) => x)), origin, redirectAllowed);
    return "err" in lib ? lib : { ok, name: lib.name, lib };
  }
  const client = await env.DB.prepare("SELECT client_name, redirect_uris FROM oauth_clients WHERE client_id = ?").bind(g("client_id")).first<{ client_name: string; redirect_uris: string }>();
  if (!client) return { err: "Unknown client." };
  const uris = JSON.parse(client.redirect_uris) as string[];
  if (!uris.includes(g("redirect_uri")) || !redirectAllowed(g("redirect_uri"))) return { err: "Redirect address does not match the registered one." };
  if (g("response_type") && g("response_type") !== "code") return { err: "Only response_type=code is supported." };
  if (g("code_challenge_method") && g("code_challenge_method") !== "S256") return { err: "PKCE S256 is required." };
  if (!/^[A-Za-z0-9_-]{43}$/.test(g("code_challenge"))) return { err: "A valid PKCE code_challenge is required." };
  const resource = g("resource");
  if (resource && resource !== `${origin}/mcp`) return { err: "Unknown resource." };
  return { ok: { client_id: g("client_id"), redirect_uri: g("redirect_uri"), code_challenge: g("code_challenge"), state: g("state"), resource }, name: client.client_name };
}

/** Who a connection belongs to: whoever proved it was them when they pressed Allow. One from before Dec 29 2026 belongs to nobody and stays read only. */
const ensurePeople = (env: Env) => once(env.DB, "oauth_people", () => env.DB.prepare("CREATE TABLE IF NOT EXISTS oauth_people (family TEXT PRIMARY KEY, who TEXT NOT NULL)").run().then(() => env.DB.prepare("ALTER TABLE oauth_people ADD COLUMN at INTEGER").run()).catch((e) => { if (!/duplicate column/.test(String(e))) throw e; }));

/** What the Face ID on this page is for: this app, this address, this one request. An answer made for one opens no other. */
const askFor = async (a: AuthReq) => `app:${await sha256Hex(JSON.stringify([a.client_id, a.redirect_uri, a.code_challenge, a.resource]))}`;

async function consentPage(req: Request, env: Env, a: AuthReq, name: string, err = "", person = ""): Promise<Response> {
  const [face, ...pw] = await Promise.all([faceOffered(env, new URL(req.url)), ...USERS.map((u) => passwordOn(env, u.id))]), who = USERS.filter((_, i) => pw[i]), it = faceName(req), first = who.find((u) => u.name === person) ?? who[0];
  const hid = Object.entries({ ...a, response_type: "code", code_challenge_method: "S256" }).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join("");
  const back = new URL(a.redirect_uri).host;
  const r = page("Connect", tall(`Let ${esc(name)} use ${NAME}?`, `<p>It can search the library and stats, and mark games in your name. It can’t change anything else.</p>`, `<form method="post" action="/oauth/authorize">${hid}
${face ? `<input type="hidden" name="face"><button type="button" class="wd" id="fa" hidden>Allow with ${it}</button>` : ""}
${who.length ? `<div id="pw"><div class="pick">${who.map((u) => `<label><input type="radio" name="user" value="${u.id}" ${u === first ? "checked" : ""}><span>${u.name}</span></label>`).join("")}</div><input type="password" name="pw" placeholder="Password" aria-label="Password" autocomplete="current-password"${face ? "" : " autofocus"} required><button class="wd" name="decision" value="allow">Allow</button></div>` : ""}
<button class="wd lt" name="decision" value="deny" formnovalidate>Don’t allow</button>${face && who.length ? `<button type="button" class="lk" id="up" hidden>Use a password</button>` : ""}<p class="fine${err ? " bad" : ""}" id="fas" role="status">${esc(err || (face || who.length ? `You’ll go back to ${back}.` : "Set up Face ID on your Account page first."))}</p></form>`),
    { css: WIDE_CSS + WEL_CSS, script: face ? `${FACE_JS}{const b=document.getElementById("fa"),s=document.getElementById("fas"),f=b.form,pw=document.getElementById("pw"),up=document.getElementById("up"),turn=on=>{b.hidden=!on;if(pw)pw.hidden=on;if(up)up.hidden=!on};if(face.can)turn(${!err || !who.length});else if(!pw){s.textContent="This browser can’t do it. Try Safari.";s.classList.add("bad")}up?.addEventListener("click",()=>{turn(false);f.elements.pw.focus()});
b.addEventListener("click",async()=>{b.disabled=true;s.classList.remove("bad");s.textContent="";const a=await face.prove(Object.fromEntries([...new FormData(f)].filter(([k])=>k!=="pw"&&k!=="user"&&k!=="face")),"/oauth/face");if(a&&typeof a==="object"){f.elements.face.value=JSON.stringify(a);const d=document.createElement("input");d.type="hidden";d.name="decision";d.value="allow";f.append(d);f.submit();return}s.textContent=a||"";s.classList.toggle("bad",!!a);b.disabled=false})}` : undefined });
  r.headers.set("content-security-policy", r.headers.get("content-security-policy")!.replace(" form-action 'self';", "")); // Allow ends at Claude's address, and may pass through others of theirs on the way
  return r;
}

async function authorize(req: Request, env: Env, origin: string): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const v = await validateAuth(env, url.searchParams, origin);
    if ("err" in v) return page("Cannot connect", `<h1>Cannot connect</h1><p class="warn">${esc(v.err)}</p>`);
    const u = await sessionUser(req, env); return consentPage(req, env, v.ok, v.name, "", u?.name);
  }
  const form = await req.formData().catch(() => null); if (!form) return new Response("bad request", { status: 400 });
  const v = await validateAuth(env, form, origin);
  if ("err" in v) return page("Cannot connect", `<h1>Cannot connect</h1><p class="warn">${esc(v.err)}</p>`);
  const back = (params: Record<string, string>) => {
    const u = new URL(v.ok.redirect_uri);
    for (const [k, x] of Object.entries(params)) u.searchParams.set(k, x);
    if (v.ok.state) u.searchParams.set("state", v.ok.state);
    u.searchParams.set("iss", origin);
    return new Response(null, { status: 302, headers: { location: u.toString(), "cache-control": "no-store" } });
  };
  if (form.get("decision") !== "allow") return back({ error: "access_denied" });
  // always proof, signed in or not: anyone can register an app called "Claude" and send a link, and one tap must not be enough
  const shown = String(form.get("face") ?? ""); let uid: string, proof: Proof;
  if (shown) {
    const k = await faceCheck(req, env, url, shown.length < 20_000 ? jsonOr(shown) : null, null, await askFor(v.ok)); if (!k) return consentPage(req, env, v.ok, v.name, "That didn’t work. Try again.");
    uid = k.who; proof = k.proof;
  } else {
    uid = String(form.get("user") ?? ""); const r = await checkLogin(env, req, uid, String(form.get("pw") ?? "")); if (!r.ok) return consentPage(req, env, v.ok, v.name, r.reason, userById(uid)?.name);
    proof = { hash: r.hash };
  }
  const person = userById(uid)!, so = still(proof, "?7", 8);
  if (v.lib) { const to = await allow(env, v.lib, uid, proof, origin, redirectAllowed); return to ? new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store" } }) : consentPage(req, env, v.ok, v.name, "That didn’t work. Try again.", person.name); }
  const code = randomToken();
  await ensurePeople(env); await env.DB.prepare("INSERT INTO oauth_people (family, who, at) VALUES (?,?,?)").bind(await sha256Hex(code), person.id, Math.floor(Date.now() / 1000)).run();
  const saved = await env.DB.prepare(`INSERT INTO oauth_codes (code_hash, client_id, redirect_uri, code_challenge, resource, expires_at) SELECT ?1,?2,?3,?4,?5,?6 WHERE ${so.sql}`)
    .bind(await sha256Hex(code), v.ok.client_id, v.ok.redirect_uri, v.ok.code_challenge, v.ok.resource || null, Math.floor(Date.now() / 1000) + CODE_TTL, uid, ...so.args).run();
  if (!saved.meta.changes) return consentPage(req, env, v.ok, v.name, "That didn’t work. Try again.", person.name); // the password or key ended that very moment
  return back({ code });
}

const jsonOr = (s: string): unknown => { try { return JSON.parse(s); } catch { return null; } };
/** Begins the Face ID check on the page above. */
async function face(req: Request, env: Env, url: URL): Promise<Response> {
  const d = await bodyOf(req), p = new URLSearchParams(Object.entries(d).filter((x): x is [string, string] => typeof x[1] === "string")), v = await validateAuth(env, p, url.origin);
  return "err" in v ? Response.json({ error: v.err }, { status: 400, headers: { "cache-control": "no-store" } }) : faceAsk(req, env, url, null, await askFor(v.ok));
}

/** The apps one person connected and can still use the library, newest first. `at` is the day it was connected, `used` the last day it renewed itself. */
export interface App { ref: string; name: string; at: number; used: number }
export async function appsOf(env: Env, who: string): Promise<App[]> {
  await ensurePeople(env);
  const old = (await env.DB.prepare(`SELECT substr(p.family, 1, 16) ref, COALESCE(c.client_name, 'App') name, COALESCE(p.at, MIN(t.expires_at) - ?1) at, MAX(t.expires_at) - ?1 used
    FROM oauth_people p JOIN oauth_tokens t ON t.family = p.family AND t.kind = 'refresh' LEFT JOIN oauth_clients c ON c.client_id = t.client_id
    WHERE p.who = ?2 GROUP BY p.family HAVING MAX(CASE WHEN t.revoked = 0 THEN t.expires_at ELSE 0 END) > ?3 ORDER BY at DESC LIMIT 50`).bind(REFRESH_TTL, who, Math.floor(Date.now() / 1000)).all<App>()).results;
  return [...(await theirApps(env, who)), ...old].sort((a, b) => b.at - a.at);
}
/** Cuts off one app this person connected, by its `ref`. False = it isn't theirs, or is off already. */
export async function disconnect(env: Env, who: string, ref: string): Promise<boolean> {
  if (!/^[0-9a-f]{16}$/.test(ref)) return false;
  if (await endTheirs(env, who, ref)) return true;
  await ensurePeople(env); return (await env.DB.prepare("UPDATE oauth_tokens SET revoked = 1 WHERE revoked = 0 AND family IN (SELECT family FROM oauth_people WHERE who = ? AND substr(family, 1, 16) = ?)").bind(who, ref).run()).meta.changes > 0;
}

/** New tokens, only while `from` (the code or the refresh token they are swapped for, `on` = that it still counts) is there in the same step: cutting an app off at that very moment ends the new ones too. Null = it was. */
async function issue(env: Env, client_id: string, family: string, from: string, on: "code" | "refresh"): Promise<Record<string, unknown> | null> {
  const access = randomToken(), refresh = randomToken(), now = Math.floor(Date.now() / 1000);
  const live = on === "code" ? "EXISTS (SELECT 1 FROM oauth_codes WHERE code_hash = ?6 AND used = 1)" : "EXISTS (SELECT 1 FROM oauth_tokens WHERE token_hash = ?6 AND kind = 'refresh' AND revoked = 0)";
  const put = async (t: string, kind: string, ttl: number) => env.DB.prepare(`INSERT INTO oauth_tokens (token_hash, kind, client_id, family, expires_at) SELECT ?1,?2,?3,?4,?5 WHERE ${live}`).bind(await sha256Hex(t), kind, client_id, family, now + ttl, from);
  const [made] = await env.DB.batch([await put(access, "access", ACCESS_TTL), await put(refresh, "refresh", REFRESH_TTL), ...(on === "refresh" ? [env.DB.prepare("UPDATE oauth_tokens SET revoked = 1 WHERE token_hash = ?").bind(from)] : [])]);
  if (!made.meta.changes) return null;
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL, refresh_token: refresh, scope: SCOPE };
}

async function token(req: Request, env: Env, origin: string): Promise<Response> {
  const f = await req.formData().catch(() => null);
  if (!f) return oerr("invalid_request", "form-encoded body required");
  const g = (k: string) => String(f.get(k) ?? "");
  const now = Math.floor(Date.now() / 1000);
  if (g("grant_type") === "authorization_code") {
    const ch = await sha256Hex(g("code"));
    const row = await env.DB.prepare("UPDATE oauth_codes SET used = 1 WHERE code_hash = ? AND used = 0 RETURNING client_id, redirect_uri, code_challenge, resource, expires_at").bind(ch).first<{ client_id: string; redirect_uri: string; code_challenge: string; resource: string | null; expires_at: number }>();
    if (!row) {
      // a replayed code means someone else may hold tokens from it: revoke that family
      await env.DB.batch([env.DB.prepare("UPDATE oauth_tokens SET revoked = 1 WHERE family = ?").bind(ch), env.DB.prepare("DELETE FROM oauth_codes WHERE code_hash = ?").bind(ch)]);
      return oerr("invalid_grant", "code is invalid, expired or already used");
    }
    if (row.expires_at < now || row.client_id !== g("client_id") || row.redirect_uri !== g("redirect_uri") || !(await pkceOk(g("code_verifier"), row.code_challenge)))
      return oerr("invalid_grant", "code, client, redirect or PKCE verifier mismatch");
    if (row.resource && g("resource") && row.resource !== g("resource")) return oerr("invalid_target", "resource mismatch");
    void prune(env).catch(() => {});
    const t = await issue(env, row.client_id, ch, ch, "code"); return t ? json(t) : oerr("invalid_grant", "code is invalid, expired or already used");
  }
  if (g("grant_type") === "refresh_token") {
    const h = await sha256Hex(g("refresh_token"));
    const row = await env.DB.prepare("SELECT client_id, family, expires_at, revoked FROM oauth_tokens WHERE token_hash = ? AND kind = 'refresh'").bind(h).first<{ client_id: string; family: string; expires_at: number; revoked: number }>();
    if (!row || row.client_id !== g("client_id")) return oerr("invalid_grant", "unknown refresh token");
    if (row.revoked || row.expires_at < now) {
      await env.DB.prepare("UPDATE oauth_tokens SET revoked = 1 WHERE family = ?").bind(row.family).run(); // reuse detected
      return oerr("invalid_grant", "refresh token expired or already used");
    }
    const t = await issue(env, row.client_id, row.family, h, "refresh"); return t ? json(t) : oerr("invalid_grant", "refresh token already used");
  }
  void origin;
  return oerr("unsupported_grant_type", "authorization_code or refresh_token");
}

/** Returns a Response for OAuth and discovery routes, or null when the path is not ours. */
export async function oauthRoutes(req: Request, env: Env, ctx?: ExecutionContext): Promise<Response | null> {
  const url = new URL(req.url), p = url.pathname, origin = url.origin;
  if (req.method === "OPTIONS" && (p.startsWith("/.well-known/") || p.startsWith("/oauth/") || p === "/mcp")) return new Response(null, { status: 204, headers: CORS });
  if (p === "/.well-known/oauth-protected-resource" || p === "/.well-known/oauth-protected-resource/mcp") return json(metadata(origin), 200, { "cache-control": "public, max-age=300" });
  if (p === "/.well-known/oauth-authorization-server" && req.method === "GET" && (await libraryOn(env))) return theirs(req, env, ctx, redirectAllowed);
  if (p === "/.well-known/oauth-authorization-server" || p === "/.well-known/oauth-authorization-server/mcp" || p === "/.well-known/openid-configuration")
    return json(asMetadata(origin), 200, { "cache-control": "public, max-age=300" });
  if (p === "/oauth/register" && req.method === "POST") return (await libraryOn(env)) ? theirs(req, env, ctx, redirectAllowed) : register(req, env);
  if (p === "/oauth/face" && req.method === "POST") return face(req, env, url);
  if (p === "/oauth/authorize" && (req.method === "GET" || req.method === "POST")) return authorize(req, env, origin);
  if (p === "/oauth/token" && req.method === "POST") {
    const f = env.OAUTH_KV ? await req.clone().formData().catch(() => null) : null; // each side renews its own, whatever the switch says
    return f && ["code", "refresh_token", "token"].some((k) => isTheirs(String(f.get(k) ?? ""))) ? theirs(req, env, ctx, redirectAllowed) : token(req, env, origin);
  }
  return null;
}

/** Bearer check for /mcp: null = not allowed in; `who` = the person this connection belongs to, or null (read only). */
export async function ownerOf(req: Request, env: Env): Promise<{ who: string | null } | null> {
  const t = (req.headers.get("authorization") ?? "").match(/^Bearer (\S+)$/i)?.[1];
  if (!t) return null;
  if (isTheirs(t)) return ownerOfTheirs(env, t, new URL(req.url).origin, redirectAllowed);
  await ensurePeople(env);
  const row = await env.DB.prepare("SELECT t.expires_at, t.revoked, p.who FROM oauth_tokens t LEFT JOIN oauth_people p ON p.family = t.family WHERE t.token_hash = ? AND t.kind = 'access'").bind(await sha256Hex(t)).first<{ expires_at: number; revoked: number; who: string | null }>();
  return row && !row.revoked && row.expires_at > Math.floor(Date.now() / 1000) ? { who: row.who && userById(row.who) ? row.who : null } : null;
}
