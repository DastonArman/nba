/**
 * What the Ask page offers before anyone types: tonight's teams and players, last night's, and questions about each (Daston's pick "Writes itself", Dec 28 2026).
 * His words: "mainly it's just for you to start typing what you want. But then to have a lot of options for like, hey, if you just want to tap through some stuff, have that too."
 * Rules write every question from saved facts, never a model, so it costs nothing. The cron works it out and the page reads one row.
 */
import type { Env } from "./ingest";
import { readable } from "./gameline";
import type { GameReport } from "./gamereport";
import { nightOf, slateNow, type GameRow } from "./live";
import { savedNews, teamTags, type NewsRow, type TeamTag } from "./news";
import { nick } from "./rows";
import { shortNames } from "./shortnames";
import { todaysStars, type Star, type Stars } from "./stars";
import { bySurprise } from "./surprise";

/** A team or player the page knows. `w` = the words that find him as you type; the first `EVERYONE` questions are for all of his kind and are added on the page. */
export interface AskName { n: string; w: string; c: string; /** a player */ p?: 1; /** questions only he gets today, asked first */ q?: string[] }
export interface AskStart {
  /** team names, tonight's games in time order */ games: [string, string][]; /** "Tonight", "Tomorrow" */ day: string;
  /** teams that played last and aren't playing tonight */ last: string[]; /** "Last night", "Saturday" */ lastDay: string;
  stars: string[]; lastStars: string[]; /** questions the empty page types out */ ex: string[]; /** teams, then stars, then everyone else */ names: AskName[];
}
/** {n} is the name. */
export const EVERYONE = {
  team: ["How have the {n} changed?", "Who is hurt on the {n}?", "What do experts say about the {n}?"],
  man: ["How is {n} playing?", "What has changed for {n}?", "What do experts say about {n}?"],
};
/** The empty page with nothing saved yet, or too little. */
export const PLAIN = ["Which team has the best defense right now?", "Who has improved the most this season?", "Which good team is worse than its record?"];
const MOST_STARS = 8;
/** Parts of a team's name that don't say which team. */
const NO_HELP = new Set(["new", "los", "san", "city", "state", "golden", "angeles"]);
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.’']/g, "").replace(/-/g, " ");
const wordsOf = (...s: string[]) => [...new Set(s.flatMap((x) => norm(x).split(" ")))].filter((x) => x && !/^(?:jr|sr|ii|iii|iv)$/.test(x)).join(" ");
const weekday = (night: string) => new Date(`${night}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
const before = (night: string, n = 1) => new Date(Date.parse(`${night}T12:00:00Z`) - n * 86400_000).toISOString().slice(0, 10);

type Result = Pick<GameReport, "id" | "night" | "start" | "home" | "away">;
export interface Facts { now: Date; games: GameRow[]; /** YYYY-MM-DD */ night: string; reports: Result[]; expected: Map<string, number>; stars: Stars | null; teams: Map<string, TeamTag>; players: { name: string; team: string }[]; news: NewsRow[] }
export function startFrom(f: Facts): AskStart {
  const today = nightOf(f.now).replace(/(\d{4})(\d\d)(\d\d)/, "$1-$2-$3"), by = new Map([...f.teams].map(([full, t]) => [t.id, { ...t, full }])), teamName = (id: string) => by.get(id)?.nick;
  const tonight = f.night === today, day = tonight ? "Tonight" : f.night === before(today, -1) ? "Tomorrow" : weekday(f.night);
  const lastNight = f.reports[0]?.night ?? "", reports = f.reports.filter((r) => r.night === lastNight), when = lastNight === today ? "tonight" : lastNight === before(today) ? "last night" : `on ${weekday(lastNight)}`;
  const extra = new Map<string, string[]>(), add = (n: string | undefined, q: string) => { if (n) extra.set(n, [...(extra.get(n) ?? []), q]); };
  for (const r of reports) for (const [a, b] of [[r.home, r.away], [r.away, r.home]]) add(teamName(a.id), `Why did the ${nick(a)} ${a.score > b.score ? "win" : "lose"} ${when}?`);
  const soon = f.games.filter((g) => g.state !== "post" && teamName(g.home.id) && teamName(g.away.id));
  for (const g of soon) for (const [a, b] of [[g.home, g.away], [g.away, g.home]]) add(teamName(a.id), `How do the ${nick(a)} match up with the ${nick(b)}?`);

  // the stars' list names a player the way the rest of the site does today; everyone else gets his short name, told apart from anyone who shares it
  const all = Object.entries(f.stars?.teams ?? {}).flatMap(([t, l]) => l.map((s) => ({ ...s, team: t }))).sort((a, b) => b.power - a.power), starOf = new Map(all.map((s) => [s.name, s])), short = shortNames([...all.map((s) => s.name), ...f.players.map((p) => p.name)]);
  const called = (full: string) => short.get(full) ?? full, on = new Set(soon.flatMap((g) => [g.home.id, g.away.id]));
  for (const s of all) {
    if (s.playing === "out") add(called(s.name), `When is ${called(s.name)} back?`);
    else if (s.playing !== "playing" && on.has(s.team) && tonight) add(called(s.name), `Is ${called(s.name)} playing tonight?`);
  }
  const deal = freshDeal(f); if (deal) extra.set(called(deal.people![0]), [makeOf(deal, called), ...(extra.get(called(deal.people![0])) ?? [])]);
  const color = (t: string) => readable(by.get(t)?.color ?? "#0c1220", 3.4), man = (full: string, team: string): AskName => ({ n: called(full), w: wordsOf(called(full), full), c: color(team), p: 1, ...(extra.has(called(full)) ? { q: extra.get(called(full)) } : {}) });
  const names: AskName[] = [
    ...[...by.values()].sort((a, b) => a.nick.localeCompare(b.nick)).map((t) => ({ n: t.nick, w: wordsOf(t.nick, t.full).split(" ").filter((x) => !NO_HELP.has(x)).join(" "), c: color(t.id), ...(extra.has(t.nick) ? { q: extra.get(t.nick) } : {}) })),
    ...all.filter((s) => by.has(s.team)).map((s) => man(s.name, s.team)),
    ...f.players.filter((p) => !starOf.has(p.name) && by.has(p.team)).map((p) => man(p.name, p.team)),
  ];
  const seen = new Set<string>(), once = names.filter((x) => !seen.has(x.n) && seen.add(x.n));

  const games = soon.map((g) => [teamName(g.away.id)!, teamName(g.home.id)!] as [string, string]), busy = new Set(games.flat()), played = reports.flatMap((r) => [r.away.id, r.home.id]);
  const best = (ids: Iterable<string>) => { const s = new Set(ids); return all.filter((x) => s.has(x.team) && by.has(x.team)).slice(0, MOST_STARS).map((x) => called(x.name)); }, stars = best(on);
  return { games, day, last: [...new Set(played.map(teamName))].filter((n): n is string => !!n && !busy.has(n)), lastDay: when === "last night" ? "Last night" : when === "tonight" ? "Earlier tonight" : weekday(lastNight), stars, lastStars: best(played.filter((t) => !on.has(t))), ex: examples(f, reports, all, on, called), names: once };
}
/** The biggest trade of the last two days. */
const freshDeal = (f: Facts): NewsRow | undefined => f.news.filter((r) => r.kind === "trade" && !r.rumor && r.people?.length && +f.now - Date.parse(r.at) < 2 * 86400_000).sort((a, b) => b.size - a.size)[0];
const makeOf = (r: NewsRow, called: (n: string) => string) => `What should I make of the ${called(r.people![0])} trade?`;
/** Up to three, each about something that is true today: the game that went least like we expected, the biggest star missing from a coming game, the biggest story about a player. */
function examples(f: Facts, reports: Result[], stars: (Star & { team: string })[], on: Set<string>, called: (n: string) => string): string[] {
  const s = bySurprise(reports, f.expected), g = (s.big[0] ?? s.quiet[0])?.g ?? s.rest[0], out: string[] = [];
  if (g) { const [w, l] = g.home.score > g.away.score ? [g.home, g.away] : [g.away, g.home]; out.push(`Why did the ${nick(l)} lose to the ${nick(w)}?`); }
  const gone = stars.find((x) => x.playing === "out" && on.has(x.team)), row = f.games.flatMap((x) => [x.home, x.away]).find((t) => t.id === gone?.team); if (gone && row) out.push(`How do the ${nick(row)} play without ${called(gone.name)}?`);
  const about = f.news.find((r) => r.people?.length && !r.game && r.people[0] !== gone?.name)?.people?.[0]; if (about) out.push(`What’s going on with ${called(about)}?`);
  const deal = freshDeal(f); if (deal) out.unshift(makeOf(deal, called)); // a trade that just broke is what he came to ask about on Dec 29 2026
  return [...out, ...PLAIN].slice(0, 3);
}

const KEY = "ask:start", EVERY = 5 * 60_000;
/** Cron: saved every five minutes, after a game ends or an injury report changes. */
export async function askTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!env.STATS_DB) return false;
  const had = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); if (had && +now - (JSON.parse(had.value) as { at: number }).at < EVERY - 20_000) return false;
  const [slate, reports, stars, teams, players, news] = await Promise.all([slateNow(fetcher, now), lastReports(env, now), todaysStars(env, now), teamTags(env, now),
    env.STATS_DB.prepare("SELECT name, team_espn_id team FROM players WHERE active = 1 AND team_espn_id IS NOT NULL ORDER BY name").all<{ name: string; team: string }>(), savedNews(env)]);
  const exp = reports.length ? await env.DB.prepare("SELECT event_id, margin FROM pregame_estimates WHERE event_id IN (SELECT value FROM json_each(?)) AND margin IS NOT NULL").bind(JSON.stringify(reports.map((r) => r.id))).all<{ event_id: string; margin: number }>() : { results: [] };
  const start = startFrom({ now, games: slate.games, night: slate.day.replace(/(\d{4})(\d\d)(\d\d)/, "$1-$2-$3"), reports, expected: new Map(exp.results.map((x) => [x.event_id, x.margin])), stars, teams, players: players.results.map((p) => ({ name: p.name, team: String(p.team) })), news: news.rows });
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ at: +now, ...start })).run();
  return true;
}
/** Every finished game of the last night that has one. */
async function lastReports(env: Env, now: Date): Promise<Result[]> {
  const r = await env.DB.prepare(`SELECT event_id id, night, json_extract(facts, '$.start') start, json_extract(facts, '$.home') home, json_extract(facts, '$.away') away FROM game_reports
    WHERE status = 'ok' AND night = (SELECT MAX(night) FROM game_reports WHERE status = 'ok' AND night <= ?)`).bind(now.toISOString().slice(0, 10)).all<{ id: string; night: string; start: string; home: string; away: string }>();
  return r.results.map((x) => ({ ...x, home: JSON.parse(x.home), away: JSON.parse(x.away) }));
}
/** What was saved, or null when there is none or it is too old to call it tonight. The page still works: it is a place to type. */
export async function askFacts(env: Env, now = new Date()): Promise<AskStart | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>().catch(() => null), s = r ? (JSON.parse(r.value) as AskStart & { at: number }) : null;
  return s && +now - s.at < 3 * 3600_000 ? s : null;
}
