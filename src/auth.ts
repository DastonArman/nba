const enc = new TextEncoder();
const COOKIE = "nbakb";
const MAX_AGE = 60 * 60 * 24 * 30;

async function hmac(secret: string, msg: string): Promise<string> {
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

/** Two people use the site. The cookie carries the user id: `uid.exp.sig`, signed over `uid.exp`. */
export const USERS = [
  { id: "daston", name: "Daston", team: "Rockets" },
  { id: "deanna", name: "Deanna", team: "Warriors" },
] as const;
export type UserId = (typeof USERS)[number]["id"];
export const userById = (id: string) => USERS.find((u) => u.id === id) ?? null;

export async function makeSessionCookie(secret: string, uid: string = "daston"): Promise<string> {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE), body = `${uid}.${exp}`;
  return `${COOKIE}=${body}.${await hmac(secret, body)}; Max-Age=${MAX_AGE}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}
/** Local http (wrangler dev) drops Secure cookies in some browsers; tests pass local=true. */
export const clearCookie = () => `${COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`;

export async function sessionUser(req: Request, secret: string): Promise<(typeof USERS)[number] | null> {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`));
  if (!m) return null;
  const [uid, exp, sig] = m[1].split(".");
  if (!uid || !exp || !sig || Number(exp) < Date.now() / 1000) return null;
  if (!safeEqual(sig, await hmac(secret, `${uid}.${exp}`))) return null;
  return userById(uid);
}
export const hasSession = async (req: Request, secret: string) => (await sessionUser(req, secret)) !== null;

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
  env.DB.prepare("CREATE TABLE IF NOT EXISTS login_attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, uid TEXT NOT NULL, ok INTEGER NOT NULL)"),
]);
export async function setPassword(env: Db, uid: string, pw: string): Promise<void> {
  if (!userById(uid)) throw new Error("unknown user");
  if (pw.length < 8 || pw.length > 200) throw new Error("password must be 8-200 characters");
  await ensureUsers(env);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  await env.DB.prepare("INSERT OR REPLACE INTO chat_users (id, salt, hash, updated_at) VALUES (?,?,?,?)").bind(uid, salt, await pbkdf2(pw, salt), Math.floor(Date.now() / 1000)).run();
}
/** Returns the user id when the password is right. Daston can also still use the old shared APP_PASSWORD until his own is set (bootstrap). 8 failures in 15 min lock that user out. */
export async function checkLogin(env: Db & { APP_PASSWORD?: string }, uid: string, pw: string): Promise<{ ok: boolean; reason?: string }> {
  if (!userById(uid)) return { ok: false, reason: "Wrong name or password." };
  await ensureUsers(env);
  const now = Math.floor(Date.now() / 1000);
  const bad = (await env.DB.prepare("SELECT COUNT(*) n FROM login_attempts WHERE uid = ? AND ok = 0 AND at > ?").bind(uid, now - 900).first<{ n: number }>())?.n ?? 0;
  if (bad >= 8) return { ok: false, reason: "Too many tries. Wait 15 minutes." };
  const row = await env.DB.prepare("SELECT salt, hash FROM chat_users WHERE id = ?").bind(uid).first<{ salt: string; hash: string }>();
  let ok = false;
  if (row) ok = safeEqual(await pbkdf2(pw, row.salt), row.hash);
  else if (uid === "daston" && env.APP_PASSWORD) ok = safeEqual(pw, env.APP_PASSWORD); // bootstrap only; Deanna has no password until Daston sets one
  await env.DB.prepare("INSERT INTO login_attempts (at, uid, ok) VALUES (?,?,?)").bind(now, uid, ok ? 1 : 0).run();
  if (ok) await env.DB.prepare("DELETE FROM login_attempts WHERE at < ?").bind(now - 86400).run();
  return ok ? { ok } : { ok, reason: "Wrong name or password." };
}
export const hasPassword = async (env: Db, uid: string) => { await ensureUsers(env); return !!(await env.DB.prepare("SELECT 1 x FROM chat_users WHERE id = ?").bind(uid).first()); };
