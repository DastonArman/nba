/**
 * Signing in with Google: for friends, and for Daston and Deanna once one of them has linked their own Google account (src/homelink.ts). Which of the two it is comes from our own rows, looked up before anything else: a linked account never becomes a friend's.
 *
 * The way there and back: a press on "Continue with Google" is a POST that writes down one start (`signin_starts`), kept by a cookie only this browser has. Google sends the person back with a code; it counts only with
 * that cookie, the start's own `state`, inside 10 minutes and once. The code is swapped for Google's signed note of who this is (PKCE: only whoever started can swap it), and the note is checked: signature, who it is
 * from, that it is for this site, its age, and the start's `nonce`. We ask for a name and nothing else: no email, no access to anything in the Google account, and Google's own keys are thrown away.
 * With the switch `access_google` on, Cloudflare Access does the part between us and Google (src/access.ts): the same press writes down the same start, the person comes back to `/login/google` instead (`callbackCf`), and `arrive` decides who comes in either way.
 * A private test copy has a stand-in Google (`/auth/stand-in`), which exists nowhere else: `standIn` needs TEST_COPY and a host that isn't the site's.
 */
import { accessMode, DOOR, FRIENDS, googleMode, mark, readGoogle, whose } from "./access";
import { endSession, network, randomToken, safeEqual, sha256Hex, startSession, type Proof } from "./auth";
import { beginLink, finishLink, homeSignIn } from "./homelink";
import type { Env } from "./ingest";
import { once } from "./once";
import { accountsOn, enter, linkId } from "./people";
import { readSigned, unB64 } from "./signed";
import { esc, page } from "./ui";

export type GEnv = Env & { GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string };
export const SITE = "dastonarman.com", CALLBACK = "/auth/google/callback";
const START_S = 600, PER_NET = 20, COOKIE = "__Host-start", INVITE = "__Host-invite";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"], KEYS = "https://www.googleapis.com/oauth2/v3/certs", TOKEN = "https://oauth2.googleapis.com/token";
const now = () => Math.floor(Date.now() / 1000);
/** Where the sign-in was asked for: which words the page shows if it fails. */
export const FROM = ["ball", "ask", "invited", "page"] as const;
export type From = (typeof FROM)[number];

export const standIn = (env: Env, url: URL) => env.TEST_COPY === "1" && url.hostname !== SITE && !url.hostname.endsWith(`.${SITE}`);
export const googleReady = (env: GEnv, url: URL) => standIn(env, url) || !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
const cookieIn = (req: Request, name: string, shape: string) => (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${name}=(${shape})(?:;|$)`))?.[1] ?? null;
const cookie = (name: string, value: string, age: number) => `${name}=${value}; Max-Age=${age}; Path=/; HttpOnly; Secure; SameSite=Lax`;
/** The link someone opened, kept on their phone so they can see the site first and still come in by it. */
export const inviteCookie = (code: string) => cookie(INVITE, code, 7 * 86400);
export const inviteCode = (req: Request) => cookieIn(req, INVITE, "[\\w-]{43}");
export const inviteOf = async (req: Request, env: Env) => { const c = inviteCode(req); return c ? linkId(env.SESSION_SECRET, c) : null; };

const table = (env: Env) => once(env.DB, "signin_starts", () => env.DB.batch([
  "CREATE TABLE IF NOT EXISTS signin_starts (id TEXT PRIMARY KEY, state TEXT NOT NULL, nonce TEXT NOT NULL, verifier TEXT NOT NULL, back TEXT NOT NULL, kind TEXT NOT NULL, net TEXT NOT NULL, at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)",
  "CREATE INDEX IF NOT EXISTS signin_starts_net ON signin_starts (net, at)"].map((d) => env.DB.prepare(d))));
/** Only a place on this site: a path, never another address. */
export const backTo = (s: unknown) => { const p = String(s ?? ""); return /^\/(?![/\\])[\w\-./]{0,80}$/.test(p) && !/^\/(?:auth|login|logout|join|oauth|api)\b/.test(p) ? p : "/"; };
const b64u = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** One press of the button, or with `link` one of the two of them linking their own account after proving it's them: where to send the browser, and the cookie that ties the way back to it. Null = too many from this network. */
export async function start(req: Request, env: GEnv, url: URL, o: { back?: unknown; kind?: unknown }, link?: { who: string; proof: Proof }): Promise<{ to: string; cookie: string } | null> {
  await table(env); const id = randomToken(), state = randomToken(), nonce = randomToken(), verifier = randomToken(), t = now(), net = await network(req, env.SESSION_SECRET);
  const kind = link ? "link" : FROM.includes(o.kind as From) ? (o.kind as From) : "page";
  const r = await env.DB.prepare(`INSERT INTO signin_starts (id, state, nonce, verifier, back, kind, net, at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8 WHERE (SELECT COUNT(*) FROM signin_starts WHERE net = ?7 AND at > ?8 - ${START_S}) < ${PER_NET}`)
    .bind(await sha256Hex(id), state, nonce, verifier, backTo(o.back), kind, net, t).run();
  if (!r.meta.changes || (link && !(await beginLink(env, await sha256Hex(id), link.who, link.proof)))) return null;
  await env.DB.prepare("DELETE FROM signin_starts WHERE at < ?").bind(t - 3600).run();
  const cf = link || standIn(env, url) ? "off" : await googleMode(env);
  if (cf === "on" || (cf === "try" && inviteCode(req))) return { to: `https://${SITE}${FRIENDS}`, cookie: cookie(COOKIE, id, START_S) };
  const q = new URLSearchParams({ client_id: standIn(env, url) ? "stand-in" : env.GOOGLE_CLIENT_ID!, redirect_uri: url.origin + CALLBACK, response_type: "code", scope: "openid profile", state, nonce, code_challenge: b64u(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))), code_challenge_method: "S256", prompt: "select_account" });
  return { to: `${standIn(env, url) ? "/auth/stand-in" : "https://accounts.google.com/o/oauth2/v2/auth"}?${q}`, cookie: cookie(COOKIE, id, START_S) };
}

/** Google's note of who this is, checked in full. Throws on anything that isn't right. */
export async function readNote(note: string, want: { aud: string; nonce: string }, fetcher: typeof fetch = fetch, t = now()): Promise<{ sub: string; name: string }> {
  const c = await readSigned(note, KEYS, fetcher);
  if (!ISSUERS.includes(String(c.iss))) throw new Error("not from Google");
  if (c.aud !== want.aud || (c.azp !== undefined && c.azp !== want.aud)) throw new Error("meant for another site");
  if (!(Number(c.exp) > t - 60) || !(Number(c.iat) < t + 300)) throw new Error("too old, or from the future");
  if (typeof c.nonce !== "string" || !safeEqual(c.nonce, want.nonce)) throw new Error("not the answer to this sign-in");
  if (typeof c.sub !== "string" || !c.sub || c.sub.length > 255) throw new Error("names nobody");
  return { sub: c.sub, name: String(c.name ?? "") };
}

const go = (to: string, cookies: string[]) => new Response(null, { status: 302, headers: [["location", to], ["cache-control", "no-store"], ["referrer-policy", "no-referrer"], ...cookies.map((c): [string, string] => ["set-cookie", c])] });
interface Begun { id: string; state: string; nonce: string; verifier: string; back: string; kind: From | "link"; at: number }
/** The sign-in this browser began, used up here, whatever happens next: a code, a state or a note can't be tried twice. */
async function begun(req: Request, env: Env): Promise<Begun | null> {
  const id = cookieIn(req, COOKIE, "[\\w-]{43}"); await table(env);
  return id ? env.DB.prepare("UPDATE signin_starts SET used = 1 WHERE id = ? AND used = 0 AND at > ? RETURNING id, state, nonce, verifier, back, kind, at").bind(await sha256Hex(id), now() - START_S).first<Begun>() : null;
}
const CLEAR = cookie(COOKIE, "", 0);
/** Where a sign-in that didn't work leads. The words shown for each ending are in src/signin.ts, picked by what stands after the "#". */
const failed = (s: Begun) => go(s.kind === "link" ? "/account#google-again" : s.kind === "page" ? "/login#fail-page" : `${s.kind === "invited" ? "/" : s.back}#fail-${s.kind}`, [CLEAR]);
/** Back from Google. */
export async function callback(req: Request, env: GEnv, url: URL, fetcher: typeof fetch = fetch): Promise<Response> {
  const s = await begun(req, env); if (!s) return go("/login#fail-page", [CLEAR]);
  const code = url.searchParams.get("code") ?? "";
  if (!safeEqual(url.searchParams.get("state") ?? "", s.state) || !code || code.length > 2048) return failed(s);
  let who: { sub: string; name: string };
  try {
    if (standIn(env, url)) who = JSON.parse(new TextDecoder().decode(unB64(code)));
    else {
      const r = await fetcher(TOKEN, { method: "POST", signal: AbortSignal.timeout(10_000), body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: url.origin + CALLBACK, grant_type: "authorization_code", code_verifier: s.verifier }) });
      const j = (await r.json().catch(() => ({}))) as { id_token?: string; error?: string };
      if (j.error === "invalid_client") console.error("friend sign-in: Google refused the site's own secret"); // nobody could sign in, so it has to be loud
      if (!r.ok || !j.id_token) throw new Error(`Google's answer: ${r.status} ${j.error ?? ""}`);
      who = await readNote(j.id_token, { aud: env.GOOGLE_CLIENT_ID!, nonce: s.nonce }, fetcher);
    }
  } catch (e) { console.warn("friend sign-in not finished:", e); return failed(s); }
  const pretend = standIn(env, url);
  if (s.kind === "link") { const r = await finishLink(req, env, s.id, who.sub, pretend); return go(`/account#google-${r.how}`, [CLEAR, ...r.cookies]); }
  return arrive(req, env, s, who, pretend);
}
/** `/login/google`: back from Google by way of Cloudflare. Only for a sign-in this browser began here, after our check that it's a person. Null = the door doesn't exist. */
export async function callbackCf(req: Request, env: GEnv, url: URL, fetcher: typeof fetch = fetch): Promise<Response | null> {
  if (url.pathname !== FRIENDS || (req.method !== "GET" && req.method !== "HEAD") || (await googleMode(env)) === "off") return null;
  if (req.method === "HEAD") return go("/login", []); // looking isn't signing in
  const s = await begun(req, env); if (!s) return go("/login#fail-page", [CLEAR]); if (s.kind === "link") return failed(s);
  try {
    const who = await readGoogle(req, env, fetcher);
    if ((await whose(env, who.email)) && (await accessMode(env)) !== "off") return go(`${DOOR}?back=${encodeURIComponent(s.back)}`, [CLEAR]); // Daston or Deanna: their own door checks its own list
    return await arrive(req, env, s, who, false, [mark("1", 86400 * 180)]);
  } catch (e) { console.warn("sign-in through Cloudflare not finished:", e); return failed(s); }
}
/** Someone Google vouches for: Daston or Deanna by their link, a friend, or someone who now waits. */
async function arrive(req: Request, env: GEnv, s: Begun, who: { sub: string; name: string }, pretend: boolean, more: string[] = []): Promise<Response> {
  const home = await homeSignIn(req, env, who.sub, s.at, pretend); if (home) return go(home.cookies ? s.back : "/login#fail-page", [CLEAR, ...more, ...(home.cookies ?? [])]);
  const on = await accountsOn(env), p = await enter(env, { provider: "google", ...who }, await inviteOf(req, env), now(), on);
  if (!p) return go(on ? "/#busy" : "/", [CLEAR, ...more]);
  if (p.state === "blocked" || p.state === "gone") return go("/#gone", [CLEAR, ...more, ...(await endSession(req, env))]);
  const cookies = [CLEAR, ...more, ...(p.state === "in" ? [cookie(INVITE, "", 0)] : []), ...(await startSession(req, env, "friend", p.id))];
  return go(p.state === "waiting" ? `${s.back}#wait` : s.back, cookies);
}

/** The pretend Google of a test copy: pick who you are. */
export async function standInPage(url: URL): Promise<Response> {
  const q = url.searchParams, code = (sub: string, name: string) => b64u(new TextEncoder().encode(JSON.stringify({ sub, name })).buffer as ArrayBuffer);
  const to = (c: Record<string, string>) => `${CALLBACK}?${new URLSearchParams({ ...c, state: q.get("state") ?? "" })}`, own = (q.get("as") ?? "").slice(0, 60);
  if (own) return Response.redirect(new URL(to({ code: code(`own:${own}`, own) }), url).href, 302);
  return page("Pretend Google", `<h1>Pretend Google</h1><p class="sub">Only on a test copy. Who are you?</p>${["Sam Lee", "Priya Shah", "Jordan Diaz"].map((n) => `<p><a class="btn ghost" href="${esc(to({ code: code(n, n) }))}">${n}</a></p>`).join("")}<form method="get" action="/auth/stand-in"><input type="hidden" name="state" value="${esc(q.get("state"))}"><input type="text" name="as" placeholder="Another name" aria-label="Another name"><div class="row"><button>Continue</button></div></form><p><a href="${esc(to({ error: "access_denied" }))}">Cancel</a></p>`);
}
