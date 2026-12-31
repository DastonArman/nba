/**
 * The news on a game before tip, in a few words over its row: "Warriors are trading for AD" (Daston's picks "2. News on the game" and "3. Everything", Dec 31 2026, then
 * "Think more deeply what is included in everything tho and how to define").
 *
 * THE DEFINITION: something that happened since the team last played, that you'd bring up to a friend about this game. It is about someone in the game, and the row can't say it already.
 * One a game, the strongest kind wins (the order of `KINDS`), and it is gone once the team has played. Who was ruled out or cleared since the morning beats all of these and lives in
 * `injuryNews` (src/stars.ts), because it changes by the minute. Never a rumor, a fine, a small signing, a lawsuit, an award, or teams playing two nights in a row (160 of 491 games).
 *
 * Replayed on the 32 nights from Nov 25 to Dec 29 2026, with who was back judged from the box scores: news on 0 to 4 games a night, usually one or two, and 4 of 5 on Christmas.
 * Rules, never a model. A story comes from `bigStories` (src/bigstories.ts), and its words here are made only from a headline shape this file knows: anything else is left out, because a
 * game without news is better than a wrong line. Worked out every five minutes, saved in `kb_report` key `games:news`, so home reads one row.
 */
import { bigStories, type BigStory } from "./bigstories";
import type { Env } from "./ingest";
import { nightOf, seasonOf, type GameRow } from "./live";
import { readRankings } from "./rankings";
import { nick } from "./rows";
import { shortName } from "./shortnames";
import { todaysStars, type Star } from "./stars";

export const KINDS = ["back", "deal", "shake-up", "long out", "old team", "own news", "big game", "streak"] as const;
export interface News { kind: (typeof KINDS)[number]; text: string; /** for two of one kind */ size: number }
/** The bars, all set by hand from a season's games: 5 missed games is about 12 returns in 491 games, 100 games for a team about 19 visits, 10 straight about 8 games. */
const MISSED = 5, YEARS = 100, STRAIGHT = 10, TOP = 5, STORY = 60, OWN = 70;

/** One man's season so far, by game: the night, the team he played for, and where. */
export interface Played { night: string; team: string; at: string }
export interface Facts {
  /** each team's finished games this season, oldest first, by ESPN id: the night and whether it won; `off` = the Cup final, a game played that is in no record or streak */ games: Map<string, { night: string; won: boolean; off?: boolean }[]>;
  /** the stars' games, by player id */ played: Map<number, Played[]>;
  /** games for each team in earlier seasons, by player id and team id, and which team last season */ past: Map<number, { games: Map<string, number>; last: Set<string> }>;
  /** place out of 30 by team id */ place: Map<string, number>;
  /** stories since each team's last game, with who they are about as ids */ stories: (Pick<BigStory, "title" | "kind" | "size" | "happened" | "firstAt"> & { men: { pid: number; name: string; team: string | null }[]; teams: string[] })[];
  /** every team's nickname by id */ nicks: Map<string, string>;
}
type Side = { id: string; short: string; name: string };
const cityOf = (t: Side) => { const c = t.name.replace(new RegExp(`\\s*${t.short}$`), ""); return /^(LA|Los Angeles)$/.test(c) ? "L.A." : c === "Golden State" ? "San Francisco" : c; };
const many = (w: string) => ({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 })[w.toLowerCase()] ?? +w;

/** How long a man will be out, from a headline, when that is three weeks or more. */
export function outFor(title: string): string | null {
  if (/season-ending|(rest|remainder) of (the )?season|out for (the )?season/i.test(title)) return "out for the season";
  if (/(through|until|after) (the )?all-star/i.test(title)) return "out until mid-February";
  const m = /\b(?:(at least) )?(?:(\w+)(?:-| to )(\w+)|(\w+))(?: more)? (week|month)s?\b/i.exec(title), hi = m && many(m[3] ?? m[4]), lo = m && (m[3] ? many(m[2]) : hi); if (!m || !hi || !lo) return null;
  return /month/i.test(m[5]) || hi >= 3 ? `out ${m[1] ? "at least " : ""}${lo === hi ? hi : `${lo} to ${hi}`} ${m[5].toLowerCase()}${hi === 1 ? "" : "s"}` : null;
}
/** What one story says on a game of team `t`, or null when it isn't of a shape we know. */
export function storyNews(s: Facts["stories"][number], t: Side, stars: Star[], f: Facts): News | null {
  const T = nick(t), title = s.title, man = s.men[0], short = man && shortName(man.name), ofTeam = s.teams.includes(t.id), star = man && stars.find((m) => m.pid === man.pid), size = s.size, say = (kind: News["kind"], text: string): News => ({ kind, text, size });
  if (!s.happened || size < STORY) return null;
  if (s.kind === "trade" && man) {
    const m = /^(.+?) (?:to )?(?:trade|trades|trading|traded|send|sends|sending) .+ to (?:the )?(.+?)(?: (?:in|for) .+)?$/i.exec(title), got = /^(.+?) (?:to )?(?:acquire|acquires|acquiring|land|lands) /i.exec(title), id = (x: string | undefined) => [...f.nicks].find(([, n]) => n.toLowerCase() === x?.toLowerCase())?.[0], to = id(m?.[2]) ?? id(got?.[1]), from = id(m?.[1]);
    if (to === t.id) return say("deal", `${T} ${man.team === t.id ? "traded for" : "are trading for"} ${short}`);
    return from === t.id && to ? say("deal", `${short} traded to the ${nick({ short: f.nicks.get(to)! })}`) : null;
  }
  if (s.kind === "signing" && man && ofTeam) return /\b(waive|waives|waived|cut|cuts|release[sd]?)\b/i.test(title) && title.toLowerCase().startsWith(f.nicks.get(t.id)?.toLowerCase() ?? "\0") ? say("deal", `${T} cut ${short}`) : /\bsign(s|ed)?\b/i.test(title) && man.team === t.id ? say("deal", `${T} signed ${short}`) : null;
  if (s.kind === "firing" && ofTeam) { const boss = /\b(general manager|gm)\b/i.test(title) ? "GM" : /\bcoach\b/i.test(title) ? "coach" : /\bpresident\b/i.test(title) ? "president" : null; return boss && /\bfire[sd]?\b|\bdismiss/i.test(title) ? say("shake-up", `${T} fired their ${boss}`) : boss && /step(s|ped|ping) down|resign/i.test(title) ? say("shake-up", `${T}’ ${boss} stepped down`.replace("s’’", "s’")) : null; }
  if (s.kind === "ruling") return man && star && /\bsuspend|suspension/i.test(title) ? say("shake-up", `${short} suspended`) : ofTeam && /salary cap circumvent/i.test(title) && title.toLowerCase().startsWith(f.nicks.get(t.id)?.toLowerCase() ?? "\0") ? say("shake-up", `${T} punished by the league`) : null;
  if (!star) return null; // from here on it is about a star of this team
  if (s.kind === "injury") { const o = star.playing === "out" ? outFor(title) : null, last = f.played.get(star.pid)?.at(-1)?.night, since = (f.games.get(t.id) ?? []).filter((g) => !last || g.night > last).length; return o && since <= 2 ? say("long out", `${star.short} ${o}`) : null; } // someone out for a month already isn't news again
  if (s.kind === "extension") return say("own news", `${star.short} got a new contract`);
  if (s.kind !== "other" || size < OWN) return null;
  const brand = /\b(Nike|Adidas|Jordan Brand|Under Armour|Puma|New Balance|Converse|Reebok|Skechers|Anta|Li-Ning)\b/i.exec(title)?.[1];
  return brand && /\b(drop(s|ped)?|terminat\w+|cut(s|ting)? ties|part(s|ed)? ways)\b/i.test(title) ? say("own news", `${star.short} dropped by ${brand}`) : /\b(request|demand)\w* (a )?trade\b/i.test(title) ? say("own news", `${star.short} asked for a trade`) : /\bretir(e|es|ing|ement)\b/i.test(title) ? say("own news", `${star.short} is retiring`) : null;
}
/** Everything that is news on one game, strongest first. */
export function newsIn(g: { home: Side; away: Side }, stars: Record<string, Star[]>, f: Facts): News[] {
  const out: News[] = [];
  for (const t of [g.away, g.home]) {
    const opp = t === g.home ? g.away : g.home, gs = f.games.get(t.id) ?? [], men = (stars[t.id] ?? []).filter((m) => !m.fill);
    for (const m of men.filter((x) => x.playing === "playing")) {
      const l = f.played.get(m.pid) ?? [], last = l.at(-1), missed = gs.filter((x) => !last || x.night > last.night).length;
      if (last && !l.some((x) => x.team === t.id)) out.push({ kind: "back", text: `${m.short}’s first game for the ${nick(t)}`, size: 100 + m.power });
      else if (!last && gs.length >= MISSED) out.push({ kind: "back", text: `${m.short}’s first game this season`, size: 50 + m.power });
      else if (last && missed >= MISSED) out.push({ kind: "back", text: `${m.short} back after ${missed} games`, size: missed + m.power });
      // his first visit: he left last summer or this season, and hasn't played there since
      const p = f.past.get(m.pid), here = l.filter((x) => x.team === opp.id).length;
      if (t === g.away && p && (p.games.get(opp.id) ?? 0) + here >= YEARS && (here || p.last.has(opp.id)) && !l.some((x) => x.team !== opp.id && x.at === opp.id)) out.push({ kind: "old team", text: `${m.short} back in ${cityOf(opp)}`, size: p.games.get(opp.id) ?? 0 });
    }
    const since = evening(gs.at(-1)?.night ?? "");
    for (const s of f.stories) if (s.firstAt >= since) { const n = storyNews(s, t, men, f); if (n) out.push(n); }
    const run = gs.filter((x) => !x.off); let k = 0; while (k < run.length && run[run.length - 1 - k].won === run[run.length - 1].won) k++; // the standings' streak: with the Cup final in it the Celtics had "won 13 straight" on Dec 30 2026 when every table said 12
    if (k >= STRAIGHT) out.push({ kind: "streak", text: `${nick(t)} have ${run.at(-1)!.won ? "won" : "lost"} ${k} straight`, size: k });
  }
  if ([g.home, g.away].every((t) => (f.place.get(t.id) ?? 99) <= TOP)) out.push({ kind: "big game", text: `Two of the top ${TOP} teams`, size: 1 });
  return out.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.size - a.size);
}
/** When a team's news starts over: the evening of its last game, 7 PM in New York. */
const evening = (night: string) => (night ? `${new Date(Date.parse(`${night}T12:00:00Z`) + 86400_000).toISOString().slice(0, 10)}T00:00` : "");

const KEY = "games:news";
/** Everything `newsIn` needs, read once for a night. */
export async function readFacts(env: Env, games: GameRow[], stars: Record<string, Star[]>, now: Date): Promise<Facts> {
  const st = env.STATS_DB!, season = seasonOf(now), teams = new Set(games.flatMap((g) => [g.home.id, g.away.id])), men = [...teams].flatMap((t) => stars[t] ?? []), pids = JSON.stringify(men.map((m) => m.pid)), y = +season.slice(0, 4), before = `${y - 1}-${String(y % 100).padStart(2, "0")}`;
  const [ids, clubs, past, rank, big] = await Promise.all([
    st.prepare("SELECT player_id pid, espn_id espn, name, team_espn_id team FROM players WHERE espn_id IS NOT NULL").all<{ pid: number; espn: string; name: string; team: string | null }>(),
    st.prepare("SELECT team_id tid, espn_id id, abbr, name FROM teams WHERE espn_id IS NOT NULL").all<{ tid: number; id: string; abbr: string; name: string }>(),
    st.prepare("SELECT pt.player_id pid, t.espn_id team, pt.season, pt.games g FROM player_teams pt JOIN teams t ON t.team_id = pt.team_id WHERE pt.season < ?1 AND pt.player_id IN (SELECT value FROM json_each(?2))").bind(season, pids).all<{ pid: number; team: string; season: string; g: number }>(),
    readRankings(env, now), bigStories(env, new Date(+now - 7 * 86400_000), now, STORY)]);
  const byEspn = new Map(ids.results.map((p) => [String(p.espn), p])), want = men.flatMap((m) => ids.results.find((p) => p.pid === m.pid)?.espn ?? []);
  const [res, box, who] = await Promise.all([
    env.DB.prepare("SELECT night, json_extract(facts,'$.home.id') h, json_extract(facts,'$.away.id') a, home_score hs, away_score s, json_extract(facts,'$.home.record') rec FROM game_reports WHERE status = 'ok' AND season = ? AND phase = 'regular' ORDER BY night, event_id").bind(season).all<{ night: string; h: string; a: string; hs: number; s: number; rec: string | null }>(),
    env.DB.prepare("SELECT p.value->>'id' e, r.night, json_extract(r.facts,'$.home.id') h, json_extract(r.facts,'$.away.id') a, p.value->>'side' side FROM game_reports r, json_each(r.facts,'$.players') p WHERE r.status = 'ok' AND r.season = ?1 AND p.value->>'min' > 0 AND p.value->>'id' IN (SELECT value FROM json_each(?2)) ORDER BY r.night").bind(season, JSON.stringify(want)).all<{ e: string; night: string; h: string; a: string; side: string }>(),
    env.DB.prepare("SELECT key, kind, stats_id id FROM names WHERE stats_id IS NOT NULL AND key IN (SELECT value FROM json_each(?))").bind(JSON.stringify([...new Set(big.flatMap((s) => s.names))])).all<{ key: string; kind: string; id: number }>()]);
  const add = <K, V>(m: Map<K, V[]>, k: K, v: V) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); }, gamesBy: Facts["games"] = new Map(), played: Facts["played"] = new Map(), old: Facts["past"] = new Map();
  for (const r of res.results) { const off = r.rec ? {} : { off: true }; add(gamesBy, r.h, { night: r.night, won: r.hs > r.s, ...off }); add(gamesBy, r.a, { night: r.night, won: r.s > r.hs, ...off }); } // ESPN sends no record for the Cup final, as in src/rankings.ts
  for (const r of box.results) { const p = byEspn.get(r.e); if (p) add(played, p.pid, { night: r.night, team: r.side === "home" ? r.h : r.a, at: r.h }); }
  for (const r of past.results) { const p = old.get(r.pid) ?? old.set(r.pid, { games: new Map(), last: new Set() }).get(r.pid)!; p.games.set(r.team, (p.games.get(r.team) ?? 0) + r.g); if (r.season === before && r.g) p.last.add(r.team); }
  const key = new Map(who.results.map((w) => [w.key, w])), club = new Map(clubs.results.map((c) => [c.tid, c])), man = new Map(ids.results.map((p) => [p.pid, p])), byAbbr = new Map(clubs.results.map((c) => [c.abbr, c.id]));
  return { games: gamesBy, played, past: old, place: new Map((rank && !rank.behind ? rank.teams : []).flatMap((t) => (byAbbr.has(t.abbr) ? [[byAbbr.get(t.abbr)!, t.place] as const] : []))), nicks: new Map(clubs.results.map((c) => [c.id, /Trail Blazers$/.test(c.name) ? "Trail Blazers" : c.name.split(" ").pop()!])),
    stories: big.map((s) => ({ ...s, men: s.names.flatMap((n) => { const w = key.get(n), p = w?.kind === "person" ? man.get(w.id) : undefined; return p ? [{ pid: p.pid, name: p.name, team: p.team }] : []; }), teams: s.names.flatMap((n) => { const w = key.get(n), c = w?.kind === "team" ? club.get(w.id) : undefined; return c ? [c.id] : []; }) })) };
}
/** Cron, every five minutes: the news on each of today's games. */
export async function gameNewsTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 5 !== 0 || !env.STATS_DB) return false;
  const night = nightOf(now), w = await env.DB.prepare("SELECT value FROM kb_report WHERE key = 'games:week'").first<{ value: string }>(), games = w ? ((JSON.parse(w.value) as { nights: { night: string; games: GameRow[] }[] }).nights.find((n) => n.night === night)?.games ?? []) : [], s = await todaysStars(env, now);
  const f = games.length && s ? await readFacts(env, games, s.teams, now) : null;
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ night, at: now.toISOString(), by: f ? Object.fromEntries(games.flatMap((g) => { const n = newsIn(g, s!.teams, f)[0]; return n ? [[g.id, n.text]] : []; })) : {} })).run();
  return true;
}
/** Today's news by game id. Nothing when it wasn't worked out for today in the last hour. */
export async function readGameNews(env: Env, now: Date): Promise<Map<string, string>> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), d = r && (JSON.parse(r.value) as { night: string; at: string; by: Record<string, string> });
  return new Map(d && d.night === nightOf(now) && +now - Date.parse(d.at) < 3600_000 ? Object.entries(d.by) : []);
}
