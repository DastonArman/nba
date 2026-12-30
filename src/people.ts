/**
 * Friends' accounts: who has one, who is waiting, and the links that let someone in. Daston and Deanna are not here: they are the fixed list in src/auth.ts.
 *
 * His rules (Dec 29 2026): only people he lets in ("someone can't give a bot and like get 1 million different accounts"), one link he can send to one person or a group chat, and what a friend taps is their own.
 * Off until jobs_settings `accounts` = "on" (`accountsOn`): until then nobody can sign in with Google and asking stays open to everyone, as before.
 *   "try" is for one real sign-in before that: Daston can make links, and Google sign-in exists only for someone who opened one of them (`trying` in src/visitor.ts). Everyone else sees the site as when it is off.
 *
 * - A person is a random id ("v:f:..."), a name and a state. No email is asked for or kept. Google's own id for someone is kept only as a keyed hash, so a copy of the database can't be matched to a Google account.
 * - A link is its id and a signature made with the site's secret, so the database never holds a link that works, and Daston can still send the same one again.
 * - Opening a link uses nothing up: phones open every texted link to draw its picture. A place is taken only when someone has signed in, in one statement that counts the places taken, so 20 at once on a link for 3 lets in 3.
 * - A place stays taken when someone is removed or deletes their account, so an old link never opens again by itself.
 */
import { endAll, hmac, passkeyTables, randomToken, safeEqual } from "./auth";
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { once } from "./once";

/** in = may tap and ask; waiting = signed in, but Daston hasn't let them in; blocked = removed; gone = deleted their own account: only the place it took on a link is left. */
export type State = "in" | "waiting" | "blocked" | "gone";
export interface Person { id: string; name: string; state: State; at: number }
export const MOST_WAITING = 50, WAIT_DAYS = 30, LINK_DAYS = 7, SEATS = { least: 1, usual: 4, most: 10 }, MOST_LINKS = 20;
const DAY = 86400, now = () => Math.floor(Date.now() / 1000);

export const accountsMode = async (env: Env): Promise<"on" | "try" | "off"> => { const v = await getSetting(env, "accounts"); return v === "on" || v === "try" ? v : "off"; };
export const accountsOn = async (env: Env) => (await accountsMode(env)) === "on";
/** Daston's own screens for friends: also there while he tries it out. */
export const friendsPages = async (env: Env) => (await accountsMode(env)) !== "off";
const DDL = [
  "CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, name TEXT NOT NULL, state TEXT NOT NULL CHECK (state IN ('in','waiting','blocked','gone')), invite_id TEXT, created_at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS people_invite ON people (invite_id)",
  "CREATE TABLE IF NOT EXISTS identities (provider TEXT NOT NULL, sub_hash TEXT NOT NULL, person_id TEXT NOT NULL, PRIMARY KEY (provider, sub_hash))",
  "CREATE INDEX IF NOT EXISTS identities_person ON identities (person_id)",
  "CREATE TABLE IF NOT EXISTS invites (id TEXT PRIMARY KEY, seats INTEGER NOT NULL, made_by TEXT NOT NULL, made_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, cancelled_at INTEGER)",
];
export const peopleTables = (env: Pick<Env, "DB">) => once(env.DB, "people", () => env.DB.batch(DDL.map((d) => env.DB.prepare(d))));

/** A name as someone's Google account gives it: one line, at most 40 characters. Always escape it on a page. */
export const cleanName = (s: unknown) => [...String(s ?? "").normalize("NFC").replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim()].slice(0, 40).join("").trim() || "Someone";
const FIELDS = "id, name, state, created_at at";
export const personById = async (env: Env, id: string) => { await peopleTables(env); return env.DB.prepare(`SELECT ${FIELDS} FROM people WHERE id = ?`).bind(id).first<Person>(); };

// ---- links ----
const LINK = /^([\w-]{11})([\w-]{32})$/;
const linkSig = async (secret: string, id: string) => (await hmac(secret, `invite:${id}`)).slice(0, 32);
export const linkPath = async (secret: string, id: string) => `/join/${id}${await linkSig(secret, id)}`;
/** The id in a link's code, or null when the code wasn't made here. */
export async function linkId(secret: string, code: string): Promise<string | null> { const m = LINK.exec(code); return m && safeEqual(m[2], await linkSig(secret, m[1])) ? m[1] : null; }
export interface Link { id: string; seats: number; taken: number; expires_at: number }
const TAKEN = "(SELECT COUNT(*) FROM people WHERE invite_id = i.id)";
/** ok = there is room; full = every place is taken; ended = too old, stopped, or never a real link. */
export async function linkState(env: Env, id: string | null, t = now()): Promise<"ok" | "full" | "ended"> {
  if (!id) return "ended"; await peopleTables(env);
  const r = await env.DB.prepare(`SELECT i.seats, ${TAKEN} taken FROM invites i WHERE i.id = ? AND i.cancelled_at IS NULL AND i.expires_at > ?`).bind(id, t).first<{ seats: number; taken: number }>();
  return !r ? "ended" : r.taken < r.seats ? "ok" : "full";
}
/** A new link's id, or null when there are already too many open ones. */
export async function makeLink(env: Env, by: string, seats: unknown, t = now()): Promise<string | null> {
  const n = Number(seats); if (!Number.isInteger(n) || n < SEATS.least || n > SEATS.most) return null;
  await peopleTables(env); const id = randomToken(8);
  const r = await env.DB.prepare(`INSERT INTO invites (id, seats, made_by, made_at, expires_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM invites WHERE cancelled_at IS NULL AND expires_at > ?4) < ${MOST_LINKS}`).bind(id, n, by, t, t + LINK_DAYS * DAY).run();
  return r.meta.changes ? id : null;
}
/** Links someone could still use, newest first. */
export async function openLinks(env: Env, t = now()): Promise<Link[]> {
  await peopleTables(env);
  return (await env.DB.prepare(`SELECT * FROM (SELECT i.id, i.seats, i.expires_at, i.made_at, ${TAKEN} taken FROM invites i WHERE i.cancelled_at IS NULL AND i.expires_at > ?) WHERE taken < seats ORDER BY made_at DESC, id`).bind(t).all<Link>()).results;
}
export const stopLink = async (env: Env, id: string) => { await peopleTables(env); await env.DB.prepare("UPDATE invites SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL").bind(now(), id).run(); };

// ---- coming in ----
/** Room on link ?1 at time ?2, as part of the statement that takes the place. */
const ROOM = `EXISTS (SELECT 1 FROM invites i WHERE i.id = ?1 AND i.cancelled_at IS NULL AND i.expires_at > ?2 AND ${TAKEN} < i.seats)`;
const byIdentity = (env: Env, provider: string, sub: string) => env.DB.prepare("SELECT p.id, p.name, p.state, p.created_at at FROM identities d JOIN people p ON p.id = d.person_id WHERE d.provider = ? AND d.sub_hash = ?").bind(provider, sub).first<Person>();
/** Google's id for someone, as it is kept: a keyed hash. */
export const subHash = (env: Pick<Env, "SESSION_SECRET">, provider: string, sub: string) => hmac(env.SESSION_SECRET, `identity:${provider}:${sub}`);
/** Not a Google account that opens Daston's or Deanna's: checked in the statement that makes a friend. */
const NOT_HOME = (hash: string) => `NOT EXISTS (SELECT 1 FROM home_links WHERE sub_hash = ${hash})`;
/** Whoever just proved who they are: known, let in by the link, put on the waiting list, or null when that list is full or there is none (`queue` false, while it is only being tried). A known person needs no link. */
export async function enter(env: Env, who: { provider: string; sub: string; name: string }, link: string | null, t = now(), queue = true): Promise<Person | null> {
  await Promise.all([peopleTables(env), passkeyTables(env)]); await forget(env, t);
  const sub = await subHash(env, who.provider, who.sub), name = cleanName(who.name);
  for (let i = 0; i < 2; i++) {
    const had = await byIdentity(env, who.provider, sub);
    if (had) {
      if (had.state !== "waiting" || !link) return had;
      const r = await env.DB.prepare(`UPDATE people SET state = 'in', invite_id = ?1 WHERE id = ?3 AND state = 'waiting' AND ${ROOM}`).bind(link, t, had.id).run();
      return { ...had, state: r.meta.changes ? "in" : "waiting" };
    }
    const id = `v:f:${randomToken(12)}`, own = "INSERT INTO identities (provider, sub_hash, person_id) SELECT ?1, ?2, id FROM people WHERE id = ?3";
    try { // the person and their identity are saved together or not at all: the same person signing in twice at once is one person, and the second one finds the first
      if (link) await env.DB.batch([env.DB.prepare(`INSERT INTO people (id, name, state, invite_id, created_at) SELECT ?3, ?4, 'in', ?1, ?2 WHERE ${ROOM} AND ${NOT_HOME("?5")}`).bind(link, t, id, name, sub), env.DB.prepare(own).bind(who.provider, sub, id)]);
      let p = await personById(env, id); if (p || !queue) return p;
      await env.DB.batch([env.DB.prepare(`INSERT INTO people (id, name, state, created_at) SELECT ?1, ?2, 'waiting', ?3 WHERE (SELECT COUNT(*) FROM people WHERE state = 'waiting') < ${MOST_WAITING} AND ${NOT_HOME("?4")}`).bind(id, name, t, sub), env.DB.prepare(own).bind(who.provider, sub, id)]);
      p = await personById(env, id); return p;
    } catch (e) { if (i || !/UNIQUE/i.test(String(e))) throw e; }
  }
  return null;
}
/** Someone who waited a month without an answer is forgotten: they can ask again. */
async function forget(env: Env, t: number): Promise<void> {
  const old = "SELECT id FROM people WHERE state = 'waiting' AND created_at < ?";
  if (!(await env.DB.prepare(`${old} LIMIT 1`).bind(t - WAIT_DAYS * DAY).first())) return;
  await env.DB.batch([`DELETE FROM identities WHERE person_id IN (${old})`, "DELETE FROM people WHERE state = 'waiting' AND created_at < ?"].map((q) => env.DB.prepare(q).bind(t - WAIT_DAYS * DAY)));
}

// ---- what Daston sees and does ----
export interface Friend extends Person { /** questions asked, ever and in the last 7 days */ asked: number; week: number }
export async function everyone(env: Env, t = now()): Promise<Friend[]> {
  await peopleTables(env); await forget(env, t);
  const [p, q] = await Promise.all([env.DB.prepare(`SELECT ${FIELDS} FROM people WHERE state != 'gone' ORDER BY created_at DESC, id`).all<Person>(),
    env.DB.prepare("SELECT user_id, COUNT(*) asked, SUM(at > ?) week FROM chat_runs WHERE user_id LIKE 'v:f:%' GROUP BY user_id").bind(t - 7 * DAY).all<{ user_id: string; asked: number; week: number }>().then((r) => r.results, notYet)]);
  const n = new Map(q.map((x) => [x.user_id, x])); return p.results.map((x) => ({ ...x, asked: n.get(x.id)?.asked ?? 0, week: n.get(x.id)?.week ?? 0 }));
}
/** A table that isn't there yet holds nothing. Anything else is a real failure. */
const notYet = (e: unknown): never[] => { if (/no such table/.test(String(e))) return []; throw e; };
/** Names of the people waiting, the newest first. */
export const waiting = async (env: Env): Promise<string[]> => { await peopleTables(env); return (await env.DB.prepare("SELECT name FROM people WHERE state = 'waiting' AND created_at > ? ORDER BY created_at DESC").bind(now() - WAIT_DAYS * DAY).all<{ name: string }>()).results.map((r) => r.name); };
/** From waiting, or back after being removed. */
export const letIn = async (env: Env, id: string) => { await peopleTables(env); return (await env.DB.prepare("UPDATE people SET state = 'in' WHERE id = ? AND state IN ('waiting','blocked')").bind(id).run()).meta.changes > 0; };
/** Turned down, or removed: signed out everywhere in the same step, and the same Google account can't come back by a link. */
export async function block(env: Env, id: string): Promise<boolean> {
  await peopleTables(env); const r = await env.DB.prepare("UPDATE people SET state = 'blocked' WHERE id = ? AND state IN ('waiting','in')").bind(id).run();
  await endAll(env, "friend", id); return r.meta.changes > 0;
}
export const questionsOf = (env: Env, id: string) => env.DB.prepare("SELECT question, at FROM chat_runs WHERE user_id = ? AND user_id LIKE 'v:f:%' ORDER BY id DESC LIMIT 200").bind(id).all<{ question: string; at: number }>().then((r) => r.results, notYet);

/** Clears every table that holds something of a friend's. `whose` picks the people, in SQL. The shared cards go first: they are found through the questions. */
const clearing = (whose: string) => [`DELETE FROM share_cards WHERE run IN (SELECT id FROM chat_runs WHERE user_id ${whose})`, `DELETE FROM chat_runs WHERE user_id ${whose}`, `DELETE FROM game_taps WHERE who ${whose}`, `DELETE FROM visitor_asks WHERE who ${whose}`];
/** Someone deleting their own account: questions, answers, marks and sign-ins go, and the name and Google's id with them. What is left says only that a place on a link was used. The nightly backups keep a copy until they are thrown away (guard/README.md). */
export async function erase(env: Env, id: string): Promise<void> {
  if (!id.startsWith("v:f:")) throw new Error("not a friend's account");
  await peopleTables(env); await endAll(env, "friend", id);
  for (const q of clearing("= ?")) await env.DB.prepare(q).bind(id).run().catch(notYet);
  // Google's id goes only with the account: someone Daston removes at that very moment stays known, so they can't come back as a new person
  await env.DB.batch([env.DB.prepare("UPDATE people SET state = 'gone', name = '' WHERE id = ? AND state IN ('in','waiting')").bind(id), env.DB.prepare("DELETE FROM identities WHERE person_id = ?1 AND EXISTS (SELECT 1 FROM people WHERE id = ?1 AND state = 'gone')").bind(id)]);
}
/** Cron: what was still on its way when an account was deleted, such as an answer that finished a moment later, goes too. */
export async function sweepGone(env: Env): Promise<number> {
  await peopleTables(env); if (!(await env.DB.prepare("SELECT 1 FROM people WHERE state = 'gone' LIMIT 1").first())) return 0;
  let n = 0; for (const q of clearing("IN (SELECT id FROM people WHERE state = 'gone')")) n += await env.DB.prepare(q).run().then((r) => r.meta.changes, (e) => notYet(e).length);
  return n;
}
