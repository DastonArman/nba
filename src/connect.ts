/** Connecting an app (Claude, the widget) with Cloudflare's own library, `@cloudflare/workers-oauth-provider`, in place of the part of src/oauth.ts we wrote ourselves (Daston, Dec 30 2026: "I want to use cloudflare if we can since it's secure and Deanna recommended").
 *  Theirs: registering an app, checking its request, the one-time code, PKCE, every token and its renewal, all kept in Cloudflare KV (`OAUTH_KV`), tokens and codes only as hashes.
 *  Ours, because the library leaves it to the site: who may be connected at all (`redirectAllowed`), the page that asks and the proof on it (src/oauth.ts), and the list of connected apps, table `apps`. A token counts only while its row there does: KV can take a minute to forget something everywhere, and cutting an app off has to work at once, also for one that is renewing itself at that moment.
 *  Switch: `jobs_settings` `oauth_lib` = `on`. It only decides who makes NEW connections; one made either way goes on working, told apart by its token (the library's hold a ":"). */
import type { AuthRequest, OAuthAuthorizationServer } from "@cloudflare/workers-oauth-provider";
import { randomToken, sha256Hex, still, userById, type Proof } from "./auth";
import type { Env } from "./ingest";
import { once } from "./once";
import { getSetting } from "./jobs";

export const SCOPE = "library:read";
const HOUR = 3600, MONTH = 30 * 86400, now = () => Math.floor(Date.now() / 1000);
/** Whether new connections are made by the library. */
export const libraryOn = async (env: Env) => !!env.OAUTH_KV && (await getSetting(env, "oauth_lib")) === "on";
export const isTheirs = (token: string) => token.includes(":");

/** One row per app someone allowed. `began` = the first time it came in, `used` = the last hour it did, `ended` = cut off for good. */
export const appsTable = (env: Pick<Env, "DB">) => once(env.DB, "apps", () => env.DB.prepare("CREATE TABLE IF NOT EXISTS apps (ref TEXT PRIMARY KEY, who TEXT NOT NULL, client TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, began INTEGER, used INTEGER, ended INTEGER NOT NULL DEFAULT 0)").run());

type Allowed = (uri: string) => boolean;
const servers = new Map<string, OAuthAuthorizationServer<Env>>();
/** Loaded only when an app talks to us, so no page waits for it. */
async function server(origin: string, allowed: Allowed): Promise<OAuthAuthorizationServer<Env>> {
  const had = servers.get(origin); if (had) return had;
  const { OAuthAuthorizationServer } = await import("@cloudflare/workers-oauth-provider");
  const s = new OAuthAuthorizationServer<Env>({
    issuer: origin, resources: [`${origin}/mcp`], scopesSupported: [SCOPE],
    authorizeEndpoint: "/oauth/authorize", tokenEndpoint: "/oauth/token", clientRegistrationEndpoint: "/oauth/register",
    clientIdMetadataDocumentEnabled: false, // an app described on a website of its own: nobody needs it here, and it would make us fetch addresses strangers pick
    accessTokenTTL: HOUR, refreshTokenTTL: MONTH, refreshTokenIdleTTL: MONTH,
    clientRegistrationCallback: ({ clientMetadata: m }) => {
      const u = m.redirect_uris;
      if (!Array.isArray(u) || !u.length || u.length > 5 || !u.every((x) => typeof x === "string" && allowed(x))) return { code: "invalid_redirect_uri", description: "redirect_uris must be the Claude callback or loopback http addresses" };
      if (m.token_endpoint_auth_method !== "none" && m.token_endpoint_auth_method !== undefined) return { code: "invalid_client_metadata", description: "public clients only (token_endpoint_auth_method none)" };
    },
  });
  servers.set(origin, s); return s;
}

/** What the library answers by itself: its description, registering, tokens. */
export async function theirs(req: Request, env: Env, ctx: ExecutionContext | undefined, allowed: Allowed): Promise<Response> {
  const url = new URL(req.url);
  // an app that leaves out how it signs in means "none" here: we have never given out secrets, and the standard's default is one
  if (url.pathname === "/oauth/register") { const b = (await req.json().catch(() => null)) as Record<string, unknown> | null; req = new Request(req.url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b && typeof b === "object" && !Array.isArray(b) ? { ...b, token_endpoint_auth_method: b.token_endpoint_auth_method ?? "none", client_name: String(b.client_name ?? "MCP client").slice(0, 80) } : {}) }); }
  const r = await (await server(url.origin, allowed)).fetch(req, env, ctx ?? ({ waitUntil: () => undefined, passThroughOnException: () => undefined } as unknown as ExecutionContext));
  if (!url.pathname.startsWith("/.well-known/") || !r.ok) return r;
  const h = new Headers(r.headers); h.delete("content-length"); // the library also offers secrets, which registering here refuses: an app that picked one from the list would be turned away
  return new Response(JSON.stringify({ ...((await r.json()) as object), token_endpoint_auth_methods_supported: ["none"] }), { status: r.status, headers: h });
}

/** An app that registered with our own code keeps its id, so connecting it again just works. Goes when that code does. */
async function adopt(env: Env, id: string): Promise<boolean> {
  const c = await env.DB.prepare("SELECT client_name, redirect_uris, created_at FROM oauth_clients WHERE client_id = ?").bind(id).first<{ client_name: string | null; redirect_uris: string; created_at: number }>().catch((e) => { if (/no such table/.test(String(e))) return null; throw e; });
  if (!c) return false;
  await env.OAUTH_KV!.put(`client:${id}`, JSON.stringify({ clientId: id, redirectUris: JSON.parse(c.redirect_uris), clientName: c.client_name ?? "MCP client", grantTypes: ["authorization_code", "refresh_token"], responseTypes: ["code"], registrationDate: c.created_at, tokenEndpointAuthMethod: "none", authMethodExplicit: true }));
  return true;
}

/** An app's request to be connected, checked by the library from the fields of the page alone. */
export async function askOf(env: Env, p: URLSearchParams, origin: string, allowed: Allowed): Promise<{ request: AuthRequest; name: string } | { err: string }> {
  const s = await server(origin, allowed), api = s.getOAuthApi(env), id = p.get("client_id") ?? "";
  if (!/^[\w-]{8,64}$/.test(id)) return { err: "Unknown client." };
  const client = (await api.lookupClient(id)) ?? ((await adopt(env, id)) ? await api.lookupClient(id) : null); if (!client) return { err: "Unknown client." };
  try {
    const request = await api.parseAuthRequest(new Request(`${origin}/oauth/authorize?${p}`));
    return allowed(request.redirectUri) ? { request, name: client.clientName ?? "MCP client" } : { err: "Redirect address does not match the registered one." };
  } catch (e) {
    const { AuthorizationError } = await import("@cloudflare/workers-oauth-provider");
    if (e instanceof AuthorizationError) return { err: e.redirectUri ? e.description : "Redirect address does not match the registered one." }; throw e; // without an address it trusts, the address was what was wrong
  }
}

/** Allow was pressed, with proof. Writes the app's row, only while that proof still counts, and gives the address that hands the app its code. Null = the proof ended at that very moment. */
export async function allow(env: Env, a: { request: AuthRequest; name: string }, who: string, proof: Proof, origin: string, allowed: Allowed): Promise<string | null> {
  await appsTable(env); const ref = (await sha256Hex(randomToken())).slice(0, 32), so = still(proof, "?2", 6);
  const put = await env.DB.prepare(`INSERT INTO apps (ref, who, client, name, at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE ${so.sql}`).bind(ref, who, a.request.clientId, a.name, now(), ...so.args).run();
  if (!put.meta.changes) return null;
  const { redirectTo } = await (await server(origin, allowed)).getOAuthApi(env).completeAuthorization({ request: a.request, userId: who, metadata: {}, scope: [SCOPE], props: { ref } });
  await env.DB.prepare("UPDATE apps SET ended = 1 WHERE who = ? AND client = ? AND ref != ?").bind(who, a.request.clientId, ref).run(); // the library ends that app's older connection too
  return redirectTo;
}

/** Whose connection a token of the library's belongs to. Null = not allowed in. */
export async function ownerOfTheirs(env: Env, token: string, origin: string, allowed: Allowed): Promise<{ who: string } | null> {
  if (!env.OAUTH_KV || token.length > 300) return null;
  const v = await (await server(origin, allowed)).validateToken<{ ref?: string }>(`${origin}/mcp`, token, env); if (!v?.props?.ref) return null;
  await appsTable(env); const t = now(), row = await env.DB.prepare("SELECT who, used FROM apps WHERE ref = ? AND ended = 0").bind(v.props.ref).first<{ who: string; used: number | null }>();
  if (!row || row.who !== v.userId || !userById(row.who)) return null;
  if ((row.used ?? 0) < t - HOUR) await env.DB.prepare("UPDATE apps SET used = ?1, began = COALESCE(began, ?1) WHERE ref = ?2").bind(t, v.props.ref).run();
  return { who: row.who };
}

/** The library's half of `appsOf` and `disconnect` in src/oauth.ts. */
export async function theirApps(env: Env, who: string): Promise<{ ref: string; name: string; at: number; used: number }[]> {
  await appsTable(env); return (await env.DB.prepare("SELECT substr(ref, 1, 16) ref, name, at, used FROM apps WHERE who = ? AND ended = 0 AND used > ? ORDER BY at DESC LIMIT 50").bind(who, now() - MONTH).all<{ ref: string; name: string; at: number; used: number }>()).results;
}
export async function endTheirs(env: Env, who: string, ref: string): Promise<boolean> {
  await appsTable(env); return (await env.DB.prepare("UPDATE apps SET ended = 1 WHERE ended = 0 AND who = ? AND substr(ref, 1, 16) = ?").bind(who, ref).run()).meta.changes > 0;
}
