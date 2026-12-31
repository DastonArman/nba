/**
 * How teams play on the pages: all 30 by kind (/stats/styles), and "How they play" on a team's own page. His picks, Dec 31 2026: "1. By kind", "1. A part of its own", both ends of the floor, and the offense rank beside each team
 * ("a habit alone makes you ask: and is that good?"). The habits, the kinds and every word come from src/styles.ts; nothing is worked out here.
 */
import { STORY_PAGE_CSS } from "./changetable";
import { styleStories } from "./stylestories";
import { topStories } from "./topstories";
import { readBreaks } from "./breaks";
import { MARK_CSS, placeMark } from "./charts";
import { paceOf } from "./gamelog";
import type { Env } from "./ingest";
import { teamHref } from "./links";
import { seasonOf } from "./live";
import { poster } from "./playerart";
import { day, typo } from "./posterpage";
import { readRankings } from "./rankings";
import { teamNick } from "./rows";
import { todaysStars } from "./stars";
import { readPeople } from "./statspage";
import { NAMED, withWhy } from "./stylewhy";
import { aboutKind, byKind, cardOf, lineOf, playRows, stylesOf, type StyleRow, type Styles, type Why } from "./styles";
import { teamNumbers, type Counts } from "../stats/src/teamnums";
import { back, emptyPage, esc, goRows, nav, opens, page } from "./ui";

/** Games each team needs before a habit is worth naming. */
const GAMES = 10;
export async function readStyles(env: Env, now = new Date()): Promise<Styles | null> {
  if (!env.STATS_DB) return null; const season = seasonOf(now);
  const [r, b, men] = await Promise.all([env.STATS_DB.prepare("SELECT t.abbr, l.split, l.vals FROM stat_latest l JOIN teams t ON t.team_id = l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.season=? AND l.phase='regular' AND l.entity_kind='team' AND l.split IN ('team','opponent')").bind(season).all<{ abbr: string; split: string; vals: string }>(), readBreaks(env, season),
    env.STATS_DB.prepare(`SELECT p.name, t.abbr FROM players p JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.name IN (${NAMED.map(() => "?").join()})`).bind(...NAMED).all<{ name: string; abbr: string }>()]);
  const own = new Map<string, Counts>(), opp = new Map<string, Counts>(); for (const x of r.results) (x.split === "team" ? own : opp).set(x.abbr, JSON.parse(x.vals));
  const s = stylesOf([...own].flatMap(([abbr, c]) => { const o = opp.get(abbr), pace = paceOf(c), fast = b?.teams[abbr]?.usual.fast; return o && pace && fast && c.GamesPlayed >= GAMES ? [{ abbr, n: teamNumbers(c, o), pace, fast }] : []; }), b?.through ?? "");
  return s && withWhy(s, new Map(men.results.map((m) => [m.name, m.abbr])), now);
}

export const STYLES = "How teams play";
export interface Side { nick: string; /** ESPN's team id */ id: string; /** the face beside its name: its biggest star, or its best man by EPM */ pid: number | null; /** its place on offense */ off: number | null }
/** The 30 teams by kind. A row opens the team's page, where the rest of its habits are. */
export function stylesHtml(s: Styles, of: Record<string, Side>): Response {
  const told = styleStories(s, of);
  const row = (a: string) => { const t = of[a]; return `<a class="yr" href="${teamHref(a)}">${poster({ pid: t.pid, team: t.id }, 48, true, true)}<span><b>${typo(t.nick)}</b><small>${typo(s.moved?.[a]?.line ?? lineOf(s.teams[a]))}</small></span>${t.off ? `<strong>${placeMark(t.off)}<small>offense</small></strong>` : ""}</a>`; };
  return page(STYLES, `${nav("stats")}${back("/stats", "Stats")}<h1>${STYLES}</h1>${told.length ? `${topStories(told)}<h2 class="t2">Every team</h2>` : ""}<p class="sub">Each team is listed once, under what sets its offense apart most.${s.through ? ` Through ${day(s.through)}.` : ""}</p>${byKind(s).map(([k, l]) => `<section class="yk"><h2>${typo(k.title)}</h2><p>${typo(aboutKind(k, s))}</p>${l.map(row).join("")}</section>`).join("")}`, { css: (told.length ? STORY_PAGE_CSS : "") + STYLES_CSS, about: "Who runs, who passes, who shoots threes: all 30 teams by style" });
}
export async function stylesPage(env: Env, now = new Date()): Promise<Response> {
  const [s, ranks, stars, people, teams] = await Promise.all([readStyles(env, now), readRankings(env, now), todaysStars(env, now), readPeople(env, now), env.STATS_DB?.prepare("SELECT espn_id id, abbr, name FROM teams").all<{ id: string; abbr: string; name: string }>()]);
  if (!s) return emptyPage(STYLES, `${nav("stats")}<h1>${STYLES}</h1><p class="sub">Starts after ten games each.</p>${goRows(["/stats", "Stats"])}`);
  return stylesHtml(s, Object.fromEntries((teams?.results ?? []).map((t) => [t.abbr, { nick: teamNick(t.name), id: String(t.id), pid: stars?.teams[String(t.id)]?.[0]?.pid ?? people?.best.find((m) => String(m.team) === String(t.id))?.pid ?? null, off: ranks?.teams.find((r) => r.abbr === t.abbr)?.off ?? null }])));
}

/** What experts say about it, over its numbers. The "i" after the last word opens who said it and when. */
function whyHtml(w: Why | undefined): string {
  if (!w) return ""; const i = w.say.lastIndexOf(" ") + 1, mark = opens("whyi", `<i aria-hidden="true">i</i>`, "Who says so", `<p>In our words, from:</p>${w.who.map((x) => `<p><b>${esc(x.name)}</b><br>${typo(`${x.show[0].toUpperCase()}${x.show.slice(1)}, ${day(x.day)}`)}</p>`).join("")}`, true).replace('class="whyi"', 'class="whyi" aria-label="Who says so"');
  return `<p class="why">${typo(w.say.slice(0, i))}<span class="nb">${typo(w.say.slice(i))}${mark}</span></p>`;
}
/** On a team's page: up to three rows on offense and two on defense, only what stands out. A tap says what is counted and who is at both ends of the league. */
export function howTheyPlay(abbr: string, s: Styles | null, nickOf: (abbr: string) => string): string {
  const h = s?.teams[abbr]; if (!s || !h) return ""; const r = playRows(h); if (!r.offense.length && !r.defense.length) return "";
  const row = (x: StyleRow) => opens("yr", `<span><b>${typo(x.title)}</b><small>${typo(x.under)}</small></span><strong>${x.num}<small>${x.unit}</small></strong>`, typo(x.title), cardOf(x.k, s, nickOf).map((t) => `<p>${typo(t)}</p>`).join(""));
  const part = (name: string, l: StyleRow[]) => (l.length ? `<h3>${name}</h3>${l.map(row).join("")}` : "");
  return `<section class="yk hp"><h2>How they play</h2>${whyHtml(s.why?.[abbr])}${part("On offense", r.offense)}${part("On defense", r.defense)}</section>`;
}
export const PLAY_CSS = `.yk{margin:34px 0 0}.yk h2{font-size:22px;font-weight:800;line-height:1.2;letter-spacing:-.02em;margin:0;color:var(--fg)}.yk>p{font-size:14px;line-height:1.4;color:var(--mut);margin:3px 0 10px}.yk>p.why{font-size:16px;color:var(--fg);margin:8px 0 14px}.why .nb{white-space:nowrap}.whyi{display:inline-grid;place-items:center;min-width:44px;height:44px;margin:-13px -14px -13px -7px;vertical-align:middle;color:var(--mut);cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.whyi i{display:inline-grid;place-items:center;width:17px;height:17px;border:1.3px solid;border-radius:50%;font-size:14px;line-height:1;font-weight:600;font-style:normal}.whyi:active{opacity:.55}.whyi:focus-visible{outline:2px solid var(--fg);outline-offset:-8px;border-radius:12px}.yk h3{font-size:14px;font-weight:400;color:var(--mut);margin:8px 0 6px}.yk .yr+template+h3{margin-top:18px}
.yr{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:8px 0;border-top:1px solid var(--line);color:var(--fg);cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.yr:active{opacity:.55}.yr:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}.yr svg{flex:none}.yr>span{flex:1;min-width:0}.yr b{display:block;font-size:18px;font-weight:700;line-height:1.25}.yr small{display:block;font-size:14px;font-weight:400;line-height:1.35;color:var(--mut);margin-top:1px}.yr strong{flex:none;font-size:18px;font-weight:700;line-height:1.25;text-align:right;white-space:nowrap}.yr>span small{text-wrap:balance}`;
const STYLES_CSS = `${MARK_CSS}h1{margin-bottom:4px}main .sub{font-size:14px;line-height:1.4;color:var(--mut);margin:0}${PLAY_CSS}.yr strong .pl{display:table;box-sizing:border-box;min-width:46px;margin:0 0 2px auto;border-radius:7px;padding:5px 7px;font-size:16px;line-height:1;text-align:center}`;
