/**
 * Injuries (`/hurt`): everyone who is hurt, opened from the Injuries tile on News (his pick "2. News only", Dec 31 2026, over a tile on Stats too: "I do see how injuries doesn't perfectly fit into either news or stats really"). The job: who is hurt, what is wrong, and when is he back, for any player in the league
 * (his ask, Dec 29 2026: "view all injuries across league with info per injury to satisfy all curiosity Deanna would havr").
 * A TOOL FOR THE FAN WHO HATES INJURY NEWS, not stories (his words, Dec 31 2026). Players is the list by when they may be back (his pick "1. List by when", the same night, no view of return dates of its own): four groups, the best players first, four of them until "See all". Teams is src/hurtteams.ts, Season src/hurtseasonview.ts.
 * Typing a name or picking a team narrows it (src/listfind.ts), because he came for two players and had to scroll; a healthy man is found too and says "No injury listed", so nobody has to guess. A tap opens his injury under his row. Who is only resting or ill comes after the injured.
 * It works out nothing another file owns: when he is back is `backOn` (src/newshurt.ts), what is wrong is `whatHurts` (src/hurt.ts), his games are `manyNights` (src/gamelog.ts), who comes first is `readNow`'s worth.
 * What we don't have, and never fill in: injuries before Dec 9 2026 (when we began keeping the report), and how bad it is when the note doesn't say.
 * Saved by the cron, so opening the page reads one row. The words that depend on the day are worked out when it is opened.
 */
import { teamNick } from "./rows";
import type { Env } from "./ingest";
import { manyNights, recordOf } from "./gamelog";
import { hurtShort, onlyTraded } from "./hurt";
import { faced, hurtCard, HURT_CARD_CSS, ny, typo, wrong, type HurtMan, type Spell } from "./hurtcard";
import { seasonOf } from "./live";
import { caught } from "./log";
import { comingGames, nextFor, type Coming } from "./nextgame";
import { backOn, nextCheck, soonest } from "./newshurt";
import { MARK_CSS } from "./charts";
import { poster, POSTER_COLORS } from "./playerart";
import { shortName } from "./shortnames";
import { readPeople, type People } from "./statspage";
import { LOGO_TEAMS, LOGO_V } from "./teamlogo";
import { findBar, LIST_FIND_CSS, LIST_FIND_JS, plainKey } from "./listfind";
import { readNow, stopped, type TeamsNow } from "./teamsnow";
import { readCost, type SeasonCost } from "./hurtseason";
import { SEASON_CSS, SEASON_JS, seasonView } from "./hurtseasonview";
import { TEAMS_CSS, teamsView } from "./hurtteams";
import { back, esc, nav, opens, page } from "./ui";

type Q = (sql: string, binds?: unknown[]) => Promise<any[]>;
export interface HurtList { at: number; /** when the injury report was last read */ seen: string; men: HurtMan[]; /** the 30 teams to pick from: abbreviation, short name, ESPN's id */ teams?: [string, string, string][] }

/** A line that says he played or signed, and nothing about being hurt: the report keeps some of those for weeks. */
const FINE = /\b(recorded|scored|tallied|posted|contributed|signed a|come off the bench)\b/i, AWAY = /\b(out|miss|sidelined|surgery|questionable|doubtful|probable|re-?evaluated|won't|will not|return|day-to-day|week-to-week)\b/i;
export const isHurt = (c: string) => !stopped(c) && !(FINE.test(c) && !AWAY.test(c));
const NOT_HURT = /^(rest|illness|migraine|personal)/, WHERE = /\b(ACL|MCL|PCL|UCL|AC joint|Achilles|rotator cuff|labrum|meniscus|patellar|pectoral|hamstring|quad(?:riceps)?|groin|adductor|calf|thigh|glute|shin|tibia|fibula|knee|ankle|foot|midfoot|heel|toe|hip|pelvis|oblique|abdom\w+|ribs?|shoulder|elbow|forearm|wrist|hand|finger|thumb|neck|nose|eye|jaw|back|concussion)\b/i, SIDE = /\b(left|right)\b/i;
/** Different words for the same part: the report changes them from one day to the next. */
const PARTS: [RegExp, string][] = [[/^(?:acl|mcl|pcl|patellar|meniscus|knee)$/, "knee"], [/^(?:ac joint|rotator cuff|labrum|shoulder)$/, "shoulder"], [/^(?:ucl|elbow)$/, "elbow"], [/^quad/, "quad"], [/^(?:groin|adductor)$/, "groin"], [/^(?:oblique|abdom)/, "abdomen"], [/^(?:shin|tibia|fibula)$/, "shin"], [/^(?:foot|midfoot|heel|toe)$/, "foot"]];
const partOf = (x: string) => { const p = WHERE.exec(x)?.[0].toLowerCase() ?? ""; return PARTS.find(([re]) => re.test(p))?.[1] ?? p; };
/** The other injuries in the report's history, oldest first. Lines about the same part of the body are one injury, however often it was cleared and listed again; the one he has now is left out. */
export function spells(lines: { c: string | null; at: string }[], now: string): Spell[] {
  const same = (a: string, b: string) => { const p = partOf(a), s = SIDE.exec(a)?.[0].toLowerCase(), t = SIDE.exec(b)?.[0].toLowerCase(); return !!p && p === partOf(b) && (!s || !t || s === t); }, out: Spell[] = [];
  for (const l of lines) {
    const what = wrong(l.c), day = ny(l.at); if (!what || NOT_HURT.test(what) || !WHERE.test(what) || same(what, now)) continue;
    const s = out.find((x) => same(x.what, what)); if (!s) out.push({ what, from: day, to: day }); else { s.to = day; if (what.length > s.what.length) s.what = what; }
  }
  return out;
}

export async function buildHurt(qs: Q, qk: Q, worth: Map<string, number>, now: Date): Promise<HurtList> {
  const [notes, past, clubs] = await Promise.all([
    qs("SELECT p.player_id pid, p.espn_id espn, p.name, t.abbr, t.name club, p.team_espn_id team, i.status, i.short_comment c, i.long_comment lc, i.reported_at ra, i.last_seen seen FROM injury_latest i JOIN players p ON p.player_id = i.player_id JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.active = 1"),
    qs("SELECT player_id pid, short_comment c, reported_at at FROM injury_history WHERE kind = 'set' AND reported_at >= '2026-10-01' AND player_id IN (SELECT player_id FROM injury_latest) ORDER BY seen_at"),
    qs("SELECT abbr, name, espn_id id FROM teams")]);
  const men = notes.filter((n) => isHurt(n.c ?? "") && !onlyTraded(n.c, n.lc)), moved = new Set<string>(), nights = await manyNights(qk, seasonOf(now), men.map((m) => ({ espn: String(m.espn), abbr: m.abbr })), moved);
  return { at: Math.floor(+now / 1000), seen: notes.map((n) => n.seen as string).sort().pop() ?? now.toISOString(), teams: clubs.filter((t) => LOGO_TEAMS.includes(t.abbr)).map((t): [string, string, string] => [t.abbr, teamNick(t.name), String(t.id)]), men: men.map(({ club, seen, ...n }): HurtMan => {
    const g = nights.get(String(n.espn)) ?? [], off = g.filter((x) => x.min === null), on = g.filter((x) => x.min !== null);
    return { ...n, espn: String(n.espn), team: String(n.team), nick: teamNick(club), worth: worth.get(`${n.name}|${n.abbr}`) ?? 0, last: on.length ? on[on.length - 1].night : "", missed: off.length, ...(g.length ? { done: g[g.length - 1].night } : {}), ...(moved.has(String(n.espn)) ? { moved: true } : {}), off: recordOf(off), on: recordOf(on), also: spells(past.filter((p) => p.pid === n.pid), wrong(n.c, n.lc)) };
  }).sort((a, b) => b.worth - a.worth || a.name.localeCompare(b.name)) };
}

const KEY = "hurt:all", EVERY = 30 * 60;
const qOf = (db: D1Database): Q => async (sql, b = []) => (await db.prepare(sql).bind(...b).all<any>()).results;
/** Cron: twice an hour, and after every change in the injury report (`readNow` is renewed within five minutes of one). */
export async function hurtTick(env: Env, now = new Date()): Promise<boolean> {
  if (!env.STATS_DB) return false;
  const [old, teams] = await Promise.all([savedHurt(env), readNow(env, now)]), at = +now / 1000;
  if (old && at - old.at < EVERY && !(teams && Date.parse(teams.at) / 1000 > old.at)) return false;
  const d = await buildHurt(qOf(env.STATS_DB), qOf(env.DB), new Map((teams?.teams ?? []).flatMap((t) => t.men.map((m) => [`${m.name}|${m.from ?? t.abbr}`, m.worth] as const))), now); if (!d.men.length) return false; // a report read badly; nobody hurt never happens
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify(d)).run();
  return true;
}
export async function savedHurt(env: Env): Promise<HurtList | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); return r ? JSON.parse(r.value) : null;
}
/** The men on the list who are on these teams (ESPN ids), so home reads a few of them and not the whole league. */
export async function hurtOn(env: Env, teams: string[]): Promise<HurtMan[]> {
  if (!teams.length) return [];
  return (await env.DB.prepare("SELECT m.value v FROM kb_report r, json_each(r.value, '$.men') m WHERE r.key = ? AND json_extract(m.value, '$.team') IN (SELECT value FROM json_each(?))").bind(KEY, JSON.stringify(teams)).all<{ v: string }>()).results.map((r) => JSON.parse(r.v));
}
/** How many are in it, for the row on News; null before the first save. */
export const countHurt = async (env: Env): Promise<number | null> => (await env.DB.prepare("SELECT json_array_length(value, '$.men') n FROM kb_report WHERE key = ?").bind(KEY).first<{ n: number }>())?.n ?? null;

/* ---------- the page ---------- */
/** From the 22nd on "this month" is nearly over, so the group takes in the next one; its last days are not worth naming. */
const lateIn = (now: Date) => +ny(now.toISOString()).slice(8) >= 22;
/** Which of the four groups he is in (his pick "1. List by when", Jan 1 2027, which took the place of the Return date view): may play the next game, this month at the earliest, no date, later. */
export function groupOf(b: string, now: Date): number {
  if (/^(Maybe|Likely|Doubtful)/.test(b) || b === "Day to day") return 0; if (/^Out /.test(b) || b === "No date yet") return 2; if (/^(Weeks from|Week to week)/.test(b)) return 1; if (b === "Next season" || /^Months from/.test(b)) return 3;
  const [y, m] = ny(now.toISOString()).split("-").map(Number); return soonest(b, now) <= 5 + (Date.UTC(y, m + +lateIn(now), 1) - +now) / 86400_000 ? 1 : 3;
}
export function groupNames(now: Date): string[] {
  const [m, day] = ny(now.toISOString()).slice(5).split("-").map((x, i) => +x - +!i), month = (n: number) => new Date(Date.UTC(2026, (m + n) % 12, 15)).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }), late = lateIn(now);
  return ["Next game in doubt", late ? `${day < 29 ? `${month(0)} or ` : ""}${month(1)}${day < 29 ? "" : " at the earliest"}` : `${month(0)} at the earliest`, "No return date", `${month(late ? 2 : 1)} or later`];
}
/** "at Rockets" under "Doubtful Friday": only when his team's next game is that day. */
function against(b: string, next: string | undefined, now: Date): string {
  const day = /^(?:Maybe|Likely|Doubtful) (\w+)$/.exec(b)?.[1], g = /^(\w+) ((?:vs|at) [^,]+)/.exec(next ?? ""); if (!day || !g) return "";
  const at = g[1] === "Tomorrow" ? new Date(+now + 18 * 3600_000).toLocaleDateString("en-US", { weekday: "short", timeZone: "America/New_York" }) : g[1];
  return day === "tonight" ? (/^(Today|Tonight)$/.test(at) ? g[2] : "") : day.slice(0, 3) === at ? g[2] : "";
}
/** Faces of the list that load with the page, beside the five of the stories. The rest load as they come near: the site stops an address that asks for 100 things in 10 seconds, and this list alone has more men than that. */
const FACES = 15;
export function renderHurt(d: HurtList | null, now: Date, visitor: boolean, teams: TeamsNow | null = null, coming: Coming[] = [], /** everyone on a roster, so that a man who isn’t hurt is found too */ rostered: People["players"] = [], cost: SeasonCost | null = null): string {
  const top = `${back("/news", "News")}<h1>Injuries</h1>`; if (!d) return `${top}<p class="sub">The injury report hasn’t loaded yet. Try again in a few minutes.</p>`;
  const away = (m: HurtMan) => +NOT_HURT.test(wrong(m.c, m.lc)), all = [...d.men].sort((a, b) => away(a) - away(b)).map((m) => { const b = backOn(m, now); return { m, b, g: nextCheck(b, m.c) ? 2 : groupOf(b, now) }; }), names = groupNames(now), seen = new Date(d.seen), late = +now - +seen > 6 * 3600_000;
  const keyOf = (m: HurtMan) => { const s = shortName(m.name); return esc(plainKey(`${m.name} ${s === m.name ? "" : s} ${m.nick} ${m.abbr}`).replace(/\s+/g, " ")); };
  const clubs = d.teams?.length ? d.teams : [...new Map(d.men.map((m) => [m.abbr, [m.abbr, m.nick, m.team] as [string, string, string]])).values()], bar = findBar(clubs.map(([abbr, name, id]) => ({ abbr, name, color: POSTER_COLORS[id]?.[0] ?? "#dfe4ea" })));
  const rows = all.map((x, i) => { const { m, b, g } = x, next = nextFor(coming, m.abbr, now)?.text, check = nextCheck(b, m.c), under = (g === 0 && against(b, next, now)) || (m.missed ? `Missed ${m.missed} game${m.missed > 1 ? "s" : ""}` : ""), face = poster({ pid: m.pid, team: m.team }, 44, true, true); return `<li data-t="${esc(m.abbr)}" data-k="${keyOf(m)}" data-g="${g}">${opens(`hm${b === "No date yet" && under ? " q" : ""}`, faced(i < FACES ? face : face.replace("<image href=", "<image data-f="), m.espn) + `<span><b>${typo(m.name)}</b><small><i>${esc(m.nick)}, </i><u>${typo(hurtShort(m.c, m.lc).replace("contusion", "bruise")) || "no reason given"}</u></small></span><em><span>${check ? `Next update ${check}` : b.replace("All-Star break", "Mid February")}</span>${under ? `<small>${under}</small>` : ""}</em>`, typo(m.name), hurtCard(m, now, visitor, { row: true, next }))}</li>`; }).join("");
  const when = seen.toLocaleString("en-US", { ...(late ? { weekday: "long" as const } : {}), hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).replace(/^(\w+day)(?:,| at)? /, "$1, ");
  const on = new Set(d.men.map((m) => m.espn)), fit = rostered.filter((p) => !on.has(p[0])).map(([espn, name, abbr]) => { const s = shortName(name); return [espn, name, abbr, s === name || plainKey(name).includes(plainKey(s)) ? "" : s].join("|"); }).join(";"), games = clubs.map(([abbr, name]) => [abbr, name, nextFor(coming, abbr, now)?.text ?? ""].join("|")).join(";");
  return `${top}${bar}<div class="sg" id="hs" role="group" aria-label="Show">${["Players", "Teams", "Season"].map((x, i) => `<button type="button" aria-pressed="${!i}"><span>${x}</span></button>`).join("")}</div><div id="hl" data-names="${esc(JSON.stringify(names))}" data-fit="${esc(fit)}" data-next="${esc(games)}"><ul>${rows}</ul></div><div id="ht" hidden>${teamsView(all, teams, now, visitor, (abbr) => nextFor(coming, abbr, now)?.text)}</div><div id="hy" hidden>${seasonView(cost, new Map(clubs.map(([abbr, nick, id]) => [abbr, { nick, id }])))}</div><p id="hz" aria-live="polite" hidden></p><p class="sub hs1">${d.men.length} players, as of ${when}.</p>`;
}
/** A list of two is as tall as a list of 119 to the page, so nothing jumps while someone types. */
const CSS = `#hs[hidden]{display:none}#hl{min-height:80vh}#hl:empty{display:none}#hz{color:var(--mut);margin:14px 0 0;padding:0 0 100vh}#hz[hidden]{display:none}.hs1{margin:24px 0 0}#ht[hidden],#hy[hidden],#hl[hidden],.hs1[hidden],#hl li[hidden]{display:none}.hsa{all:unset;cursor:pointer;flex:none;font-size:14px;font-weight:400;letter-spacing:0;color:var(--mut);padding:12px 0 12px 16px;margin:-12px 0;-webkit-tap-highlight-color:transparent}.hsa:active{opacity:.55}.hsa:focus-visible{outline:3px solid #2f6bff}#hl ul{list-style:none;margin:0;padding:0}#hl li{border-top:1px solid var(--line)}#hl h2{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:32px 0 10px}#hl section:first-child h2{margin-top:24px}
.hm{all:unset;box-sizing:border-box;display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:12px;align-items:center;width:100%;padding:9px 0;white-space:normal;cursor:pointer;-webkit-tap-highlight-color:transparent}.hm:active{opacity:.55}.hm:focus-visible{outline:3px solid #2f6bff}.hm b{display:block;font-weight:600;line-height:1.25}.hm small{display:block;font-size:14px;line-height:1.35;color:var(--mut)}.hm i,.hm u{font-style:normal;text-decoration:none}.hm em{font-style:normal;color:var(--body);text-align:right;max-width:168px;line-height:1.25}.hm em span{display:block}.hm em small{white-space:nowrap}.wb .hm.q em span{display:none}.wb .hm.q em small{font-size:16px;color:var(--body)}a.hm img{width:44px;height:44px;object-fit:contain}#hl>ul{margin-top:14px}#hl>ul>li:first-child{border-top:0}
@media(max-width:359px){.hm em{max-width:118px}}`;
/** Players a group shows before "See all". */
const MOST = 4;
/** The same rows, narrowed (who is found stands right under the box, so the keyboard never covers him) by what is typed or picked, and moved into groups by when he may be back; Teams is a part of its own (src/hurtteams.ts). A name that isn’t on the list is looked up among everyone on a roster, so nobody has to guess whether "not found" means healthy. What was picked is kept while the site is open. */
const JS = `{${SEASON_JS}
const L=document.getElementById("hl"),B=[...document.querySelectorAll("#hs button")];if(L&&B.length){const U=L.firstElementChild,all=[...U.children],N=JSON.parse(L.dataset.names),Z=document.getElementById("hz"),T=document.getElementById("ht"),Y=document.getElementById("hy"),W=document.querySelector(".hs1"),F=L.dataset.fit.split(";").filter(Boolean).map(x=>x.split("|")),X=new Map(L.dataset.next.split(";").map(x=>x.split("|")).map(x=>[x[0],x]));let by=0;const wide=new Set;
const io=new IntersectionObserver(e=>{for(const x of e)if(x.isIntersecting){io.unobserve(x.target);for(const f of x.target.querySelectorAll(":scope>* svg [data-f]")){f.setAttribute("href",f.dataset.f);f.removeAttribute("data-f")}}},{rootMargin:"600px 0px"});for(const r of all)if(r.querySelector(".hm [data-f]"))io.observe(r);for(const r of T.querySelectorAll(".his"))io.observe(r);
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e},key=s=>s.toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f.'’]/g,"");
const part=(name,rows,g)=>{const s=el("section"),h=el("h2"),u=el("ul");h.append(el("span","",name));rows.forEach(r=>r.hidden=false);if(rows.length>MOST){const b=el("button","hsa"),say=()=>{const on=wide.has(g);b.textContent=on?"Show fewer":"See all "+rows.length;b.setAttribute("aria-expanded",String(on));rows.forEach((r,i)=>r.hidden=!on&&i>=MOST)};b.type="button";b.addEventListener("click",()=>{wide.has(g)?wide.delete(g):wide.add(g);say()});say();h.append(b)}u.append(...rows);s.append(h,u);return s};
const healthy=()=>typed.length<2?[]:F.filter(p=>(!team||p[2]===team)&&(" "+key(p[1])+" "+key(p[3])).includes(" "+typed)).slice(0,6).map(p=>{const l=el("li"),a=el("a","hm"),g=el("img"),n=el("span"),e=el("em"),c=X.get(p[2])||["",p[2],""];g.src="/f/logo-LOGO-"+p[2].toLowerCase()+".png";g.alt="";a.href="/player/"+p[0];n.append(el("b","",p[1]),el("small","",c[1]));e.append(el("span","","No injury listed"));if(c[2])e.append(el("small","",c[2]));a.append(g,n,e);l.append(a);return l});
const redraw=()=>{const i=by,any=asked();T.hidden=any||i!==1;Y.hidden=any||i!==2;L.hidden=!any&&!!i;W.hidden=any||i===2;if(!Y.hidden)hq();B[0].parentElement.hidden=!!typed;const R=all.filter(narrow),P=healthy();L.className=any?"":"wb";Z.hidden=!!(R.length||P.length);Z.textContent=R.length||P.length?"":typed?(team?"Nobody by that name on this team. Try all teams.":"Nobody by that name. Check the spelling, or try a last name."):"Nobody on this team is hurt.";if(any){for(const r of R)r.hidden=false;if(R.length||P.length){U.replaceChildren(...R,...P);L.replaceChildren(U)}else L.replaceChildren();return}
if(!i)L.replaceChildren(...N.map((n,g)=>[n,R.filter(r=>+r.dataset.g===g),g]).filter(g=>g[1].length).map(g=>part(...g)))},turn=i=>{by=i;B.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));redraw()};
${LIST_FIND_JS}
B.forEach((b,i)=>b.addEventListener("click",()=>{turn(i);try{sessionStorage.setItem("hurt:by",String(i))}catch(e){}}));try{const k=+sessionStorage.getItem("hurt:by");turn(k===1||k===2?k:0)}catch(e){turn(0)}}}`.replace("LOGO", String(LOGO_V)).replaceAll("MOST", String(MOST));
export const hurtHtml = (d: HurtList | null, now: Date, visitor: boolean, teams: TeamsNow | null = null, coming: Coming[] = [], rostered: People["players"] = [], cost: SeasonCost | null = null): Response => page("Injuries", `${nav("news")}${renderHurt(d, now, visitor, teams, coming, rostered, cost)}`, { css: LIST_FIND_CSS + MARK_CSS + CSS + TEAMS_CSS + SEASON_CSS + HURT_CARD_CSS, script: JS });
export const hurtPage = async (env: Env, visitor: boolean, now = new Date()): Promise<Response> => { const [d, teams, coming, people, cost] = await Promise.all([savedHurt(env), readNow(env, now), comingGames(env, now).catch(caught("hurt list next games")), readPeople(env, now).catch(caught("hurt list everyone")), readCost(env).catch(caught("hurt list season"))]); return hurtHtml(d, now, visitor, teams, coming ?? [], people?.players ?? [], cost ?? null); };
