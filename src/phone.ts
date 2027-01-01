/**
 * What goes wrong on a phone, where no server sees it: a script error, and a page that is slow to open (his pick "All four", Dec 29 2026: "phone errors reach the alarm emails"; since that evening they go on Claude's morning list instead, because he asked for fewer emails).
 *
 * Errors: PHONE_JS is the first script on every page, so it also hears an error in the scripts after it. The report is logged with console.error, which the guard mails (guard/src/watch.ts): one of
 * Daston's or Deanna's the first time it happens, the same one again after a week at the earliest. Anyone can post here, so a stranger's report never puts its own words in an alarm: one fixed sentence, details in the logs.
 * Speed: src/app.ts times each page opened by a tap, from the tap until it is drawn, and sends the times when the app is put away. Only for signed-in people. `slowPages` feeds the watchdog (src/kbwatch.ts).
 * No signal is not an error, and neither is anything a page gave up on because someone moved on.
 */
import { INSIDE } from "./app";
import { once } from "./once";

const PATH = "/api/phone", MOST = 3;
/** What a dropped connection, a cancelled request or a browser's own quirk is called in Safari and Chrome. */
const QUIET = /load failed|failed to fetch|networkerror|network connection|connection was lost|offline|abort|cancell?ed|timed? ?out|resizeobserver|view ?transition|^script error\.?$/i;

/** The page's own rules (`CSP` in src/door.ts) stopped something: ours, forgotten there, or something a browser add-on put in. */
const BLOCKED = "stopped by the page's rules:";
/** Runs in the page, before every other script. At most three reports a page load, each error once. */
export const PHONE_JS = `{const seen=new Set(),quiet=${QUIET};const tell=(e,m,at)=>{m=String(e&&e.name&&e.message!=null?e.name+": "+e.message:m||e).slice(0,200);if(quiet.test(m)||seen.has(m)||seen.size>=${MOST})return;seen.add(m);navigator.sendBeacon?.("${PATH}",JSON.stringify({error:m,at:at||"",stack:String(e&&e.stack||"").slice(0,300),page:location.pathname,build:document.querySelector("meta[name=build]")?.content}))};
addEventListener("error",e=>{if(e.message)tell(e.error,e.message,e.lineno+":"+e.colno)});addEventListener("unhandledrejection",e=>tell(e.reason,"rejected"));document.addEventListener("securitypolicyviolation",e=>{if(!/-extension/.test(e.sourceFile+e.blockedURI))tell(null,"${BLOCKED} "+e.effectiveDirective+" "+e.blockedURI)})}`;

/** Which kind of page, without which game, player, team or question. */
export const kindOf = (path: unknown): string => { const p = String(path ?? "").split(/[?#]/)[0]; return p === "/" ? "/" : INSIDE.test(p) || /^\/(?:item|s|account|login|admin)(?:\/|$)/.test(p) ? `/${p.split("/")[1]}` : "other"; };

export const TIMES_DDL = ["CREATE TABLE IF NOT EXISTS page_times (at INTEGER NOT NULL, page TEXT NOT NULL, ms INTEGER NOT NULL)", "CREATE INDEX IF NOT EXISTS page_times_at ON page_times (at)"];
type Db = { DB: D1Database };
const table = (env: Db) => once(env.DB, "page_times", () => env.DB.batch(TIMES_DDL.map((q) => env.DB.prepare(q))));
const line = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** `who` = the signed-in person, or null for anyone else. It always answers the same, so it tells a stranger nothing. */
export async function phoneRoute(req: Request, env: Db, who: string | null, now = Date.now()): Promise<Response> {
  const done = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } }), from = req.headers.get("sec-fetch-site");
  if (req.method !== "POST" || (from && from !== "same-origin") || Number(req.headers.get("content-length") ?? 0) > 4000) return done();
  const text = await req.text().catch(() => ""); let d: { error?: unknown; at?: unknown; stack?: unknown; page?: unknown; build?: unknown; times?: unknown } | null = null;
  if (text.length <= 4000) try { d = JSON.parse(text); } catch { /* not ours */ }
  if (!d || typeof d !== "object") return done();
  if (typeof d.error === "string" && line(d.error, 200) && !QUIET.test(d.error)) {
    const what = `${kindOf(d.page)}: ${line(d.error, 200)}`, more = `at ${line(d.at, 20)}, version ${line(d.build, 40)}, ${line(d.stack, 300)}`;
    if (who) console.error(`On a phone, ${what}\n${more}`);
    else { console.warn(`a visitor's phone: ${what}\n${more}`); if (!d.error.startsWith(BLOCKED)) console.error("a page script fails for visitors: the logs have the details"); }
  }
  if (who && Array.isArray(d.times)) {
    const rows = d.times.slice(0, 40).flatMap((x) => Array.isArray(x) && Number.isFinite(x[1]) && x[1] >= 0 && x[1] < 20000 && INSIDE.test(String(x[0])) ? [[kindOf(x[0]), Math.round(x[1])] as const] : []);
    if (rows.length) { await table(env); await env.DB.prepare(`INSERT INTO page_times (at, page, ms) SELECT ?1, value ->> 0, value ->> 1 FROM json_each(?2)`).bind(Math.floor(now / 1000), JSON.stringify(rows)).run(); }
  }
  return done();
}

/** Over this, half the time, something is wrong and not just the signal. Opening a page should feel instant: measured Dec 28 2026, the server's part is 20 to 200 ms. */
export const SLOW_MS = 1000;
const ENOUGH = 20, DAYS = 3, KEPT_DAYS = 60;
export interface PageTime { page: string; n: number; median: number; p75: number }
/** The last three days by kind of page, slowest first. Also deletes what is too old. `t` is in seconds. */
export async function pageTimes(env: Db, t: number): Promise<PageTime[]> {
  await table(env); await env.DB.prepare("DELETE FROM page_times WHERE at < ?").bind(t - KEPT_DAYS * 86400).run();
  const by = new Map<string, number[]>();
  for (const r of (await env.DB.prepare("SELECT page, ms FROM page_times WHERE at > ? ORDER BY ms").bind(t - DAYS * 86400).all<{ page: string; ms: number }>()).results) by.set(r.page, [...(by.get(r.page) ?? []), r.ms]);
  const q = (a: number[], x: number) => a[Math.min(a.length - 1, Math.floor(a.length * x))];
  return [...by].map(([page, a]) => ({ page, n: a.length, median: q(a, 0.5), p75: q(a, 0.75) })).sort((a, b) => b.median - a.median);
}
const CALLED: Record<string, string> = { "/": "Games", "/games": "a past night", "/game": "a game", "/news": "News", "/hurt": "the injury list", "/search": "search", "/brief": "The Daily Lion", "/stats": "Stats", "/award": "an award", "/player": "a player", "/team": "a team", "/pair": "two teammates", "/coach": "a coach", "/ask": "Ask", "/history": "past questions", "/q": "an answer" };
export const slowPages = (times: PageTime[]) => times.filter((x) => x.n >= ENOUGH && x.median > SLOW_MS)
  .map((x) => ({ key: `slow_page:${x.page}`, msg: `Opening ${CALLED[x.page] ?? x.page} takes ${(x.median / 1000).toFixed(1)} seconds on your phones, half the time or more. It should be under 1.`, fix: `page_times has the ${x.n} openings of the last ${DAYS} days (src/phone.ts). Compare with the server's own time for the page in Cloudflare's traces: if that is fine, look at the size of the page and its script.` }));
