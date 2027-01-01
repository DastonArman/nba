/**
 * Injuries (`/hurt`): everyone who is hurt, opened from the Injuries tile on News (his pick "2. News only", Dec 31 2026, over a tile on Stats too: "I do see how injuries doesn't perfectly fit into either news or stats really"). The job: who is hurt, what is wrong, and when is he back, for any player in the league
 * (his ask, Dec 29 2026: "view all injuries across league with info per injury to satisfy all curiosity Deanna would havr").
 * Every line of the injury report about a player who is hurt or away, the best players first; a tap sorts them by when they are back or by team (his pick "4 Switch", then "have the default sort by stars like that first option"). A tap opens his injury under his row. Typing a name or picking a team narrows it (src/listfind.ts), because he came for two players and had to scroll. For the same reason it opens with the names: search, one line on the team that misses most (src/hurtstories.ts), then the stars (his pick "1. Names right away", the same night). Who is only resting or ill comes after the injured.
 * It works out nothing another file owns: when he is back is `backOn` (src/newshurt.ts), what is wrong is `whatHurts` (src/hurt.ts), his games are `manyNights` (src/gamelog.ts), who comes first is `readNow`'s worth.
 * What we don't have, and never fill in: injuries before Dec 9 2026 (when we began keeping the report), and how bad it is when the note doesn't say.
 * Saved by the cron, so opening the page reads one row. The words that depend on the day are worked out when it is opened.
 */
import { teamNick } from "./rows";
import type { Env } from "./ingest";
import { manyNights, recordOf } from "./gamelog";
import { onlyTraded } from "./hurt";
import { faced, hurtCard, HURT_CARD_CSS, ny, typo, wrong, type HurtMan, type Spell } from "./hurtcard";
import { seasonOf } from "./live";
import { caught } from "./log";
import { comingGames, nextFor, type Coming } from "./nextgame";
import { backOn, soonest } from "./newshurt";
import { poster, POSTER_COLORS } from "./playerart";
import { shortName } from "./shortnames";
import { LOGO_TEAMS } from "./teamlogo";
import { findBar, LIST_FIND_CSS, LIST_FIND_JS, plainKey } from "./listfind";
import { readNow, stopped, type TeamsNow } from "./teamsnow";
import { worstHit } from "./hurtstories";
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
const MONTH = 5 + 31;
/** Which group he is in, soonest first. */
export function groupOf(b: string, now: Date): number {
  if (/^(Maybe|Likely|Doubtful)/.test(b)) return 0; if (b === "Day to day") return 1; if (/^Out /.test(b)) return 2; if (b === "No date yet") return 5; if (b === "Next season") return 6;
  return soonest(b, now) <= MONTH ? 3 : 4;
}
/** The names of the groups. The first and third name the day when it is the same for all of them. */
function groupNames(backs: string[]): string[] {
  const one = (re: RegExp) => { const d = new Set(backs.map((b) => re.exec(b)?.[1]).filter(Boolean)); return d.size === 1 ? [...d][0]! : "the next game"; }, may = one(/^(?:Maybe|Likely|Doubtful) (\w+)$/), out = one(/^Out (\w+)$/);
  return [may === "the next game" ? "May play the next game" : `May play ${may}`, "Day to day", `Out ${out === "the next game" ? "for the next game" : out}, no return date yet`, "Could return within a month", "More than a month away", "No date yet", "Out for the season"];
}
/** Faces of the list that load with the page, beside the five of the stories. The rest load as they come near: the site stops an address that asks for 100 things in 10 seconds, and this list alone has more men than that. */
const FACES = 15;
export function renderHurt(d: HurtList | null, now: Date, visitor: boolean, teams: TeamsNow | null = null, coming: Coming[] = []): string {
  const top = `${back("/news", "News")}<h1>Injuries</h1>`; if (!d) return `${top}<p class="sub">The injury report hasn’t loaded yet. Try again in a few minutes.</p>`;
  const away = (m: HurtMan) => +NOT_HURT.test(wrong(m.c, m.lc)), all = [...d.men].sort((a, b) => away(a) - away(b)).map((m) => { const b = backOn(m, now); return { m, b, g: groupOf(b, now) }; }), names = groupNames(all.map((x) => x.b)), seen = new Date(d.seen), late = +now - +seen > 6 * 3600_000;
  const plain = (g: number, b: string) => (g === 0 && /^Maybe/.test(b) && !/next game/.test(names[0])) || g === 1 || (g === 2 && !/next game/.test(names[2])) || g > 4; // the group's name already says it
  const order = [...all].sort((x, y) => x.g - y.g || (x.g === 4 ? soonest(x.b, now) - soonest(y.b, now) : 0)), at = new Map(order.map((x, i) => [x, i])); // best first inside a group: `men` is, and the sort keeps it
  const keyOf = (m: HurtMan) => { const s = shortName(m.name); return esc(plainKey(`${m.name} ${s === m.name ? "" : s} ${m.nick} ${m.abbr}`).replace(/\s+/g, " ")); };
  const clubs = d.teams?.length ? d.teams : [...new Map(d.men.map((m) => [m.abbr, [m.abbr, m.nick, m.team] as [string, string, string]])).values()], bar = findBar(clubs.map(([abbr, name, id]) => ({ abbr, name, color: POSTER_COLORS[id]?.[0] ?? "#dfe4ea" })));
  const rows = all.map((x, i) => { const { m, b, g } = x, face = poster({ pid: m.pid, team: m.team }, 44, true, true); return `<li data-t="${esc(m.abbr)}" data-n="${esc(m.nick)}" data-k="${keyOf(m)}" data-g="${g}" data-o="${at.get(x)}">${opens(`hm${plain(g, b) ? " q" : ""}`, faced(i < FACES ? face : face.replace("<image href=", "<image data-f="), m.espn) + `<span><b>${typo(m.name)}</b><small><i>${esc(m.nick)}, </i><u>${typo(wrong(m.c, m.lc)) || "no reason given"}</u></small></span><em>${b}</em>`, typo(m.name), hurtCard(m, now, visitor, { row: true, next: nextFor(coming, m.abbr, now)?.text }))}</li>`; }).join("");
  const when = seen.toLocaleString("en-US", { ...(late ? { weekday: "long" as const } : {}), hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).replace(/^(\w+day)(?:,| at)? /, "$1, ");
  const hit = worstHit(d.men, teams);
  return `${top}${bar}${hit ? `<p class="hit"><b>${typo(hit.title)}.</b> ${typo(hit.under)}</p>` : ""}<p class="sub hs1">${d.men.length} players, as of ${when}.</p><div class="sg" id="hs" role="group" aria-label="Sort by">${["Stars first", "Return date", "By team"].map((x, i) => `<button type="button" aria-pressed="${!i}"><span>${x}</span></button>`).join("")}</div><div id="hl" data-names="${esc(JSON.stringify(names))}"><ul>${rows}</ul></div><p id="hz" aria-live="polite" hidden></p>`;
}
/** A list of two is as tall as a list of 119 to the page, so nothing jumps while someone types. */
const CSS = `#hs[hidden]{display:none}#hl{min-height:100vh}#hl:empty{display:none}#hz{color:var(--mut);margin:14px 0 0;padding:0 0 100vh}#hz[hidden]{display:none}.hit{font-size:16px;line-height:1.4;margin:2px 0 18px;text-wrap:pretty}.hit b{display:block;font-size:18px;line-height:1.25;letter-spacing:-.015em;text-wrap:balance}.hs1{margin:0 0 14px}#hl ul{list-style:none;margin:0;padding:0}#hl li{border-top:1px solid var(--line)}#hl h2{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin:32px 0 10px}#hl section:first-child h2{margin-top:24px}#hl h2 i{font-style:normal;font-weight:400;font-size:16px;color:var(--mut);letter-spacing:0}
.hm{all:unset;box-sizing:border-box;display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:12px;align-items:center;width:100%;padding:9px 0;white-space:normal;cursor:pointer;-webkit-tap-highlight-color:transparent}.hm:active{opacity:.55}.hm:focus-visible{outline:3px solid #2f6bff}.hm b{display:block;font-weight:600;line-height:1.25}.hm small{display:block;font-size:14px;line-height:1.35;color:var(--mut)}.hm i,.hm u{font-style:normal;text-decoration:none}.hm em{font-style:normal;color:var(--body);text-align:right;max-width:140px;line-height:1.25}.wb .hm.q em{display:none}#hl>ul{margin-top:14px}#hl>ul>li:first-child{border-top:0}
.tm .hm i{display:none}.tm .hm u{display:inline-block}.tm .hm u:first-letter{text-transform:uppercase}@media(max-width:359px){.hm em{max-width:92px}}`;
/** The same rows, narrowed (who is found stands right under the box, so the keyboard never covers him) by what is typed or picked, and moved into groups by when he is back or by team, and back. What was picked is kept while the site is open. */
const JS = `{const L=document.getElementById("hl"),B=[...document.querySelectorAll("#hs button")];if(L&&B.length){const U=L.firstElementChild,all=[...U.children],N=JSON.parse(L.dataset.names),Z=document.getElementById("hz");H=document.querySelectorAll(".hit,.hs1");let by=0;
const io=new IntersectionObserver(e=>{for(const x of e)if(x.isIntersecting){const f=x.target.querySelector("[data-f]");io.unobserve(x.target);if(f){f.setAttribute("href",f.dataset.f);f.removeAttribute("data-f")}}},{rootMargin:"600px 0px"});for(const r of all)if(r.querySelector(".hm [data-f]"))io.observe(r);
const part=(name,rows)=>{const s=document.createElement("section"),h=document.createElement("h2"),n=document.createElement("span"),c=document.createElement("i"),u=document.createElement("ul");n.textContent=name;c.textContent=rows.length;h.append(n,c);u.append(...rows);s.append(h,u);return s};
const redraw=()=>{for(const x of H)x.hidden=asked();B[0].parentElement.hidden=!!typed;const i=by,R=all.filter(narrow);L.className=["","wb","tm"][i];Z.hidden=!!R.length;Z.textContent=R.length?"":team?(typed?"Nobody by that name is hurt on this team. Try all teams.":"Nobody on this team is hurt."):"Nobody by that name is hurt. Check the spelling, or try a last name.";if(!R.length){L.replaceChildren();return}if(!i){U.replaceChildren(...R);L.replaceChildren(U);return}
const G=i===1?N.map((n,g)=>[n,R.filter(r=>+r.dataset.g===g).sort((a,b)=>a.dataset.o-b.dataset.o)]):[...new Set(R.map(r=>r.dataset.n))].sort((a,b)=>a.localeCompare(b)).map(t=>[t,R.filter(r=>r.dataset.n===t)]);
L.replaceChildren(...G.filter(g=>g[1].length).map(g=>part(...g)))},turn=i=>{by=i;B.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));redraw()};
${LIST_FIND_JS}
B.forEach((b,i)=>b.addEventListener("click",()=>{turn(i);try{sessionStorage.setItem("hurt:by",String(i))}catch(e){}}));try{const k=+sessionStorage.getItem("hurt:by");if(k===1||k===2)turn(k)}catch(e){}}}`;
export const hurtHtml = (d: HurtList | null, now: Date, visitor: boolean, teams: TeamsNow | null = null, coming: Coming[] = []): Response => page("Injuries", `${nav("news")}${renderHurt(d, now, visitor, teams, coming)}`, { css: LIST_FIND_CSS + CSS + HURT_CARD_CSS, script: JS });
export const hurtPage = async (env: Env, visitor: boolean, now = new Date()): Promise<Response> => { const [d, teams, coming] = await Promise.all([savedHurt(env), readNow(env, now), comingGames(env, now).catch(caught("hurt list next games"))]); return hurtHtml(d, now, visitor, teams, coming ?? []); };
