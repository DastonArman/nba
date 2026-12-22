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
const ET = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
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
    const games = await get(`${ESPN}/teams/${s.abbr.toLowerCase()}/schedule`).then((j) => lastGames(j, s.abbr)).catch(() => []);
    return `${s.name}: ${s.record}, ${s.seed}${["th", "st", "nd", "rd"][s.seed % 10 < 4 && Math.floor(s.seed / 10) !== 1 ? s.seed % 10 : 0]} in the ${s.conf.replace("ern", "")}, ${s.last10} in the last ten, streak ${s.streak}.${games.length ? ` Latest games: ${games.join("; ")}.` : ""}`;
  }));
  return { title: "Record and results right now (ESPN)", text: `${lines.join("\n")}\n${rule}` };
}

const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/**
 * An ESPN injury line, with what a reader needs spelled out. "Ruled out for Sunday's game" is history on a Monday, and "re-evaluated before the end of the
 * regular season" means the season is likely over. The writer missed both again and again (Dec 22 2026), so code says it.
 */
export function injuryLine(comment: string | null | undefined, now: Date): string {
  const c = String(comment ?? ""), add: string[] = [], today = DOW.indexOf(now.toLocaleDateString("en-US", { weekday: "long", timeZone: "America/New_York" }));
  const m = c.match(new RegExp(`(?:\\b(?:for|to|in|return to|play in) )(${DOW.join("|")})'s (?:game|meeting|matchup|contest|tilt)`)) ?? c.match(new RegExp(`(?:won't|will not) play (?:on )?(${DOW.join("|")})\\b`));
  if (m) { const ago = (today - DOW.indexOf(m[1]) + 7) % 7; if (ago >= 1 && ago <= 4) add.push("that game has been played, so this says nothing about the next one"); }
  if (/re-?evaluated (?:before|near|at) the end of the (?:regular )?season/i.test(c)) add.push("likely out for the rest of the season");
  return add.length ? `${c} [${add.join("; ")}]` : c;
}
