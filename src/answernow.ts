/**
 * Where things stand today, straight from ESPN: records, streaks, last games. People on shows say "they're 10-16" and it is wrong two days later,
 * so every answer about a team gets the real record (an out-of-date answer is the kind Daston minds most, Dec 22 2026).
 */
import { ESPN } from "./live";

const STANDINGS = "https://site.api.espn.com/apis/v2/sports/basketball/nba/standings";
export interface Standing { name: string; abbr: string; conf: string; record: string; seed: number; streak: string; last10: string }
export function parseStandings(j: any): Standing[] {
  return (j?.children ?? []).flatMap((c: any) => (c.standings?.entries ?? []).map((e: any) => {
    const v = (t: string) => String(e.stats?.find((s: any) => s.type === t)?.displayValue ?? "");
    return { name: String(e.team?.displayName ?? ""), abbr: String(e.team?.abbreviation ?? ""), conf: String(c.name ?? "").split(" ")[0], record: v("total"), seed: +v("playoffseed") || 0, streak: v("streak"), last10: v("lasttengames") };
  })).filter((s: Standing) => s.name && /^\d+-\d+$/.test(s.record));
}
/** Last season's final record for the teams asked about. ESPN names a season by the year it ends. A table that is not a finished season is not used. */
export async function lastSeasonNote(teams: string[], now = new Date(), get: (url: string) => Promise<any> = getJson): Promise<{ title: string; text: string } | null> {
  const end = now.getUTCMonth() >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1, all = parseStandings(await get(`${STANDINGS}?season=${end}`)), done = all.length === 30 && all.every((s) => s.record.split("-").reduce((n, x) => n + +x, 0) >= 80);
  const mine = done ? teams.map((t) => all.find((s) => s.name.toLowerCase() === t.toLowerCase())).filter((s): s is Standing => !!s).slice(0, 2) : [];
  return mine.length ? { title: `Last season's final record (ESPN, ${end - 1}-${String(end).slice(2)})`, text: mine.map((s) => `${s.name}: ${s.record}`).join("\n") } : null;
}
const ET = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
/** "Dec 23 at PHX": the first game that has not been played, so "day to day" has a date to attach to. */
export function nextGame(j: any, abbr: string, now = new Date()): string | null {
  const e = ((j?.events ?? []) as any[]).filter((x) => x.competitions?.[0]?.status?.type?.state === "pre" && Date.parse(x.date) > now.getTime()).sort((a, b) => String(a.date).localeCompare(String(b.date)))[0];
  const cs = e?.competitions[0].competitors ?? [], me = cs.find((c: any) => c.team?.abbreviation === abbr), op = cs.find((c: any) => c !== me);
  return me && op ? `${ET(e.date)} ${me.homeAway === "home" ? "against" : "at"} ${op.team.abbreviation}` : null;
}
/** "Dec 21: beat NY 107-100 at home", latest first. Tip times are UTC, so the date is turned into the date in New York. */
export function lastGames(j: any, abbr: string, n = 5): string[] {
  return ((j?.events ?? []) as any[]).filter((e) => e.competitions?.[0]?.status?.type?.completed).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, n).flatMap((e) => {
    const cs = e.competitions[0].competitors ?? [], me = cs.find((c: any) => c.team?.abbreviation === abbr), op = cs.find((c: any) => c !== me); if (!me || !op) return [];
    const s = (c: any) => c.score?.displayValue ?? c.score; return [`${ET(e.date)}: ${me.winner ? "beat" : "lost to"} ${op.team.abbreviation} ${s(me)}-${s(op)} ${me.homeAway === "home" ? "at home" : "on the road"}`];
  });
}
const getJson = async (url: string) => { const r = await fetch(url, { signal: AbortSignal.timeout(3500), headers: { accept: "application/json" } }); if (!r.ok) throw new Error(`espn ${r.status}`); return r.json(); };
/** One note for the writer. No teams = the whole league in two lines. */
export async function nowNote(teams: string[], get: (url: string) => Promise<any> = getJson): Promise<{ title: string; text: string } | null> {
  const all = parseStandings(await get(STANDINGS)); if (all.length < 30) return null;
  const mine = teams.map((t) => all.find((s) => s.name.toLowerCase() === t.toLowerCase())).filter((s): s is Standing => !!s).slice(0, 2), rule = "These are current. A record, rank or streak someone said on a show is not.";
  if (!mine.length) return { title: "Records right now (ESPN)", text: `${["Eastern", "Western"].map((c) => `${c}: ${all.filter((s) => s.conf === c).sort((a, b) => a.seed - b.seed).map((s) => `${s.seed}. ${s.abbr} ${s.record}`).join(", ")}`).join("\n")}\n${rule}` };
  const lines = await Promise.all(mine.map(async (s) => {
    const [games, next] = await get(`${ESPN}/teams/${s.abbr.toLowerCase()}/schedule`).then((j) => [lastGames(j, s.abbr), nextGame(j, s.abbr)] as const).catch(() => [[], null] as const);
    return `${s.name}: ${s.record}, ${s.seed}${["th", "st", "nd", "rd"][s.seed % 10 < 4 && Math.floor(s.seed / 10) !== 1 ? s.seed % 10 : 0]} in the ${s.conf.replace("ern", "")}, ${s.last10} in the last ten, streak ${s.streak}.${games.length ? ` Latest games: ${games.join("; ")}.` : ""}${next ? ` Next game: ${next}.` : ""}`;
  }));
  return { title: "Record and results right now (ESPN)", text: `${lines.join("\n")}\n${rule}` };
}

const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/**
 * An ESPN injury line, with what a reader needs spelled out. "Ruled out for Sunday's game" is history on a Monday, and "re-evaluated before the end of the
 * regular season" means the season is likely over. The writer missed both again and again (Dec 22 2026), so code says it.
 */
export function injuryLine(comment: string | null | undefined, now: Date, reported?: string | null): string {
  const c = String(comment ?? ""), add: string[] = [], today = DOW.indexOf(now.toLocaleDateString("en-US", { weekday: "long", timeZone: "America/New_York" }));
  const at = reported ? Date.parse(reported) : NaN, old = Number.isFinite(at) ? Math.floor((now.getTime() - at) / DAY_MS) : 0;
  const m = c.match(new RegExp(`(?:\\b(?:for|to|in|return to|play in) )(${DOW.join("|")})'s (?:game|meeting|matchup|contest|tilt)`)) ?? c.match(new RegExp(`(?:won't|will not) play (?:on )?(${DOW.join("|")})\\b`));
  if (m) {
    // with the report's day the game has a date: the named weekday on or after it, or the night before for a note filed after the game ("Friday's game", filed just after midnight)
    const etDay = (t: number) => Math.floor(Date.parse(new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York" }) + " UTC") / DAY_MS);
    const ahead = Number.isFinite(at) ? (DOW.indexOf(m[1]) - new Date(etDay(at) * DAY_MS).getUTCDay() + 7) % 7 : NaN, ago = (today - DOW.indexOf(m[1]) + 7) % 7;
    const played = Number.isFinite(ahead) ? etDay(at) + (ahead <= 4 ? ahead : ahead - 7) < etDay(now.getTime()) : ago >= 1 && ago <= 4;
    if (played || old >= 7) add.push("that game has been played, so this says nothing about the next one");
  }
  if (/re-?evaluated (?:before|near|at) the end of the (?:regular )?season/i.test(c)) add.push("likely out for the rest of the season");
  if (Number.isFinite(at)) { const w = windowOf(c, at, now); add.push(`reported ${ET(new Date(at).toISOString())}${w ? `; ${w}` : ""}`); }
  return add.length ? `${c} [${add.join("; ")}]` : c;
}
/**
 * ESPN sends two texts: a one-line headline, and a note that says where the recovery stands ("without a firm timetable, week-to-week"). Until Dec 22 2026 only the
 * headline reached the writer, so an answer on Anthony Edwards could not say that no return date had been given.
 */
export const injuryFull = (short: string | null | undefined, long: string | null | undefined, now: Date, reported?: string | null): string =>
  `${injuryLine(short, now, reported)}${long ? ` ESPN's fuller note from the same report: ${long}` : ""}`;
const DAY_MS = 86400_000, WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"], NUM = `(\\d+|${WORDS.slice(1).join("|")})`;
/** "8-10 weeks" counts from the day it was reported, not from today. On Dec 22 a line from Oct 31 was written as "8-10 more weeks" when he was nearly back. */
export function windowOf(c: string, at: number, now: Date): string | null {
  const m = c.match(new RegExp(`\\b${NUM}(?:\\s*(?:-to-|-|to)\\s*${NUM})?\\s+(?:more |additional )?(day|week|month)s?\\b`, "i")); if (!m) return null;
  const n = (x: string) => (/^\d+$/.test(x) ? +x : WORDS.indexOf(x.toLowerCase())), unit = { day: 1, week: 7, month: 30.4 }[m[3].toLowerCase() as "day" | "week" | "month"];
  const from = at + n(m[1]) * unit * DAY_MS, to = m[2] ? at + n(m[2]) * unit * DAY_MS : from, d = (t: number) => ET(new Date(t).toISOString());
  return `counting from then that is ${m[2] ? `${d(from)} to ${d(to)}` : `about ${d(from)}`}${to < now.getTime() - DAY_MS ? ", which has passed with no newer report" : ""}`;
}
