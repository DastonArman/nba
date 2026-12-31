/**
 * Who a team is, for someone who has never watched it: the words on top of its page. His pick, Dec 31 2026: "3. Both", who they are (the player they are built around, or what changed since last season),
 * then where they stand (the title chance in the betting odds, or the record). Rules, never a model, from what other rows of CLAUDE.md own: the stars (`todaysStars`), award favorites (`readAwards`),
 * All-Star and All-NBA teams (`HONORS`), past teams (`player_teams`), title odds (`readTitleOdds`), the place by record (`readRankings`). Three lines at most; the player page's twin is src/whoishe.ts.
 */
import { readAwards } from "./awards";
import { textWidth } from "./charts";
import type { Env } from "./ingest";
import { caught } from "./log";
import { FOLLOWED, HONORS, type Star } from "./stars";
import { readTitleOdds } from "./titleodds";

export interface Lead { name: string; /** `Star.power` */ power: number; /** on the list only because every team shows two */ fill: boolean; pts: number; /** out with an injury, not just last night */ hurt: boolean; /** award races, `first` = the favorite */ races: { key: string; now: number; first: boolean }[]; allstar: number[]; allnba: number[]; /** he played somewhere else all of last season; a man who sat it out hurt hasn’t moved */ moved: boolean; /** he played here before that */ before: boolean }
export interface Team { season: string; /** in the order src/stars.ts gives them */ leads: Lead[]; /** the biggest name who played here last season and is elsewhere now, with how many seasons he was here */ left: { name: string; seasons: number } | null; /** 0 to 1, null when the odds can't be read */ title: number | null; favorite: boolean; /** place by wins and losses */ byRecord: number | null }

const LINES = 2.6 * 344, PRIZE: Record<string, string> = { MVP: "MVP", ROY: "Rookie of the Year", DPOY: "Defensive Player of the Year" };
const honored = (l: Lead, y: number) => l.allnba.includes(y) || l.allstar.includes(y);
/** Why he is known, to stand after his name. */
function fame(l: Lead, last: number): string {
  const race = l.races.find((r) => PRIZE[r.key] && r.first && r.now >= 0.3); if (race) return `the favorite for ${PRIZE[race.key]}`;
  const near = l.races.find((r) => r.key === "MVP" && r.now >= 0.15); if (near) return "in the running for MVP";
  return l.allnba.includes(last) ? "a top 15 player last season" : l.allstar.includes(last) ? "an All-Star last season" : "";
}
const isNew = (l: Lead, season: string) => l.moved && l.power >= 3 && (honored(l, +season.slice(0, 4)) || honored(l, +season.slice(0, 4) - 1) || l.power >= 5);
const surname = (n: string) => n.replace(/ (Jr\.|Sr\.|I{2,3}|IV)$/, "").replace(/^\S+ /, "");
/** Who they are, the fullest wording first. */
export function whoTheyAre(t: Team): string[] {
  const last = +t.season.slice(0, 4), [a, b] = t.leads, bad = (t.byRecord ?? 15) >= 24, real = !!a && !a.fill && a.power >= 2.5;
  if (!a) return [];
  const rookie = t.leads.find((l) => l.races.some((r) => r.key === "ROY" && r.first && r.now >= 0.3)); if (rookie && (rookie === a || !real) && rookie.power < 4) return [`Building around ${rookie.name}, the favorite for Rookie of the Year.`, `Building around ${rookie.name}.`];
  if (!real) {
    if (t.left && t.left.seasons >= 5) return bad ? [`Starting over after ${t.left.seasons} seasons with ${t.left.name}.`] : [`Their first season without ${t.left.name}.`];
    const top = [...t.leads].sort((x, y) => y.pts - x.pts)[0]; return top.pts >= 10 ? [`No big star. ${top.name} leads them with ${Math.round(top.pts)} points a game.`, "No big star."] : ["No big star."];
  }
  const hurt = a.hurt ? ", now hurt" : "";
  if (isNew(a, t.season)) { const it = `${a.name}’s first season ${a.before ? "back" : "here"}`; return [b && !b.fill && b.power >= 3 ? `${it}, next to ${b.name}.` : `${it}.`, `${it}.`]; }
  const alone = a.power >= 4 && (!b || a.power - b.power >= 1.2), two = !alone && b && !(b.fill && a.power >= 4) && b.power >= 1.8 ? b : null, more = t.leads.filter((l) => l !== a && l !== two && isNew(l, t.season)).slice(0, 2).map((l) => l.name), joined = more.length ? ` ${more.join(" and ")} ${more.length > 1 ? "are" : "is"} new.` : "";
  if (two) { const it = `Led by ${a.name} and ${two.name}`, out = [a, two].filter((l) => l.hurt), said = out.length === 2 ? `${it}, both hurt.` : out.length ? `Led by ${a.hurt ? "the injured " : ""}${a.name} and ${two.hurt ? "the injured " : ""}${two.name}.` : `${it}.`; return [said + joined, more.length > 1 && !out.length ? `${more.join(" and ")} joined ${surname(a.name)} and ${surname(two.name)}.` : "", said, `Led by ${(out.length === 1 && a.hurt ? two : a).name}.`].filter(Boolean); }
  const it = a.power >= 4 ? `Built around ${a.name}` : `Led by ${a.name}`, why = fame(a, last); return [joined && `${it}${hurt}.${joined}`, why && `${it}, ${why}${hurt}.`, t.left && t.left.seasons >= 8 && !why && `${it}${hurt}. ${t.left.name} left after ${t.left.seasons} seasons.`, `${it}${hurt}.`].filter((x): x is string => !!x);
}
/** Where they stand. The place itself stands lower on the page, so this never prints it for a team in the middle. */
export function whereTheyStand(t: Team): string {
  const c = t.title, r = t.byRecord, p = c == null ? "" : `${Math.round(100 * c)}%`;
  if (c != null && t.favorite) return `Bettors give them the best title chance: ${p}.`;
  if (c != null && c >= 0.05) return `Bettors give them ${/^(8|11|18|8\d)%/.test(p) ? "an" : "a"} ${p} title chance.`;
  if (c != null && c >= 0.015) return `Bettors call them a long\u00a0shot: a ${p} title chance.`;
  if (r == null) return "";
  if (r <= 10) return c == null ? "A top 10 record in the NBA." : `A top 10 record, but bettors give them ${c < 0.01 ? "under a 1%" : `a ${p}`} title chance.`;
  return r === 30 ? "The worst record in the NBA." : r === 29 ? "The second worst record in the NBA." : r >= 26 ? "One of the five worst records in the NBA." : r >= 21 ? "One of the ten worst records in the NBA." : "A middle of the pack record so far.";
}
/** Both, in three lines of the poster at most. */
export function whoAreThey(t: Team): string {
  const who = whoTheyAre(t), where = whereTheyStand(t), both = who.map((w) => [w, where].filter(Boolean).join(" "));
  return (both.find((x) => textWidth(x, 18, 700) <= LINES) ?? both[both.length - 1] ?? where).replace(/\.\.(?= |$)/g, ".");
}

/** Seasons in a row up to the last one, counting a single year he missed hurt. */
export const stay = (years: number[]): number => { const y = [...new Set(years)].sort((a, b) => b - a); let i = 0; while (i + 1 < y.length && y[i] - y[i + 1] <= 2) i++; return y.length ? y[0] - y[i] + 1 : 0; };

/** What the sentences need and the team's page doesn't hold already. A part that can't be read is left out, never the page. */
export async function teamKnown(env: Env, espn: string, season: string, stars: Star[], men: { pid: number; pts: number; hurt: boolean }[], byRecord: number | null, abbr: string, now: Date): Promise<Team> {
  const S = env.STATS_DB!, last = `${+season.slice(0, 4) - 1}-${season.slice(2, 4)}`, names = [...FOLLOWED, ...HONORS.flatMap((h) => h.names)];
  const [awards, odds, past, year] = await Promise.all([readAwards(env, now).catch(caught("team page who awards")), readTitleOdds(env, now).catch(caught("team page title odds")),
    S.prepare("SELECT x.player_id pid, p.name, p.name_norm n, x.season y, p.team_espn_id at FROM player_teams x JOIN teams t ON t.team_id = x.team_id JOIN players p ON p.player_id = x.player_id WHERE t.espn_id = ? ORDER BY x.season").bind(espn).all<{ pid: number; name: string; n: string; y: string; at: string | null }>().then((r) => r.results).catch(caught("team page past players")),
    S.prepare("SELECT x.player_id pid, t.espn_id at FROM player_teams x JOIN teams t ON t.team_id = x.team_id WHERE x.season = ?").bind(last).all<{ pid: number; at: string }>().then((r) => r.results).catch(caught("team page last season"))]);
  const won = (n: string, what: "allstar" | "allnba") => HONORS.filter((h) => h.what === what && h.names.includes(n)).map((h) => h.year), all = past ?? [], norm = new Map(all.map((r) => [r.pid, r.n])), then = (pid: number) => [...new Set((year ?? []).filter((r) => r.pid === pid).map((r) => String(r.at)))];
  const leads = stars.map((s): Lead => { const m = men.find((x) => x.pid === s.pid), n = norm.get(s.pid) ?? s.name.toLowerCase().replace(/\./g, "").replace(/ (jr|sr|ii|iii|iv)$/, ""); return { name: s.name, power: s.power, fill: !!s.fill, pts: m?.pts ?? 0, hurt: !!m?.hurt, allstar: won(n, "allstar"), allnba: won(n, "allnba"), moved: then(s.pid).length > 0 && !then(s.pid).includes(espn), before: all.some((r) => r.pid === s.pid && r.y < last),
    races: (awards?.races ?? []).flatMap((r) => { const i = r.men.findIndex((x) => x.pid === s.pid); return i < 0 ? [] : [{ key: r.key, now: r.men[i].now ?? 0, first: i === 0 }]; }) }; });
  const gone = [...new Set(all.filter((r) => r.y === last && r.at && r.at !== espn && names.includes(r.n) && then(r.pid).length === 1 && !all.some((q) => q.pid === r.pid && q.y === season)).map((r) => r.pid))].map((pid) => ({ name: all.find((r) => r.pid === pid)!.name, seasons: stay(all.filter((r) => r.pid === pid).map((r) => +r.y.slice(0, 4))), honors: HONORS.filter((h) => h.names.includes(norm.get(pid)!)).length })).sort((x, y) => y.honors - x.honors || y.seasons - x.seasons)[0];
  const mine = odds?.teams.find((x) => x.team === abbr), top = odds && Math.max(...odds.teams.map((x) => x.chance));
  return { season, leads, left: gone ?? null, title: mine?.chance ?? null, favorite: !!mine && mine.chance === top, byRecord };
}
