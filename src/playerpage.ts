/**
 * /player/<ESPN id>. The page's job: someone says his name, and in ten seconds you know how good he is and at what. His picks, Dec 28 and 29 2026, in his order:
 * his places by EPM, what he is good and bad at, where he shoots from, every season and this season's games. What experts think comes in between once it is written as a summary, not quotes.
 * Everything is read from what is already saved (season marks, game reports, the shot map), so opening it asks nobody outside and costs nothing. $0, no model.
 * A player without a drawing gets the same page with a shorter block of color. ESPN's id is the address because every box score has it.
 */
import { careerTale, levelOf, namesOf, type End } from "./levels";
import { careerSigned, pctCell, pctMark, placeMark, placeP, shotChart, SHOT_CSS, shotNote, shotSub, shotTitle, STRIP_CSS, TREND_CSS, type Trend } from "./charts";
import { boxGames, type BoxGame, type Line } from "./gamelog";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { availOf } from "./livepack";
import { caught } from "./log";
import { HEADS, METRIC, NAME_CSS, PLAYER, TAP_LINE } from "./statnames";
import { CARD_CSS, epmCard, percentSaid, rowTap, statCard, type EpmEnds, type Shown } from "./statcard";
import { playerHref, teamHref } from "./links";
import { starOf, type StarWhy } from "./starwhy";
import { STAR_CSS, starHtml, starPoster } from "./starwhypage";
import { HURT_CARD_CSS, hurtCard } from "./hurtcard";
import { hurtOn } from "./hurtlist";
import { comingGames, nextFor } from "./nextgame";
import { MATES_CSS, matesTable, SHOTS_CSS, shotsTable } from "./pairpage";
import { himIn, rimLines, RIM_LINES_CSS, type RimHim } from "./rimpage";
import { readRim } from "./rim";
import { isReal, matesOf, readPairs, shotsAround, type Beside, type Help } from "./pairs";
import { headline, LINES_CSS, linesHtml, overPlaces, readLines, yearsOld, type Know } from "./insights";
import { OVER_CSS, OVER_JS, seasonTable, trends, type CareerStat, type GameStat } from "./overtime";
import { avg, clockCss, day, ord, part, POSTER_CSS, POSTER_JS, statusOf, ratingBox, top, twoLists, typo } from "./posterpage";
import { hasPoster, heroColors, standing } from "./playerart";
import { nick } from "./rows";
import { shortName } from "./shortnames";
import { shortHurt } from "./hurt";
import { backOn } from "./newshurt";
import { factLine, hurtLabel, knownOf, whoIsHe, type Known } from "./whoishe";
import { emptyPage, esc, goRows, nav, opens, page } from "./ui";
import { isCount, MARKS_V, rateOf, stretchMark, type Cuts, type Mark, type MarkKey, type SeasonMarks, type Stretch } from "../stats/src/seasonmarks";
import { CHART_JS } from "./touch";
import type { ShotMap } from "../stats/src/shotmap";

type Night = BoxGame & { line: Line; /** the team he played for, by ESPN's abbreviation */ mine?: string };
export interface PlayerView {
  pid: number; name: string; team: { id: string; abbr: string; nick: string } | null; games: Night[]; /** his team's games since he last played */ missed: number;
  status: { word: string; out: boolean } | null; part: string; /** what a tap on the white label opens (HTML) */ hurtTip?: string; /** everything we know about his injury (HTML), written out under his places since a tap elsewhere shows only the short of it (Dec 31 2026) */ injury?: string; shots: { map: ShotMap; through: string } | null;
  /** 1998-09-02 */ born?: string | null; /** DARKO by season, this one as of its last daily read: [DPM, offense, defense] */ darko?: Record<string, [number, number, number]>;
  /** the league's lowest and best EPM, for the line in its card */ ends?: EpmEnds;
  season: string; /** every season he has played, oldest first */ seasons: { y: string; m: SeasonMarks }[]; cuts: Cuts; /** him beside each big teammate */ mates?: Beside[]; /** where his teammates shoot from with and without him */ around?: Help | null; /** a center at the rim */ rim?: RimHim | null; /** the main things to know, under his places */ lines?: Know[]; /** who he is (src/whoishe.ts); missing = the poster without its two sentences */ known?: Known; /** games his team has played */ of?: number; /** and which, so that one that has just ended isn't "next" */ done?: Set<string>; /** what is different about him this season, while what was written still holds (src/starwhy.ts) */ why?: StarWhy | null; /** ESPN's note on his injury, and when he is back */ note?: { c: string; back: string }; age?: number | null;
}

export async function playerView(env: Env, espnId: string, now = new Date()): Promise<PlayerView | null> {
  const S = env.STATS_DB; if (!S || !/^\d{1,12}$/.test(espnId)) return null;
  const qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results, qs = async (sql: string, b: unknown[] = []) => (await S.prepare(sql).bind(...b).all<any>()).results, season = seasonOf(now);
  const p = (await qs(`SELECT p.player_id pid, p.name, p.birth_date born, p.active, t.espn_id tid, t.abbr, t.name team, i.status, i.short_comment c, i.reported_at ra,
      (SELECT json_group_array(x.abbr) FROM player_teams pt JOIN teams x ON x.team_id = pt.team_id WHERE pt.player_id = p.player_id AND pt.season = ?2) was,
      (SELECT json_group_array(m.player_id) FROM players m WHERE m.team_espn_id = p.team_espn_id AND m.active = 1) here
    FROM players p LEFT JOIN teams t ON t.espn_id = p.team_espn_id LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE p.espn_id = ?1`, [espnId, season]))[0]; if (!p) return null;
  const teams = [...new Set([...(p.abbr ? [p.abbr] : []), ...JSON.parse(p.was ?? "[]")])] as string[];
  const [box, shot, marks, pairs, dpm, rim, ends, lines, known] = await Promise.all([
    boxGames(qk, season, teams),
    qs("SELECT data, through FROM shot_maps WHERE season = ? AND espn_id = ?", [season, espnId]).catch(caught("player page shots")),
    qs("SELECT season, player_id, data FROM season_marks WHERE player_id = ?1 OR (player_id = 0 AND season = ?2 AND made_from LIKE ?3) ORDER BY season", [p.pid, season, `${MARKS_V}/%`]).catch(caught("player page seasons")), readPairs(env, now).catch(caught("player page pairs")),
    qs("SELECT (SELECT vals FROM stat_latest WHERE source = 'darko' AND dataset = 'dpm' AND season = ?2 AND phase = 'regular' AND split = 'all' AND entity_kind = 'player' AND entity_id = ?1) now, (SELECT data FROM darko_past WHERE player_id = ?1) past", [p.pid, season]).catch(caught("player page darko")), readRim(env, now).catch(caught("player page rim")), epmEnds(qk).catch(caught("player page epm")), readLines(env, espnId, p.tid == null ? null : String(p.tid), now).catch(caught("player page insights")), knownOf(env, p.pid, now).catch(caught("player page who he is"))]);
  const games = [...box].flatMap(([mine, l]) => l.flatMap((g) => { const line = g.lines.get(espnId); return line ? [{ ...g, line, mine }] : []; })).sort((a, b) => a.night.localeCompare(b.night) || a.id.localeCompare(b.id));
  const mine = p.abbr ? box.get(p.abbr)! : [], last = games[games.length - 1]?.night ?? "", missed = mine.filter((g) => g.night > last).length;
  const d = JSON.parse(dpm?.[0]?.now ?? "null"), today = d && [d.dpm, d.o_dpm, d.d_dpm].every((x) => typeof x === "number") ? { [season]: [d.dpm, d.o_dpm, d.d_dpm] } : {};
  const saved = new Map<string, SeasonMarks>((marks ?? []).filter((m) => m.player_id).map((m) => [m.season, JSON.parse(m.data)])), beside = pairs && p.tid ? matesOf(pairs, espnId, String(p.tid)) : [];
  const cuts = JSON.parse(marks?.find((m) => !m.player_id)?.data ?? "{}") as Cuts;
  const why = p.tid ? starOf({ pid: p.pid, espn: espnId, name: p.name, team: String(p.tid), now: saved.get(season) ?? null, was: saved.get(seasonBefore(season)) ?? null, mates: beside, here: JSON.parse(p.here ?? "[]"), typical: (k) => cuts[k]?.[49] ?? null }, now) : null;
  return { why, known: known ?? undefined, of: mine.length, done: new Set(mine.map((g) => g.id)), ends: ends ?? undefined, lines: lines ?? [], age: yearsOld(p.born, now), rim: himIn(rim ?? null, espnId), pid: p.pid, name: p.name, born: p.born, darko: { ...JSON.parse(dpm?.[0]?.past ?? "{}"), ...today }, team: p.abbr ? { id: String(p.tid), abbr: p.abbr, nick: nick({ short: p.team.replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, "") }) } : null, games, missed,
    status: p.status ? statusOf(availOf(String(p.status), String(p.c ?? ""), now, p.ra, missed), missed) : null, part: part(p.c),
    shots: shot?.[0] ? { map: JSON.parse(shot[0].data), through: shot[0].through } : null, season,
    seasons: (marks ?? []).filter((m) => m.player_id).map((m) => ({ y: m.season, m: JSON.parse(m.data) })), cuts, mates: beside, around: pairs && p.tid ? shotsAround(pairs, espnId, String(p.tid)) : null };
}

/** The lowest and the best EPM among regulars, from the list the Stats tab keeps (`peopleTick` in src/statspage.ts). */
async function epmEnds(qk: (sql: string) => Promise<any[]>): Promise<EpmEnds | undefined> {
  const all = (await qk("SELECT json_extract(j.value, '$.name') n, json_extract(j.value, '$.epm') e FROM kb_report r, json_each(r.value, '$.best') j WHERE r.key = 'stats:people'")).map((r) => ({ n: String(r.n), e: JSON.parse(r.e) as number[] }));
  return all.length ? [0, 1, 2].map((i) => { const top = all.reduce((a, b) => (b.e[i] > a.e[i] ? b : a)); return [Math.min(...all.map((x) => x.e[i])), top.e[i], shortName(top.n)]; }) : undefined;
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
/** The card behind one of his percentiles: the number itself, and the line from the lowest regular to the top 1%. */
const DECIMALS = new Map<MarkKey, number>([...STATS.map((s) => [s[0], s[2]] as const), ...COLUMNS.map((c) => [c[0], c[1]] as const), ["rimA", 1]]);
export function shown(k: MarkKey, m: Mark, cuts: Cuts, who: string): Shown {
  const r = rateOf(k, m), share = k === "tov" || !isCount(k), w = (x: number) => written(x, share ? 0 : DECIMALS.get(k) ?? 1, share), c = cuts[k], low = k === "tov", p = m[1], each = `${m[0].toFixed(1)} a game`;
  return { val: r == null ? m[0].toFixed(1) : w(r), unit: r == null ? "a game" : k === "self" ? "of his points" : k === "load" ? "of the offense" : low ? `of the plays he runs, ${each}` : isCount(k) ? `per 75 possessions, ${each}` : "", mark: p == null ? "" : pctMark(p),
    scale: r == null || p == null || c?.length !== 99 ? null : { v: r, worst: c[low ? 98 : 0], mid: c[49], best: c[low ? 0 : 98], who, midText: `Typical ${w(c[49])}`, bestText: `Top 1%: ${w(c[low ? 0 : 98])}`, p }, more: p == null ? "" : percentSaid(p) };
}
/** "27 per 75", or "14% of the plays he runs" for turnovers. Empty for what isn't a count, and while the rate isn't saved yet. */
const rateWords = (k: MarkKey, m: Mark, dec: number) => { const r = isCount(k) ? rateOf(k, m) : null; return r == null ? "" : k === "tov" ? `${r.toFixed(0)}% of the plays he runs` : `${r.toFixed(dec)} per 75`; };
/** The words after a number on the career chart. */
const UNIT: Partial<Record<MarkKey, string>> = { ...Object.fromEntries(STATS.map(([k, u]) => [k, u])), load: "of the offense", made: "shots created a game", oreb: "offensive rebounds a game", dreb: "defensive rebounds a game", tpa: "threes taken a game" };
const LATELY = 10;
/** Only games whose whole line was saved. His last ten are ranked against this season's regulars, at his own pace. */
export function gameStats(v: Pick<PlayerView, "games" | "seasons" | "cuts" | "season">, color: string | null): GameStat[] {
  const G = v.games.filter((g) => SUMS.every((k) => g.line[k] != null)).map((g) => ({ at: g.night, x: { games: 1, ...Object.fromEntries(SUMS.map((k) => [k, g.line[k]!])) } as Stretch })), now = v.seasons.find((s) => s.y === v.season)?.m;
  const last = G.slice(-LATELY).reduce((a, g) => { for (const k of ["games", ...SUMS] as const) a[k] = (a[k] ?? 0) + g.x[k]; return a; }, {} as Stretch);
  return STATS.flatMap(([k, unit, dec, pct, span, n, d]) => {
    const pts = G.map((g) => ({ at: g.at, n: n(g.x), ...(d ? { k: d(g.x) } : {}) })), m = G.length ? stretchMark(v.cuts, now?.pace ?? 2, k, last) : null; if (!m) return [];
    const trend: Trend = { pts, mul: pct ? 100 : 1, pct, dec, span, color, label: PLAYER[k][0] };
    return [{ name: PLAYER[k][0], means: PLAYER[k][1], unit, val: written(m[0], dec, pct), mark: m[1] == null || !now ? "" : pctMark(m[1]), rate: now ? rateWords(k, m, dec) : "", trend }];
  });
}
/** His age in a season the way basketball counts it: on February 1st. */
export const ageIn = (born: string | null | undefined, y: string): number | null => { const b = /^(\d{4})-(\d\d-\d\d)/.exec(born ?? ""); return b ? +y.slice(0, 4) + 1 - +b[1] - (b[2] > "02-01" ? 1 : 0) : null; };
const RANKED = "The colored number is his percentile among players with regular minutes that season: 99 is the best, 50 is the middle.";
/** Every stat of the table, season by season, with DARKO's three in front. DARKO is drawn on levels (src/levels.ts), not as a percentile: only this season's whole league is known. `rated`: as in the table, per 75 or per game. */
/** What the levels are, in the card a tap on them opens. */
const LEVELS_MEAN = ["The level says how good that is, not what he won: over the last four seasons every MVP was at +5.5 or more, and two in three players at +4 or more made All-NBA.", "Elite is about the ten best in the league, average the middle fifth."];
export function careerStats(v: Pick<PlayerView, "seasons" | "darko" | "season" | "born">, color: string, rated: boolean, cols = COLUMNS): CareerStat[] {
  const S = v.seasons, ends: End[] = ["all", "off", "def"], yrs = S.map((s) => ({ y: s.y, age: ageIn(v.born, s.y) })), top = S.find((s) => s.y === v.season)?.m.epm?.tot.place;
  const D = (["darko", "odarko", "ddarko"] as const).map((k, i): CareerStat => { const x = S.map((s) => v.darko?.[s.y]?.[i] ?? null), end = ends[i], now = x[x.length - 1];
    // EPM on top of the page counts this season alone and DARKO the ones before too: Derrick White was #12 up there and a strong role player here (a fresh reader, Jan 1 2027: "I'd think one is wrong"), so the page says why both are true
    const both = !i && top != null && now != null && ((top <= 25 && levelOf(now) >= 3) || top > ([12, 32, 105][levelOf(now)] ?? 999)) ? `He’s #${top} on top of this page because that counts only this season. This line also counts the seasons before, so it moves slower.` : undefined;
    return { name: METRIC[k][0], color, v: x, end, tale: careerTale(x, yrs, end), note: both, means: `${METRIC[k][1].replace(" right now", "")} ${LEVELS_MEAN[i ? 1 : 0]}`, said: x.map((q) => ({ mark: "", val: q == null ? "No number" : namesOf(end)[levelOf(q, end)][1], unit: q == null ? "" : careerSigned(q) })) }; });
  return [...D, ...[...cols, ["min", 0, false] as (typeof COLUMNS)[number]].map(([k, dec, pct]): CareerStat => ({ name: PLAYER[k][0], color: null, v: S.map((s) => s.m.s[k]?.[1] ?? null), means: `${PLAYER[k][1]} ${RANKED}`,
    said: S.map((s) => { const m = s.m.s[k], r = m && (rated ? rateOf(k, m) : m[0]), share = rated && k === "tov"; return { mark: m?.[1] == null ? "" : pctMark(m[1]), val: r == null ? "–" : written(r, dec, pct || share), unit: r == null ? "" : share ? "of the plays he runs" : rated && isCount(k) ? "per 75" : UNIT[k] ?? "" }; }) }))];
}
/**
 * Which parts come before Trends and which go last, under By season (Daston, Dec 31 2026, on Paul George's teammates' shots: "We should have some "smart" ranking of section in these pages since for someone like PG, since he doesn't have much
 * effect on his teammates shots, may be better to push this section down to highlight things more interesting like his Trends (which I think should usually be above By Season actually)"). A part stands above Trends only when it says something big about HIM:
 * his own scoring changes without a teammate by more than luck (`isReal`); his teammates' shots from one spot change by 6 points or more (16 of the 76 men who have that table on Dec 31 2026; George's largest is 4); a center in the best or worst fifth at the rim.
 */
export const bigShift = (h: Help): boolean => h.on.some((x, i) => Math.abs(x - h.off[i]) >= 6);
export const standsOut = (r: RimHim): boolean => r.man.place.pts <= r.of / 5 || r.man.place.pts > (r.of * 4) / 5;
const seasonBefore = (y: string) => `${+y.slice(0, 4) - 1}-${y.slice(2, 4)}`;
/** The team he came from during this season, and his games since: null when he has played for one team only. `at` = the night of his first game after the move, or of his last one before it. */
export function tradedFrom(games: Night[], abbr: string): { from: string; at: string; after: Night[] } | null {
  let i = games.length; while (i > 0 && games[i - 1].mine === abbr) i--; const old = games[i - 1], after = games.slice(i);
  return old?.mine ? { from: old.mine, at: (after[0] ?? old).night, after } : null;
}
const KS = [["pts", "points"], ["reb", "rebounds"], ["ast", "assists"]] as const;
export function renderPlayer(v: PlayerView): string {
  const n = v.games.length, m = v.seasons.find((s) => s.y === v.season)?.m, [first, ...rest] = v.name.split(" "), c = heroColors(v.team?.id), who = shortName(v.name);
  const prev = v.seasons.find((s) => s.y === seasonBefore(v.season))?.m, gp = m?.gp ?? n, late = !m?.regular && !!prev?.regular && gp < Math.max(5, (v.of ?? 0) / 4), L = late ? prev : m; // his pick "1. Last season for now": until he has played a quarter of his team's games
  const came = v.team ? tradedFrom(v.games, v.team.abbr) : null, since = came && !late && came.after.length >= 3 ? came.after : null, back = came && v.known?.clubs.find((x) => x.y === v.season && x.abbr === came.from)?.nick;
  const each = (k: (typeof KS)[number][0]) => (since ? Math.round(avg(since.map((g) => g.line[k]))) : L?.s[k] ? Math.round(L.s[k]![0]) : n ? Math.round(avg(v.games.map((g) => g.line[k]))) : null), line = KS.flatMap(([k, w]) => { const x = each(k); return x == null ? [] : [[x, x === 1 ? w.slice(0, -1) : w, k] as const]; });
  const top1 = headline(m ?? { regular: false }, v.age ?? null)?.title, told = late ? [] : v.why ? [v.why.title] : [...(top1 ? [top1] : []), ...(v.lines ?? []).map((l) => l[0])];
  const said = v.known ? whoIsHe({ known: v.known, m: L ?? null, before: late ? null : prev ?? null, late, season: v.season, age: v.age ?? null, club: v.team?.nick ?? "", moved: !!came, first: !v.seasons.some((s) => s.y < v.season) && n > 0, seasons: v.seasons.length + (m ? 0 : 1), told }) : "", facts = v.known ? factLine(v.known, v.age ?? null) : "";
  const [hurt, soon] = v.status ? hurtLabel(v.status.word, v.part ? shortHurt(v.part, 0) : "", v.note?.back ?? "", v.note?.c ?? "") : ["", ""];
  const label = (x: string) => (v.hurtTip ? opens("hu", x, "His injury", v.hurtTip, true) : `<span class="hu">${x}</span>`);
  const under = `${hurt ? label(`<b>${typo(hurt)}${soon ? "." : ""}</b>${soon ? ` ${typo(soon)}` : ""}`) : ""}${came && back ? `<span class="mv">Came from the ${typo(back)} in ${new Date(came.at + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })}</span>` : ""}${facts ? `<span class="fx">${typo(facts)}</span>` : ""}${said ? `<span class="say">${typo(said).replaceAll("All-Star", `<i>All-Star</i>`)}</span>` : ""}${line.length ? `<span class="pg">${late ? "Per game last season" : since ? `Per game with the ${typo(v.team!.nick)}` : "Per game"}</span>${line.map(([x, w, k]) => { const p = since ? null : L?.s[k]?.[1]; return opens("rw", `<b>${x}</b> ${w}`, PLAYER[k][0], statCard(PLAYER[k][1], { val: String(x), unit: `${w} a game${late ? " last season" : since ? ` in ${since.length} games with the ${v.team!.nick}` : ""}`, mark: p == null ? "" : pctMark(p), more: p == null ? "" : percentSaid(p) }), true); }).join("")}` : ""}`, corner = v.team ? `<a class="co" href="${teamHref(v.team.abbr)}"><span>${esc(v.team.nick)}<i aria-hidden="true"></i></span></a>` : `<span class="co">No team</span>`;
  const art = hasPoster(v.pid) ? standing(v.pid, c.jersey, 214) : "", signed = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(1)}`;
  const e = m?.epm, asOf = e && /^\d{4}-\d\d-\d\d$/.test(e.asOf) ? day(e.asOf) : "";
  const places = e ? ratingBox(([["epm", e.tot], ["oepm", e.off], ["depm", e.def]] as const).map(([k, x], i) => [x.place, METRIC[k][0], signed(x.v), [METRIC[k][0], epmCard(k, x.v, signed(x.v), placeMark(x.place, e.of), e.of, asOf, who, v.ends?.[i], placeP(x.place, e.of), signed) + (!i && x.place < Math.min(e.off.place, e.def.place) && x.place <= e.of / 2 ? `<p>Few players are good on both offense and defense, so he ranks higher overall than in either one.</p>` : "")]]), e.of) : "";
  const l = L?.regular ? goodAndBad(L) : null, mark = (x: [MarkKey, number][]) => x.map(([k, p]) => rowTap(PLAYER[k], pctMark(p), statCard(PLAYER[k][1], shown(k, L!.s[k]!, late ? {} : v.cuts, who))));
  const lists = l && (l.good.length || l.bad.length) ? twoLists([HEADS[0], mark(l.good)], [HEADS[1], mark(l.bad)], "Percentile") : m && !m.regular ? `<p>He hasn’t played enough this season to rank.</p>` : "";
  // while seasons are being worked out again (MARKS_V raised), a saved mark can lack its rate: every number stays per game, as saved, until all of his are in
  const rated = v.seasons.every((s) => STATS.some(([k]) => (s.m.s[k]?.length ?? 0) > 2));
  const cols = v.seasons.every((s) => s.m.s.load) ? COLUMNS : BEFORE;
  const table = seasonTable({ names: cols.map((s) => PLAYER[s[0]]), kinds: ["Percentile", rated ? "Per 75" : "Per game"], small: RANKED, seasons: [...v.seasons].reverse().map((s) => ({ y: s.y, gp: s.m.gp, min: s.m.s.min?.[0], cells: cols.map(([k, dec, pct]) => { const x = s.m.s[k], r = x && (rated ? rateOf(k, x) : x[0]); return x ? { mark: x[1] == null ? "" : pctCell(x[1]), val: r == null ? "–" : written(r, dec, pct || (rated && k === "tov")) } : null; }) })) });
  const parts: [string, boolean][] = [[matesTable(v.mates ?? [], v.cuts, v.season), (v.mates ?? []).some((x) => isReal(x.me, "pts"))], [shotsTable(v.around ?? null, v.season), !!v.around && bigShift(v.around)], [rimLines(v.rim ?? null), !!v.rim && standsOut(v.rim)]];
  const [rest1, rest2] = [true, false].map((big) => parts.filter((x) => x[1] === big).map((x) => x[0]).join(""));
  return `${top({ team: v.team?.id ?? null, title: rest.length ? [first, rest.join(" ")] : [first], name: v.name, right: each("pts") != null ? `${line[0].slice(0, 2).join(" ")} a game` : "", under, corner, art, cls: art && !line.length ? "one bare" : "one", href: "/" })}
${n || m || late ? `${late ? `<p class="few">${gp ? `He has played only ${gp} game${gp === 1 ? "" : "s"} this season, so these are from last season.` : "He hasn’t played this season, so these are from last season."}</p>` : ""}${places && !v.why ? overPlaces(top1 ?? "") : ""}${places}${v.why ? starPoster(v.why) : linesHtml((v.lines ?? []).map(([t, u, ...x]) => [t, since ? u.replace(/^(\d+ points a game),/, "$1 all season,") : u, ...x] as Know))}${places || lists.includes("data-sheet") ? TAP_LINE : ""}${lists}` : `<p>He hasn’t played this season.</p>`}${v.injury ? `<h2 class="big">His injury</h2><div class="tfi">${v.injury}</div>` : ""}${v.shots ? `<h2 class="big" id="where">${esc(shotTitle(shortName(v.name), v.shots.map))}</h2>${shotChart(v.shots.map)}${shotNote(shotSub(v.shots.through))}` : ""}${rest1}${trends(careerStats(v, c.back, rated, cols), v.seasons.map((s) => ({ y: s.y, gp: s.m.gp, age: ageIn(v.born, s.y) })), gameStats(v, c.back), v.games)}${table}${rest2}`;
}
export const playerHtml = (v: PlayerView): Response => page(v.name, `${nav("none")}${renderPlayer(v)}`, { css: STRIP_CSS + SHOT_CSS + TREND_CSS + POSTER_CSS + HURT_CARD_CSS + OVER_CSS + NAME_CSS + CARD_CSS + MATES_CSS + SHOTS_CSS + RIM_LINES_CSS + LINES_CSS + (v.why ? STAR_CSS : "") + ".big{margin-top:32px}#shots,#where,.gp{scroll-margin-top:calc(66px + env(safe-area-inset-top))}.few{margin:0 0 14px;color:var(--mut)}.hero.one{height:auto;padding-bottom:18px}.hero.bare{padding-bottom:250px}.hero.one p span{display:block}.hero .hu{width:max-content;max-width:100%;box-sizing:border-box;background:#fff;color:#0c1220;border-radius:16px;padding:4px 12px;margin:2px 0 8px;line-height:1.5}.hero .hu[data-sheet]{display:block;position:relative;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.hero .hu[data-sheet]:before{content:\"\";position:absolute;inset:-6px 0}.hero .hu:active{opacity:.6}.hero .mv{font-weight:700}.hero .say{font-size:18px;font-weight:700;line-height:1.25;margin-top:6px;text-wrap:balance}.hero .say i{font-style:normal;white-space:nowrap}.pg{font-size:16px;margin-top:46px}.none .pg{margin-top:18px}@media(max-width:350px){.pg{max-width:150px}}.rw{line-height:1.12;cursor:pointer;touch-action:manipulation}.rw:active{opacity:.6}.rw b{display:inline-block;min-width:46px;margin-right:4px;text-align:right;font-size:36px;font-weight:800;letter-spacing:-.03em}" + clockCss(v.team?.id ?? null), script: `${POSTER_JS}${OVER_JS}${v.shots?.map.spots ? `${CHART_JS}touchCharts(document)` : ""}` });
export async function playerPage(env: Env, espnId: string, now = new Date(), visitor = false): Promise<Response> {
  const v = await playerView(env, espnId, now); if (v?.status && v.team) { const [men, coming] = await Promise.all([hurtOn(env, [v.team.id]).catch(caught("player page injury")), comingGames(env, now).catch(caught("player page next game"))]), him = men?.find((x) => x.pid === v.pid), next = nextFor(coming ?? [], v.team.abbr, now, v.done)?.text; if (him) v.injury = hurtCard(him, now, visitor, { here: true, next }), v.hurtTip = hurtCard(him, now, visitor, { label: true, next }), v.note = { c: him.c ?? "", back: backOn(him, now) }; }
  return v ? playerHtml(v) : emptyPage("Not found", `${nav("none")}<h1>We don’t know this player</h1><p class="sub">Find him on his team’s page, or type his name in Stats.</p>${goRows(["/stats", "Stats"])}`);
}
/** `/player/<ESPN id>/why`: what the poster on a star's page opens. */
export async function starPage(env: Env, espnId: string, now = new Date()): Promise<Response> {
  const w = (await playerView(env, espnId, now))?.why;
  return w ? starHtml(w) : emptyPage("Not now", `${nav("none")}<h1>Nothing to read here right now</h1><p class="sub">How he is doing is on his own page.</p>${goRows([playerHref(espnId), "His page"], ["/stats/players", "Best players"])}`);
}
