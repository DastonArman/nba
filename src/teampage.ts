/**
 * /team/<abbreviation>. The page's job: how good are they really, and what makes them that way. His picks, Dec 28 and 29 2026, in his order: three places, what they are
 * best and worst at ("1. Color tags"), both ends of the floor, who plays, every season and this season's games. What experts think comes in between once it is written as a summary, not quotes.
 * The three places come from the rankings page's own saved list, every other number from `teamNumbers`, who is out from the stats database. $0, no model.
 * Five-man lineups are left out: a team's most used five has only about 200 possessions by New Year, which is noise.
 */
import { placeMark, STRIP_CSS, TREND_CSS } from "./charts";
import { boxGames, paceOf, teamGames, type BoxGame, type TeamGame } from "./gamelog";
import { breakRows, readBreaks, type SeasonBreaks } from "./breaks";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { availOf } from "./livepack";
import { caught } from "./log";
import { comingGames, nextFor } from "./nextgame";
import { playerHref } from "./links";
import { gamePicker, OVER_CSS, OVER_JS, seasonTable, type GameStat } from "./overtime";
import { bestSkill } from "./playerpage";
import { avg, clockCss, part, POSTER_CSS, POSTER_JS, statusOf, three, top, twoLists, typo } from "./posterpage";
import { hasPoster, heroColors, standing } from "./playerart";
import { readRankings, type RankedTeam } from "./rankings";
import { nick } from "./rows";
import { shortNames } from "./shortnames";
import { todaysStars } from "./stars";
import { emptyPage, esc, nav, page } from "./ui";
import { teamMarksOf, type TeamKey, type TeamMarks } from "../stats/src/seasonmarks";
import { placeAmongTeams, teamNumbers, type Counts, type TeamNums } from "../stats/src/teamnums";

export interface Man { espn: string; pid: number; name: string; short: string; min: number; pts: number; played: number; missed: number; status: { word: string; out: boolean } | null; part: string; /** what he is best at, or "" */ best: string }
export interface TeamView {
  id: string; abbr: string; nick: string; record: string; rank: RankedTeam | null; next: { text: string; href: string | null } | null; games: BoxGame[];
  /** the roster's regulars, most minutes first */ men: Man[]; /** in the order src/stars.ts gives them */ stars: Man[]; /** every season saved, oldest first; this season is the last */ seasons: { y: string; m: TeamMarks }[]; season: string; /** half court and fast breaks, in places */ breaks: SeasonBreaks | null;
  /** this season's games with possessions */ log: TeamGame[]; /** the other teams' seasons, to place a stretch of games */ others: TeamNums[];
}
/** Best and worst, in a fan's words, and the other way around. Nothing the table of both ends already says, and not how well opponents shoot threes, which is mostly luck. */
const SKILLS = { ast: ["Passing", "Passing"], tp: ["Making threes", "Making threes"], rimpct: ["Finishing at the rim", "Finishing at the rim"], rim: ["Getting to the rim", "Getting to the rim"], mid: ["Midrange shots", "Midrange shots"], orimpct: ["Protecting the rim", "Protecting the rim"],
  orim: ["Keeping teams from the rim", "Letting teams get to the rim"], omid: ["Stopping midrange shots", "Stopping midrange shots"], othrees: ["Giving up few threes", "Giving up threes"], blk: ["Blocks", "Blocks"] } as const satisfies Partial<Record<TeamKey, readonly [string, string]>>;
type Skill = keyof typeof SKILLS;
/** Both ends of the floor, the four things that decide games. */
const ENDS: [name: string, offense: TeamKey, defense: TeamKey][] = [["Shooting", "efg", "oefg"], ["Turnovers", "tov", "otov"], ["Rebounds", "oreb", "dreb"], ["Free throws", "ftr", "oftr"]];
/** Best is 12th or better and worst is 19th or worse, so a middling team isn't given a strength it hasn't got. */
const BEST = 12, WORST = 19, EACH = 3, GAMES = 10;

export async function teamView(env: Env, abbr: string, now = new Date()): Promise<TeamView | null> {
  const S = env.STATS_DB; if (!S || !/^[A-Z]{2,4}$/.test(abbr)) return null;
  const qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results, qs = async (sql: string, b: unknown[] = []) => (await S.prepare(sql).bind(...b).all<any>()).results, season = seasonOf(now);
  const [T, box, ranks, stars, roster, totals, coming, past, theirs, breaks] = await Promise.all([
    qs("SELECT espn_id id, name FROM teams WHERE abbr = ?", [abbr]), boxGames(qk, season, [abbr]), readRankings(env, now).catch(caught("team page rankings")), todaysStars(env, now).catch(caught("team page stars")),
    qs("SELECT p.player_id pid, p.espn_id espn, p.name, i.status, i.short_comment c, i.reported_at ra FROM players p JOIN teams t ON t.espn_id = p.team_espn_id LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE t.abbr = ? AND p.active = 1 AND p.espn_id IS NOT NULL", [abbr]),
    qs("SELECT t.abbr, l.split, l.vals FROM stat_latest l JOIN teams t ON t.team_id = l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.season=? AND l.phase='regular' AND l.entity_kind='team' AND l.split IN ('team','opponent')", [season]).catch(caught("team page skills")),
    comingGames(env, now).catch(caught("team page next game")),
    qs("SELECT m.season, m.data FROM team_marks m JOIN teams t ON t.team_id = m.team_id WHERE t.abbr = ? AND m.season < ? ORDER BY m.season", [abbr, season]).catch(caught("team page seasons")),
    qs("SELECT m.player_id pid, m.data FROM season_marks m JOIN players p ON p.player_id = m.player_id JOIN teams t ON t.espn_id = p.team_espn_id WHERE t.abbr = ? AND m.season = ?", [abbr, season]).catch(caught("team page players")), readBreaks(env, season).catch(caught("team page breaks"))]);
  if (!T[0]) return null;
  const games = box.get(abbr)!, short = String(T[0].name).replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, ""), called = shortNames(roster.map((r) => r.name)), rank = ranks?.teams.find((t) => t.abbr === abbr) ?? null;
  const best = new Map((theirs ?? []).map((r) => [r.pid, bestSkill(JSON.parse(r.data))]));
  const men: Man[] = roster.map((r) => {
    const L = games.flatMap((g) => { const l = g.lines.get(r.espn); return l ? [l] : []; }), missed = [...games].reverse().findIndex((g) => g.lines.has(r.espn));
    return { espn: r.espn, pid: r.pid, name: r.name, short: called.get(r.name) ?? r.name, played: L.length, missed: missed < 0 ? games.length : missed, min: L.length ? avg(L.map((l) => l.min)) : 0, pts: L.length ? avg(L.map((l) => l.pts)) : 0, status: r.status ? statusOf(availOf(String(r.status), String(r.c ?? ""), now, r.ra, missed < 0 ? games.length : missed), missed < 0 ? games.length : missed) : null, part: part(r.c), best: best.get(r.pid) ?? "" };
  }).sort((a, b) => b.min - a.min);
  // this season from the totals themselves, never a saved copy, so the page can't disagree with the rest of the site on the same day
  const own = new Map<string, Counts>(), opp = new Map<string, Counts>(); for (const r of totals ?? []) (r.split === "team" ? own : opp).set(r.abbr, JSON.parse(r.vals));
  const names = [...own.keys()], id = names.indexOf(abbr), by = (m: Map<string, Counts>) => new Map(names.flatMap((t, i) => (m.has(t) ? [[i, m.get(t)!] as [number, Counts]] : []))), mine = own.get(abbr);
  const this_ = names.length === 30 && mine && mine.GamesPlayed >= GAMES ? teamMarksOf(by(own), by(opp)).get(id) : undefined;
  const seasons = [...(past ?? []).map((r) => ({ y: r.season as string, m: JSON.parse(r.data) as TeamMarks })), ...(this_ ? [{ y: season, m: this_ }] : [])], pace = mine && paceOf(mine);
  const log = this_ ? (await teamGames(qk, season, new Map(pace ? [[abbr, pace]] : []), abbr).catch(caught("team page games")))?.get(abbr) ?? [] : [];
  const wins = games.filter((g) => g.us > g.them).length;
  return { id: String(T[0].id), abbr, nick: nick({ short }), record: rank?.record ?? `${wins}-${games.length - wins}`, rank, next: nextFor(coming ?? [], abbr, now, new Set(games.map((g) => g.id))), games, men,
    stars: (stars?.teams[String(T[0].id)] ?? []).flatMap((s) => men.find((m) => m.pid === s.pid) ?? []), seasons, season, breaks: breaks ?? null, log, others: this_ ? names.filter((t) => t !== abbr && opp.has(t)).map((t) => teamNumbers(own.get(t)!, opp.get(t)!)) : [] };
}

const w0 = Math.round;
export function bestAndWorst(m: TeamMarks): { best: [Skill, number][]; worst: [Skill, number][] } {
  const r = (Object.keys(SKILLS) as Skill[]).flatMap((k) => (m.s[k] ? [[k, m.s[k]![1]] as [Skill, number]] : [])).sort((a, b) => a[1] - b[1]);
  return { best: r.filter(([, p]) => p <= BEST).slice(0, EACH), worst: r.filter(([, p]) => p >= WORST).reverse().slice(0, EACH) };
}
function skillsHtml(m: TeamMarks, breaks: string): string {
  const { best, worst } = bestAndWorst(m), of = m.of, at = (k: TeamKey) => (m.s[k] ? placeMark(m.s[k]![1], of) : "–");
  return `${twoLists(["Best at", best.map(([k, p]) => [SKILLS[k][0], placeMark(p, of)])], ["Worst at", worst.map(([k, p]) => [SKILLS[k][1], placeMark(p, of)])])}
<table class="mx"><tr><td></td><th scope="col">Offense</th><th scope="col">Defense</th></tr>${breaks}${ENDS.map(([n, o, d], i) => `<tr${breaks && !i ? ' class="cut"' : ""}><th scope="row">${n}</th><td>${at(o)}</td><td>${at(d)}</td></tr>`).join("")}</table><p class="note">#1 is the best of ${of} teams. On defense: making teams miss, forcing turnovers, getting the rebound, not fouling.${breaks ? " A fast break is a chance taken within eight seconds of a steal or a defensive rebound." : ""}</p>`;
}
type G = TeamGame; const shots = (x: G["us"]) => x.fga, plays = (x: G["us"]) => x.fga + 0.44 * x.fta + x.to;
/** A team's stats by season and, where a box score has it, by game: its name, the words after the number, a percent, the least a chart covers, and one game as a count over what. */
const STATS: [k: TeamKey, name: string, unit: string, pct: boolean, span: number, n?: (g: G) => number, d?: (g: G) => number][] = [
  ["off", "Offense", "points per 100 possessions", false, 40, (g) => g.pts, (g) => g.poss], ["def", "Defense", "points allowed per 100", false, 40, (g) => g.opp, (g) => g.poss], ["efg", "Shooting", "with threes worth more", true, 30, (g) => g.us.fgm + 0.5 * g.us.tpm, (g) => shots(g.us)], ["tp", "3P%", "on threes", true, 40, (g) => g.us.tpm, (g) => g.us.tpa],
  ["rimpct", "At the rim", "at the rim", true, 30], ["tov", "Turnovers", "of plays end in a turnover", true, 15, (g) => g.us.to, (g) => plays(g.us)], ["oreb", "Offensive rebounds", "of their misses rebounded", true, 30, (g) => g.us.oreb, (g) => g.us.oreb + g.them.dreb], ["ftr", "Free throws", "free throws per 100 shots", false, 40, (g) => g.us.fta, (g) => shots(g.us)],
  ["oefg", "Opponent shooting", "allowed, with threes worth more", true, 30, (g) => g.them.fgm + 0.5 * g.them.tpm, (g) => shots(g.them)], ["orimpct", "Opponents at the rim", "allowed at the rim", true, 30], ["otov", "Forced turnovers", "of opponents’ plays end in a turnover", true, 15, (g) => g.them.to, (g) => plays(g.them)],
  ["dreb", "Defensive rebounds", "of opponents’ misses rebounded", true, 30, (g) => g.us.dreb, (g) => g.us.dreb + g.them.oreb], ["oftr", "Free throws allowed", "opponent free throws per 100 shots", false, 40, (g) => g.them.fta, (g) => shots(g.them)]];
const LATELY = 10, val = (n: number, pct: boolean) => `${w0(n)}${pct ? "%" : ""}`;
export function teamGameStats(v: Pick<TeamView, "log" | "others">, color: string | null): GameStat[] {
  const last = v.log.slice(-LATELY), sum = (f: (g: G) => number) => last.reduce((a, g) => a + f(g), 0);
  return STATS.flatMap(([k, name, unit, pct, span, n, d]) => { if (!n || !d || !last.length) return []; const x = (100 * sum(n)) / sum(d); return [{ name, unit, val: val(x, pct), mark: v.others.length ? placeMark(placeAmongTeams(v.others, x, k), v.others.length + 1) : "", trend: { pts: v.log.map((g) => ({ at: g.night, n: n(g), k: d(g) })), mul: 100, pct, dec: 0, span, color, label: name } }]; });
}
const said1 = (m: Man) => (m.status ? `${m.status.word}${m.part && m.status.word !== "Out last game" ? `, ${m.part}` : ""}` : m.played ? `${w0(m.pts)} points` : "");
const DRAWN = { 1: 200, 2: 160, 3: 128, 4: 104 } as const;
export function renderTeam(v: TeamView): string {
  const c = heroColors(v.id), faces = v.stars.filter((s) => hasPoster(s.pid)).slice(0, 4), size = DRAWN[faces.length as 1 | 2 | 3 | 4], r = v.rank, m = v.seasons.find((s) => s.y === v.season)?.m;
  const art = faces.length ? `<div class="trio" style="grid-template-columns:repeat(${faces.length},minmax(0,1fr));background:linear-gradient(transparent ${size}px,#fff ${size}px)">${faces.map((m) => `<a href="${playerHref(m.espn)}">${standing(m.pid, c.jersey, size, !!m.status?.out)}<b>${typo(m.short)}</b><span>${esc(said1(m))}</span></a>`).join("")}</div>` : "";
  const next = v.next ? (v.next.href ? `<a href="${v.next.href}">${typo(v.next.text)}</a>` : typo(v.next.text)) : "", men = v.men.filter((m) => m.played >= Math.min(3, v.games.length) && m.played).slice(0, 10);
  const places = r ? three([[r.place, "overall", `#${r.byRecord} by record`], ...(r.off && r.def ? ([[r.off, "offense", "of 30"], [r.def, "defense", "of 30"]] as [number, string, string][]) : [])], 30) : "";
  const table = seasonTable({ names: STATS.map((s) => s[1]), kinds: ["Place", "Number"], seasons: [...v.seasons].reverse().map((s) => ({ y: s.y, gp: s.m.gp, cells: STATS.map(([k, , , pct]) => { const x = s.m.s[k]; return x ? { mark: placeMark(x[1], s.m.of), val: val(x[0], pct) } : null; }) })) });
  return `${top({ team: v.id, title: [v.nick], name: v.nick, right: v.record, under: `${esc(v.record)}${next ? `<br>${next}` : ""}`, art, cls: "tm", href: "/rankings" })}
${places}${m ? skillsHtml(m, breakRows(v.breaks, v.abbr)) : ""}
${men.length ? `<table class="gt men"><tr><th scope="col"><h2>Who plays</h2></th><th scope="col" class="n">Min</th><th scope="col" class="n">Pts</th></tr>${men.map((m) => `<tr><td><a href="${playerHref(m.espn)}">${typo(m.name)}${m.status ? ` <em>${m.status.word}</em>` : ""}${m.best ? `<small>Best at ${m.best}</small>` : ""}</a></td><td class="n">${w0(m.min)}</td><td class="n">${w0(m.pts)}</td></tr>`).join("")}</table>` : ""}${table}${gamePicker(teamGameStats(v, c.back))}`;
}
const CSS = `.hero.tm{height:auto}.trio{display:grid;margin:14px -18px 0;padding:0 6px;position:relative;z-index:1}.trio a{display:block;min-width:0;text-align:center;text-decoration:none;color:var(--fg);padding-bottom:4px}.trio a:active{opacity:.6}.trio .st{margin:0 auto;max-width:none}.trio b{display:block;font-size:16px;line-height:1.25;margin-top:9px}.trio span{display:block;font-size:14px;line-height:1.3;color:var(--mut)}
.mx{margin-top:24px;font-size:16px;table-layout:fixed}.mx th,.mx td{border:0;border-top:1px solid var(--line);height:46px;padding:0;font-size:16px;color:var(--fg)}.mx tr:first-child>*{border:0;height:34px;font-weight:700}.mx .cut>*{border-top:2px solid var(--fg)}.mx tr>:not(:first-child){text-align:center;width:31%}`;
export const teamHtml = (v: TeamView): Response => page(v.nick, `${nav("none")}${renderTeam(v)}`, { css: STRIP_CSS + TREND_CSS + POSTER_CSS + OVER_CSS + CSS + clockCss(v.id), script: POSTER_JS + OVER_JS });
export async function teamPage(env: Env, abbr: string, now = new Date()): Promise<Response> {
  const v = await teamView(env, abbr.toUpperCase(), now);
  return v ? teamHtml(v) : emptyPage("Not found", `${nav("none")}<h1>There’s no such team</h1><p class="sub">Pick one from the <a href="/rankings">team rankings</a>.</p>`);
}
