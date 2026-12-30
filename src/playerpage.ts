/**
 * /player/<ESPN id>. The page's job: someone says his name, and in ten seconds you know how good he is and at what. His picks, Dec 28 and 29 2026, in his order:
 * his places by EPM, what he is good and bad at, where he shoots from, every season and this season's games. What experts think comes in between once it is written as a summary, not quotes.
 * Everything is read from what is already saved (season marks, game reports, the shot map), so opening it asks nobody outside and costs nothing. $0, no model.
 * A player without a drawing gets the same page with a shorter block of color. ESPN's id is the address because every box score has it.
 */
import { careerSigned, pctMark, shotChart, SHOT_CSS, shotNote, shotSub, shotTitle, STRIP_CSS, TREND_CSS, type Trend } from "./charts";
import { boxGames, type BoxGame, type Line } from "./gamelog";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { availOf } from "./livepack";
import { caught } from "./log";
import { HEADS, METRIC, NAME_CSS, nameTap, PLAYER } from "./statnames";
import { teamHref } from "./links";
import { HURT_CARD_CSS, hurtTap, type HurtTap } from "./hurtcard";
import { hurtOn } from "./hurtlist";
import { MATES_CSS, matesTable, SHOTS_CSS, shotsTable } from "./pairpage";
import { himIn, rimLines, RIM_LINES_CSS, type RimHim } from "./rimpage";
import { readRim } from "./rim";
import { matesOf, readPairs, shotsAround, type Beside, type Help } from "./pairs";
import { headline, LINES_CSS, linesHtml, overPlaces, readLines, yearsOld, type Know } from "./insights";
import { OVER_CSS, OVER_JS, seasonTable, trends, type CareerStat, type GameStat } from "./overtime";
import { avg, clockCss, part, POSTER_CSS, POSTER_JS, statusOf, three, top, twoLists } from "./posterpage";
import { hasPoster, heroColors, standing } from "./playerart";
import { nick } from "./rows";
import { shortName } from "./shortnames";
import { shortHurt } from "./hurt";
import { emptyPage, esc, goRows, nav, page, tapNote } from "./ui";
import { isCount, MARKS_V, rateOf, stretchMark, type Cuts, type Mark, type MarkKey, type SeasonMarks, type Stretch } from "../stats/src/seasonmarks";
import { CHART_JS } from "./touch";
import type { ShotMap } from "../stats/src/shotmap";

type Night = BoxGame & { line: Line };
export interface PlayerView {
  pid: number; name: string; team: { id: string; abbr: string; nick: string } | null; games: Night[]; /** his team's games since he last played */ missed: number;
  status: { word: string; out: boolean } | null; part: string; /** opens his injury card */ hurt?: HurtTap; shots: { map: ShotMap; through: string } | null;
  /** 1998-09-02 */ born?: string | null; /** DARKO by season, this one as of its last daily read: [DPM, offense, defense] */ darko?: Record<string, [number, number, number]>;
  season: string; /** every season he has played, oldest first */ seasons: { y: string; m: SeasonMarks }[]; cuts: Cuts; /** him beside each big teammate */ mates?: Beside[]; /** where his teammates shoot from with and without him */ around?: Help | null; /** a center at the rim */ rim?: RimHim | null; /** the main things to know, under his places */ lines?: Know[]; age?: number | null;
}

export async function playerView(env: Env, espnId: string, now = new Date()): Promise<PlayerView | null> {
  const S = env.STATS_DB; if (!S || !/^\d{1,12}$/.test(espnId)) return null;
  const qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results, qs = async (sql: string, b: unknown[] = []) => (await S.prepare(sql).bind(...b).all<any>()).results, season = seasonOf(now);
  const p = (await qs(`SELECT p.player_id pid, p.name, p.birth_date born, p.active, t.espn_id tid, t.abbr, t.name team, i.status, i.short_comment c, i.reported_at ra,
      (SELECT json_group_array(x.abbr) FROM player_teams pt JOIN teams x ON x.team_id = pt.team_id WHERE pt.player_id = p.player_id AND pt.season = ?2) was
    FROM players p LEFT JOIN teams t ON t.espn_id = p.team_espn_id LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.espn_id = ?1`, [espnId, season]))[0]; if (!p) return null;
  const teams = [...new Set([...(p.abbr ? [p.abbr] : []), ...JSON.parse(p.was ?? "[]")])] as string[];
  const [box, shot, marks, pairs, dpm, rim, lines] = await Promise.all([
    boxGames(qk, season, teams),
    qs("SELECT data, through FROM shot_maps WHERE season = ? AND espn_id = ?", [season, espnId]).catch(caught("player page shots")),
    qs("SELECT season, player_id, data FROM season_marks WHERE player_id = ?1 OR (player_id = 0 AND season = ?2 AND made_from LIKE ?3) ORDER BY season", [p.pid, season, `${MARKS_V}/%`]).catch(caught("player page seasons")), readPairs(env, now).catch(caught("player page pairs")),
    qs("SELECT (SELECT vals FROM stat_latest WHERE source = 'darko' AND dataset = 'dpm' AND season = ?2 AND phase = 'regular' AND split = 'all' AND entity_kind = 'player' AND entity_id = ?1) now, (SELECT data FROM darko_past WHERE player_id = ?1) past", [p.pid, season]).catch(caught("player page darko")), readRim(env, now).catch(caught("player page rim")), readLines(env, espnId, p.tid == null ? null : String(p.tid), now).catch(caught("player page insights"))]);
  const games = [...box.values()].flat().flatMap((g) => { const line = g.lines.get(espnId); return line ? [{ ...g, line }] : []; }).sort((a, b) => a.night.localeCompare(b.night) || a.id.localeCompare(b.id));
  const mine = p.abbr ? box.get(p.abbr)! : [], last = games[games.length - 1]?.night ?? "", missed = mine.filter((g) => g.night > last).length;
  const d = JSON.parse(dpm?.[0]?.now ?? "null"), today = d && [d.dpm, d.o_dpm, d.d_dpm].every((x) => typeof x === "number") ? { [season]: [d.dpm, d.o_dpm, d.d_dpm] } : {};
  return { lines: lines ?? [], age: yearsOld(p.born, now), rim: himIn(rim ?? null, espnId), pid: p.pid, name: p.name, born: p.born, darko: { ...JSON.parse(dpm?.[0]?.past ?? "{}"), ...today }, team: p.abbr ? { id: String(p.tid), abbr: p.abbr, nick: nick({ short: p.team.replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, "") }) } : null, games, missed,
    status: p.status ? statusOf(availOf(String(p.status), String(p.c ?? ""), now, p.ra, missed), missed) : null, part: part(p.c),
    shots: shot?.[0] ? { map: JSON.parse(shot[0].data), through: shot[0].through } : null, season,
    seasons: (marks ?? []).filter((m) => m.player_id).map((m) => ({ y: m.season, m: JSON.parse(m.data) })), cuts: JSON.parse(marks?.find((m) => !m.player_id)?.data ?? "{}"), mates: pairs && p.tid ? matesOf(pairs, espnId, String(p.tid)) : [], around: pairs && p.tid ? shotsAround(pairs, espnId, String(p.tid)) : null };
}

/** What a percentile is about, in a fan's words, when it is a strength or a weakness. */
const SKILLS: MarkKey[] = ["pts", "ts", "self", "rimA", "rimP", "midP", "tp", "fta", "ast", "tov", "oreb", "dreb", "stl", "blk"];
/** A low number here says he is a guard, not that he is bad. */
const SIZE = new Set<MarkKey>(["oreb", "blk"]), GOOD = 60, BAD = 40, EACH = 7;
export function goodAndBad(m: SeasonMarks): { good: [MarkKey, number][]; bad: [MarkKey, number][] } {
  const all = SKILLS.flatMap((k) => { const p = m.s[k]?.[1]; return p == null ? [] : [[k, p] as [MarkKey, number]]; }).sort((a, b) => b[1] - a[1]);
  return { good: all.filter(([, p]) => p >= GOOD).slice(0, EACH), bad: all.filter(([k, p]) => p < BAD && !SIZE.has(k)).reverse().slice(0, EACH) };
}
/** The best thing about him in a few words, for his team's page. Only something he is really good at. A man who takes and makes many threes is a shooter even in a cold month, and keeping the ball says little about one who rarely has it. */
export const bestSkill = (m: SeasonMarks): string => {
  const p = (k: MarkKey) => m.s[k]?.[1] ?? 0, b = SKILLS.filter((k) => k !== "tov").map((k) => [k, k === "tp" ? Math.max(p("tp"), p("tpm")) : p(k)] as const).sort((x, y) => y[1] - x[1])[0];
  return b[1] >= 75 ? PLAYER[b[0] === "tp" && p("tpm") > p("tp") ? "tpm" : b[0]][0] : "";
};

type Sum = keyof Omit<Stretch, "games">;
/** The stats by season and by game, in his order (his pick "New order", Dec 29 2026): scoring, passing, rebounds, defense, then the shooting detail. The words after the number, decimals, a percent, the least a chart of games covers, and what it is in one game (over what). */
const STATS: [k: MarkKey, unit: string, dec: number, pct: boolean, span: number, n: (g: Stretch) => number, d?: (g: Stretch) => number][] = [
  ["pts", "points a game", 0, false, 20, (g) => g.pts], ["ts", "true shooting", 0, true, 40, (g) => g.pts / 2, (g) => g.fga + 0.44 * g.fta], ["ast", "assists a game", 1, false, 10, (g) => g.ast], ["tov", "turnovers a game", 1, false, 6, (g) => g.to],
  ["reb", "rebounds a game", 1, false, 10, (g) => g.reb], ["stl", "steals a game", 1, false, 5, (g) => g.stl], ["blk", "blocks a game", 1, false, 5, (g) => g.blk], ["tpm", "threes a game", 1, false, 5, (g) => g.tpm], ["tp", "on threes", 0, true, 60, (g) => g.tpm, (g) => g.tpa],
  ["fta", "free throws a game", 1, false, 10, (g) => g.fta], ["ft", "on free throws", 0, true, 50, (g) => g.ftm, (g) => g.fta], ["min", "minutes a game", 0, false, 20, (g) => g.min]];
/** The table's columns: decimals, a percent. His pick "3. All in", Dec 29 2026, over fixing turnovers alone: how much of the offense he runs, shots he creates in place of assists, rebounds by end, threes taken and not made. His minutes stand under each season instead: per 75 flatters a man who plays 18 a night, so they never slide out of sight. */
const COLUMNS: [k: MarkKey, dec: number, pct: boolean][] = [["pts", 0, false], ["ts", 0, true], ["load", 0, true], ["made", 1, false], ["tov", 0, true], ["oreb", 1, false], ["dreb", 1, false], ["stl", 1, false], ["blk", 1, false], ["tpa", 1, false], ["tp", 0, true], ["fta", 1, false], ["ft", 0, true]];
/** What a season saved before that has, shown until all of his are worked out again. */
const BEFORE: typeof COLUMNS = STATS.filter(([k]) => k !== "min").map(([k, , dec, pct]) => [k, dec, pct]);
const SUMS: Sum[] = ["min", "pts", "reb", "ast", "stl", "blk", "to", "fgm", "fga", "tpm", "tpa", "ftm", "fta"], written = (v: number, dec: number, pct: boolean) => v.toFixed(dec) + (pct ? "%" : "");
/** The number behind a percentile, with its unit, for the card a tap opens. */
const real = (k: MarkKey, m: Mark) => (k === "self" ? `${m[0].toFixed(0)}% of his points` : isCount(k) ? `${[rateWords(k, m, 1), `${m[0].toFixed(1)} a game`].filter(Boolean).join(", ")}` : `${m[0].toFixed(0)}%`);
/** "27 per 75", or "14% of the plays he runs" for turnovers. Empty for what isn't a count, and while the rate isn't saved yet. */
const rateWords = (k: MarkKey, m: Mark, dec: number) => { const r = isCount(k) ? rateOf(k, m) : null; return r == null ? "" : k === "tov" ? `${r.toFixed(0)}% of the plays he runs` : `${r.toFixed(dec)} per 75`; };
/** The words after a number on the career chart. */
const UNIT: Partial<Record<MarkKey, string>> = { ...Object.fromEntries(STATS.map(([k, u]) => [k, u])), load: "of the offense", made: "shots created a game", oreb: "offensive rebounds a game", dreb: "defensive rebounds a game", tpa: "threes taken a game" };
const LATELY = 10;
const PER75 = "Per 75 possessions, about a star’s full night, so players with different minutes compare fairly. Turnovers are a share of the plays he runs. Shots created is an estimate.";
/** Only games whose whole line was saved. His last ten are ranked against this season's regulars, at his own pace. */
export function gameStats(v: Pick<PlayerView, "games" | "seasons" | "cuts" | "season">, color: string | null): GameStat[] {
  const G = v.games.filter((g) => SUMS.every((k) => g.line[k] != null)).map((g) => ({ at: g.night, x: { games: 1, ...Object.fromEntries(SUMS.map((k) => [k, g.line[k]!])) } as Stretch })), now = v.seasons.find((s) => s.y === v.season)?.m;
  const last = G.slice(-LATELY).reduce((a, g) => { for (const k of ["games", ...SUMS] as const) a[k] = (a[k] ?? 0) + g.x[k]; return a; }, {} as Stretch);
  return STATS.flatMap(([k, unit, dec, pct, span, n, d]) => {
    const pts = G.map((g) => ({ at: g.at, n: n(g.x), ...(d ? { k: d(g.x) } : {}) })), m = G.length ? stretchMark(v.cuts, now?.pace ?? 2, k, last) : null; if (!m) return [];
    const trend: Trend = { pts, mul: pct ? 100 : 1, pct, dec, span, color, label: PLAYER[k][0] };
    return [{ name: PLAYER[k][0], unit, val: written(m[0], dec, pct), mark: m[1] == null || !now ? "" : pctMark(m[1]), rate: now ? rateWords(k, m, dec) : "", trend }];
  });
}
/** His age in a season the way basketball counts it: on February 1st. */
export const ageIn = (born: string | null | undefined, y: string): number | null => { const b = /^(\d{4})-(\d\d-\d\d)/.exec(born ?? ""); return b ? +y.slice(0, 4) + 1 - +b[1] - (b[2] > "02-01" ? 1 : 0) : null; };
const RANKED = "Percentile among players with regular minutes that season.";
/** Every stat of the table, season by season, with DARKO's three in front. DARKO is drawn in points, not as a percentile: only this season's whole league is known. `rated`: as in the table, per 75 or per game. */
export function careerStats(v: Pick<PlayerView, "seasons" | "darko">, color: string, rated: boolean, cols = COLUMNS): CareerStat[] {
  const S = v.seasons, D = (["darko", "odarko", "ddarko"] as const).map((k, i): CareerStat => { const x = S.map((s) => v.darko?.[s.y]?.[i] ?? null); return { name: METRIC[k][0], color, v: x, said: x.map((q) => ({ mark: "", val: q == null ? "–" : careerSigned(q), unit: q == null ? "" : "per 100 possessions" })), note: `${METRIC[k][1].replace(" right now", "")} 0 is an average player.`.replace(", compared with an average player", "") }; });
  return [...D, ...[...cols, ["min", 0, false] as (typeof COLUMNS)[number]].map(([k, dec, pct]): CareerStat => ({ name: PLAYER[k][0], color: null, v: S.map((s) => s.m.s[k]?.[1] ?? null), note: k === "tov" ? `${RANKED} Fewer turnovers rank higher.` : k === "made" ? `${RANKED} Shots created is an estimate.` : RANKED,
    said: S.map((s) => { const m = s.m.s[k], r = m && (rated ? rateOf(k, m) : m[0]), share = rated && k === "tov"; return { mark: m?.[1] == null ? "" : pctMark(m[1]), val: r == null ? "–" : written(r, dec, pct || share), unit: r == null ? "" : share ? "of the plays he runs" : rated && isCount(k) ? "per 75" : UNIT[k] ?? "" }; }) }))];
}
const KS = [["pts", "points"], ["reb", "rebounds"], ["ast", "assists"]] as const;
export function renderPlayer(v: PlayerView): string {
  const n = v.games.length, m = v.seasons.find((s) => s.y === v.season)?.m, [first, ...rest] = v.name.split(" "), c = heroColors(v.team?.id), hurt = v.status ? `${v.status.word}${v.part ? `, ${shortHurt(v.part, 0)}` : ""}` : ""; // a word for the injury, so the line never reaches his drawing; a tap says the rest
  const each = (k: (typeof KS)[number][0]) => (m?.s[k] ? Math.round(m.s[k]![0]) : n ? Math.round(avg(v.games.map((g) => g.line[k]))) : null), line = KS.flatMap(([k, w]) => { const x = each(k); return x == null ? [] : [[x, x === 1 ? w.slice(0, -1) : w] as const]; });
  const under = `${hurt ? (v.hurt ?? ((_, x) => x))(v.pid, `<span class="hu">${esc(hurt)}</span>`, "ij", { here: true }) : ""}${line.length ? `<span class="pg">Per game</span>${line.map(([x, w]) => `<span class="rw"><b>${x}</b> ${w}</span>`).join("")}` : ""}`, corner = v.team ? `<a class="co" href="${teamHref(v.team.abbr)}"><span>${esc(v.team.nick)}<i aria-hidden="true"></i></span></a>` : `<span class="co">No team</span>`;
  const art = hasPoster(v.pid) ? standing(v.pid, c.jersey, 262) : "", signed = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(1)}`, on = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const e = m?.epm, places = e ? `${overPlaces(headline(m!, v.age ?? null)?.title ?? "")}${three([[e.tot.place, "EPM", signed(e.tot.v)], [e.off.place, "Off. EPM", signed(e.off.v)], [e.def.place, "Def. EPM", signed(e.def.v)]], e.of)}${tapNote(`Out of ${e.of} players with regular minutes${/^\d{4}-\d\d-\d\d$/.test(e.asOf) ? `, ${on(e.asOf)}` : ""}`, "EPM", "The points his team gains per 100 possessions with him instead of an average player.")}` : "";
  const l = m?.regular ? goodAndBad(m) : null, mark = (x: [MarkKey, number][]) => x.map(([k, p]) => [nameTap(PLAYER[k], real(k, m!.s[k]!)), pctMark(p)] as [string, string]);
  const lists = l && (l.good.length || l.bad.length) ? `<p class="note up">Percentiles: <b>97th</b> is better than 97% of players with regular minutes. Tap a stat to see what it is.</p>${twoLists([HEADS[0], mark(l.good)], [HEADS[1], mark(l.bad)])}` : m && !m.regular ? `<p>He hasn’t played enough this season to rank.</p>` : "";
  // while seasons are being worked out again (MARKS_V raised), a saved mark can lack its rate: every number stays per game, as saved, until all of his are in
  const rated = v.seasons.every((s) => STATS.some(([k]) => (s.m.s[k]?.length ?? 0) > 2));
  const cols = v.seasons.every((s) => s.m.s.load) ? COLUMNS : BEFORE;
  const table = seasonTable({ names: cols.map((s) => PLAYER[s[0]][0]), kinds: ["Percentile", rated ? "Per 75" : "Per game"], note: rated ? ["Per 75 possessions", `About${(cols === COLUMNS ? PER75 : PER75.split(" Turnovers")[0]).split(", about")[1]}`] : undefined, seasons: [...v.seasons].reverse().map((s) => ({ y: s.y, gp: s.m.gp, min: s.m.s.min?.[0], cells: cols.map(([k, dec, pct]) => { const x = s.m.s[k], r = x && (rated ? rateOf(k, x) : x[0]); return x ? { mark: x[1] == null ? "" : pctMark(x[1]), val: r == null ? "–" : written(r, dec, pct || (rated && k === "tov")) } : null; }) })) });
  return `${top({ team: v.team?.id ?? null, title: rest.length ? [first, rest.join(" ")] : [first], name: v.name, right: each("pts") != null ? `${line[0].join(" ")} a game` : "", under, corner, art, cls: "one", href: "/" })}
${n || m ? `${places}${linesHtml(v.lines ?? [])}${lists}` : `<p>He hasn’t played this season.</p>`}${v.shots ? `<h2 class="big">${esc(shotTitle(shortName(v.name), v.shots.map))}</h2>${shotChart(v.shots.map)}${shotNote(shotSub(v.shots.through))}` : ""}${matesTable(v.mates ?? [])}${shotsTable(v.around ?? null, v.season)}${rimLines(v.rim ?? null)}${table}${trends(careerStats(v, c.back, rated, cols), v.seasons.map((s) => ({ y: s.y, gp: s.m.gp, age: ageIn(v.born, s.y) })), gameStats(v, c.back), v.games)}`;
}
export const playerHtml = (v: PlayerView): Response => page(v.name, `${nav("none")}${renderPlayer(v)}`, { css: STRIP_CSS + SHOT_CSS + TREND_CSS + POSTER_CSS + HURT_CARD_CSS + OVER_CSS + NAME_CSS + MATES_CSS + SHOTS_CSS + RIM_LINES_CSS + LINES_CSS + ".big{margin-top:32px}.hero.one p span{display:block}.hu{margin-bottom:8px}.pg{font-size:16px}.rw{line-height:1.12}.rw b{display:inline-block;min-width:46px;margin-right:4px;text-align:right;font-size:36px;font-weight:800;letter-spacing:-.03em}" + clockCss(v.team?.id ?? null), script: `${POSTER_JS}${OVER_JS}${v.shots?.map.spots ? `${CHART_JS}touchCharts(document)` : ""}` });
export async function playerPage(env: Env, espnId: string, now = new Date(), visitor = false): Promise<Response> {
  const v = await playerView(env, espnId, now); if (v?.status && v.team) v.hurt = hurtTap((await hurtOn(env, [v.team.id]).catch(caught("player page injury"))) ?? [], now, visitor);
  return v ? playerHtml(v) : emptyPage("Not found", `${nav("none")}<h1>We don’t know this player</h1><p class="sub">Find him on his team’s page, or type his name in Stats.</p>${goRows(["/stats", "Stats"])}`);
}
