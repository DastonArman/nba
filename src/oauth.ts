import { USERS, checkLogin, passwordOn, sessionUser, sha256Hex, userById, type Proof } from "./auth";
import type { Env } from "./ingest";
import { bodyOf, FACE_JS, faceAsk, faceCheck, faceName, faceOffered } from "./passkey";
import { esc, page } from "./ui";
import { NAME } from "./appicon";
import { tall, WEL_CSS, WIDE_CSS } from "./signin";
import { allow, askOf, ownerOfTheirs, SCOPE, testKeyOk, theirs } from "./connect";
import type { AuthRequest } from "@cloudflare/workers-oauth-provider";

/** The page that asks before an app is connected, with the proof on it, and the way to Cloudflare's library for everything else an app needs (src/connect.ts).
 *  Adding another app later (Gemini) means adding its callback to ALLOWED_REDIRECTS; nothing else changes. */
export const ALLOWED_REDIRECTS = ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"];

export function redirectAllowed(uri: string): boolean {
  if (ALLOWED_REDIRECTS.includes(uri)) return true;
  let u: URL;
  try { u = new URL(uri); } catch { return false; }
  // RFC 8252 loopback: any port, any path, http only
  return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) && !u.username && !u.password && !u.hash;
}

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization, mcp-protocol-version", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (o: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...CORS, ...extra } });

export function metadata(origin: string) {
  return {
    resource: `${origin}/mcp`, authorization_servers: [origin], bearer_methods_supported: ["header"], scopes_supported: [SCOPE],
  };
}

interface AuthReq { client_id: string; redirect_uri: string; code_challenge: string; state: string; resource: string }

/** `lib` = the same request as Cloudflare's library read it. */
async function validateAuth(env: Env, p: URLSearchParams | FormData, origin: string): Promise<{ ok: AuthReq; name: string; lib: { request: AuthRequest; name: string } } | { err: string }> {
  const g = (k: string) => String(p.get(k) ?? "");
  if (!/^[A-Za-z0-9_-]{43}$/.test(g("code_challenge")) || (g("code_challenge_method") && g("code_challenge_method") !== "S256")) return { err: "A valid PKCE S256 code_challenge is required." };
  const ok: AuthReq = { client_id: g("client_id"), redirect_uri: g("redirect_uri"), code_challenge: g("code_challenge"), state: g("state"), resource: g("resource") };
  const lib = await askOf(env, new URLSearchParams(Object.entries({ ...ok, response_type: g("response_type") || "code", code_challenge_method: "S256" }).filter(([, x]) => x)), origin, redirectAllowed);
  return "err" in lib ? lib : { ok, name: lib.name, lib };
}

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
  const to = await allow(env, v.lib, uid, proof, origin, redirectAllowed);
  return to ? new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store" } }) : consentPage(req, env, v.ok, v.name, "That didn’t work. Try again.", userById(uid)?.name); // null: the password or key ended that very moment
}

const jsonOr = (s: string): unknown => { try { return JSON.parse(s); } catch { return null; } };
/** Begins the Face ID check on the page above. */
async function face(req: Request, env: Env, url: URL): Promise<Response> {
  const d = await bodyOf(req), p = new URLSearchParams(Object.entries(d).filter((x): x is [string, string] => typeof x[1] === "string")), v = await validateAuth(env, p, url.origin);
  return "err" in v ? Response.json({ error: v.err }, { status: 400, headers: { "cache-control": "no-store" } }) : faceAsk(req, env, url, null, await askFor(v.ok));
}

/** Returns a Response for OAuth and discovery routes, or null when the path is not ours. */
export async function oauthRoutes(req: Request, env: Env, ctx?: ExecutionContext): Promise<Response | null> {
  const url = new URL(req.url), p = url.pathname, origin = url.origin;
  if (req.method === "OPTIONS" && (p.startsWith("/.well-known/") || p.startsWith("/oauth/") || p === "/mcp")) return new Response(null, { status: 204, headers: CORS });
  if (p === "/.well-known/oauth-protected-resource" || p === "/.well-known/oauth-protected-resource/mcp") return json(metadata(origin), 200, { "cache-control": "public, max-age=300" });
  if (["/.well-known/oauth-authorization-server", "/.well-known/oauth-authorization-server/mcp", "/.well-known/openid-configuration"].includes(p) && req.method === "GET") return theirs(new Request(`${origin}/.well-known/oauth-authorization-server`, { headers: req.headers }), env, ctx, redirectAllowed);
  if ((p === "/oauth/register" || p === "/oauth/token") && req.method === "POST") return theirs(req, env, ctx, redirectAllowed);
  if (p === "/oauth/face" && req.method === "POST") return face(req, env, url);
  if (p === "/oauth/authorize" && (req.method === "GET" || req.method === "POST")) return authorize(req, env, origin);
  return null;
}

/** Bearer check for /mcp: null = not allowed in; `who` = the person this connection belongs to, or null (read only: a test of the library with real questions, src/kbmodelreplay.ts). */
export async function ownerOf(req: Request, env: Env): Promise<{ who: string | null } | null> {
  const t = (req.headers.get("authorization") ?? "").match(/^Bearer (\S+)$/i)?.[1];
  if (!t) return null;
  return (await testKeyOk(env, t)) ? { who: null } : ownerOfTheirs(env, t, new URL(req.url).origin, redirectAllowed);
}
