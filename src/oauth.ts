import { TOO_MANY, safeEqual, sessionUser, userById, startTry, tryWorked } from "./auth";
import type { Env } from "./ingest";
import { once } from "./once";
import { esc, page } from "./ui";

/** OAuth 2.1 authorization server for the MCP endpoint: DCR (RFC 7591), PKCE S256 only, refresh rotation.
 *  Adding another client later (Gemini) means adding its callback to ALLOWED_REDIRECTS; nothing else changes. */
export const ALLOWED_REDIRECTS = ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"];
const ACCESS_TTL = 3600, REFRESH_TTL = 30 * 86400, CODE_TTL = 600, MAX_CLIENTS = 200;
const SCOPE = "library:read";

export function redirectAllowed(uri: string): boolean {
  if (ALLOWED_REDIRECTS.includes(uri)) return true;
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  // RFC 8252 loopback: any port, any path, http only
  return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) && !u.username && !u.password && !u.hash;
}

const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const randomToken = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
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
  if (n >= MAX_CLIENTS) await env.DB.prepare("DELETE FROM oauth_clients WHERE client_id NOT IN (SELECT client_id FROM oauth_tokens) AND created_at < ?").bind(Math.floor(Date.now() / 1000) - 86400).run();
  const client_id = randomToken(18), name = String(d?.client_name ?? "MCP client").slice(0, 80);
  await env.DB.prepare("INSERT INTO oauth_clients (client_id, client_name, redirect_uris, created_at) VALUES (?,?,?,?)").bind(client_id, name, JSON.stringify(uris), Math.floor(Date.now() / 1000)).run();
  return json({ client_id, client_name: name, redirect_uris: uris, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", client_id_issued_at: Math.floor(Date.now() / 1000) }, 201);
}

interface AuthReq { client_id: string; redirect_uri: string; code_challenge: string; state: string; resource: string }
const frameHeaders = { "x-frame-options": "DENY", "content-security-policy": "frame-ancestors 'none'" };

async function validateAuth(env: Env, p: URLSearchParams | FormData, origin: string): Promise<{ ok: AuthReq; name: string } | { err: string }> {
  const g = (k: string) => String(p.get(k) ?? "");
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

/** Who a connection belongs to: whoever was signed in to the site when they pressed Allow. One made with the library password belongs to nobody and stays read only, as does every connection from before Dec 29 2026. */
const ensurePeople = (env: Env) => once(env.DB, "oauth_people", () => env.DB.prepare("CREATE TABLE IF NOT EXISTS oauth_people (family TEXT PRIMARY KEY, who TEXT NOT NULL)").run());

function consentPage(a: AuthReq, name: string, needPw: boolean, err = "", person = ""): Response {
  const hid = Object.entries({ ...a, response_type: "code", code_challenge_method: "S256" }).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join("");
  const r = page("Connect", `<h1>Connect to your NBA library</h1><p class="sub">“${esc(name)}” is asking for read access to your NBA library (search and source status). ${person ? `It can also mark today’s games as worth watching, as ${esc(person)}. It cannot change anything else.` : "It cannot change anything."}</p>
<form method="post" action="/oauth/authorize" class="s" style="flex-direction:column;align-items:stretch">${hid}
${needPw ? `<input type="password" name="pw" placeholder="Library password" autofocus required>` : ""}
<div style="display:flex;gap:8px"><button name="decision" value="allow">Allow</button><button name="decision" value="deny" formnovalidate style="background:transparent;color:inherit;border:1px solid var(--line)">Deny</button></div></form>${err ? `<p class="warn">${esc(err)}</p>` : ""}`);
  for (const [k, v] of Object.entries(frameHeaders)) r.headers.set(k, v);
  return r;
}

async function authorize(req: Request, env: Env, origin: string): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const v = await validateAuth(env, url.searchParams, origin);
    if ("err" in v) return page("Cannot connect", `<h1>Cannot connect</h1><p class="warn">${esc(v.err)}</p>`);
    const u = await sessionUser(req, env); return consentPage(v.ok, v.name, !u, "", u?.name);
  }
  const form = await req.formData();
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
  const person = await sessionUser(req, env);
  if (!person) {
    const id = await startTry(env, req, "connector");
    if (id === null) return consentPage(v.ok, v.name, true, TOO_MANY);
    if (!(env.APP_PASSWORD && safeEqual(String(form.get("pw") ?? ""), env.APP_PASSWORD))) return consentPage(v.ok, v.name, true, "Wrong password.");
    await tryWorked(env, id);
  }
  const code = randomToken();
  if (person) { await ensurePeople(env); await env.DB.prepare("INSERT INTO oauth_people (family, who) VALUES (?,?)").bind(await sha256Hex(code), person.id).run(); }
  await env.DB.prepare("INSERT INTO oauth_codes (code_hash, client_id, redirect_uri, code_challenge, resource, expires_at) VALUES (?,?,?,?,?,?)")
    .bind(await sha256Hex(code), v.ok.client_id, v.ok.redirect_uri, v.ok.code_challenge, v.ok.resource || null, Math.floor(Date.now() / 1000) + CODE_TTL).run();
  return back({ code });
}

async function issue(env: Env, client_id: string, family: string): Promise<Record<string, unknown>> {
  const access = randomToken(), refresh = randomToken(), now = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare("INSERT INTO oauth_tokens (token_hash, kind, client_id, family, expires_at) VALUES (?,?,?,?,?)").bind(await sha256Hex(access), "access", client_id, family, now + ACCESS_TTL),
    env.DB.prepare("INSERT INTO oauth_tokens (token_hash, kind, client_id, family, expires_at) VALUES (?,?,?,?,?)").bind(await sha256Hex(refresh), "refresh", client_id, family, now + REFRESH_TTL),
  ]);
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
      await env.DB.prepare("UPDATE oauth_tokens SET revoked = 1 WHERE family = ?").bind(ch).run();
      return oerr("invalid_grant", "code is invalid, expired or already used");
    }
    if (row.expires_at < now || row.client_id !== g("client_id") || row.redirect_uri !== g("redirect_uri") || !(await pkceOk(g("code_verifier"), row.code_challenge)))
      return oerr("invalid_grant", "code, client, redirect or PKCE verifier mismatch");
    if (row.resource && g("resource") && row.resource !== g("resource")) return oerr("invalid_target", "resource mismatch");
    void prune(env).catch(() => {});
    return json(await issue(env, row.client_id, ch));
  }
  if (g("grant_type") === "refresh_token") {
    const h = await sha256Hex(g("refresh_token"));
    const row = await env.DB.prepare("SELECT client_id, family, expires_at, revoked FROM oauth_tokens WHERE token_hash = ? AND kind = 'refresh'").bind(h).first<{ client_id: string; family: string; expires_at: number; revoked: number }>();
    if (!row || row.client_id !== g("client_id")) return oerr("invalid_grant", "unknown refresh token");
    if (row.revoked || row.expires_at < now) {
      await env.DB.prepare("UPDATE oauth_tokens SET revoked = 1 WHERE family = ?").bind(row.family).run(); // reuse detected
      return oerr("invalid_grant", "refresh token expired or already used");
    }
    const won = await env.DB.prepare("UPDATE oauth_tokens SET revoked = 1 WHERE token_hash = ? AND revoked = 0").bind(h).run();
    if (!won.meta.changes) return oerr("invalid_grant", "refresh token already used");
    return json(await issue(env, row.client_id, row.family));
  }
  void origin;
  return oerr("unsupported_grant_type", "authorization_code or refresh_token");
}

/** Returns a Response for OAuth and discovery routes, or null when the path is not ours. */
export async function oauthRoutes(req: Request, env: Env): Promise<Response | null> {
  const url = new URL(req.url), p = url.pathname, origin = url.origin;
  if (req.method === "OPTIONS" && (p.startsWith("/.well-known/") || p.startsWith("/oauth/") || p === "/mcp")) return new Response(null, { status: 204, headers: CORS });
  if (p === "/.well-known/oauth-protected-resource" || p === "/.well-known/oauth-protected-resource/mcp") return json(metadata(origin), 200, { "cache-control": "public, max-age=300" });
  if (p === "/.well-known/oauth-authorization-server" || p === "/.well-known/oauth-authorization-server/mcp" || p === "/.well-known/openid-configuration")
    return json(asMetadata(origin), 200, { "cache-control": "public, max-age=300" });
  if (p === "/oauth/register" && req.method === "POST") return register(req, env);
  if (p === "/oauth/authorize" && (req.method === "GET" || req.method === "POST")) return authorize(req, env, origin);
  if (p === "/oauth/token" && req.method === "POST") return token(req, env, origin);
  return null;
}

/** Bearer check for /mcp: null = not allowed in; `who` = the person this connection belongs to, or null (read only). */
export async function ownerOf(req: Request, env: Env): Promise<{ who: string | null } | null> {
  const t = (req.headers.get("authorization") ?? "").match(/^Bearer (\S+)$/i)?.[1];
  if (!t) return null;
  await ensurePeople(env);
  const row = await env.DB.prepare("SELECT t.expires_at, t.revoked, p.who FROM oauth_tokens t LEFT JOIN oauth_people p ON p.family = t.family WHERE t.token_hash = ? AND t.kind = 'access'").bind(await sha256Hex(t)).first<{ expires_at: number; revoked: number; who: string | null }>();
  return row && !row.revoked && row.expires_at > Math.floor(Date.now() / 1000) ? { who: row.who && userById(row.who) ? row.who : null } : null;
}
