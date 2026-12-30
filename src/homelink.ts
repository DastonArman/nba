/**
 * Daston's and Deanna's own Google accounts (his card "Yes, build it", Dec 29 2026: "Google the first time, Face ID after that", no passwords). Which Google account opens whose is one row each in `home_links`: Google's id as the same keyed hash friends have, never an email.
 *
 * - Linking takes two proofs in one browser: Face ID (the password only while there is no Face ID), checked before the trip to Google and written down with it (`link_starts`), then Google itself. On the way back the same person must still be signed in here.
 * - One Google account is one thing: never both of theirs, and never a friend's as well. Both are checked in the statements that save.
 * - Signing in with it is a sign-in like any other, and may set up Face ID for 10 minutes (`offerOf` in src/auth.ts). "Sign out everywhere" ends trips to Google that had begun, but not the link: whoever holds the Google account can come back in.
 * - Google's answer is never taken as fresh proof for anything else: Google doesn't promise it asked for a password again.
 * - The way back when Google is lost, or after a new SESSION_SECRET (which makes every link unreadable; Face ID keys go on working): a one-time code. `node scripts/home-code.mjs daston` makes one; only its hash goes in the database, by hand. One person, one hour, one use, and it is mailed.
 * - A test copy is public and its pretend Google lets anyone be anyone, so there a link opens only in the browser that made it, after the test password (`copyMark`).
 */
import { hmac, knownHere, passkeyTables, sessionUser, sha256Hex, startSession, still, userById, type Proof, type UserId } from "./auth";
import type { Env } from "./ingest";
import { peopleTables, subHash } from "./people";
import { page } from "./ui";

const LINK_S = 600, CODE_S = 3600, COPY = "__Host-copy", now = () => Math.floor(Date.now() / 1000);
const copyMark = (env: Env, who: string) => hmac(env.SESSION_SECRET, `copy-link:${who}`);

/** When someone linked Google, and when it last signed them in. Null = not linked. */
export async function linkOf(env: Env, who: string): Promise<{ made: number; used: number | null } | null> { await passkeyTables(env); return env.DB.prepare("SELECT made_at made, used_at used FROM home_links WHERE who = ?").bind(who).first(); }

/** Writes down that this trip to Google (`start` is its id in `signin_starts`) is `who` linking their account. False = the proof ended meanwhile. */
export async function beginLink(env: Env, start: string, who: string, proof: Proof): Promise<boolean> {
  await passkeyTables(env); const so = still(proof, "?2", 4), t = now(), first = "hash" in proof ? " AND NOT EXISTS (SELECT 1 FROM passkeys WHERE who = ?2)" : ""; // the password only while there is no Face ID
  const [r] = await env.DB.batch([env.DB.prepare(`INSERT INTO link_starts (id, who, at) SELECT ?1, ?2, ?3 WHERE ${so.sql}${first}`).bind(start, who, t, ...so.args), env.DB.prepare("DELETE FROM link_starts WHERE at < ?").bind(t - 3600)]);
  return r.meta.changes > 0;
}
/** Back from Google. ok = linked (in place of the one before); friend = that Google account has a friend's account here; taken = it is the other one's; again = anything else. */
export async function finishLink(req: Request, env: Env, start: string, sub: string, pretend = false): Promise<{ how: "ok" | "friend" | "taken" | "again"; cookies: string[] }> {
  await Promise.all([passkeyTables(env), peopleTables(env)]); const me = await sessionUser(req, env), no = (how: "friend" | "taken" | "again") => ({ how, cookies: [] }); if (!me) return no("again");
  const hash = await subHash(env, "google", sub), t = now(), friend = "EXISTS (SELECT 1 FROM identities WHERE provider = 'google' AND sub_hash = ?2)", other = "EXISTS (SELECT 1 FROM home_links WHERE sub_hash = ?2 AND who != ?1)";
  const [r] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO home_links (who, sub_hash, made_at) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM link_starts WHERE id = ?4 AND who = ?1 AND at > ?3 - ${LINK_S}) AND NOT ${friend} AND NOT ${other} ON CONFLICT (who) DO UPDATE SET sub_hash = excluded.sub_hash, made_at = excluded.made_at, used_at = CASE WHEN sub_hash = excluded.sub_hash THEN used_at END`).bind(me.id, hash, t, start),
    env.DB.prepare("DELETE FROM link_starts WHERE id = ?").bind(start),
  ]);
  if (r.meta.changes) return { how: "ok", cookies: pretend ? [`${COPY}=${await copyMark(env, me.id)}; Max-Age=86400; Path=/; HttpOnly; Secure; SameSite=Lax`] : [] };
  const is = (await env.DB.prepare(`SELECT ${friend} friend, ${other} other`).bind(me.id, hash).first<{ friend: number; other: number }>())!; return no(is.friend ? "friend" : is.other ? "taken" : "again");
}

/** Someone back from Google whose account is linked. Null = it isn't, so this is a friend or a stranger. `cookies` null = linked, but not let in: signed out everywhere since `since`, when this trip began. */
export async function homeSignIn(req: Request, env: Env, sub: string, since: number, pretend = false): Promise<{ who: UserId; cookies: string[] | null } | null> {
  await passkeyTables(env); const hash = await subHash(env, "google", sub), r = await env.DB.prepare("SELECT who FROM home_links WHERE sub_hash = ?").bind(hash).first<{ who: string }>(), who = r && userById(r.who)?.id; if (!who) return null;
  if (pretend && !(req.headers.get("cookie") ?? "").split("; ").includes(`${COPY}=${await copyMark(env, who)}`)) return { who, cookies: null };
  const cookies = await startSession(req, env, "home", who, { google: hash, since }); if (!cookies) return { who, cookies };
  await env.DB.prepare("UPDATE home_links SET used_at = ? WHERE who = ? AND sub_hash = ?").bind(now(), who, hash).run(); await knownHere(req, env, who);
  return { who, cookies };
}

/** /login/code: the way back in with a one-time code. Nothing links to it. */
export async function codePage(req: Request, env: Env): Promise<Response> {
  const show = (err = "") => { const r = page("One-time code", `<h1>One-time code</h1><form method="post" action="/login/code" class="s" style="flex-direction:column;align-items:stretch"><input type="text" name="code" aria-label="Code" autocomplete="off" autocapitalize="off" spellcheck="false" required><button>Sign in</button></form>${err ? `<p class="warn" role="alert">${err}</p>` : ""}`); return err ? new Response(r.body, { status: 403, headers: r.headers }) : r; };
  if (req.method === "GET" || req.method === "HEAD") return show(); if (req.method !== "POST") return new Response("not found", { status: 404 });
  const code = String((await req.formData().catch(() => null))?.get("code") ?? "").trim(), bad = "That code doesn’t work. It may be used or over an hour old."; if (!/^[\w-]{43}$/.test(code)) return show(bad);
  await passkeyTables(env); const id = await sha256Hex(code), t = now();
  const r = await env.DB.prepare("UPDATE home_codes SET used = 1, used_at = ?2 WHERE id = ?1 AND used = 0 AND made_at > ?2 - ?3 AND made_at <= ?2 + 60 RETURNING who").bind(id, t, CODE_S).first<{ who: string }>(), who = r && userById(r.who)?.id;
  const cookies = who ? await startSession(req, env, "home", who, { code: id }) : null; if (!who || !cookies) return show(bad);
  await knownHere(req, env, who); return new Response(null, { status: 302, headers: [["location", "/account"], ["cache-control", "no-store"], ...cookies.map((c): [string, string] => ["set-cookie", c])] });
}
