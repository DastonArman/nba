/** Saved game reports in words, for writers: chat's research notes and the daily brief. Reads game_reports only, so a game is told the same way everywhere. */
import type { Env } from "./ingest";
import { findReports, type GameReport } from "./gamereport";
import { luckText, luckVerdict, type Sources } from "./livewhy";

const day = (night: string) => new Date(`${night}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const sides = (r: GameReport) => (r.home.score > r.away.score ? (["home", "away"] as const) : (["away", "home"] as const));
/** "Dec 23: Utah Jazz 127, New York Knicks 114 (at New York Knicks)." and what decided it. */
export function gameLine(r: GameReport): string {
  const [w, l] = sides(r).map((s) => r[s]);
  return `${day(r.night)}: ${w.name} ${w.score}, ${l.name} ${l.score} (at ${r.home.name}).${r.why ? ` ${r.why.verdict}` : ""}`;
}
/** The whole report: result, reasons in order, both teams' comparison, best players. */
export function gameText(r: GameReport): string {
  const L = [gameLine(r)], order = sides(r), both = (f: (s: "home" | "away") => string) => order.map((s) => `${r[s].abbr} ${f(s)}`).join(", ");
  if (r.why?.rows.length) L.push(`Reasons, biggest first:\n${r.why.rows.map((x) => `- For ${r[x.side].abbr}. ${x.tag}: ${x.fact}${x.sub ? ` ${x.sub}` : ""}`).join("\n")}`);
  if (r.luck) { const o = { home: r.home.short, away: r.away.short }, b = r.luck.breaks.map((x) => `after ${x.period <= 4 ? `Q${x.period}` : "overtime"} ${luckText(x.luck, o)} (real score ${luckText(x.real, o)})`); L.push(`Shooting luck-adjusted score, ${r.luck.sd === undefined ? "a rough estimate with every three and free throw at the shooter's season rate, which ignores defense" : "an estimate with every unblocked shot at its usual value for that shooter, spot and kind of shot, which can't see how open a shot was"}: ${luckText(r.luck, o)}. ${luckVerdict(r.luck, { home: r.home.score, away: r.away.score }, o)}${b.length ? ` At each break: ${b.join("; ")}.` : ""}`); }
  if (r.why?.title) L.push(`How it went: ${r.why.title}.`);
  L.push(`By quarter: ${both((s) => r.lines[s].join("-"))}.`);
  if (r.points) { const p = r.points, spot = (k: keyof Sources, worth: number) => both((s) => `${worth * p[s][k].m} (${p[s][k].m} of ${p[s][k].a})`); L.push(`Points by spot: at the rim ${spot("rim", 2)}; rest of the paint ${spot("paint", 2)}; other twos ${spot("mid", 2)}; threes ${spot("three", 3)}; free throws ${spot("ft", 1)}.`); }
  if (r.teams) { const t = r.teams; L.push(`Team stats: turnovers ${both((s) => String(t[s].to))}; offensive rebounds ${both((s) => String(t[s].oreb))}; assists ${both((s) => String(t[s].ast))}; points off turnovers ${both((s) => String(t[s].offTo))}${r.second ? `; second-chance points ${both((s) => String(r.second![s]))}` : ""}.`); }
  if (r.how) { const h = r.how; L.push(`How they scored: half court ${both((s) => String(h[s].half.pts))}; fast breaks, meaning within eight seconds of a steal or a defensive rebound, ${both((s) => String(h[s].fast.pts))}; putbacks ${both((s) => String(h[s].put.pts))}.`); }
  for (const s of order) L.push(`${r[s].name}: ${r.players.filter((p) => p.side === s).sort((a, b) => b.pts - a.pts).slice(0, 4).map((p) => `${p.full} ${p.pts} points on ${p.fgm} of ${p.fga}, ${p.tpm} of ${p.tpa} from three, ${p.reb} rebound${p.reb === 1 ? "" : "s"}, ${p.ast} assist${p.ast === 1 ? "" : "s"}, ${p.pm > 0 ? "+" : ""}${p.pm}`).join("; ")}.`);
  return L.join("\n");
}

/** Is the question about a game that was played, not a season, a trade or a title? */
export const ASKS_GAME = /\b(?:last night|yesterday|tonight(?:'s)?|overtime|comeback|upset|blowout|box score)\b|\b(?:the|that|this|last|latest|recent|christmas|sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?:'s)? (?:\w+ )?game\b|\b(?:beat|beaten|lost to|lose to|won against|win against|won over|win over|blew|blown out|came back)\b|\b(?:why|how) (?:did|do|have|has) .{2,60}\b(?:win|won|lose|lost)\b(?! (?:the|a) (?:title|championship|trade))/i;
const DOW = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** The ET night a question names, or null. Before 6 AM the evening still belongs to the day before. */
export function nightAsked(q: string, now: Date): string | null {
  const t = q.toLowerCase(), et = new Date(`${new Date(now.getTime() - 6 * 3600_000).toLocaleDateString("en-CA", { timeZone: "America/New_York" })}T12:00:00Z`), back = (n: number) => iso(new Date(et.getTime() - n * 86400_000));
  if (/\b(?:tonight|today)\b/.test(t)) return back(0); // "why did the Rockets lose today" named no night, so a day with no finished game was answered from an older one with no word that it was older
  if (/\b(?:last night|yesterday)\b/.test(t)) return back(now.toLocaleTimeString("en-GB", { timeZone: "America/New_York" }) < "06:00" ? 0 : 1);
  if (/\bchristmas\b(?! eve)/.test(t)) { const y = et.getUTCFullYear(); return iso(et) >= `${y}-12-25` ? `${y}-12-25` : `${y - 1}-12-25`; }
  const m = t.match(new RegExp(`\\b(${MON.join("|")})[a-z]*\\.? (\\d{1,2})\\b`)); if (m) { const md = `${String(MON.indexOf(m[1]) + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`, y = et.getUTCFullYear(); return `${y}-${md}` <= iso(et) ? `${y}-${md}` : `${y - 1}-${md}`; }
  const d = DOW.findIndex((x) => new RegExp(`\\b${x}\\b`).test(t)); return d < 0 ? null : back((et.getUTCDay() - d + 7) % 7 || 7);
}
export const GAME_NOTE = "Games already worked out, from the box score and play-by-play. The site's game page shows the same report, so never give another number or reason for these games than what is here and in the passages. For shooting luck, give the shooting luck-adjusted score next to the real one, called an estimate, with the limits its note gives, never how many shots should have gone in";
/** One note on the games a question is about, or null. `teams` are full names, as the stats database spells them. */
export async function gameNote(env: Env, question: string, teams: string[], now = new Date()): Promise<{ title: string; text: string } | null> {
  if (!ASKS_GAME.test(question)) return null;
  const night = nightAsked(question, now) ?? undefined;
  if (!teams.length) { const all = night ? await findReports(env, { night, limit: 16 }) : []; return all.length ? { title: GAME_NOTE, text: all.map(gameLine).join("\n") } : null; }
  const abbr = env.STATS_DB ? (await env.STATS_DB.prepare("SELECT abbr FROM teams WHERE lower(name) IN (SELECT value FROM json_each(?))").bind(JSON.stringify(teams.map((t) => t.toLowerCase()))).all<{ abbr: string }>()).results.map((r) => r.abbr) : [];
  if (!abbr.length || abbr.length > 2) return null;
  const on = night ? await findReports(env, { teams: abbr, night, limit: 1 }) : [], rest = await findReports(env, { teams: abbr, limit: 4 }), main = on[0] ?? rest[0]; if (!main) return null;
  const miss = night && !on.length ? `No finished ${abbr.join(" and ")} game is saved for ${day(night)}. The latest one is from ${day(main.night)}, so give its date.\n` : "", others = rest.filter((r) => r.id !== main.id).slice(0, 3);
  return { title: GAME_NOTE, text: `${miss}${gameText(main)}${others.length ? `\n\nOther games:\n${others.map(gameLine).join("\n")}` : ""}` };
}

/** The saved game a set of clips is talking about: one team's game on the night of the clip or the two nights before, when the words name the opponent or point at the game. */
export async function gameInClips(env: Env, espnId: string, clips: { said: string; text: string }[]): Promise<GameReport | null> {
  const last = clips.map((c) => c.said).sort().pop(), abbr = (await env.STATS_DB?.prepare("SELECT abbr FROM teams WHERE espn_id = ?").bind(espnId).first<{ abbr: string }>())?.abbr; if (!last || !abbr) return null;
  const from = iso(new Date(Date.parse(last) - 2 * 86400_000)), text = clips.map((c) => c.text).join(" "), points = /\b(?:last night|tonight|this game|that game|the game)\b/i.test(text);
  const near = (await findReports(env, { teams: [abbr], since: from, limit: 4 })).filter((r) => r.night <= last);
  return near.find((r) => text.includes((r.home.id === espnId ? r.away : r.home).short)) ?? (points && near.length === 1 ? near[0] : null);
}
