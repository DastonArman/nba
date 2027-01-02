/**
 * /team/<abbreviation>. The page's job: how good are they really, and what makes them that way. His picks, Dec 28 and 29 2026, in his order: three places, what they are
 * best and worst at ("1. Color tags"), both ends of the floor, who plays, every season and this season's games. What experts think comes in between once it is written as a summary, not quotes.
 * The three places come from the rankings page's own saved list, every other number from `teamNumbers`, who is out from the stats database. $0, no model.
 * Five-man lineups are left out: a team's most used five has only about 200 possessions by New Year, which is noise.
 */
import { COST_CSS, costBox } from "./injurycost";
import { readNow, type TeamsNow } from "./teamsnow";
import { EACH_NIGHT, ENDS, HEADS, headTap, NAME_CSS, nameTap, PLACES, TAP_LINE, TEAM } from "./statnames";
import { CARD_CSS, rowTap, statCard, type Scale } from "./statcard";
import { placeMark, placeP, STRIP_CSS, TREND_CSS } from "./charts";
import { boxGames, paceOf, teamGames, type BoxGame, type TeamGame } from "./gamelog";
import { readSeason, type TeamSeason } from "./chapters";
import { BLOCK_CSS, chapterBlock } from "./chapterspage";
import { breakRows, readBreaks, type SeasonBreaks } from "./breaks";
import type { Env } from "./ingest";
import { LINES_CSS, linesHtml, overPlaces, teamInsights } from "./insights";
import { seasonOf } from "./live";
import { availOf } from "./livepack";
import { caught } from "./log";
import { comingGames, nextFor } from "./nextgame";
import { playerHref, seasonHref, teamHref } from "./links";
import { gamePicker, OVER_CSS, OVER_JS, seasonTable, type GameStat } from "./overtime";
import { howTheyPlay, PLAY_CSS, readStyles } from "./stylespage";
import type { Styles } from "./styles";
import { bestSkill } from "./playerpage";
import { defenseOf, luckCard, luckMark, LUCK_CSS, type DefLuck } from "./defluck";
import { luckOff } from "./luckswitch";
import { readRecords } from "./records";
import { coachOf, coachRow, COACH_ROW_CSS } from "./coachpage";
import { readCoaches, type CoachView } from "./coaches";
import { pairStrip, STRIP_PAIR_CSS } from "./pairpage";
import { mainPair, readPairs, seasonBefore, type Pair } from "./pairs";
import { shortHurt } from "./hurt";
import { HURT_CARD_CSS, hurtTap, type HurtTap } from "./hurtcard";
import { hurtOn } from "./hurtlist";
import { teamBox, TEAM_BOX_CSS } from "./teamlevels";
import { avg, clockCss, part, POSTER_CSS, POSTER_JS, statusOf, three, top, twoLists, typo } from "./posterpage";
import { hasPoster, heroColors, standing } from "./playerart";
import { readRankings, type RankedTeam } from "./rankings";
import { readable } from "./gameline";
import { nick, teamNick } from "./rows";
import { shortNames } from "./shortnames";
import { todaysStars } from "./stars";
import { whyOf, type Why } from "./teamwhy";
import { whyHtml, whyPoster, WHY_CSS } from "./teamwhypage";
import { teamKnown, whoAreThey } from "./whoarethey";
import { emptyPage, esc, goRows, nav, opens, page } from "./ui";
import { teamMarksOf, type TeamKey, type TeamMarks } from "../stats/src/seasonmarks";
import { placeAmongTeams, teamNumbers, type Counts, type TeamNums } from "../stats/src/teamnums";

export interface Man { espn: string; pid: number; name: string; short: string; min: number; pts: number; played: number; missed: number; status: { word: string; out: boolean } | null; part: string; /** what he is best at, or "" */ best: string }
export interface TeamView {
  id: string; abbr: string; nick: string; record: string; rank: RankedTeam | null; next: { text: string; href: string | null } | null; games: BoxGame[];
  /** the roster's regulars, most minutes first */ men: Man[]; /** in the order src/stars.ts gives them */ stars: Man[]; /** every season saved, oldest first; this season is the last */ seasons: { y: string; m: TeamMarks }[]; season: string; /** half court and fast breaks, in places */ breaks: SeasonBreaks | null;
  /** this season's games with possessions */ log: TeamGame[]; /** who is missing and what it costs, null when it isn't fresh */ absent?: TeamsNow | null; /** opens an injured player's card */ hurt?: HurtTap; /** its two biggest scorers, with and without each other */ pair?: Pair | null; /** its coach, and what he does most differently */ coach?: CoachView | null; /** its season in chapters, for the newest one */ story?: TeamSeason | null; /** how all 30 play, and what each is called */ styles?: Styles | null; nicks?: Record<string, string>; /** who they are and where they stand (src/whoarethey.ts) */ who?: string; /** why it is up or down, while what was written still holds (src/teamwhy.ts) */ why?: Why | null; /** its defense without opponents' shooting luck, only when that changes what a place says (src/defluck.ts) */ luck?: DefLuck | null; /** the other teams' seasons, to place a stretch of games */ others: TeamNums[];
}
/** What the best and worst can be. Nothing the table of both ends already says, and not how well opponents shoot threes, which is mostly luck. */
const SKILLS = ["ast", "tp", "rimpct", "rim", "mid", "orimpct", "orim", "omid", "othrees", "blk"] as const satisfies readonly TeamKey[];
type Skill = (typeof SKILLS)[number];
/** Best is 12th or better and worst is 19th or worse, so a middling team isn't given a strength it hasn't got. */
const BEST = 12, WORST = 19, EACH = 3, GAMES = 10;

export async function teamView(env: Env, abbr: string, now = new Date()): Promise<TeamView | null> {
  const S = env.STATS_DB; if (!S || !/^[A-Z]{2,4}$/.test(abbr)) return null;
  const qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results, qs = async (sql: string, b: unknown[] = []) => (await S.prepare(sql).bind(...b).all<any>()).results, season = seasonOf(now);
  const [T, box, ranks, stars, roster, totals, coming, past, theirs, breaks, absent, pairs, coaches, styles, clubs, story, recs, dark] = await Promise.all([
    qs("SELECT espn_id id, name FROM teams WHERE abbr = ?", [abbr]), boxGames(qk, season, [abbr]), readRankings(env, now).catch(caught("team page rankings")), todaysStars(env, now).catch(caught("team page stars")),
    qs("SELECT p.player_id pid, p.espn_id espn, p.name, i.status, i.short_comment c, i.reported_at ra FROM players p JOIN teams t ON t.espn_id = p.team_espn_id LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE t.abbr = ? AND p.active = 1 AND p.espn_id IS NOT NULL", [abbr]),
    qs("SELECT t.abbr, l.split, l.vals FROM stat_latest l JOIN teams t ON t.team_id = l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.season=? AND l.phase='regular' AND l.entity_kind='team' AND l.split IN ('team','opponent')", [season]).catch(caught("team page skills")),
    comingGames(env, now).catch(caught("team page next game")),
    qs("SELECT m.season, m.data FROM team_marks m JOIN teams t ON t.team_id = m.team_id WHERE t.abbr = ? AND m.season < ? ORDER BY m.season", [abbr, season]).catch(caught("team page seasons")),
    qs("SELECT m.player_id pid, m.data FROM season_marks m JOIN players p ON p.player_id = m.player_id JOIN teams t ON t.espn_id = p.team_espn_id WHERE t.abbr = ? AND m.season = ?", [abbr, season]).catch(caught("team page players")), readBreaks(env, season).catch(caught("team page breaks")), readNow(env, now).catch(caught("team page absences")), readPairs(env, now).catch(caught("team page pair")), readCoaches(env, now).catch(caught("team page coach")), readStyles(env, now).catch(caught("team page styles")), qs("SELECT abbr, name FROM teams"), readSeason(env, abbr, now).catch(caught("team page chapter")), readRecords(env, now).catch(caught("team page shooting luck")), luckOff(env)]);
  if (!T[0]) return null;
  const games = box.get(abbr)!, short = String(T[0].name).replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, ""), called = shortNames(roster.map((r) => r.name)), rank = ranks?.teams.find((t) => t.abbr === abbr) ?? null;
  const best = new Map((theirs ?? []).map((r) => [r.pid, bestSkill(JSON.parse(r.data))])), shoots = new Map((theirs ?? []).map((r) => [r.pid as number, (JSON.parse(r.data).s?.ts?.[1] ?? null) as number | null]));
  const gone = new Map((absent?.teams.find((t) => t.abbr === abbr)?.men ?? []).flatMap((m) => (m.pid == null ? [] : [[m.pid, m.missed] as [number, number]])));
  const men: Man[] = roster.map((r) => {
    const L = games.flatMap((g) => { const l = g.lines.get(r.espn); return l ? [l] : []; }), own = [...games].reverse().findIndex((g) => g.lines.has(r.espn));
    // a man who just arrived has no game here: his games missed are the right-now read's, counted from his last game for any team, as on home and his own page
    const missed = gone.get(r.pid) ?? (own < 0 ? games.length : own);
    return { espn: r.espn, pid: r.pid, name: r.name, short: called.get(r.name) ?? r.name, played: L.length, missed: missed, min: L.length ? avg(L.map((l) => l.min)) : 0, pts: L.length ? avg(L.map((l) => l.pts)) : 0, status: r.status ? statusOf(availOf(String(r.status), String(r.c ?? ""), now, r.ra, missed), missed) : null, part: part(r.c), best: best.get(r.pid) ?? "" };
  }).sort((a, b) => b.min - a.min);
  // this season from the totals themselves, never a saved copy, so the page can't disagree with the rest of the site on the same day
  const own = new Map<string, Counts>(), opp = new Map<string, Counts>(); for (const r of totals ?? []) (r.split === "team" ? own : opp).set(r.abbr, JSON.parse(r.vals));
  const names = [...own.keys()], id = names.indexOf(abbr), by = (m: Map<string, Counts>) => new Map(names.flatMap((t, i) => (m.has(t) ? [[i, m.get(t)!] as [number, Counts]] : []))), mine = own.get(abbr);
  const this_ = names.length === 30 && mine && mine.GamesPlayed >= GAMES ? teamMarksOf(by(own), by(opp)).get(id) : undefined;
  // the place has to be the one on the page; a tie read the other way says nothing
  const their = new Map(recs?.teams.map((t) => [t.abbr, t.their])), luck = dark ? undefined : defenseOf((ranks?.teams ?? []).map((t) => ({ abbr: t.abbr, d: t.d ?? NaN, pace: paceOf(own.get(t.abbr) ?? {}) ?? NaN, their: their.get(t.abbr) ?? NaN }))).get(abbr);
  const seasons = [...(past ?? []).map((r) => ({ y: r.season as string, m: JSON.parse(r.data) as TeamMarks })), ...(this_ ? [{ y: season, m: this_ }] : [])], pace = mine && paceOf(mine);
  const tid = String(T[0].id), best4 = stars?.teams[tid] ?? [];
  const [log, who] = await Promise.all([this_ ? teamGames(qk, season, new Map(pace ? [[abbr, pace]] : []), abbr).catch(caught("team page games")).then((x) => x?.get(abbr) ?? []) : [],
    best4.length ? teamKnown(env, tid, season, best4, men.map((m) => ({ pid: m.pid, pts: m.pts, hurt: !!m.part && m.status?.word === "Out" })), rank?.byRecord ?? null, abbr, now).then(whoAreThey).catch(caught("team page who they are")) : ""]);
  const wins = games.filter((g) => g.us > g.them).length, was = seasons.find((s) => s.y === seasonBefore(season))?.m ?? null;
  // a man counts as out once he has missed three in a row, so one night of rest doesn't change what the page says about a season
  const why = this_ ? whyOf({ abbr, id: tid, now: this_, was, place: rank?.place ?? null, byRecord: rank?.byRecord ?? null, games, men: men.map((m) => ({ pid: m.pid, espn: m.espn, out: !!m.status?.out && m.missed >= 3, ts: shoots.get(m.pid) ?? null, pts: m.pts })) }, now) : null;
  return { id: tid, abbr, nick: nick({ short }), record: rank?.record ?? `${wins}-${games.length - wins}`, rank, next: nextFor(coming ?? [], abbr, now, new Set(games.map((g) => g.id))), games, men,
    why, luck: luck?.tells && luck.place === rank?.def ? luck : null, who: who || "", stars: best4.flatMap((s) => men.find((m) => m.pid === s.pid) ?? []), seasons, season, breaks: breaks ?? null, absent: absent ?? null, story: story ?? null, styles: styles ?? null, nicks: Object.fromEntries(clubs.map((c) => [c.abbr, teamNick(c.name)])), pair: pairs ? mainPair(pairs, tid) : null, coach: coachOf(coaches ?? null, tid), log, others: this_ ? names.filter((t) => t !== abbr && opp.has(t)).map((t) => teamNumbers(own.get(t)!, opp.get(t)!)) : [] };
}

const w0 = Math.round;
export function bestAndWorst(m: TeamMarks): { best: [Skill, number][]; worst: [Skill, number][] } {
  const r = SKILLS.flatMap((k) => (m.s[k] ? [[k, m.s[k]![1]] as [Skill, number]] : [])).sort((a, b) => a[1] - b[1]);
  return { best: r.filter(([, p]) => p <= BEST).slice(0, EACH), worst: r.filter(([, p]) => p >= WORST).reverse().slice(0, EACH) };
}
/** The line in a team's card: from the 30th team to the 1st, the middle one marked. */
function lineOf(k: TeamKey, me: number, place: number, others: TeamNums[], who: string, w: (x: number) => string): Scale | null {
  if (others.length !== 29) return null; const all = [...others.map((t) => t[k]), me].sort((a, b) => a - b), high = placeAmongTeams(others, 1e9, k) === 1, best = all[high ? 29 : 0], mid = (all[14] + all[15]) / 2;
  return { v: me, worst: all[high ? 0 : 29], mid, best, who, midText: `Average ${w(mid)}`, bestText: place === 1 ? `Best ${w(best)}` : `Best team: ${w(best)}`, p: placeP(place) };
}
const COUNTS = new Set<TeamKey>(["off", "def", "ftr", "oftr", "shots100", "oshots100"]);
/** The card behind one of a team's places. */
const teamCard = (k: TeamKey, m: TeamMarks, v: Pick<TeamView, "others" | "nick">): string => { const [n, p] = m.s[k]!, w = (x: number) => `${w0(x)}${COUNTS.has(k) ? "" : "%"}`; return statCard(TEAM[k][1], { val: w(n), mark: placeMark(p, m.of), of: `of ${m.of} teams`, scale: lineOf(k, n, p, v.others, v.nick, w), more: "#1 is the best." }); };
function skillsHtml(m: TeamMarks, breaks: string, v: Pick<TeamView, "others" | "nick">): string {
  const { best, worst } = bestAndWorst(m), of = m.of, at = (k: TeamKey) => (m.s[k] ? opens("mb", placeMark(m.s[k]![1], of), TEAM[k][0], teamCard(k, m, v)) : "–"), row = ([k, p]: [Skill, number]) => rowTap(TEAM[k], placeMark(p, of), teamCard(k, m, v));
  return `${twoLists([HEADS[0], best.map(row)], [HEADS[1], worst.map(row)])}
<table class="mx"><tr><td></td><th scope="col">Offense</th><th scope="col">Defense</th></tr>${breaks}${ENDS.map(([n, means, o, d], i) => `<tr${breaks && !i ? ' class="cut"' : ""}><th scope="row">${nameTap([n, means])}</th><td>${at(o)}</td><td>${at(d)}</td></tr>`).join("")}</table>`;
}
type G = TeamGame; const shots = (x: G["us"]) => x.fga, tries = (x: G["us"]) => x.fga + 0.44 * x.fta, plays = (x: G["us"]) => x.fga + 0.44 * x.fta + x.to;
/** A team's stats by season and, where a box score has it, by game: the words after the number, a percent, the least a chart covers, and one game as a count over what. */
const STATS: [k: TeamKey, unit: string, pct: boolean, span: number, n?: (g: G) => number, d?: (g: G) => number][] = [
  ["off", "points per 100 possessions", false, 40, (g) => g.pts, (g) => g.poss], ["def", "points allowed per 100", false, 40, (g) => g.opp, (g) => g.poss], ["ts", "true shooting", true, 30, (g) => g.pts / 2, (g) => tries(g.us)], ["tp", "on threes", true, 40, (g) => g.us.tpm, (g) => g.us.tpa],
  ["rimpct", "at the rim", true, 30], ["tov", "of plays end in a turnover", true, 15, (g) => g.us.to, (g) => plays(g.us)], ["oreb", "of their misses rebounded", true, 30, (g) => g.us.oreb, (g) => g.us.oreb + g.them.dreb], ["ftr", "free throws per 100 shots", false, 40, (g) => g.us.fta, (g) => shots(g.us)],
  ["ots", "true shooting allowed", true, 30, (g) => g.opp / 2, (g) => tries(g.them)], ["orimpct", "allowed at the rim", true, 30], ["otov", "of opponents’ plays end in a turnover", true, 15, (g) => g.them.to, (g) => plays(g.them)],
  ["dreb", "of opponents’ misses rebounded", true, 30, (g) => g.us.dreb, (g) => g.us.dreb + g.them.oreb], ["oftr", "opponent free throws per 100 shots", false, 40, (g) => g.them.fta, (g) => shots(g.them)]];
const MARKED = "The colored number is their place among the 30 teams. #1 is the best.";
const LATELY = 10, val = (n: number, pct: boolean) => `${w0(n)}${pct ? "%" : ""}`;
/** What ten games have to beat to be top 10, and top 20, among the other 29 teams' seasons: the same teams and the same way up as the place beside the number, so the two agree. */
const thirdsOf = (others: TeamView["others"], k: TeamKey): [number, number] | undefined => { if (others.length !== 29) return undefined; const high = placeAmongTeams(others, 1e9, k) === 1, x = others.map((t) => t[k]).sort((a, b) => (high ? b - a : a - b)); return x[9] === x[19] ? undefined : [x[9], x[19]]; };
export function teamGameStats(v: Pick<TeamView, "log" | "others">, color: string | null): GameStat[] {
  const last = v.log.slice(-LATELY), sum = (f: (g: G) => number) => last.reduce((a, g) => a + f(g), 0);
  return STATS.flatMap(([k, unit, pct, span, n, d]) => { if (!n || !d || !last.length) return []; const x = (100 * sum(n)) / sum(d); return [{ name: TEAM[k][0], means: `${TEAM[k][1]} ${MARKED}`, unit, val: val(x, pct), mark: v.others.length ? placeMark(placeAmongTeams(v.others, x, k), v.others.length + 1) : "", trend: { pts: v.log.map((g) => ({ at: g.night, n: n(g), k: d(g) })), mul: 100, pct, dec: 0, span, color, label: TEAM[k][0], thirds: thirdsOf(v.others, k) } }]; });
}
/** The line under a face, in a quarter of a small phone's width: "Questionable" was cut in two there. */
const said1 = (m: Man, n: number) => (m.status ? `${m.status.word === "Questionable" ? "In doubt" : m.status.word}${m.part && m.status.word !== "Out last game" ? `, ${shortHurt(m.part, 0)}` : ""}` : m.played ? `${w0(m.pts)}\u00a0points${n > 2 ? "\n" : " "}a\u00a0game` : "");
const DRAWN = { 1: 200, 2: 160, 3: 128, 4: 104 } as const;
export function renderTeam(v: TeamView): string {
  const c = heroColors(v.id), faces = v.stars.filter((s) => hasPoster(s.pid)).slice(0, 4), size = DRAWN[faces.length as 1 | 2 | 3 | 4], r = v.rank, m = v.seasons.find((s) => s.y === v.season)?.m;
  const art = faces.length ? `<div class="trio" style="grid-template-columns:repeat(${faces.length},minmax(0,1fr));background:linear-gradient(transparent ${size}px,#fff ${size}px)">${faces.map((m) => `<a href="${playerHref(m.espn)}">${standing(m.pid, c.jersey, size, !!m.status?.out)}<b>${typo(m.short)}</b><span>${esc(said1(m, faces.length))}</span></a>`).join("")}</div>` : "";
  const next = v.next ? (v.next.href ? `<a href="${v.next.href}">${typo(v.next.text)}</a>` : typo(v.next.text)) : "", men = v.men.filter((m) => m.played >= Math.min(3, v.games.length) && m.played).slice(0, 10);
  const before = v.seasons[v.seasons.length - 2], know = m ? teamInsights({ plays: !!v.styles, now: m, was: before?.y === seasonBefore(v.season) ? before.m : null, rank: r, fast: v.breaks?.teams[v.abbr]?.fast ?? null, half: v.breaks?.teams[v.abbr]?.half ?? null }) : [];
  const said = (k: keyof typeof PLACES, place: number, key?: "off" | "def"): [string, string] => { const x = key && m?.s[key]; return [PLACES[k][0], statCard(PLACES[k][1], { val: `#${place}`, unit: "of 30 teams", scale: x && x[1] === place ? lineOf(key, x[0], place, v.others, `${v.nick} ${x[0].toFixed(0)}`, (n) => n.toFixed(0)) : null, more: k === "overall" ? `#1 is the best. By wins and losses alone they are #${r!.byRecord}.` : "#1 is the best." })]; };
  const all = r && ([r.place, "overall", "", said("overall", r.place)] as Parameters<typeof three>[0][number]), places = !r || !all ? "" : r.off && r.def ? teamBox([all, [r.off, "offense", "", said("offense", r.off, "off")], [r.def, "defense", "", v.luck ? [said("defense", r.def, "def")[0], said("defense", r.def, "def")[1] + luckCard(v.luck)] : said("defense", r.def, "def")]], v.luck ? luckMark(v.luck) : "") : three([[...all.slice(0, 2), "of 30", all[3]] as typeof all], 30);
  const table = seasonTable({ names: STATS.map((s) => TEAM[s[0]]), kinds: ["Place", "Number"], small: MARKED, seasons: [...v.seasons].reverse().map((s) => ({ y: s.y, gp: s.m.gp, cells: STATS.map(([k, , pct]) => { const x = s.m.s[k]; return x ? { mark: placeMark(x[1], s.m.of), val: val(x[0], pct), p: placeP(x[1], s.m.of) } : null; }) })) });
  return `${top({ team: v.id, title: [v.nick], name: v.nick, right: v.record, under: `${esc(v.record)}${next ? `<br>${next}` : ""}${v.who ? `<span class="say">${typo(v.who)}</span>` : ""}`, art, cls: "tm", href: "/stats" })}
${places && !v.why ? overPlaces(know[0]?.title ?? "") : ""}${places || m ? TAP_LINE : ""}${places}${v.why ? whyPoster(v.why) : linesHtml(know.slice(1).map((i) => [i.title, i.under])) + chapterBlock(v.story)}${howTheyPlay(v.abbr, v.styles ?? null, (a) => v.nicks?.[a] ?? a)}${costBox(v.absent ?? null, v.abbr, v.id, v.hurt)}${m ? skillsHtml(m, breakRows(v.breaks, v.abbr), v) : ""}
${men.length ? `<table class="gt men" data-cols><tr><th scope="col"><h2>Who plays</h2></th><th scope="col" class="n">${headTap(EACH_NIGHT.min)}</th><th scope="col" class="n">${headTap(EACH_NIGHT.pts)}</th></tr>${men.map((m) => { const word = m.status ? `<em>${m.status.word}${m.part && m.status.word !== "Out last game" ? `, ${esc(shortHurt(m.part))}` : ""}</em>` : "", tap = word && v.hurt ? v.hurt(m.pid, word) : word, inside = `${typo(m.name)}${word ? `<small class="ms">${tap}</small>` : m.best ? `<small>Best stat: ${esc(m.best)}</small>` : ""}`;
  return `<tr><td>${tap !== word ? `<div class="hasgo mrow"><a class="rowgo" href="${playerHref(m.espn)}" aria-label="${typo(m.name)}"></a>${inside}</div>` : `<a href="${playerHref(m.espn)}">${inside}</a>`}</td><td class="n">${w0(m.min)}</td><td class="n">${w0(m.pts)}</td></tr>`; }).join("")}</table>` : ""}${coachRow(v.coach ?? null)}${pairStrip(v.pair ?? null, v.nick)}${table}${gamePicker(teamGameStats(v, c.back), v.games)}`;
}
const CSS = `.gt .hb{justify-content:flex-end;align-items:flex-end;margin-top:-18px}.mb{all:unset;box-sizing:border-box;cursor:pointer;display:grid;place-items:center;width:100%;min-height:45px;touch-action:manipulation}.mb:active{opacity:.55}.mb:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}.gt .mrow{padding:10px 0;font-weight:600}.gt td .rowgo{padding:0}.hero.tm{height:auto}.hero.tm .say{display:block;font-size:18px;font-weight:700;line-height:1.25;margin-top:14px;text-wrap:balance}.trio{display:grid;grid-template-rows:auto auto auto;margin:14px -18px 0;padding:0 6px;position:relative;z-index:1}/* the names share a row, and so do the words under them: one name on two lines pushed its own words down */.trio a{display:grid;grid-row:span 3;grid-template-rows:subgrid;min-width:0;text-align:center;text-decoration:none;color:var(--fg);padding-bottom:4px}.trio a:active{opacity:.6}.trio .st{margin:0 auto;max-width:none}.trio b{display:block;font-size:16px;line-height:1.25;margin-top:9px}.trio span{display:block;white-space:pre-line;font-size:14px;line-height:1.3;color:var(--mut)}
.mx{margin-top:24px;font-size:16px;table-layout:fixed}.mx th,.mx td{border:0;border-top:1px solid var(--line);height:46px;padding:0;font-size:16px;color:var(--fg)}.mx tr:first-child>*{border:0;height:34px;font-weight:700}.mx .cut>*{border-top:2px solid var(--fg)}.mx tr>:not(:first-child){text-align:center;width:31%}`;
export const teamHtml = (v: TeamView): Response => page(v.nick, `${nav("none")}${renderTeam(v)}`, { css: STRIP_CSS + TREND_CSS + POSTER_CSS + HURT_CARD_CSS + COST_CSS + LINES_CSS + BLOCK_CSS + PLAY_CSS + OVER_CSS + NAME_CSS + CARD_CSS + STRIP_PAIR_CSS + COACH_ROW_CSS + CSS + TEAM_BOX_CSS + (v.luck ? LUCK_CSS : "") + (v.why ? WHY_CSS : "") + clockCss(v.id), script: POSTER_JS + OVER_JS });
export async function teamPage(env: Env, abbr: string, now = new Date(), visitor = false): Promise<Response> {
  const v = await teamView(env, abbr.toUpperCase(), now); if (v) v.hurt = hurtTap((await hurtOn(env, [v.id]).catch(caught("team page injuries"))) ?? [], now, visitor);
  return v ? teamHtml(v) : emptyPage("Not found", `${nav("none")}<h1>There’s no such team</h1>${goRows(["/stats", "Stats"])}`);
}
/** `/team/<abbreviation>/why`: what the poster on the team's page opens. */
export async function whyPage(env: Env, abbr: string, now = new Date()): Promise<Response> {
  const v = await teamView(env, abbr.toUpperCase(), now), w = v?.why;
  return v && w ? whyHtml(w, v.nick, v.men.find((m) => m.pid === w.pid)!.espn) : emptyPage("Not now", `${nav("none")}<h1>Nothing to read here right now</h1><p class="sub">How this team is doing is on its own page.</p>${goRows([teamHref(abbr), "The team’s page"], [seasonHref(abbr), "Their season in chapters"])}`);
}
