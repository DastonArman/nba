/**
 * The welcome a friend sees once, the first time they open home (Daston, Dec 29 2026: "I want each thing in that front page to be showcasing a hero feature of ours so a user gets a wide range
 * of understanding of our site, and I want to more clearly show it as a one time splash page"). His picks: posters on a full page, one filling the screen at a time; then, the same night, "a lil too big, I want it to be clear they should scroll more at least", so the top of the next one always shows under the one you are on.
 * Its job: say what the site is worth with real answers from today, then get out of the way.
 *
 * Each poster is a question a fan would ask, its answer, and the real piece of the site that answers it. Rules pick them from what other parts have saved; nothing is worked out or guessed here,
 * and a poster with nothing true to say today is left out. The cron saves them, so opening home reads one row.
 * Only for someone who isn't signed in, only on home, and never again once they close it, open a poster or reach the last one (the `seen` cookie). Off: `jobs_settings` `welcome` = anything but `on`.
 * Never sell with a count of shows or episodes (his words the same day: "that is very AI slop").
 */
import { normBare } from "../stats/src/links";
import { iconPath, NAME } from "./appicon";
import type { Brief } from "./brief";
import { sideText } from "./briefcheck";
import { MARK_CSS, placeMark } from "./charts";
import { DAILY } from "./dailylion";
import { thin } from "./gameline";
import { tipLine, tipShort } from "./gamelist";
import { askPoster, friendAnswers } from "./friendask";
import { findReports, type GameReport } from "./gamereport";
import { ownerOf } from "./house";
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { lionMark } from "./lion";
import { nightOf, slateNow, type GameRow, type Side } from "./live";
import { luckRange, type LuckScore } from "./livewhy";
import { isOurs, todaysPicks, type Today } from "./picks";
import { hasPoster, heroColors, standing } from "./playerart";
import { readRankings, type RankedTeam } from "./rankings";
import { nick, rowLine } from "./rows";
import type { Star } from "./stars";
import { bySurprise } from "./surprise";
import { esc, typo } from "./ui";

type Team = Side;
/** What stands on a poster's white card. Numbers and names only, so a better drawing reaches it by itself. */
export type Piece =
  | { kind: "games"; games: { id: string; start: string; away: Team; home: Team; stars: { away: Star[]; home: Star[] } }[] }
  | { kind: "final"; id: string; away: Team; home: Team; diff: { x: number; y: number }[]; luck: LuckScore | null }
  | { kind: "takes"; takes: { name: string; says: string }[]; note: string }
  | { kind: "fact"; num: string; unit: string }
  | { kind: "places"; rows: { place: number; what: string }[] };
export interface Poster { /** the part of the site it shows */ tag: string; q: string; a: string; /** player_id of the man standing on it */ pid: number | null; /** ESPN's team id: the color */ team: string; href: string; piece: Piece }

export interface WelcomeFacts {
  now: Date; games: GameRow[]; today: Today | null; /** last night's finished games */ last: GameReport[]; expected: Map<string, number>;
  brief: { day: string; b: Pick<Brief, "headline" | "rows" | "cover"> } | null; ranks: { teams: Pick<RankedTeam, "name" | "abbr" | "place" | "byRecord">[] } | null;
  /** ESPN team id by the abbreviation the rankings use */ ids: Map<string, string>; /** the finished answer friends see, once there is one */ ask: Poster | null;
}

const dash = (d: string) => d.replace(/(\d{4})(\d\d)(\d\d)/, "$1-$2-$3"), dayBefore = (d: string) => new Date(Date.parse(`${d}T12:00:00Z`) - 86400_000).toISOString().slice(0, 10);
/** A team this far or more from its place by wins is worth asking about; closer than that, the two agree. */
const APART = 4;
/** Made this many fewer points than its shots were worth: the same line the game page calls cold (`luckVerdict` in src/livewhy.ts). */
const COLD = 4;

/** Stars beside a team, biggest first: more don't fit beside the ball, and half a name says nothing. */
const NAMES = 2;

/** Up to five, in the order they are shown. The same man never stands on two. */
export function postersOf(f: WelcomeFacts): Poster[] {
  const stars = f.today?.stars ?? {}, used = new Set<number>();
  const man = (ids: string[], ok: (s: Star) => boolean = () => true): { pid: number | null; team: string } => {
    const l = ids.flatMap((t) => (stars[t] ?? []).map((s) => ({ s, t }))).filter((x) => hasPoster(x.s.pid) && !used.has(x.s.pid) && ok(x.s)).sort((a, b) => b.s.power - a.s.power)[0];
    if (l) used.add(l.s.pid); return { pid: l?.s.pid ?? null, team: l?.t ?? ids[0] };
  };
  // the brief's man is fixed, so he is kept free for it
  const lion = lionPoster(f), out: (Poster | null)[] = []; if (lion?.pid) used.add(lion.pid);
  if (f.ask?.pid) used.add(f.ask.pid);
  out.push(gamesPoster(f, man), finalPoster(f, man), f.ask, lion, placesPoster(f, man));
  return out.filter((p): p is Poster => !!p);
}
type Man = (ids: string[], ok?: (s: Star) => boolean) => { pid: number | null; team: string };

/** Tonight's games worth watching that haven't started. Once the last of them has, there is nothing to choose and no poster. */
function gamesPoster(f: WelcomeFacts, man: Man): Poster | null {
  if (!f.today || !Object.keys(f.today.stars).length) return null;
  const t = f.today, l = f.games.filter((g) => g.state === "pre" && Date.parse(g.start) > +f.now && isOurs(g, t.picks, f.games.length)); if (!l.length) return null;
  const best = [...l].sort((a, b) => t.picks.get(b.id)!.score - t.picks.get(a.id)!.score), show = best.slice(0, 3).sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id)), g = best[0], s = (x: Side) => (t.stars[x.id] ?? []).slice(0, NAMES);
  return { tag: "Every night’s games", q: "What should I watch tonight?", a: `${show.length > 1 ? "Start with " : ""}${nick(g.away)} at ${nick(g.home)}`, ...man([g.home.id, g.away.id], (x) => x.playing === "playing"), href: `/game/${g.id}`,
    piece: { kind: "games", games: show.map((x) => ({ id: x.id, start: x.start, away: x.away, home: x.home, stars: { away: s(x.away), home: s(x.home) } })) } };
}

/** The finished game with the most to say: a loser that only shot badly, or else the night's biggest surprise and its first reason. */
function finalPoster(f: WelcomeFacts, man: Man): Poster | null {
  const l = f.last.filter((g) => g.home.score !== g.away.score); if (!l.length) return null;
  const today = dash(nightOf(f.now)), n = l[0].night, when = n === today ? "tonight" : n === dayBefore(today) ? "last night" : `on ${new Date(`${n}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })}`;
  const sides = (g: GameReport) => (g.home.score > g.away.score ? (["home", "away"] as const) : (["away", "home"] as const)), played = (g: GameReport, s: "home" | "away") => { const on = new Set(g.players.filter((p) => p.side === s && p.min > 0).map((p) => normBare(p.full))); return (x: Star) => on.has(normBare(x.name)); };
  const cold = l.filter((g) => { const [w, o] = sides(g), k = g.luck; return !!k && g[w].score - g[o].score >= 8 && g[o].score - k[o] <= -COLD && (k[o] > k[w] || luckRange(k) === null); }).sort((a, b) => Math.abs(b.home.score - b.away.score) - Math.abs(a.home.score - a.away.score))[0];
  const piece = (g: GameReport): Piece => ({ kind: "final", id: g.id, away: g.away, home: g.home, diff: thin((g.why?.diff ?? []).map((d): [number, number] => [d.x, d.y])).map(([x, y]) => ({ x, y })), luck: g.luck ?? null });
  if (cold) { const o = sides(cold)[1]; return { tag: "Every final score", q: `Were the ${nick(cold[o])} that bad ${when}?`, a: "No, they just shot cold", ...man([cold[o].id], played(cold, o)), href: `/game/${cold.id}`, piece: piece(cold) }; }
  const s = bySurprise(l, f.expected), order = [...s.big.map((x) => x.g), ...s.quiet.map((x) => x.g), ...s.rest], g = order.find((x) => x.why && x.why.edges[sides(x)[0]].length && x.why.diff.length); if (!g) return null;
  const [w, o] = sides(g);
  return { tag: "Every final score", q: `How did the ${nick(g[w])} beat the ${nick(g[o])}?`, a: g.why!.edges[w][0], ...man([g[w].id], played(g, w)), href: `/game/${g.id}`, piece: piece(g) };
}

/** The morning's idea, today's or yesterday's until today's is written, with the first number it stands on. */
function lionPoster(f: WelcomeFacts): Poster | null {
  const x = f.brief, today = dash(nightOf(f.now)); if (!x || !x.b.cover?.team || x.day < dayBefore(today)) return null;
  const row = x.b.rows.find((r) => r.num); if (!row) return null;
  return { tag: DAILY, q: x.b.headline.replace(/\.$/, ""), a: "One idea to read every morning", pid: hasPoster(x.b.cover.pid) ? x.b.cover.pid : null, team: x.b.cover.team, href: `/brief/${x.day}`, piece: { kind: "fact", ...sideText(row.num!, row.unit) } };
}

/** The good team whose record says the most wrong thing about it. When every record is about right, the best team. */
function placesPoster(f: WelcomeFacts, man: Man): Poster | null {
  const l = f.ranks?.teams.filter((t) => f.ids.has(t.abbr)) ?? []; if (!l.length) return null;
  const off = l.filter((t) => Math.min(t.byRecord, t.place) <= 10 && Math.abs(t.place - t.byRecord) >= APART).sort((a, b) => Math.abs(b.place - b.byRecord) - Math.abs(a.place - a.byRecord) || a.byRecord - b.byRecord)[0], t = off ?? l.find((x) => x.place === 1); if (!t) return null;
  const rows = [{ place: t.byRecord, what: "By record" }, { place: t.place, what: "By team strength" }], base = { tag: "Stats", ...man([f.ids.get(t.abbr)!]), href: "/stats/teams", piece: { kind: "places" as const, rows } };
  return !off ? { ...base, q: "Who is the best team right now?", a: `The ${t.name}` } : t.place > t.byRecord ? { ...base, q: `Are the ${t.name} that good?`, a: "Not quite" } : { ...base, q: `Are the ${t.name} better than their record?`, a: "Yes" };
}

/* ---------- saving and reading ---------- */
const KEY = "welcome:latest", EVERY = 5 * 60_000, OLD = 45 * 60_000;
/** Fewer than this isn't "what the site can do", so home opens as it always does. */
export const FEWEST = 3;
export const welcomeOn = async (env: Env) => (await getSetting(env, "welcome")) === "on";
/** Cron: saved every five minutes while it is on. */
export async function welcomeTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!env.STATS_DB || !(await welcomeOn(env))) return false;
  const had = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); if (had && +now - (JSON.parse(had.value) as { at: number }).at < EVERY - 20_000) return false;
  const newest = await env.DB.prepare("SELECT MAX(night) night FROM game_reports WHERE status = 'ok' AND night >= ?").bind(new Date(+now - 3 * 86400_000).toISOString().slice(0, 10)).first<{ night: string | null }>();
  const [slate, last, brief, ranks, done, teams] = await Promise.all([slateNow(fetcher, now), newest?.night ? findReports(env, { night: newest.night, limit: 15 }) : [],
    env.DB.prepare("SELECT day, brief FROM briefs WHERE status = 'ok' ORDER BY day DESC LIMIT 1").first<{ day: string; brief: string }>(), readRankings(env, now), friendAnswers(env, now), env.STATS_DB.prepare("SELECT espn_id id, abbr FROM teams").all<{ id: string; abbr: string }>()]);
  const today = await todaysPicks(env, slate.games, now, ownerOf("")), exp = await env.DB.prepare("SELECT event_id, margin FROM pregame_estimates WHERE event_id IN (SELECT value FROM json_each(?)) AND margin IS NOT NULL").bind(JSON.stringify(last.map((r) => r.id))).all<{ event_id: string; margin: number }>();
  const l = postersOf({ now, games: slate.games, today, last, expected: new Map(exp.results.map((x) => [x.event_id, x.margin])), brief: brief && { day: brief.day, b: JSON.parse(brief.brief) }, ranks, ids: new Map(teams.results.map((t) => [t.abbr, String(t.id)])), ask: askPoster(done) });
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ at: +now, posters: l })).run();
  return true;
}
/** What to show a friend now, or null: switched off, too old to call tonight, or too little to say. */
export async function readWelcome(env: Env, now = new Date()): Promise<Poster[] | null> {
  if (!(await welcomeOn(env))) return null;
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), s = r ? (JSON.parse(r.value) as { at: number; posters: Poster[] }) : null; if (!s || +now - s.at > OLD) return null;
  return s.posters.length >= FEWEST ? s.posters : null;
}

/* ---------- the page ---------- */
function pieceHtml(p: Piece, href = ""): string {
  if (p.kind === "games") { const spare = p.games.length > 2 ? p.games.find((g) => !href.endsWith(`/${g.id}`)) : null; // on a very short screen one game gives way, never the one named above
    return p.games.map((g) => `<div class="wg${g === spare ? " xs" : ""}"><time>${esc(tipShort(g.start))}</time><span>${tipLine(g, "away", g.stars.away)}${tipLine(g, "home", g.stars.home)}</span>${lionMark}</div>`).join(""); }
  if (p.kind === "final") { const line = rowLine({ id: `w${p.id}`, state: "post", away: p.away as Side, home: p.home as Side, why: { diff: p.diff } as never }, 84), k = p.luck, tr = (s: "home" | "away") => `<tr><th scope="row">${esc(nick(p[s]))}</th><td>${p[s].score}</td>${k ? `<td>${k[s]}</td>` : ""}</tr>`;
    return `${line}<table><tr><td></td><th scope="col">Final</th>${k ? `<th scope="col">Shooting luck-adjusted</th>` : ""}</tr>${tr("away")}${tr("home")}</table>`; }
  if (p.kind === "takes") return `${p.takes.map((t) => `<p class="ws"><b>${esc(t.name)}</b><span>${typo(t.says)}</span></p>`).join("")}<p class="wn">${typo(p.note)}</p>`;
  if (p.kind === "fact") return `<p class="wr"><b class="wf">${typo(p.num)}</b><span>${typo(p.unit)}</span></p>`;
  return p.rows.map((r) => `<p class="wr">${placeMark(r.place)}<span>${esc(r.what)}</span></p>`).join("");
}
export const posterHtml = (p: Poster): string => { const c = heroColors(p.team); return `<a class="ps5" href="${esc(p.href)}" style="background:${c.back};color:${c.ink}"><span class="wt5">${esc(p.tag)}</span><h2>${typo(p.q)}</h2><p class="wa5">${typo(p.a)}</p><i>${standing(p.pid, c.jersey, 300)}</i><div class="wc5">${pieceHtml(p.piece, p.href)}</div></a>`; };
/** `join` = for someone Daston invited: the same welcome with his name on top and a small Sign in beside it (his pick "Top corner", Dec 29 2026, over a Google button always at the bottom). It opens the "invited" card of src/signin.ts, and shows again until the friend closes it, even after the plain one. */
export const welcomeHtml = (l: Poster[], join = false, hello = join ? `Daston invited you to ${esc(NAME)}` : `Welcome to <br>${esc(NAME)}`, foot = `<button type="button" class="wgo" data-in>See ${l[0]?.piece.kind === "games" ? "tonight’s" : "the"} games</button>`): string =>
  `<noscript><style>#wel{display:none!important}</style></noscript><section id="wel"${join ? " data-join" : ""} role="dialog" aria-modal="true" aria-labelledby="welh"><div class="wsc"><header><img src="${iconPath(180)}" width="64" height="64" alt=""><h1 id="welh">${hello}</h1>${join ? `<button type="button" class="wsi" data-si>Sign in</button>` : ""}</header>${l.map(posterHtml).join("")}</div><div class="wft">${foot}</div></section>`;

/** It lies over the whole screen, bottom bar and clock strip too. The posters settle into place as you scroll and never trap a finger (`proximity`). A phone too short for a whole poster gets a smaller man. */
export const WELCOME_CSS = `${MARK_CSS}html:has(#wel:not([hidden])){overflow:hidden}body:has(#wel:not([hidden],.bye)) .nav{visibility:hidden}
#wel{position:fixed;inset:0;padding-top:env(safe-area-inset-top);z-index:8;display:flex;flex-direction:column;background:var(--bg);transition:transform .28s cubic-bezier(.4,0,1,1)}#wel[hidden]{display:none}#wel.bye{transform:translateY(100%)}#wel h1,#wel h2,#wel p{margin:0;max-width:none}
.wsc{container-type:size;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;scroll-snap-type:y proximity;scrollbar-width:none}.wsc::-webkit-scrollbar{display:none}.wsc header{scroll-snap-align:start;display:flex;align-items:center;gap:14px;padding:18px 18px 16px}.wsc header img{display:block;flex:none;width:64px;height:64px;border-radius:15px}#wel h1{font-size:36px;line-height:1;letter-spacing:-.04em;text-wrap:balance}#wel[data-join] h1{font-size:22px;line-height:1.1;flex:1;min-width:0}#wel[data-join] header{gap:12px}#wel[data-join] header img{width:48px;height:48px;border-radius:11px}.wsi{flex:none;height:44px;padding:0 16px;border-radius:22px;background:var(--pale);color:var(--fg);font-size:16px;font-weight:600}
.ps5{box-sizing:border-box;display:flex;flex-direction:column;min-height:calc(100cqh - 172px);scroll-snap-align:start;overflow:hidden;padding:20px 18px 16px;text-decoration:none}.wt5{font-size:16px;font-weight:600}#wel h2{font-size:36px;line-height:1.05;letter-spacing:-.04em;margin:6px 0 8px;text-wrap:balance}#wel .wa5{font-size:18px;line-height:1.35;color:inherit}
.ps5>i{line-height:0;margin:auto 14px 0 auto;width:max-content;min-height:26px}.ps5>i .st{display:block;width:clamp(96px,calc(100cqh - 496px),240px);height:auto}.wc5{position:relative;margin-top:-26px;padding:12px 14px;border-radius:18px;background:#fff;color:var(--fg)}
.wg{display:flex;align-items:center;gap:8px;padding:6px 0}.wg time{flex:none;width:40px;font-size:14px;color:var(--mut)}.wg>span{flex:1;min-width:0}.wg>svg{flex:none}#wel .pt{display:flex;gap:8px;align-items:baseline}#wel .pt .w{flex:none;width:90px}#wel .ps{flex:1;min-width:0;padding:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#wel .ps i{margin:0}
.wc5 table{width:100%;border-collapse:collapse;margin-top:10px}.wc5 th[scope=col]{border:0;font-size:14px;font-weight:400;color:var(--mut);text-align:right;padding:2px 0 2px 8px}.wc5 td,.wc5 th[scope=row]{font-size:18px;font-weight:600;text-align:right;padding:5px 0;border:0}.wc5 th[scope=row]{text-align:left;color:var(--fg)}
#wel .ws{display:flex;gap:10px;padding:6px 0;font-size:16px;line-height:1.3;color:var(--fg)}.ws b{flex:none;width:104px}#wel .wn{margin-top:6px;font-size:14px;color:var(--mut)}#wel .wr{display:flex;align-items:center;gap:10px;padding:5px 0;font-size:16px;line-height:1.3;color:var(--fg)}.wr .pl{font-size:22px;padding:9px 8px;min-width:56px}.wf{flex:none;font-size:28px;letter-spacing:-.03em}
.wft{position:sticky;bottom:0;flex:none;padding:12px 18px calc(16px + env(safe-area-inset-bottom));background:var(--bg)}.wgo{width:100%;height:54px;border-radius:27px;font-size:18px;font-weight:600}
@media(max-width:360px){#wel h1{font-size:28px}#wel[data-join] h1{font-size:18px}#wel h2{font-size:28px}.wc5{padding:10px}.wg{gap:6px}.wg time{width:36px}#wel .pt{gap:4px}#wel .pt .w{width:82px}}@media(max-height:740px){.ps5{padding-top:14px;padding-bottom:12px}.ps5>i{display:flex;align-items:flex-end;height:90px;margin-right:4px}.ps5>i .st{width:128px;flex:none}#wel .wa5{padding-right:92px}.wsc header{padding-top:12px;padding-bottom:12px}}@media(max-width:360px) and (max-height:740px){.ps5>i{height:96px}.ps5>i .st{width:104px}#wel .wa5{padding-right:0}}@media(max-height:620px){.xs{display:none!important}.wsc header img{width:48px;height:48px;border-radius:11px}#wel:not([data-join]) h1{font-size:28px}}@media(min-width:700px){.wsc>*,.wft>*{padding-left:max(18px,calc(50vw - 260px));padding-right:max(18px,calc(50vw - 260px))}.wft>*{padding:0;display:block;max-width:520px;margin:0 auto}}`;

/** Inside the page's own script (src/app.ts). The page someone left is kept as it was, so after a poster is opened the welcome goes once home is off the screen, and going back finds home. Seen once it is closed, a poster is opened or the last one is on screen. A page kept by the phone from before that opens without it. */
export const WELCOME_JS = `{const W=document.getElementById("wel");if(W){const rest=[...W.parentNode.children].filter(x=>x!==W&&x.localName!=="script"),seen=()=>{document.cookie="seen=1;path=/;max-age=31536000;samesite=lax"+(location.protocol==="https:"?";secure":"")},off=x=>rest.forEach(e=>{e.inert=x}),end=()=>{W.hidden=true;off(false)};
if(!("join"in W.dataset)&&/(?:^|; )seen=1/.test(document.cookie))end();else{off(true);const S=W.querySelector(".wsc");for(const k of["touchstart","touchmove","touchend"])W.addEventListener(k,e=>e.stopPropagation(),{passive:true});
// Coming back from another app leaves it where the thumb did. A poster is as tall as the screen allows and an iPhone draws an app that is away at other sizes, so the place is kept as a poster and how far into it, never in points: only a finger, a wheel or a key changes it, and any other move just after the screen changed or came back is undone (src/app.ts does the same for a page)
let spot=[0,0],mine=false,until=0,w=S.clientWidth,h=S.clientHeight;const same=()=>S.clientWidth===w&&S.clientHeight===h,put=()=>{const k=S.children[spot[0]],y=k.offsetTop-S.children[0].offsetTop+spot[1]*k.offsetHeight;if(Math.abs(S.scrollTop-y)>2)S.scrollTo({top:y,behavior:"instant"})},moved=()=>{mine=false;until=Date.now()+2000;w=S.clientWidth;h=S.clientHeight;if(h&&!document.hidden)put()};
for(const k of["touchstart","pointerdown","wheel","keyup"])W.addEventListener(k,()=>{mine=true},{passive:true,capture:true});
S.addEventListener("scroll",()=>{if(mine&&same()&&!document.hidden){const c=[...S.children],y=S.scrollTop+c[0].offsetTop,i=Math.max(0,c.findLastIndex(k=>k.offsetTop<=y+1));spot=[i,(y-c[i].offsetTop)/c[i].offsetHeight]}else if(!mine&&Date.now()<until&&!document.hidden)put();if(!document.hidden&&S.scrollTop+S.clientHeight>=S.scrollHeight-60)seen()},{passive:true});
new ResizeObserver(()=>{if(!same())moved()}).observe(S);when(document,"visibilitychange",()=>{if(document.hidden)mine=false;else{moved();requestAnimationFrame(moved)}});
W.addEventListener("click",e=>{if(e.target.closest("[data-si]"))document.getElementById("sg-invited")?.click();else if(e.target.closest("a.ps5")){seen();new MutationObserver((_,o)=>{if(!W.isConnected){o.disconnect();end()}}).observe(document.body,{childList:true,subtree:true})}else if(e.target.closest("[data-in]")){seen();if(matchMedia("(prefers-reduced-motion:reduce)").matches)return end();W.classList.add("bye");setTimeout(end,280)}})}}}`;

/** Home with the welcome over it. The page's own script and its rules (src/door.ts) stay as they are: this one joins it. */
export async function withWelcome(res: Response, l: Poster[], join = false): Promise<Response> {
  const html = await res.text(), open = /<script data-page nonce="[^"]+">app\.run\(\(\{when,every,redo\}\)=>\{/.exec(html); if (!open) return new Response(html, res);
  const at = open.index + open[0].length;
  return new Response((html.slice(0, at) + WELCOME_JS + html.slice(at)).replace(/(<style data-page>[\s\S]*?)<\/style>/, (_, s) => `${s}${WELCOME_CSS}</style>`).replace("</main>", () => `${welcomeHtml(l, join)}</main>`), res);
}
/** Whether this phone has had it. */
export const sawWelcome = (req: Request) => /(?:^|; )seen=1(?:;|$)/.test(req.headers.get("cookie") ?? "");
