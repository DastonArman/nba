import { once } from "./once";
const enc = new TextEncoder();
const COOKIE = "nbakb";
const MAX_AGE = 86400 * 180, OLD_AGE = 86400 * 30, RENEW_AFTER = 86400; // seconds

export async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Signature in a shared answer's link. "share:" keeps it apart from the login cookie, which signs `uid.exp`. */
export const shareSig = async (secret: string, runId: number) => (await hmac(secret, `share:${runId}`)).slice(0, 32);

/** Two people can sign in. The cookie is `uid.exp.issued.sig`, signed over everything before the sig. Ones from before Dec 27 2026 have no `issued` and lasted 30 days. */
export const USERS = [
  { id: "daston", name: "Daston", team: "Rockets" },
  { id: "deanna", name: "Deanna", team: "Warriors" },
] as const;
export type UserId = (typeof USERS)[number]["id"];
export const userById = (id: string) => USERS.find((u) => u.id === id) ?? null;

export async function makeSessionCookie(secret: string, uid: string = "daston"): Promise<string> {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE), body = `${uid}.${exp}.${Math.floor(Date.now() / 1000)}`;
  return `${COOKIE}=${body}.${await hmac(secret, body)}; Max-Age=${MAX_AGE}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}
/** Local http (wrangler dev) drops Secure cookies in some browsers; tests pass local=true. */
export const clearCookie = () => `${COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`;

/** The signed-in person, or null. A session issued before that person's last password change no longer counts. */
export const sessionUser = async (req: Request, env: Db & { SESSION_SECRET: string }) => (await session(req, env))?.user ?? null;
/** A fresh cookie for someone whose sign-in is over a day old, so a person who keeps visiting never has to sign in again. Null = nothing to renew. */
export async function renewed(req: Request, env: Db & { SESSION_SECRET: string }): Promise<string | null> {
  const s = await session(req, env);
  return s && Date.now() / 1000 - s.issued > RENEW_AFTER ? makeSessionCookie(env.SESSION_SECRET, s.user.id) : null;
}
type Session = { user: (typeof USERS)[number]; issued: number } | null;
const asked = new WeakMap<Request, Promise<Session>>();
/** Worked out once per request: the page and the cookie's renewal both ask. */
function session(req: Request, env: Db & { SESSION_SECRET: string }): Promise<Session> {
  let s = asked.get(req); if (!s) asked.set(req, (s = readSession(req, env)));
  return s;
}
async function readSession(req: Request, env: Db & { SESSION_SECRET: string }): Promise<Session> {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`));
  if (!m) return null;
  const part = m[1].split("."), sig = part.pop() ?? "", [uid, exp, at] = part;
  if (part.length < 2 || part.length > 3) return null;
  if (!uid || !exp || !sig || Number(exp) < Date.now() / 1000) return null;
  if (!safeEqual(sig, await hmac(env.SESSION_SECRET, part.join(".")))) return null;
  await once(env.DB, "chat_users", () => ensureUsers(env));
  const pw = await env.DB.prepare("SELECT updated_at FROM chat_users WHERE id = ?").bind(uid).first<{ updated_at: number }>();
  const issued = at ? Number(at) : Number(exp) - OLD_AGE, user = userById(uid);
  if (!user || !(issued >= (pw?.updated_at ?? 0))) return null;
  return { user, issued };
}
export const hasSession = async (req: Request, env: Db & { SESSION_SECRET: string }) => (await sessionUser(req, env)) !== null;

// ---- passwords: PBKDF2-SHA256 (Workers cap iterations at 100k), per-user random salt, stored in D1 ----
const ITER = 100_000;
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function pbkdf2(pw: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: ITER }, key, 256));
}
interface Db { DB: D1Database }
const ensureUsers = (env: Db) => env.DB.batch([
  env.DB.prepare("CREATE TABLE IF NOT EXISTS chat_users (id TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, updated_at INTEGER NOT NULL)"),
  env.DB.prepare("CREATE TABLE IF NOT EXISTS auth_tries (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT NOT NULL, net TEXT NOT NULL, ok INTEGER NOT NULL DEFAULT 0)"),
  env.DB.prepare("CREATE INDEX IF NOT EXISTS auth_tries_who ON auth_tries (who, at)"),
]);

// ---- password tries: counted per person AND connection, so a stranger's guesses never lock the real person out ----
const WINDOW_S = 900, PER_NET = 8, PER_PERSON = 60, KEEP_S = 90 * 86400;
export const TOO_MANY = "Too many tries. Wait 15 minutes.";
/** The caller's network, stored only as a keyed hash. An IPv6 caller owns a whole /64, so that is the unit. */
export async function network(req: Request, secret: string): Promise<string> {
  let ip = req.headers.get("cf-connecting-ip") ?? "none";
  if (ip.includes(":")) {
    const [head, tail] = ip.toLowerCase().split("::"), h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
    ip = [...h, ...(tail === undefined ? [] : Array(Math.max(0, 8 - h.length - t.length)).fill("0")), ...t].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
  }
  return (await hmac(secret, `net:${ip}`)).slice(0, 24);
}
/** Books one try BEFORE the password is checked, in one statement, so parallel guesses cannot slip past the limit.
 *  Also a total per person across all networks, which a network that signed in before (last 90 days) is exempt from. Null = refused. */
export async function startTry(env: Db & { SESSION_SECRET: string }, req: Request, who: string): Promise<number | null> {
  await ensureUsers(env);
  const now = Math.floor(Date.now() / 1000), net = await network(req, env.SESSION_SECRET), since = now - WINDOW_S;
  const r = await env.DB.prepare(`INSERT INTO auth_tries (at, who, net) SELECT ?1, ?2, ?3
    WHERE (SELECT COUNT(*) FROM auth_tries WHERE who = ?2 AND at > ?4 AND net = ?3 AND ok = 0) < ${PER_NET}
      AND ((SELECT COUNT(*) FROM auth_tries WHERE who = ?2 AND at > ?4 AND ok = 0) < ${PER_PERSON}
        OR EXISTS (SELECT 1 FROM auth_tries WHERE who = ?2 AND at > ?5 AND net = ?3 AND ok = 1))`).bind(now, who, net, since, now - KEEP_S).run();
  return r.meta.changes ? r.meta.last_row_id : null;
}
export const tryWorked = (env: Db, id: number) => env.DB.batch([
  env.DB.prepare("UPDATE auth_tries SET ok = 1 WHERE id = ?").bind(id),
  env.DB.prepare("DELETE FROM auth_tries WHERE at < ?").bind(Math.floor(Date.now() / 1000) - KEEP_S),
]);
export async function setPassword(env: Db, uid: string, pw: string): Promise<void> {
  if (!userById(uid)) throw new Error("unknown user");
  if (pw.length < 8 || pw.length > 200) throw new Error("password must be 8-200 characters");
  await ensureUsers(env);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  await env.DB.prepare("INSERT OR REPLACE INTO chat_users (id, salt, hash, updated_at) VALUES (?,?,?,?)").bind(uid, salt, await pbkdf2(pw, salt), Math.floor(Date.now() / 1000)).run();
}
/** Checks one sign-in. Daston can also still use the old shared APP_PASSWORD until his own is set (bootstrap). */
export async function checkLogin(env: Db & { APP_PASSWORD?: string; SESSION_SECRET: string }, req: Request, uid: string, pw: string): Promise<{ ok: boolean; reason?: string }> {
  if (!userById(uid)) return { ok: false, reason: "Wrong name or password." };
  const id = await startTry(env, req, uid);
  if (id === null) return { ok: false, reason: TOO_MANY };
  const row = await env.DB.prepare("SELECT salt, hash FROM chat_users WHERE id = ?").bind(uid).first<{ salt: string; hash: string }>();
  let ok = false;
  if (row) ok = safeEqual(await pbkdf2(pw, row.salt), row.hash);
  else if (uid === "daston" && env.APP_PASSWORD) ok = safeEqual(pw, env.APP_PASSWORD); // bootstrap only; Deanna has no password until Daston sets one
  if (!ok) return { ok, reason: "Wrong name or password." };
  await tryWorked(env, id);
  return { ok };
}
export const hasPassword = async (env: Db, uid: string) => { await ensureUsers(env); return !!(await env.DB.prepare("SELECT 1 x FROM chat_users WHERE id = ?").bind(uid).first()); };
