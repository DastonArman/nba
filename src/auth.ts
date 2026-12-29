import { safeEqual } from "../stats/src/safe";
import { once } from "./once";
const enc = new TextEncoder();
const MAX_AGE = 86400 * 180, RENEW_AFTER = 86400; // seconds

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
interface Db { DB: D1Database }
type Secrets = Db & { SESSION_SECRET: string };

export async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return hex(sig);
}

export { safeEqual };

/** Signature in a shared answer's link. "share:" keeps it apart from everything else signed with the same secret. */
export const shareSig = async (secret: string, runId: number) => (await hmac(secret, `share:${runId}`)).slice(0, 32);

/** The two people who live here. Everyone else is a visitor. */
export const USERS = [
  { id: "daston", name: "Daston", team: "Rockets" },
  { id: "deanna", name: "Deanna", team: "Warriors" },
] as const;
export type UserId = (typeof USERS)[number]["id"];
export const userById = (id: string) => USERS.find((u) => u.id === id) ?? null;

const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const randomToken = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
export const sha256Hex = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

/**
 * Sign-ins. The cookie holds only a random token; the `sessions` table holds its hash, so signing out or a new password ends a copied cookie too, and a copy of the database opens nothing.
 * Two kinds that never mix: "home" is Daston and Deanna, "friend" a friend with an account. Each has its own cookie and its own reader, so a friend's sign-in can't open a private page.
 * "__Host-" makes the browser refuse the cookie from any other address, a subdomain included.
 */
export type Kind = "home" | "friend";
const COOKIES: Record<Kind, string> = { home: "__Host-lion", friend: "__Host-friend" };
const cookie = (name: string, value: string, age: number) => `${name}=${value}; Max-Age=${age}; Path=/; HttpOnly; Secure; SameSite=Lax`;
const tokenIn = (req: Request, kind: Kind) => (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${COOKIES[kind]}=([A-Za-z0-9_-]{43})(?:;|$)`))?.[1] ?? null;
const table = (env: Db) => once(env.DB, "sessions", () => env.DB.batch([
  env.DB.prepare("CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, kind TEXT NOT NULL, who TEXT NOT NULL, made_at INTEGER NOT NULL, seen_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, device TEXT)"),
  env.DB.prepare("CREATE INDEX IF NOT EXISTS sessions_who ON sessions (kind, who)"),
]));
const now = () => Math.floor(Date.now() / 1000);
/** Whatever this browser was signed in to, over. Returns the cookies that forget it. An old cookie (below) is written down as spent, `spent` being when. */
export async function endSession(req: Request, env: Secrets, spent = 0): Promise<string[]> {
  const had = (["home", "friend"] as const).flatMap((k) => tokenIn(req, k) ?? []);
  if (had.length) { await table(env); for (const t of had) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256Hex(t)).run(); }
  const old = await oldCookie(req, env);
  if (old) { await table(env); await env.DB.prepare("INSERT INTO sessions (id, kind, who, made_at, seen_at, expires_at) VALUES (?1,'old',?2,?3,?3,?4) ON CONFLICT (id) DO UPDATE SET made_at = MIN(made_at, excluded.made_at)").bind(await sha256Hex(old.raw), old.uid, spent, OLD_UNTIL).run(); }
  return [COOKIES.home, COOKIES.friend, OLD].map((n) => cookie(n, "", 0));
}
/** "iPhone" or "Mac", for the list of places someone is signed in. Only this word is kept: never an address, a place or the browser's full name. */
export const deviceOf = (req: Request) => { const u = req.headers.get("user-agent") ?? ""; return ["iPhone", "iPad", "Android", "Mac", "Windows"].find((d) => u.includes(d)) ?? null; };
/** What a sign-in rested on: the password's hash, or a Face ID key. */
export type Proof = { hash: string } | { key: string };
const FRIEND_PLACES = 20; // a friend's newest sign-ins that are kept
/** Signs this browser in. Returns every cookie to set: the new one, and the ones that forget who was signed in before.
 *  With `proof`, only if that password or key still counts at that very moment, checked in the statement that saves it: null when it was changed or removed meanwhile. */
export async function startSession(req: Request, env: Secrets, kind: Kind, who: string): Promise<string[]>;
export async function startSession(req: Request, env: Secrets, kind: Kind, who: string, proof: Proof): Promise<string[] | null>;
export async function startSession(req: Request, env: Secrets, kind: Kind, who: string, proof?: Proof): Promise<string[] | null> {
  if (kind === "home" && !userById(who)) throw new Error("unknown user");
  const forget = await endSession(req, env, now()), token = randomToken(), t = now(); await table(env);
  const id = await sha256Hex(token), still = !proof ? "" : "hash" in proof ? " WHERE EXISTS (SELECT 1 FROM chat_users WHERE id = ?3 AND hash = ?7)" : " WHERE EXISTS (SELECT 1 FROM passkeys WHERE who = ?3 AND id = ?7)";
  const [made] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO sessions (id, kind, who, made_at, seen_at, expires_at, device) SELECT ?1,?2,?3,?4,?4,?5,?6${still}`).bind(id, kind, who, t, t + MAX_AGE, deviceOf(req), ...(proof ? ["hash" in proof ? proof.hash : proof.key] : [])),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(t),
    ...(kind === "friend" ? [env.DB.prepare(`DELETE FROM sessions WHERE kind = 'friend' AND who = ?1 AND id NOT IN (SELECT id FROM sessions WHERE kind = 'friend' AND who = ?1 ORDER BY (id = ?2) DESC, seen_at DESC LIMIT ${FRIEND_PLACES})`).bind(who, id)] : []),
  ]);
  if (!made.meta.changes) return null;
  return [...forget.filter((c) => !c.startsWith(`${COOKIES[kind]}=`)), cookie(COOKIES[kind], token, MAX_AGE)];
}
/** Ends every sign-in of one person, on every device. */
export const endAll = async (env: Db, kind: Kind, who: string) => { await table(env); await env.DB.prepare("DELETE FROM sessions WHERE kind = ? AND who = ?").bind(kind, who).run(); };

/** Where someone is signed in, this browser first, then the last used. `ref` names one to `endOne`; it is part of the hash and opens nothing. `seen` moves about once a day. */
export interface SignIn { ref: string; device: string | null; made: number; seen: number; here: boolean }
export async function signIns(req: Request, env: Db, kind: Kind, who: string): Promise<SignIn[]> {
  await table(env); const t = tokenIn(req, kind), mine = t ? await sha256Hex(t) : "";
  const r = (await env.DB.prepare("SELECT id, device, made_at, seen_at FROM sessions WHERE kind = ? AND who = ? AND expires_at > ? ORDER BY (id = ?) DESC, seen_at DESC LIMIT 50").bind(kind, who, now(), mine).all<{ id: string; device: string | null; made_at: number; seen_at: number }>()).results;
  return r.map((x) => ({ ref: x.id.slice(0, 16), device: x.device, made: x.made_at, seen: x.seen_at, here: x.id === mine }));
}
/** Ends one of this person's own sign-ins, by its `ref`. False = it isn't theirs, or is gone already. */
export async function endOne(env: Db, kind: Kind, who: string, ref: string): Promise<boolean> {
  if (!/^[0-9a-f]{16}$/.test(ref)) return false;
  await table(env); return (await env.DB.prepare("DELETE FROM sessions WHERE kind = ? AND who = ? AND substr(id, 1, 16) = ?").bind(kind, who, ref).run()).meta.changes > 0;
}
/** Ends every other sign-in of this person, and keeps the one that asks. */
export async function endOthers(req: Request, env: Db, kind: Kind, who: string): Promise<void> {
  await table(env); const t = tokenIn(req, kind);
  await env.DB.prepare("DELETE FROM sessions WHERE kind = ? AND who = ? AND id != ?").bind(kind, who, t ? await sha256Hex(t) : "").run();
}

interface Session { kind: Kind; who: string; seen: number; token: string | null }
const asked = new WeakMap<Request, Partial<Record<Kind, Promise<Session | null>>>>();
/** Worked out once per request: the page, the cookie's renewal and the mark on the page all ask. */
function session(req: Request, env: Secrets, kind: Kind): Promise<Session | null> {
  const had = asked.get(req) ?? {}; asked.set(req, had);
  return (had[kind] ??= readSession(req, env, kind));
}
async function readSession(req: Request, env: Secrets, kind: Kind): Promise<Session | null> {
  const token = tokenIn(req, kind);
  if (!token) return kind === "home" ? oldSession(req, env) : null;
  await Promise.all([table(env), once(env.DB, "chat_users", () => ensureUsers(env))]);
  const r = await env.DB.prepare("SELECT s.who, s.made_at, s.seen_at, u.updated_at FROM sessions s LEFT JOIN chat_users u ON u.id = s.who AND s.kind = 'home' WHERE s.id = ? AND s.kind = ? AND s.expires_at > ?")
    .bind(await sha256Hex(token), kind, now()).first<{ who: string; made_at: number; seen_at: number; updated_at: number | null }>();
  return r && r.made_at >= (r.updated_at ?? 0) ? { kind, who: r.who, seen: r.seen_at, token } : null;
}
/** The cookie from before Dec 29 2026, signed and kept nowhere. It is swapped for a new one on the next visit and then spent, with a minute for requests already on their way, so a copy of it opens nothing. None count after OLD_UNTIL: delete these two functions then. */
const OLD = "nbakb", OLD_UNTIL = Date.UTC(2027, 0, 20) / 1000;
async function oldCookie(req: Request, env: Secrets): Promise<{ raw: string; uid: string; since: number } | null> {
  const m = now() < OLD_UNTIL && (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${OLD}=([^;]+)`));
  if (!m) return null;
  const part = m[1].split("."), sig = part.pop() ?? "", [uid, exp, at] = part;
  if (part.length < 2 || part.length > 3 || !userById(uid) || !(Number(exp) >= now()) || !safeEqual(sig, await hmac(env.SESSION_SECRET, part.join(".")))) return null;
  return { raw: m[1], uid, since: at ? Number(at) : Number(exp) - 86400 * 30 };
}
async function oldSession(req: Request, env: Secrets): Promise<Session | null> {
  const c = await oldCookie(req, env); if (!c) return null;
  await table(env); if (await env.DB.prepare("SELECT 1 FROM sessions WHERE id = ? AND made_at < ?").bind(await sha256Hex(c.raw), now() - 60).first()) return null;
  await once(env.DB, "chat_users", () => ensureUsers(env));
  const pw = await env.DB.prepare("SELECT updated_at FROM chat_users WHERE id = ?").bind(c.uid).first<{ updated_at: number }>();
  return c.since >= (pw?.updated_at ?? 0) ? { kind: "home", who: c.uid, seen: 0, token: null } : null;
}

/** Daston or Deanna, or null. Never a friend. A sign-in from before that person's last password change no longer counts. */
export const sessionUser = async (req: Request, env: Secrets) => { const s = await session(req, env, "home"); return s && userById(s.who); };
/** The id of the friend signed in here, or null. Never Daston or Deanna. Whether the account is still open is for the caller to check. */
export const friendOf = async (req: Request, env: Secrets) => (await session(req, env, "friend"))?.who ?? null;
/** Cookies for someone whose sign-in is over a day old, so a person who keeps visiting never has to sign in again. Empty = nothing to renew. */
export async function renewed(req: Request, env: Secrets): Promise<string[]> {
  const s = (await session(req, env, "home")) ?? (await session(req, env, "friend"));
  if (!s || now() - s.seen < RENEW_AFTER) return [];
  if (s.kind === "home") await env.DB.prepare("INSERT INTO auth_tries (at, who, net, ok) VALUES (?,?,?,1)").bind(now(), s.who, await network(req, env.SESSION_SECRET)).run(); // their network stays a known one, so a stranger's guesses can't keep them out of it (startTry)
  if (!s.token) return startSession(req, env, "home", s.who);
  const r = await env.DB.prepare("UPDATE sessions SET seen_at = ?1, expires_at = ?2 WHERE id = ?3").bind(now(), now() + MAX_AGE, await sha256Hex(s.token)).run();
  return r.meta.changes ? [cookie(COOKIES[s.kind], s.token, MAX_AGE)] : [];
}
/** A mark for whose page this is that says nothing about who. */
export async function whoMark(req: Request, env: Secrets): Promise<string> {
  const s = (await session(req, env, "home")) ?? (await session(req, env, "friend"));
  return s ? (await hmac(env.SESSION_SECRET, `mark:${s.kind}:${s.who}`)).slice(0, 16) : "nobody";
}

// ---- passwords: PBKDF2-SHA256 (Workers cap iterations at 100k), per-user random salt, stored in D1 ----
const ITER = 100_000;
async function pbkdf2(pw: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: ITER }, key, 256));
}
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
  const at = now(), net = await network(req, env.SESSION_SECRET), since = at - WINDOW_S;
  const r = await env.DB.prepare(`INSERT INTO auth_tries (at, who, net) SELECT ?1, ?2, ?3
    WHERE (SELECT COUNT(*) FROM auth_tries WHERE who = ?2 AND at > ?4 AND net = ?3 AND ok = 0) < ${PER_NET}
      AND ((SELECT COUNT(*) FROM auth_tries WHERE who = ?2 AND at > ?4 AND ok = 0) < ${PER_PERSON}
        OR EXISTS (SELECT 1 FROM auth_tries WHERE who = ?2 AND at > ?5 AND net = ?3 AND ok = 1))`).bind(at, who, net, since, at - KEEP_S).run();
  return r.meta.changes ? r.meta.last_row_id : null;
}
export const tryWorked = (env: Db, id: number) => env.DB.batch([
  env.DB.prepare("UPDATE auth_tries SET ok = 1 WHERE id = ?").bind(id),
  env.DB.prepare("DELETE FROM auth_tries WHERE at < ?").bind(Math.floor(Date.now() / 1000) - KEEP_S),
]);
/** Face ID keys and the tries that lead to them (src/passkey.ts). Here because a new password has to end them. */
export const passkeyTables = (env: Db) => once(env.DB, "passkeys", () => env.DB.batch([
  env.DB.prepare("CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, ref TEXT NOT NULL UNIQUE, who TEXT NOT NULL, spki TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, device TEXT, made_at INTEGER NOT NULL, used_at INTEGER)"),
  env.DB.prepare("CREATE INDEX IF NOT EXISTS passkeys_who ON passkeys (who)"),
  env.DB.prepare("CREATE TABLE IF NOT EXISTS passkey_starts (id TEXT PRIMARY KEY, challenge TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('in','add')), who TEXT, net TEXT NOT NULL, at INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0)"),
  env.DB.prepare("CREATE INDEX IF NOT EXISTS passkey_starts_net ON passkey_starts (net, at)"),
  env.DB.prepare("CREATE INDEX IF NOT EXISTS passkey_starts_at ON passkey_starts (at)"),
]));
/** Every Face ID key of one person, and any they are in the middle of adding. */
export async function endPasskeys(env: Db, who: string): Promise<void> { await passkeyTables(env); await env.DB.batch([env.DB.prepare("DELETE FROM passkeys WHERE who = ?").bind(who), env.DB.prepare("DELETE FROM passkey_starts WHERE who = ?").bind(who)]); }
export async function setPassword(env: Db, uid: string, pw: string): Promise<void> {
  if (!userById(uid)) throw new Error("unknown user");
  if (pw.length < 8 || pw.length > 200) throw new Error("password must be 8-200 characters");
  await ensureUsers(env);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  await env.DB.prepare("INSERT OR REPLACE INTO chat_users (id, salt, hash, updated_at) VALUES (?,?,?,?)").bind(uid, salt, await pbkdf2(pw, salt), now()).run();
  await endPasskeys(env, uid); await endAll(env, "home", uid); // whoever else had got in is out, a Face ID key they added included. Keys first: a sign-in that is halfway needs its key to finish
  for (const q of ["UPDATE oauth_tokens SET revoked = 1 WHERE family IN (SELECT family FROM oauth_people WHERE who = ?)", "DELETE FROM oauth_codes WHERE used = 0 AND code_hash IN (SELECT family FROM oauth_people WHERE who = ?)"]) // and the apps they connected
    await env.DB.prepare(q).bind(uid).run().catch((e) => { if (!/no such table/.test(String(e))) throw e; });
}
/** Checks one sign-in, on the sign-in page and where an app is connected. */
export async function checkLogin(env: Secrets, req: Request, uid: string, pw: string): Promise<{ ok: true; hash: string } | { ok: false; reason: string }> {
  if (!userById(uid)) return { ok: false, reason: "Wrong name or password." };
  const id = await startTry(env, req, uid);
  if (id === null) return { ok: false, reason: TOO_MANY };
  const row = await env.DB.prepare("SELECT salt, hash FROM chat_users WHERE id = ?").bind(uid).first<{ salt: string; hash: string }>();
  if (!row || !safeEqual(await pbkdf2(pw, row.salt), row.hash)) return { ok: false, reason: "Wrong name or password." };
  await tryWorked(env, id);
  return { ok: true, hash: row.hash };
}
export const hasPassword = async (env: Db, uid: string) => { await ensureUsers(env); return !!(await env.DB.prepare("SELECT 1 x FROM chat_users WHERE id = ?").bind(uid).first()); };
