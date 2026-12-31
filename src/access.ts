/**
 * Signing in through Cloudflare Access (Daston, Dec 30 2026: "I want to use cloudflare if we can since it's secure and Deanna recommended"). Cloudflare asks who someone is, with Google or a passkey, and lets only the people on its own list reach
 * `/login/cf`. What arrives here is its signed note, checked again in full, because a note is only worth what its signature is. Then it is a sign-in like any other (`startSession`): our cookie, our list of devices, our "sign out everywhere".
 *
 * - `ACCESS_TEAM` and `ACCESS_AUD` (wrangler.toml, neither is a secret) say whose note counts and that it is for this door. Without both, or with the switch `jobs_settings` `access` off, the door doesn't exist. `try` = only a row on Daston's Account page leads here.
 * - Who a note's email is: `jobs_settings` `access_people`, a list from the SHA-256 of an email to one of the two. Never an email in the repo or the database. Anyone else is refused here, even if Cloudflare's own list were opened to everyone by mistake.
 * - A note counts for 5 minutes, and not at all if that person signed out everywhere after it was made.
 * - `/admin` asks for a note of its own (`ACCESS_ADMIN_AUD`; his card "Yes, add it", Dec 30 2026) beside the sign-in here: `adminOk`. Cloudflare lets only Daston's Google account through, for an hour.
 * - Signing out on a browser that came in this way also ends Cloudflare's sign-in (`wayOut`), or the next tap would walk straight back in.
 * - The Google button leads to a second door, `/login/google` (`FRIENDS`), which Cloudflare opens to anyone with a Google account: who comes in is decided here, by Google's own id and the invite, exactly as before (`callbackCf` in src/google.ts). It opens nothing private: when the email is Daston's or Deanna's, it only sends them on to `/login/cf`, where Cloudflare checks its list of two. Switch `jobs_settings` `access_google`: off, `try` (only a browser holding one of Daston's invites) or `on`; its door is `ACCESS_GOOGLE_AUD`. Nobody types an email.
 * The old ways in (src/homelink.ts, src/passkey.ts) stay until this one is proven on their iPhones.
 */
import { knownHere, sha256Hex, startSession, userById, type UserId } from "./auth";
import { backTo, SITE } from "./google";
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { readSigned } from "./signed";

export const DOOR = "/login/cf", FRIENDS = "/login/google";
const FRESH_S = 300, MARK = "__Host-cf", now = () => Math.floor(Date.now() / 1000);
export const mark = (v: string, age: number) => `${MARK}=${v}; Max-Age=${age}; Path=/; HttpOnly; Secure; SameSite=Lax`;
const team = (env: Env) => (/^[a-z0-9][a-z0-9-]{0,62}$/.test(env.ACCESS_TEAM ?? "") ? `https://${env.ACCESS_TEAM}.cloudflareaccess.com` : null);
const AUD = /^[0-9a-f]{64}$/;

/** off, try or on. Off whenever anything it needs is missing. */
export async function accessMode(env: Env): Promise<"off" | "try" | "on"> {
  if (!team(env) || !AUD.test(env.ACCESS_AUD ?? "")) return "off";
  const s = await getSetting(env, "access"); return s === "try" || s === "on" ? s : "off";
}

/** The Google button's way through Cloudflare: off, try or on. */
export async function googleMode(env: Env): Promise<"off" | "try" | "on"> {
  if (!team(env) || !AUD.test(env.ACCESS_GOOGLE_AUD ?? "")) return "off";
  const s = await getSetting(env, "access_google"); return s === "try" || s === "on" ? s : "off";
}

/** Whether this person has come in through Cloudflare and still can by the Google button, which is all they need instead of a password. */
export async function cameThrough(env: Env, who: UserId | string): Promise<boolean> {
  const [door, button, used] = await Promise.all([accessMode(env), googleMode(env), getSetting(env, `access_used:${who}`)]); return door !== "off" && button === "on" && Number(used) > 0;
}

/** Cloudflare's note on this request, checked in full: signature, our team, this door, its age, and that it is about a person. Throws on anything that isn't right. */
export async function readPass(req: Request, env: Env, aud: string | undefined, fetcher: typeof fetch = fetch, t = now()): Promise<{ email: string; at: number }> {
  const from = team(env), note = req.headers.get("cf-access-jwt-assertion"); if (!from || !AUD.test(aud ?? "")) throw new Error("not set up"); if (!note) throw new Error("no note");
  const c = await readSigned(note, `${from}/cdn-cgi/access/certs`, fetcher);
  if (c.iss !== from) throw new Error("from another team");
  if (!(Array.isArray(c.aud) ? c.aud : [c.aud]).includes(aud)) throw new Error("meant for another door");
  if (c.type !== "app") throw new Error("not a note for an app");
  if (typeof c.exp !== "number" || typeof c.iat !== "number" || c.exp <= t - 60 || c.iat > t + 60 || (typeof c.nbf === "number" && c.nbf > t + 60)) throw new Error("too old, or from the future");
  if (typeof c.email !== "string" || !c.email.includes("@") || c.email.length > 320 || typeof c.sub !== "string" || !c.sub || c.common_name) throw new Error("names nobody"); // a program's key has no email
  return { email: c.email.trim().toLowerCase(), at: c.iat };
}
/** Who came through the Google button's door: the email on Cloudflare's note, and Google's own id and name, which the note leaves out and Cloudflare tells whoever holds it. Throws on anything that isn't right. */
export async function readGoogle(req: Request, env: Env, fetcher: typeof fetch = fetch): Promise<{ email: string; sub: string; name: string }> {
  const p = await readPass(req, env, env.ACCESS_GOOGLE_AUD, fetcher); if (p.at < now() - FRESH_S) throw new Error("made too long ago");
  const r = await fetcher(`${team(env)}/cdn-cgi/access/get-identity`, { headers: { cookie: `CF_Authorization=${req.headers.get("cf-access-jwt-assertion")}` }, redirect: "manual", signal: AbortSignal.timeout(10_000) }); if (!r.ok) throw new Error(`Cloudflare didn't say who it is: ${r.status}`);
  const c = (await r.json()) as { id?: unknown; name?: unknown; email?: unknown; idp?: { type?: unknown } } | null;
  if (c?.idp?.type !== "google") throw new Error("not signed in with Google"); // any other id could be a number someone else has at Google
  if (typeof c.email !== "string" || c.email.trim().toLowerCase() !== p.email) throw new Error("two different people");
  if (typeof c.id !== "string" || !/^\d{5,255}$/.test(c.id)) throw new Error("without Google's id");
  return { email: p.email, sub: c.id, name: typeof c.name === "string" ? c.name : "" };
}
/** Which of the two an email belongs to, or null. */
export async function whose(env: Env, email: string): Promise<UserId | null> {
  const raw = await getSetting(env, "access_people"), id = await sha256Hex(email);
  let list: Record<string, unknown> = {}; try { list = JSON.parse(raw); } catch { console.error("the list of who Cloudflare sign-in is for could not be read"); }
  return (list && typeof list === "object" && Object.hasOwn(list, id) && userById(String(list[id]))?.id) || null;
}

const go = (to: string, cookies: string[] = []) => new Response(null, { status: 302, headers: [["location", to], ["cache-control", "no-store"], ["referrer-policy", "no-referrer"], ...cookies.map((c): [string, string] => ["set-cookie", c])] });
/** `/login/cf`: Cloudflare has let this person through. Null = the door doesn't exist. One answer for every kind of failure; the reason is in the logs, without the email. */
export async function accessDoor(req: Request, env: Env, url: URL, fetcher: typeof fetch = fetch): Promise<Response | null> {
  if (url.pathname !== DOOR || (req.method !== "GET" && req.method !== "HEAD") || (await accessMode(env)) === "off") return null;
  if (req.method === "HEAD") return go("/login"); // looking isn't signing in
  try {
    const p = await readPass(req, env, env.ACCESS_AUD, fetcher); if (p.at < now() - FRESH_S) throw new Error("made too long ago");
    const who = await whose(env, p.email); if (!who) throw new Error("not one of the two");
    const cookies = await startSession(req, env, "home", who, { access: p.at }); if (!cookies) throw new Error("signed out everywhere since");
    await env.DB.prepare("INSERT INTO jobs_settings (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = ?2").bind(`access_used:${who}`, String(now())).run(); await knownHere(req, env, who);
    return go(backTo(url.searchParams.get("back")), [mark("1", 86400 * 180), ...cookies]);
  } catch (e) { console.warn("Cloudflare sign-in not finished:", e); return go("/login#fail-page"); }
}

/** Whether `/admin` may open: Cloudflare's own check for that page, once it is set up, on top of being signed in here. Closed when Cloudflare's keys can't be read. */
export async function adminOk(req: Request, env: Env, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (env.ACCESS_ADMIN_AUD === undefined || env.TEST_COPY === "1") return true; // a test copy has no Cloudflare in front of it
  try { return (await whose(env, (await readPass(req, env, env.ACCESS_ADMIN_AUD, fetcher)).email)) === "daston"; } catch (e) { console.warn("/admin stayed closed:", e); return false; }
}

/** Where signing out leads, and the cookies that go with it. Through Cloudflare for a browser that came in that way. */
export function wayOut(req: Request, env: Env): { to: string; cookies: string[] } {
  const from = team(env); if (!from || !(req.headers.get("cookie") ?? "").split("; ").includes(`${MARK}=1`)) return { to: "/login", cookies: [] };
  return { to: `${from}/cdn-cgi/access/logout?returnTo=${encodeURIComponent(`https://${SITE}/login`)}`, cookies: [mark("", 0)] };
}
