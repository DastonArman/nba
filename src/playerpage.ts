/**
 * /player/<ESPN id>. The page's job: someone says his name, and in ten seconds you know how good he is and at what. His picks, Dec 28 and 29 2026, in his order:
 * his places by EPM, what he is good and bad at, where he shoots from, every season and this season's games. What experts think comes in between once it is written as a summary, not quotes.
 * Everything is read from what is already saved (season marks, game reports, the shot map), so opening it asks nobody outside and costs nothing. $0, no model.
 * A player without a drawing gets the same page with a shorter block of color. ESPN's id is the address because every box score has it.
 */
import { pctMark, shotChart, SHOT_CSS, shotSub, shotTitle, STRIP_CSS, TREND_CSS, type Trend } from "./charts";
import { boxGames, type BoxGame, type Line } from "./gamelog";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { availOf } from "./livepack";
import { caught } from "./log";
import { teamHref } from "./links";
import { gamePicker, OVER_CSS, OVER_JS, seasonTable, type GameStat } from "./overtime";
import { avg, clockCss, part, POSTER_CSS, POSTER_JS, statusOf, three, top, twoLists } from "./posterpage";
import { hasPoster, heroColors, standing } from "./playerart";
import { nick } from "./rows";
import { shortName } from "./shortnames";
import { emptyPage, esc, nav, page } from "./ui";
import { stretchMark, type Cuts, type MarkKey, type SeasonMarks, type Stretch } from "../stats/src/seasonmarks";
import type { ShotMap } from "../stats/src/shotmap";

type Night = BoxGame & { line: Line };
export interface PlayerView {
  pid: number; name: string; team: { id: string; abbr: string; nick: string } | null; games: Night[]; /** his team's games since he last played */ missed: number;
  status: { word: string; out: boolean } | null; part: string; shots: { map: ShotMap; through: string } | null;
  season: string; /** every season he has played, oldest first */ seasons: { y: string; m: SeasonMarks }[]; cuts: Cuts;
}

export async function playerView(env: Env, espnId: string, now = new Date()): Promise<PlayerView | null> {
  const S = env.STATS_DB; if (!S || !/^\d{1,12}$/.test(espnId)) return null;
  const qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results, qs = async (sql: string, b: unknown[] = []) => (await S.prepare(sql).bind(...b).all<any>()).results, season = seasonOf(now);
  const p = (await qs(`SELECT p.player_id pid, p.name, p.active, t.espn_id tid, t.abbr, t.name team, i.status, i.short_comment c, i.reported_at ra,
      (SELECT json_group_array(x.abbr) FROM player_teams pt JOIN teams x ON x.team_id = pt.team_id WHERE pt.player_id = p.player_id AND pt.season = ?2) was
    FROM players p LEFT JOIN teams t ON t.espn_id = p.team_espn_id LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.espn_id = ?1`, [espnId, season]))[0]; if (!p) return null;
  const teams = [...new Set([...(p.abbr ? [p.abbr] : []), ...JSON.parse(p.was ?? "[]")])] as string[];
  const [box, shot, marks] = await Promise.all([
    boxGames(qk, season, teams),
    qs("SELECT data, through FROM shot_maps WHERE season = ? AND espn_id = ?", [season, espnId]).catch(caught("player page shots")),
    qs("SELECT season, player_id, data FROM season_marks WHERE player_id = ?1 OR (player_id = 0 AND season = ?2) ORDER BY season", [p.pid, season]).catch(caught("player page seasons"))]);
  const games = [...box.values()].flat().flatMap((g) => { const line = g.lines.get(espnId); return line ? [{ ...g, line }] : []; }).sort((a, b) => a.night.localeCompare(b.night) || a.id.localeCompare(b.id));
  const mine = p.abbr ? box.get(p.abbr)! : [], last = games[games.length - 1]?.night ?? "", missed = mine.filter((g) => g.night > last).length;
  return { pid: p.pid, name: p.name, team: p.abbr ? { id: String(p.tid), abbr: p.abbr, nick: nick({ short: p.team.replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, "") }) } : null, games, missed,
    status: p.status ? statusOf(availOf(String(p.status), String(p.c ?? ""), now, p.ra, missed), missed) : null, part: part(p.c),
    shots: shot?.[0] ? { map: JSON.parse(shot[0].data), through: shot[0].through } : null, season,
    seasons: (marks ?? []).filter((m) => m.player_id).map((m) => ({ y: m.season, m: JSON.parse(m.data) })), cuts: JSON.parse(marks?.find((m) => !m.player_id)?.data ?? "{}") };
}

/** What a percentile is about, in a fan's words, when it is a strength or a weakness. */
const SKILLS: Partial<Record<MarkKey, string>> = { pts: "Scoring", ts: "Scoring efficiently", self: "Making his own shot", rimA: "Getting to the rim", rimP: "Finishing at the rim", midP: "Midrange shots", tp: "Making threes", fta: "Getting to the line", ast: "Setting up teammates", tov: "Keeping the ball", oreb: "Offensive rebounds", dreb: "Defensive rebounds", stl: "Steals", blk: "Blocks" };
/** A low number here says he is a guard, not that he is bad. */
const SIZE = new Set<MarkKey>(["oreb", "blk"]), GOOD = 60, BAD = 40, EACH = 7;
export function goodAndBad(m: SeasonMarks): { good: [MarkKey, number][]; bad: [MarkKey, number][] } {
  const all = (Object.keys(SKILLS) as MarkKey[]).flatMap((k) => { const p = m.s[k]?.[1]; return p == null ? [] : [[k, p] as [MarkKey, number]]; }).sort((a, b) => b[1] - a[1]);
  return { good: all.filter(([, p]) => p >= GOOD).slice(0, EACH), bad: all.filter(([k, p]) => p < BAD && !SIZE.has(k)).reverse().slice(0, EACH) };
}
/** The best thing about him in a few words, for his team's page. Only something he is really good at. A man who takes and makes many threes is a shooter even in a cold month, and keeping the ball says little about one who rarely has it. */
export const bestSkill = (m: SeasonMarks): string => {
  const p = (k: MarkKey) => m.s[k]?.[1] ?? 0, b = (Object.keys(SKILLS) as MarkKey[]).filter((k) => k !== "tov").map((k) => [k, k === "tp" ? Math.max(p("tp"), p("tpm")) : p(k)] as const).sort((x, y) => y[1] - x[1])[0];
  return b[1] >= 75 ? SKILLS[b[0]]!.toLowerCase() : "";
};

type Sum = keyof Omit<Stretch, "games">;
/** The stats by season and by game, in order: its name, the words after the number, decimals, a percent, the least a chart of games covers, and what it is in one game (over what). */
const STATS: [k: MarkKey, name: string, unit: string, dec: number, pct: boolean, span: number, n: (g: Stretch) => number, d?: (g: Stretch) => number][] = [
  ["pts", "Points", "points a game", 0, false, 20, (g) => g.pts], ["ts", "True shooting", "true shooting", 0, true, 40, (g) => g.pts / 2, (g) => g.fga + 0.44 * g.fta], ["fg", "FG%", "from the field", 0, true, 40, (g) => g.fgm, (g) => g.fga],
  ["tpm", "Threes", "threes a game", 1, false, 5, (g) => g.tpm], ["tp", "3P%", "on threes", 0, true, 60, (g) => g.tpm, (g) => g.tpa], ["fta", "Free throws", "free throws a game", 1, false, 10, (g) => g.fta], ["ft", "FT%", "on free throws", 0, true, 50, (g) => g.ftm, (g) => g.fta],
  ["reb", "Rebounds", "rebounds a game", 1, false, 10, (g) => g.reb], ["ast", "Assists", "assists a game", 1, false, 10, (g) => g.ast], ["tov", "Turnovers", "turnovers a game", 1, false, 6, (g) => g.to], ["stl", "Steals", "steals a game", 1, false, 5, (g) => g.stl], ["blk", "Blocks", "blocks a game", 1, false, 5, (g) => g.blk], ["min", "Minutes", "minutes a game", 0, false, 20, (g) => g.min]];
const SUMS: Sum[] = ["min", "pts", "reb", "ast", "stl", "blk", "to", "fgm", "fga", "tpm", "tpa", "ftm", "fta"], written = (v: number, dec: number, pct: boolean) => v.toFixed(dec) + (pct ? "%" : "");
const LATELY = 10;
/** Only games whose whole line was saved. His last ten are ranked against this season's regulars, at his own pace. */
export function gameStats(v: Pick<PlayerView, "games" | "seasons" | "cuts" | "season">, color: string | null): GameStat[] {
  const G = v.games.filter((g) => SUMS.every((k) => g.line[k] != null)).map((g) => ({ at: g.night, x: { games: 1, ...Object.fromEntries(SUMS.map((k) => [k, g.line[k]!])) } as Stretch })), now = v.seasons.find((s) => s.y === v.season)?.m;
  const last = G.slice(-LATELY).reduce((a, g) => { for (const k of ["games", ...SUMS] as const) a[k] = (a[k] ?? 0) + g.x[k]; return a; }, {} as Stretch);
  return STATS.flatMap(([k, name, unit, dec, pct, span, n, d]) => {
    const pts = G.map((g) => ({ at: g.at, n: n(g.x), ...(d ? { k: d(g.x) } : {}) })), m = G.length ? stretchMark(v.cuts, now?.pace ?? 2, k, last) : null; if (!m) return [];
    const trend: Trend = { pts, mul: pct ? 100 : 1, pct, dec, span, color, label: name };
    return [{ name, unit, val: written(m[0], dec, pct), mark: m[1] == null || !now ? "" : pctMark(m[1]), trend }];
  });
}
const KS = [["pts", "points"], ["reb", "rebounds"], ["ast", "assists"]] as const;
export function renderPlayer(v: PlayerView): string {
  const n = v.games.length, m = v.seasons.find((s) => s.y === v.season)?.m, [first, ...rest] = v.name.split(" "), c = heroColors(v.team?.id), hurt = v.status ? `${v.status.word}${v.part ? `, ${v.part}` : ""}` : "";
  const each = (k: (typeof KS)[number][0]) => (m?.s[k] ? Math.round(m.s[k]![0]) : n ? Math.round(avg(v.games.map((g) => g.line[k]))) : null), line = KS.flatMap(([k, w]) => { const x = each(k); return x == null ? [] : [[x, x === 1 ? w.slice(0, -1) : w] as const]; });
  const under = `${hurt ? `<span class="hu">${esc(hurt)}</span>` : ""}${line.length ? `<span class="pg">Per game</span>${line.map(([x, w]) => `<span class="rw"><b>${x}</b> ${w}</span>`).join("")}` : ""}`, corner = v.team ? `<a class="co" href="${teamHref(v.team.abbr)}">${esc(v.team.nick)}<i aria-hidden="true"></i></a>` : `<span class="co">No team</span>`;
  const art = hasPoster(v.pid) ? standing(v.pid, c.jersey, 262) : "", signed = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(1)}`, on = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const e = m?.epm, places = e ? `${three([[e.tot.place, "overall", `${signed(e.tot.v)} EPM`], [e.off.place, "offense", `${signed(e.off.v)} EPM`], [e.def.place, "defense", `${signed(e.def.v)} EPM`]], e.of)}<p class="note">Out of ${e.of} players with regular minutes${/^\d{4}-\d\d-\d\d$/.test(e.asOf) ? `, ${on(e.asOf)}` : ""}. EPM is the points his team gains per 100 possessions with him instead of an average player.</p>` : "";
  const l = m?.regular ? goodAndBad(m) : null, mark = (x: [MarkKey, number][]) => x.map(([k, p]) => [SKILLS[k]!, pctMark(p)] as [string, string]);
  const lists = l && (l.good.length || l.bad.length) ? `<p class="note up">Percentiles: <b>97th</b> is better than 97% of players with regular minutes.</p>${twoLists(["Good at", mark(l.good)], ["Not good at", mark(l.bad)])}` : m && !m.regular ? `<p>He hasn’t played enough this season to rank.</p>` : "";
  const table = seasonTable({ names: STATS.map((s) => s[1]), kinds: ["Percentile", "Average"], seasons: [...v.seasons].reverse().map((s) => ({ y: s.y, gp: s.m.gp, cells: STATS.map(([k, , , dec, pct]) => { const x = s.m.s[k]; return x ? { mark: x[1] == null ? "" : pctMark(x[1]), val: written(x[0], dec, pct) } : null; }) })) });
  return `${top({ team: v.team?.id ?? null, title: rest.length ? [first, rest.join(" ")] : [first], name: v.name, right: each("pts") != null ? `${line[0].join(" ")} a game` : "", under, corner, art, cls: "one", href: "/" })}
${n || m ? `${places}${lists}` : `<p>He hasn’t played this season.</p>`}${v.shots ? `<h2 class="big">${esc(shotTitle(shortName(v.name), v.shots.map))}</h2>${shotChart(v.shots.map)}<p class="note">${shotSub(v.shots.through)}</p>` : ""}${table}${gamePicker(gameStats(v, c.back))}`;
}
export const playerHtml = (v: PlayerView): Response => page(v.name, `${nav("none")}${renderPlayer(v)}`, { css: STRIP_CSS + SHOT_CSS + TREND_CSS + POSTER_CSS + OVER_CSS + ".big{margin-top:32px}.hero.one p span{display:block}.hu{margin-bottom:8px}.pg{font-size:15px}.rw{line-height:1.12}.rw b{display:inline-block;min-width:46px;margin-right:4px;text-align:right;font-size:36px;font-weight:800;letter-spacing:-.03em}" + clockCss(v.team?.id ?? null), script: POSTER_JS + OVER_JS });
export async function playerPage(env: Env, espnId: string, now = new Date()): Promise<Response> {
  const v = await playerView(env, espnId, now);
  return v ? playerHtml(v) : emptyPage("Not found", `${nav("none")}<h1>We don’t know this player</h1><p class="sub">Find him on his team’s page, or type his name in <a href="/stats">Stats</a>.</p>`);
}
