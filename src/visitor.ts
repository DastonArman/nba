/**
 * The site for someone who hasn't signed in. jobs_settings `visitors` = "on" opens it; anything else shows the sign-in page, as before.
 * `visitor_asking` = "paused" stops visitors' questions while the pages stay open (a button on /admin).
 *
 * visitorRoutes is a list of what a visitor may open. A route that isn't in it doesn't exist for them, so a new page is private until it is added here.
 * Money: visitors have their own budget (src/spend.ts, pot "visitor"), so nothing here can use up Daston's and Deanna's.
 * Bots: the first question needs one Cloudflare Turnstile check, good for a day on that device.
 *
 * With jobs_settings `accounts` = "on", a visitor can be a friend with an account (src/people.ts): the same list of pages, plus tapping games, their own questions and their Account page. A friend is never one of the two of the house.
 * Asking then needs an account (his pick, Dec 29 2026: "Nobody asks anything without an account").
 */
import { hmac, network, safeEqual } from "./auth";
import { answerRoutes, askRoute, type Asker } from "./asking";
import { briefPage } from "./brief";
import { askFacts } from "./askstart";
import { chatBudget, readsOk, recentQuestions, runsOf } from "./chat";
import { askPage, historyPage, questionPage } from "./chatui";
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { gameAskRoute } from "./gameask";
import { boardFragment, weekBoards, gameFragment, gamePage, previewPage, gamesPage, nightPage } from "./live";
import { newsPage, partOf } from "./news";
import { tradePage } from "./tradeview";
import { hurtPage } from "./hurtlist";
import { missedPart } from "./hurtseasonview";
import { playerPage, starPage } from "./playerpage";
import { statsPage, viewPage } from "./statspage";
import { awardPage } from "./awards";
import { pairPage } from "./pairpage";
import { withPage } from "./withpage";
import { chaptersPage, seasonPage } from "./chapterspage";
import { rimPage } from "./rimpage";
import { coachPage, coachesPage } from "./coachpage";
import { stylesPage } from "./stylespage";
import { recordsPage } from "./recordspage";
import { ideaPage } from "./weekidea";
import { bestPage } from "./bestpage";
import { changedPage } from "./changedpage";
import { youngPage } from "./youngpage";
import { teamPage, whyPage } from "./teampage";
import { friendAnswers } from "./friendask";
import { readWelcome, sawWelcome, withWelcome } from "./welcome";
import { friendRoutes } from "./account";
import { friendOf, withPassword } from "./auth";
import { faceButton } from "./passkey";
import { googleMode } from "./access";
import { callback, googleReady, inviteCode, inviteCookie, inviteOf, SITE, standIn, standInPage, start, type GEnv } from "./google";
import { tapRoute } from "./live";
import { accountsMode, linkId, linkState, personById, type Person } from "./people";
import { scores, searchPage } from "./search";
import { cornered, insideApp, invited, signInPage, privacyPage, withSignIn, type Out } from "./signin";
import { build, emptyPage, goRows, loginPage, nav } from "./ui";

const HOSTS = ["dastonarman.com", "www.dastonarman.com"];
const COOKIE = "nbav", KEEP_S = 180 * 86400, HUMAN_S = 86400;
/** Per device, and a loose one per network: 20 friends on one Wi-Fi look like one address. */
export const ASK_LIMITS = { device: { n: 6, s: 300 }, deviceDay: { n: 30, s: 86400 }, net: { n: 60, s: 600 } };
const now = () => Math.floor(Date.now() / 1000);

type VEnv = Env & { TURNSTILE_SECRET?: string; TURNSTILE_BASE?: string };
/** The site key is public by design. Test copies use Cloudflare's published test pair, which always passes. */
export const SITE_KEY = "0x4AAAAAAHDttGTaEuYCDpcZ";
const TEST_SITE_KEY = "1x00000000000000000000AA", TEST_SECRET = "1x0000000000000000000000000000000AA";
const siteKey = (env: Env) => (env.TEST_COPY === "1" ? TEST_SITE_KEY : SITE_KEY);

/** Only at the site's own address: the workers.dev one goes around the zone's flood rule. */
export const visitorsOpen = async (env: Env, url: URL) => (HOSTS.includes(url.hostname) || env.TEST_COPY === "1") && (await getSetting(env, "visitors")) === "on";

// ---- who a visitor is: a random id in a signed cookie, given after the bot check. No name, no account. ----
interface Visitor { id: string; human: boolean }
export async function visitorCookie(secret: string, id: string, until = now() + HUMAN_S): Promise<string> {
  const body = `${id}.${until}`;
  return `${COOKIE}=${body}.${await hmac(secret, `visitor:${body}`)}; Max-Age=${KEEP_S}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}
export async function readVisitor(req: Request, env: Env): Promise<Visitor | null> {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{32})\\.(\\d{1,12})\\.([0-9a-f]{64})(?:;|$)`));
  if (!m || !safeEqual(m[3], await hmac(env.SESSION_SECRET, `visitor:${m[1]}.${m[2]}`))) return null;
  return { id: m[1], human: Number(m[2]) > now() };
}
const askerOf = (v: Visitor | null): Asker => ({ id: `v:${v?.id ?? "new"}`, name: "You", team: "" });

/** Cloudflare says whether this was a person. No answer, no secret, or the wrong page or action all count as no. */
export async function isPerson(env: VEnv, token: unknown, host: string): Promise<boolean> {
  const test = env.TEST_COPY === "1", secret = test ? TEST_SECRET : env.TURNSTILE_SECRET;
  if (!secret || typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const r = await fetch(`${env.TURNSTILE_BASE ?? "https://challenges.cloudflare.com"}/turnstile/v0/siteverify`, { method: "POST", signal: AbortSignal.timeout(10_000), body: new URLSearchParams({ secret, response: token }) });
    const j = (await r.json()) as { success?: boolean; action?: string; hostname?: string; "error-codes"?: string[] };
    // A wrong secret would turn away every visitor while the page only says "couldn't check", so it has to be loud. The other codes are a bad or used token.
    const codes = j["error-codes"] ?? [];
    if (codes.some((c) => c.endsWith("input-secret"))) console.error("bot check: Cloudflare refused the site's own secret");
    else if (!j.success) console.warn("bot check failed:", codes.join(", ") || "no reason given");
    return r.ok && j.success === true && (test || (j.action === "ask" && j.hostname === host));
  } catch (e) { console.warn("bot check could not be read, so it counts as failed:", e); return false; }
}

const ASKS_DDL = ["CREATE TABLE IF NOT EXISTS visitor_asks (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT NOT NULL, net TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS visitor_asks_who ON visitor_asks (who, at)", "CREATE INDEX IF NOT EXISTS visitor_asks_net ON visitor_asks (net, at)"];
let ready: Promise<unknown> | undefined;
const ensureAsks = (env: Env) => (ready ??= env.DB.batch(ASKS_DDL.map((d) => env.DB.prepare(d))).catch((e) => { ready = undefined; throw e; }));
/** Counts one question before it runs, in one statement, so parallel questions can't slip past the limits. False = too many. */
export async function countAsk(env: Env, who: string, net: string, t = now()): Promise<boolean> {
  await ensureAsks(env);
  const L = ASK_LIMITS, r = await env.DB.prepare(`INSERT INTO visitor_asks (at, who, net) SELECT ?1, ?2, ?3
    WHERE (SELECT COUNT(*) FROM visitor_asks WHERE who = ?2 AND at > ?1 - ${L.device.s}) < ${L.device.n}
      AND (SELECT COUNT(*) FROM visitor_asks WHERE who = ?2 AND at > ?1 - ${L.deviceDay.s}) < ${L.deviceDay.n}
      AND (SELECT COUNT(*) FROM visitor_asks WHERE net = ?3 AND at > ?1 - ${L.net.s}) < ${L.net.n}`).bind(t, who, net).run();
  if (r.meta.changes && r.meta.last_row_id % 50 === 0) await env.DB.prepare("DELETE FROM visitor_asks WHERE at < ?").bind(t - 2 * 86400).run();
  return !!r.meta.changes;
}

const PAUSED = "Questions from visitors are paused right now. Everything else still works.";
const SPENT = "Visitor questions are used up for now. Everything else still works.";
/** Why visitors can't ask right now, or "" when they can. */
async function closedWhy(env: Env): Promise<string> {
  if ((await getSetting(env, "visitor_asking")) === "paused") return PAUSED;
  return (await chatBudget(env, "visitor")).haiku_ok ? "" : SPENT;
}
const no = (status: number, error: string, more: object = {}) => Response.json({ error, ...more }, { status, headers: { "cache-control": "no-store" } });

/** Why this question may not run, or null: every way a visitor can ask goes through here. */
async function stopAsk(req: Request, env: VEnv, v: Visitor | null, g: Guest): Promise<Response | null> {
  if (Number(req.headers.get("content-length") ?? 0) > 10_000) return no(413, "That question is too long.");
  if (g.on && g.person?.state !== "in") return no(403, g.person ? WAITING : NEEDS_ACCOUNT);
  const why = await closedWhy(env); if (why) return no(429, why);
  if (!v?.human) return no(403, "Couldn't check that you're a person. Reload the page and try again.", { check: siteKey(env) });
  if (!(await countAsk(env, v.id, await network(req, env.SESSION_SECRET)))) return no(429, "That's a lot of questions at once. Try again in a few minutes.");
  return null;
}

/** Whoever is signed in here as a friend, or null. Someone waiting is known but may only look. */
interface Guest { on: boolean; person: Person | null; /** inside another app, where Google refuses: the way out */ out?: Out | null }
async function guestOf(req: Request, env: VEnv, url: URL): Promise<Guest> {
  const mode = googleReady(env, url) ? await accountsMode(env).catch((e) => { console.warn("accounts switch not read:", e); return "off" as const; }) : "off";
  if (mode === "off") return { on: false, person: null };
  const id = await friendOf(req, env), p = id ? await personById(env, id) : null, person = p && (p.state === "in" || p.state === "waiting") ? p : null;
  return { on: mode === "on" || !!person || (await trying(req, env, url)), person, out: outOf(req, url) };
}
function outOf(req: Request, url: URL): Out | null {
  const a = insideApp(req.headers.get("user-agent") ?? ""); if (!a) return null;
  const code = url.pathname.match(/^\/join\/([\w-]{43})$/)?.[1] ?? inviteCode(req); return { ...a, to: code ? `/join/${code}` : "" };
}
/** While it is only being tried: whether this browser is opening, or has opened, a link of Daston's that still has a place. */
async function trying(req: Request, env: VEnv, url: URL): Promise<boolean> {
  const id = url.pathname.startsWith("/join/") ? await linkId(env.SESSION_SECRET, url.pathname.slice(6)) : await inviteOf(req, env);
  return !!id && (await linkState(env, id)) === "ok";
}
const NEEDS_ACCOUNT = "Sign in to ask a question.", WAITING = "You can ask once Daston lets you in.";
/** The corner of a visitor's page is Sign in, a friend's leads to the account. Without an account, the page also holds the cards that ask for one. */
async function forGuest(res: Response, g: Guest): Promise<Response> {
  if (!(res.headers.get("content-type") ?? "").includes("text/html")) return res;
  if (g.person?.state === "in") return res;
  return g.on ? withSignIn(res, !!g.person, g.out) : signedOut(res);
}
/** Today's posters, or null: home must open whatever happens to them. */
const welcomeOr = (env: Env) => readWelcome(env).catch((e) => { console.warn("the welcome:", e); return null; });
/** What the sign-in page offers besides Google. */
export const signInWays = async (req: Request, env: Env, url: URL) => { const [face, users] = await Promise.all([faceButton(req, env, url), withPassword(env)]); return { face, users }; };
/** Google sign-in, the links Daston sends, and the sign-in page. Null = none of these. */
async function signInRoutes(req: Request, env: GEnv, ctx: ExecutionContext, url: URL, v: Visitor | null, g: Guest): Promise<Response | null> {
  const path = url.pathname, get = req.method === "GET" || req.method === "HEAD", away = (to: string) => new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  if (path === "/auth/google" && req.method === "POST") {
    if (url.hostname === `www.${SITE}`) return Response.json({ to: `https://${SITE}/login` }); // one address from start to finish: the cookies belong to it
    if (!v?.human) return no(403, "Couldn't check that you're a person. Reload the page and try again.", { check: siteKey(env) });
    const d = (await req.json().catch(() => null)) as { kind?: unknown; back?: unknown; ready?: unknown } | null; if (d?.ready) return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } }); // only the check above
    const s = await start(req, env, url, d ?? {});
    return s ? Response.json({ to: s.to }, { headers: { "cache-control": "no-store", "set-cookie": s.cookie } }) : no(429, "Too many tries. Wait 10 minutes.");
  }
  if (!get) return null;
  if (path === "/auth/google/callback") return callback(req, env, url);
  if (path === "/auth/stand-in" && standIn(env, url)) return standInPage(url);
  if (path.startsWith("/join/")) {
    if (g.person?.state === "in") return away("/");
    if (url.hostname === `www.${SITE}`) return away(`https://${SITE}${path}`);
    const code = path.slice(6), id = await linkId(env.SESSION_SECRET, code), state = await linkState(env, id), [home, hello] = await Promise.all([gamesPage(env), state === "ok" && !g.person ? welcomeOr(env) : null]), at = await forGuest(home, g), r = await invited(hello ? await withWelcome(at, hello, true) : at, state === "ok" ? "invited" : state, g.out?.to);
    if (state === "ok") r.headers.append("set-cookie", inviteCookie(code)); // the phone remembers it; nothing is used up here
    return r;
  }
  if (path === "/login") return g.person ? away("/") : signInPage({ pw: url.searchParams.has("pw"), out: g.out, ...(await signInWays(req, env, url)) });
  return null;
}

async function signedOut(res: Response): Promise<Response> {
  if (!(res.headers.get("content-type") ?? "").includes("text/html")) return res;
  return new Response(cornered(await res.text()), res);
}

export async function visitorRoutes(req: Request, env: VEnv, ctx: ExecutionContext, url: URL): Promise<Response> {
  const path = url.pathname, [v, g] = await Promise.all([readVisitor(req, env), guestOf(req, env, url)]), p = g.person?.state === "in" ? g.person : null;
  const me: Asker = p ? { id: p.id, name: "You", team: "" } : askerOf(v), who = p?.id ?? null, asVisitor = (r: Response) => forGuest(r, g);
  if (g.on) { const r = (await signInRoutes(req, env, ctx, url, v, g)) ?? (g.person && (await friendRoutes(req, env, url, g.person))); if (r) return r; }
  if (req.method === "POST") {
    if (path === "/api/visitor/check") {
      const d = (await req.json().catch(() => null)) as { token?: string } | null;
      if (!(await isPerson(env, d?.token, url.hostname))) return no(403, "Couldn't check that you're a person. Reload the page and try again.");
      const id = v?.id ?? [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
      return Response.json({ ok: true }, { headers: { "cache-control": "no-store", "set-cookie": await visitorCookie(env.SESSION_SECRET, id) } });
    }
    if (path === "/api/taps" && who) return tapRoute(req, env, who);
    if (path !== "/api/chat" && path !== "/api/live/ask") return new Response("not found", { status: 404 });
    return (await stopAsk(req, env, p ? { id: p.id, human: true } : v, g)) ?? (path === "/api/chat" ? askRoute(req, env, ctx, me) : gameAskRoute(req, env, me));
  }
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("not found", { status: 404 });
  const own = await answerRoutes(req, env, url, me, (p) => ctx.waitUntil(p)); if (own) return own;

  const live = { waitUntil: (p: Promise<unknown>) => ctx.waitUntil(p), budgetOk: () => readsOk(env), visitor: true };
  const frag = (html: string) => new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-build": build.id } });
  const corner = p ? (h: string) => h : (h: string) => cornered(h, !!g.person); // the parts of home that renew themselves keep the button
  if (path === "/api/live/board") return frag(corner(await boardFragment(env, who, fetch, new Date(), url.searchParams.get("day"))));
  if (path === "/api/live/week") return Response.json(Object.fromEntries(Object.entries(await weekBoards(env, who)).map(([k, h]) => [k, corner(h)])), { headers: { "cache-control": "no-store" } });
  const lg = path.match(/^\/api\/live\/game\/(\d{6,12})$/); if (lg) return frag(await gameFragment(env, lg[1], live));
  if (path === "/login") return loginPage("", true, await faceButton(req, env, url));
  if (path === "/privacy") return asVisitor(privacyPage((await googleMode(env)) === "on"));
  if (path === "/" || path === "/games") {
    // a friend's first time here opens on the welcome (src/welcome.ts); a link to one game or answer never does
    const [home, hello] = await Promise.all([gamesPage(env, who), path === "/" && !g.person && !sawWelcome(req) ? welcomeOr(env) : null]);
    if (!hello) return asVisitor(home);
    const id = g.on ? await inviteOf(req, env) : null; // came by an invite and hasn't closed it, or Google didn't finish
    const join = !!id && (await linkState(env, id)) === "ok";
    return withWelcome(await asVisitor(home), hello, join, g.on);
  }
  if (path === "/ask") {
    const [budget, closed, modes, start, past, done] = await Promise.all([chatBudget(env, "visitor"), closedWhy(env), getSetting(env, "chat_modes"), askFacts(env), v || p ? recentQuestions(env, me.id, "", 4e9, 12) : [], friendAnswers(env)]);
    return asVisitor(askPage(me, { ...budget, deeper_ok: false, closed }, modes === "1", start, past, done));
  }
  const gn = path.match(/^\/games\/(\d{4}-\d{2}-\d{2})$/); if (gn) return asVisitor(await nightPage(env, gn[1], false, who));
  const gm = path.match(/^\/game\/(\d{6,12})$/); if (gm) return asVisitor(await gamePage(env, gm[1], live));
  const pm = path.match(/^\/game\/(\d{6,12})\/preview$/); if (pm) return asVisitor(await previewPage(env, pm[1], live));
  const bm = path.match(/^\/brief(\/off)?(?:\/(\d{4}-\d{2}-\d{2}))?$/); if (bm) return asVisitor(await briefPage(env, bm[2], new Date(), !!bm[1]));
  if (path === "/stats") return asVisitor(await statsPage(env));
  const sv = path.match(/^\/stats\/(teams|players|awards)$/); if (sv) return asVisitor(await viewPage(env, sv[1]));
  const aw = path.match(/^\/award\/(\w{3,6})$/); if (aw) return asVisitor(await awardPage(env, aw[1]));
  if (path === "/rankings") return Response.redirect(new URL("/stats/teams", url).href, 302);
  const pp = path.match(/^\/player\/(\d{1,12})$/); if (pp) return asVisitor(await playerPage(env, pp[1], undefined, true));
  const sy = path.match(/^\/player\/(\d{1,12})\/why$/); if (sy) return asVisitor(await starPage(env, sy[1]));
  const tp = path.match(/^\/team\/([a-z]{2,4})$/i); if (tp) return asVisitor(await teamPage(env, tp[1], undefined, true));
  const ts = path.match(/^\/team\/([a-z]{2,4})\/season$/i); if (ts) return asVisitor(await seasonPage(env, ts[1]));
  const ty = path.match(/^\/team\/([a-z]{2,4})\/why$/i); if (ty) return asVisitor(await whyPage(env, ty[1]));
  const pr = path.match(/^\/pair\/(\d{1,12})-(\d{1,12})$/); if (pr) return asVisitor(await pairPage(env, pr[1], pr[2]));
  if (path === "/stats/with") return asVisitor(await withPage(env));
  if (path === "/stats/chapters") return asVisitor(await chaptersPage(env));
  if (path === "/stats/rim") return asVisitor(await rimPage(env));
  if (path === "/stats/coaches") return asVisitor(await coachesPage(env));
  const cp = path.match(/^\/coach\/(\d{1,12})$/); if (cp) return asVisitor(await coachPage(env, cp[1]));
  const wk = path.match(/^\/idea(?:\/(\d{4}-\d{2}-\d{2}))?$/); if (wk) return asVisitor(await ideaPage(env, wk[1]));
  if (path === "/stats/styles") return asVisitor(await stylesPage(env));
  if (path === "/stats/records") return asVisitor(await recordsPage(env));
  if (path === "/stats/changed") return asVisitor(await changedPage(env));
  const bs = path.match(/^\/stats\/best(?:\/([\w-]{1,20}))?$/); if (bs) return asVisitor(await bestPage(env, bs[1]));
  if (path === "/stats/next") return asVisitor(await youngPage(env));
  if (path === "/with") return Response.redirect(new URL("/stats/with", url).href, 302);
  if (path === "/news") return asVisitor(await newsPage(env, true));
  if (path === "/news/hurt") return Response.redirect(new URL("/hurt", url).href, 302);
  const np = partOf(path); if (np) return asVisitor(await newsPage(env, true, np));
  const td = path.match(/^\/trade\/(\d{1,9})$/); if (td) return asVisitor(await tradePage(env, td[1], true));
  { const m = /^\/hurt\/missed\/([A-Z]{2,4})$/.exec(path); if (m) return missedPart(env, m[1]); } // who a team has missed this season: our own pictures and counts
  if (path === "/hurt") return asVisitor(await hurtPage(env, true));
  if (path === "/search") return asVisitor(await searchPage(env, false));
  if (path === "/api/live/scores") return scores();
  if (path === "/history") {
    const before = Number(url.searchParams.get("before")) || 4e9, q = (url.searchParams.get("q") ?? "").trim().slice(0, 100), rows = v || p ? await recentQuestions(env, me.id, q, before, 30) : [];
    return asVisitor(historyPage(rows, q, rows.length === 30 ? rows[rows.length - 1].at : null, p ? "What you’ve asked." : "What you’ve asked on this device."));
  }
  const qm = path.match(/^\/q\/(\d{1,12})$/);
  if (qm) {
    const runs = v || p ? await runsOf(env, Number(qm[1]), me.id) : [];
    if (runs.length) return asVisitor(questionPage(runs, { ...(await chatBudget(env, "visitor")), deeper_ok: false, ...(g.on && !p ? { follow: false } : {}) }, me.name));
  }
  if (path.startsWith("/api/")) return new Response("not found", { status: 404 });
  return asVisitor(emptyPage("Not found", `${nav("none")}<h1>There’s no page here</h1><p class="sub">Or you need to sign in to see it.</p>${goRows(["/login", "Sign in"], ["/", "Tonight’s games"])}`));
}
