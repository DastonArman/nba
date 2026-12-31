/**
 * Which of today's games Daston and Deanna would most want to watch, and why in a few words. He said the old order was "still kind of bad" and "generally we like
 * when good teams play" (Dec 27 2026): it read win-loss records, so a team missing its best players still counted as great.
 * Order of weight: how good both teams are tonight, whether it should be close, which stars are playing, then a little for who they follow.
 * The numbers come from src/teamrating.ts through the margins saved before tip (src/pregame.ts) and from src/stars.ts. The weights are set by hand: an estimate.
 */
import { readGameNews } from "./gamenews";
import { nightOf, type GameRow, type Side } from "./live";
import type { HurtTap } from "./hurtcard";
import { todaysStars, type Star } from "./stars";
import type { Env } from "./ingest";
import { nick } from "./rows";
import { tvChips } from "./watch";
import { isLate, learnedNow, NOTHING_LEARNED, scoreWith, tapsOn, type Learned, type Seen, type Tap } from "./taps";

/** A team in points a game against an average one: with everyone in, and as it is tonight. `margin` = home minus away. */
export interface Outlook { margin: number; home: { full: number; tonight: number }; away: { full: number; tonight: number } }
export interface Pick { score: number; pick: boolean; /** about 45 characters */ reason: string; /** the part a row of names and records can't show: how close it should be, and for a likely rout what is worth watching anyway. Empty when there is nothing to add */ news: string; parts: { good: number; close: number; stars: number; follow: number; tv: number } }

/** Teams they follow, by ESPN id: Warriors, Knicks, Sixers, Rockets, Spurs. Small on purpose, so a bad team they like can't top a good game. */
export const TEAMS_FOLLOWED: Record<string, number> = { "9": 5, "18": 4, "20": 4, "10": 2, "24": 1 };
const FOLLOW_PLAYER = 5, FOLLOW_MOST = 10;
const SURE: Record<Star["playing"], number> = { playing: 1, maybe: 0.5, doubtful: 0.15, out: 0 };
/** Points: the expected margin we call close, and the one we call easy. */
const CLOSE = 5, ROUT = 11;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** From the record alone, for a game whose margin isn't saved yet: a team winning 70% is about 5 points better than average. Held toward average early in a season. */
export function outlookFromRecords(g: Teams): Outlook {
  const of = (s: Side) => { const m = /^(\d+)-(\d+)/.exec(s.record), w = m ? +m[1] : 0, n = m ? w + +m[2] : 0; const r = n ? 26 * (w / n - 0.5) * (n / (n + 10)) : 0; return { full: r, tonight: r }; };
  const home = of(g.home), away = of(g.away); return { home, away, margin: home.tonight - away.tonight + 2 };
}
type Teams = Pick0<GameRow, "home" | "away">; type Pick0<T, K extends keyof T> = { [P in K]: T[P] };

/** How good a team is to watch tonight. A good team missing someone is still a good team, so the first points lost count half; past `ONE_MAN`, about what one star is worth, each counts in full. */
const ONE_MAN = 4;
const level = (t: Outlook["home"]) => { const lost = Math.max(0, t.full - t.tonight); return t.full - Math.min(lost, ONE_MAN) / 2 - Math.max(0, lost - ONE_MAN); };
export function rateGame(g: Pick0<GameRow, "home" | "away" | "tv">, o: Outlook, stars: Record<string, Star[]>): Omit<Pick, "pick"> {
  const a = level(o.away), h = level(o.home), men = [...(stars[g.away.id] ?? []), ...(stars[g.home.id] ?? [])].filter((m) => !m.fill);
  const good = clamp(25 + 2 * (a + h) + 1.5 * Math.min(a, h, 0), 0, 45); // a bad team drags a game down more than a good one lifts it
  const close = 25 * clamp(1 - (Math.abs(o.margin) - 2) / 12, 0, 1);
  const lit = men.map((m) => clamp(m.power * 1.6, 2, 12) * SURE[m.playing]).sort((x, y) => y - x).slice(0, 6), starPts = Math.min(30, lit.reduce((t, x, i) => t + x * [1.2, 1, 0.7, 0.5, 0.3, 0.2][i], 0));
  const follow = Math.min(FOLLOW_MOST, [g.away.id, g.home.id].reduce((t, id) => t + (TEAMS_FOLLOWED[id] ?? 0), 0) + men.filter((m) => m.followed).reduce((t, m) => t + FOLLOW_PLAYER * SURE[m.playing], 0));
  const tv = tvChips(g).cantWatch ? -20 : 0;
  return { score: Math.round(good + close + starPts + follow + tv), reason: reasonFor(g, o, men, tv < 0), news: Math.abs(o.margin) <= CLOSE ? "Should be close" : Math.abs(o.margin) >= ROUT ? rout(nick(o.margin > 0 ? g.home : g.away), starPts, Math.min(a, h)) : "", parts: { good, close, stars: starPts, follow, tv } };
}
/** "Celtics should win easily" alone reads as a reason to skip a game we picked, so it says what got the game picked first. */
const rout = (fav: string, stars: number, worse: number) => (stars >= 18 ? `Lots of stars, likely ${fav} blowout` : worse >= 0 ? `Two good teams, likely ${fav} blowout` : `${fav} should win easily`);
/** The one or two things that decide it, in a fan's words: what is good about the game, then the biggest star who may not be there. */
function reasonFor(g: Pick0<GameRow, "home" | "away">, o: Outlook, men: Star[], blackout: boolean): string {
  if (blackout) return "Blacked out in New York";
  const fav = nick(o.margin >= 0 ? g.home : g.away), by = Math.abs(o.margin), a = level(o.away), h = level(o.home);
  const names = men.filter((m) => m.playing === "playing" && (m.power >= 3.7 || m.followed)).sort((x, y) => +y.followed - +x.followed || y.power - x.power).slice(0, 2).map((m) => m.short).join(" and ");
  const close = by <= CLOSE, rout = by >= ROUT, both = Math.min(a, h) >= 0, low = a + h <= -5;
  const say = rout ? `${fav} should win easily` : both && close ? "Two good teams, should be close" : low && !names ? "Two struggling teams" : names ? (close ? `${names}, should be close` : low ? `${names}, against a weak team` : names) : both ? "Two good teams" : close ? "Should be close" : `${fav} should win`;
  const gone = men.filter((m) => m.playing !== "playing" && m.power >= 4.5).sort((x, y) => y.power - x.power)[0];
  const but = gone ? (gone.playing === "out" ? `, no ${gone.short}` : gone.playing === "doubtful" ? `, but ${gone.short} is doubtful` : `, but ${gone.short} may sit`) : "";
  return (say + but).length <= 46 ? say + but : say;
}

/** The score a game needs to be worth watching on its own merits, and not only as the best of a thin night. */
export const FLOOR = 50;
/** Every game rated, best ones marked: about a third of the night, at least one, and only a game worth it past the first few. */
export function pickGames(games: GameRow[], stars: Record<string, Star[]>, outlook: Map<string, Outlook>, learned: Learned = NOTHING_LEARNED): Map<string, Pick> {
  const rated = games.map((g) => { const r = rateGame(g, outlook.get(g.id) ?? outlookFromRecords(g), stars); return { id: g.id, ...r, score: Math.round(scoreWith(learned, r.parts, isLate(g.start))) }; }).sort((a, b) => b.score - a.score);
  const least = Math.max(1, Math.round(games.length / 4)), most = Math.max(1, Math.round(games.length * 0.4));
  return new Map(rated.map(({ id, ...r }, i) => [id, { ...r, pick: games.length > 1 && (i < least || (i < most && r.score >= FLOOR)) }]));
}

/** The margins saved for these games, as `src/pregame.ts` left them. A game without one is rated from its record. */
export async function outlooks(db: D1Database, ids: string[]): Promise<Map<string, Outlook>> {
  if (!ids.length) return new Map();
  const rows = (await db.prepare("SELECT event_id id, margin, facts FROM pregame_estimates WHERE event_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<{ id: string; margin: number; facts: string }>().catch((e) => { if (/no such table/.test(String(e))) return { results: [] }; throw e; })).results; // a fresh test copy
  return new Map(rows.map((r) => { const f = JSON.parse(r.facts), s = (k: "home" | "away") => ({ full: f.rating[k], tonight: f.rating[k] - f.lost[k] }); return [r.id, { margin: r.margin, home: s("home"), away: s("away") }]; }));
}

/** Everything a list of today's games needs: which are picks and why, each team's stars and whether they play, and who tapped what. `stars` is empty when the saved list is too old to trust. */
/** Our pick as a reader sees it, the orange ball: chosen, good enough on its own (the best of a thin night isn't), and watchable in New York. A night with one game is judged on the game alone. `night` = how many games it has. */
export function isOurs(g: GameRow, picks: Map<string, Pick> | undefined, night: number): boolean { const p = picks?.get(g.id); return !!p && (p.pick || night === 1) && p.score >= FLOOR && !tvChips(g).cantWatch; }
export interface Today { /** opens an injured star's card (src/hurtcard.ts); without it his name is only text */ hurt?: HurtTap; picks: Map<string, Pick>; stars: Record<string, Star[]>; /** when ESPN's injury report was last read */ report: string | null; taps: Map<string, Record<string, Tap>>; /** home minus away as saved before tip; a game without one is missing */ margins: Map<string, number>; /** what is new about a game since its teams last played, by game id (src/gamenews.ts) */ news?: Map<string, string>; /** a later night of the week: its games have no page yet */ ahead?: true; /** tomorrow, once tonight is over: its games open their pages */ opens?: boolean }
/** `owner` = whose marks come with it (`ownerOf` in src/house.ts); it has no default, so one person's can't end up on another's list. */
export async function todaysPicks(env: Env, games: GameRow[], now: Date, owner: string): Promise<Today> {
  const ids = games.map((g) => g.id), [s, o, l, taps, news] = await Promise.all([todaysStars(env, now), outlooks(env.DB, ids), learnedNow(env, ids, nightOf(now)), tapsOn(env, ids, owner), readGameNews(env, now).catch((e) => { console.warn("news on the games:", e); return new Map<string, string>(); })]);
  return { news, picks: pickGames(games, s?.teams ?? {}, o, l), stars: s?.teams ?? {}, report: s?.report ?? null, taps, margins: new Map([...o].map(([id, x]) => [id, x.margin])) };
}
/** The night as a tap finds it, kept so the learning later sees the same numbers. */
export const seenNow = (games: GameRow[], picks: Map<string, Pick>): Seen[] => games.map((g) => ({ id: g.id, parts: picks.get(g.id)!.parts, late: isLate(g.start), pick: isOurs(g, picks, games.length) }));
