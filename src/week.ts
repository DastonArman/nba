/**
 * The week ahead on home: which of the next seven nights to keep free, and for which games. His pick "Days on top" (Dec 29 2026): seven days across the top of home, a ball under a night to keep free, a tap shows that night's games in the usual list.
 * The usual picks (src/picks.ts) mark a few games every night, so they can't tell one night from another. A night is worth keeping free when it has a game scoring `KEEP` or more, and only the best `MOST` nights of the seven get a ball.
 * Checked on 66 past nights of this season: 85 marks about 3 nights of 7 with that day's injuries, but 6 of 7 when everyone is healthy, hence the limit. Both are set by hand: an estimate.
 * A game is rated days ahead as it is on the night: the same margin (`paperOf`), stars and learned weights, with each team as `readNow` has it and hurt players as `laterOf` reads their notes. Tonight's own come from `todaysPicks`, so the ball under today never disagrees with the list below it.
 * A tap counts here too: a game someone wants to watch puts a ball under its night, one they turned off takes it away. $0: database reads.
 */
import type { Env } from "./ingest";
import { lit } from "./gamelist";
import { lionMark } from "./lion";
import { nightOf, type GameRow } from "./live";
import { paperOf } from "./livepack";
import { weekGames } from "./nextgame";
import { isOurs, pickGames, todaysPicks, type Outlook, type Pick, type Today } from "./picks";
import { todaysStars, type Star } from "./stars";
import { learnedNow, tapsFrom, type Learned } from "./taps";
import { HOME } from "./teamrating";
import { readNow, type TeamsNow } from "./teamsnow";
import { esc } from "./ui";

export const KEEP = 85, MOST = 4, SHOWN = 7;
/** What the row of days needs: small, because home reads it every 20 seconds. `big` = games worth keeping the night free for. */
export interface Strip { at: string; nights: { night: string; ids: string[]; big: string[] }[] }
/** The nights after today, ready to draw. */
export interface Ahead { at: string; report: string | null; stars: Record<string, Star[]>; nights: { night: string; games: GameRow[]; picks: [string, Pick][] }[] }
const STRIP = "week:strip", AHEAD = "week:ahead", OLD = 3 * 3600_000;

/** A game some days from now. Null when a team's strength isn't known: it is then rated from its record. */
export function outlookAhead(g: GameRow, d: TeamsNow | null, eve: Set<string>): Outlook | null {
  const side = (s: "home" | "away") => { const t = d?.teams.find((x) => x.abbr === g[s].abbr); return t && { rating: t.full, b2b: eve.has(g[s].id), men: t.men.map((m) => ({ name: m.name, avail: m.later ?? m.avail, worth: m.worth, played: 1 })) }; };
  const home = side("home"), away = side("away"); if (!home || !away) return null;
  const p = paperOf(away, home, HOME), of = (s: "home" | "away") => ({ full: p.sides[s].rating, tonight: p.sides[s].rating - p.lost[s] });
  return { margin: p.margin, home: of("home"), away: of("away") };
}
/** Which games of these nights are worth keeping a night free for: the best nights only. */
export function bigGames(nights: { games: GameRow[]; picks: Map<string, Pick> }[]): Set<string> {
  const good = nights.map((n) => n.games.filter((g) => isOurs(g, n.picks, n.games.length) && n.picks.get(g.id)!.score >= KEEP).map((g) => ({ id: g.id, score: n.picks.get(g.id)!.score })));
  return new Set(good.filter((l) => l.length).sort((a, b) => Math.max(...b.map((x) => x.score)) - Math.max(...a.map((x) => x.score))).slice(0, MOST).flat().map((x) => x.id));
}
export const starsLater = (teams: Record<string, Star[]>): Record<string, Star[]> => Object.fromEntries(Object.entries(teams).map(([t, l]) => [t, l.map(({ later, ...s }) => ({ ...s, playing: later ?? s.playing }))]));

/** Every ten minutes, from what other jobs saved. Reads no site. */
export async function weekTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 10 !== 6) return false;
  const [week, stars, teams] = await Promise.all([weekGames(env, now), todaysStars(env, now), readNow(env, now)]); if (!week || !stars) return false; // the last one stays until it is too old to trust
  const tonight = nightOf(now), over = (n: { night: string; games: GameRow[] }) => n.night < tonight || (n.night === tonight && n.games.length > 0 && n.games.every((g) => g.state === "post") && now.getUTCHours() < 17);
  const i0 = week.nights.findIndex((n) => !over(n)); if (i0 < 0) return false;
  const later = starsLater(stars.teams), ids = week.nights.flatMap((n) => n.games.map((g) => g.id)), learned: Learned = await learnedNow(env, ids, tonight);
  const nights = await Promise.all(week.nights.slice(i0).map(async ({ night, games }, i) => {
    if (!i) return { night, games, picks: games.length ? (await todaysPicks(env, games, now)).picks : new Map<string, Pick>() };
    const eve = new Set(week.nights[i0 + i - 1].games.flatMap((g) => [g.home.id, g.away.id])), look = new Map(games.flatMap((g) => { const o = outlookAhead(g, teams, eve); return o ? [[g.id, o] as const] : []; }));
    return { night, games, picks: pickGames(games, later, look, learned) };
  }));
  const big = bigGames(nights.slice(0, SHOWN)), at = now.toISOString();
  const strip: Strip = { at, nights: nights.map((n) => ({ night: n.night, ids: n.games.map((g) => g.id), big: n.games.filter((g) => big.has(g.id)).map((g) => g.id) })) }, ahead: Ahead = { at, report: stars.report, stars: later, nights: nights.map((n) => ({ ...n, picks: [...n.picks] })) };
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?), (?, ?)").bind(STRIP, JSON.stringify(strip), AHEAD, JSON.stringify(ahead)).run();
  return true;
}
async function read<T extends { at: string }>(env: Env, key: string, now: Date): Promise<T | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(key).first<{ value: string }>(), d = r ? (JSON.parse(r.value) as T) : null;
  return d && +now - Date.parse(d.at) < OLD ? d : null;
}
export interface Week { strip: Strip; taps: Today["taps"] }
/** Null when it stopped being renewed: home then has no row of days, as before. */
export async function readWeek(env: Env, now = new Date()): Promise<Week | null> {
  const [strip, taps] = await Promise.all([read<Strip>(env, STRIP, now), tapsFrom(env, nightOf(now))]); return strip && { strip, taps };
}
export const readAhead = (env: Env, now = new Date()) => read<Ahead>(env, AHEAD, now);
/** One later night as the list wants it. */
export function aheadOf(a: Ahead, w: Week, night: string): { games: GameRow[]; today: Today } | null {
  const n = a.nights.find((x) => x.night === night); if (!n) return null;
  return { games: n.games, today: { picks: new Map(n.picks), stars: a.stars, report: a.report, taps: w.taps, margins: new Map(), big: bigOf(w), ahead: true } };
}
export const bigOf = (w: Week) => new Set(w.strip.nights.flatMap((n) => n.big));

const day = (night: string, o: Intl.DateTimeFormatOptions) => new Date(`${night.slice(0, 4)}-${night.slice(4, 6)}-${night.slice(6)}T12:00:00Z`).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
/** Seven days from the night home is about. `on` = the one shown. LIST_JS (src/gamelist.ts) redraws the ball under it at once after a tap. */
export function weekStrip(w: Week | null, from: string, on: string, who: string | null): string {
  const l = w?.strip.nights.filter((n) => n.night >= from).slice(0, SHOWN) ?? []; if (l.length < 2 || l[0].night !== from) return "";
  return `<div class="ds" role="group" aria-label="The week ahead">${l.map((n) => { const big = new Set(n.big), free = n.ids.some((id) => lit(big.has(id), w!.taps.get(id), who));
    return `<button type="button" data-day="${n.night}"${n.night === on ? ' aria-current="true"' : ""}${free ? ' class="k"' : ""}><span aria-hidden="true">${esc(day(n.night, { weekday: "short" }))}</span><b aria-hidden="true">${esc(day(n.night, { day: "numeric" }))}</b><span class="vh">${esc(day(n.night, { weekday: "long", month: "long", day: "numeric" }))}</span><i>${lionMark}<span class="vh">Worth keeping free</span></i></button>`; }).join("")}</div>`;
}
export const WEEK_CSS = `.ds{display:grid;grid-template-columns:repeat(7,1fr);margin:2px -8px 0}.ds button{position:relative;min-height:72px;padding:6px 0 4px;background:none;color:var(--mut);border-radius:14px;display:grid;justify-items:center;align-content:start;gap:0;font-size:14px;line-height:1.35;font-weight:500}.ds b{font-size:18px;line-height:1.3;color:var(--fg);font-weight:600}.ds i{height:20px;display:grid;place-items:center;visibility:hidden}.ds .k i{visibility:visible}.ds svg{width:16px;height:16px}.ds [aria-current]{background:var(--pale);color:var(--fg)}.ds [aria-current] b{font-weight:800}.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}#live:has([data-ahead])~.last{display:none}`;
