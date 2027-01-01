/**
 * What injuries have cost each team this season, in wins, next to a team with normal injury luck, and when. The only home of it; drawn as the Season view of Injuries (`/hurt`).
 * His ask, Dec 31 2026: "which teams have been hit worse by injury in terms of both expected wins lost from injury (or gained due to abnormal health) compared to league average and when in the season injuries were strongest".
 * One game: everyone with 20 minutes a night who didn't play, each counted as what he adds when he does (`worth`, src/teamrating.ts). That many points off a healthy team lowers its chance to win (`below`, src/winchance.ts); so would an average team's
 * absences, and the gap between the two chances is what this team lost or gained that night. Added up over the season they are wins, and about half the league comes out ahead.
 * AN ESTIMATE, and every page says so: it says what these absences usually cost, never that a game was lost because of one. Who missed a game is read from the box scores, so a night off counts too: the injury reports we keep begin on Dec 9.
 * A man counts for a team only while he was on it, and one who stopped playing or waits for a buyout only until his last game. The Cup final is in no record, so it isn't here.
 */
import { DEAL } from "./hurt";
import type { Env } from "./ingest";
import { seasonFor, type Q } from "./livepack";
import { teamNick } from "./rows";
import { knownMen, rateTeams, seasonGames, worth, type Known, type RatedGame } from "./teamrating";
import { below, SPREAD } from "./winchance";

/** Raise when the math or what is saved changes. */
export const SEASON_V = 1;
/** Minutes a night that make a man's absence count. */
const MINUTES = 20;
/** A game's usual spread, a little wider because we leave out how good the other team was. */
const WIDE = Math.hypot(SPREAD, 5);
/** The worst stretch is the two weeks that cost the most, and only when they cost half a win. */
const STRETCH = 14, BAD = 0.5;
const DAY = 86400_000, r2 = (x: number) => Math.round(x * 100) / 100, dayOf = (n: string) => Date.parse(`${n}T12:00:00Z`);

export interface SeasonMan { pid: number; espn: string; name: string; /** games he missed while on the team */ missed: number }
export interface TeamCost {
  abbr: string; /** wins lost (below zero) or gained so far */ wins: number;
  /** after each game: days since the season's first night, wins so far times 100 */ run: [day: number, wins: number][];
  /** who it came from, the biggest loss first, four at most */ men: SeasonMan[];
  /** its worst two weeks and who missed most of them */ worst?: { from: number; to: number; men: { pid: number; name: string }[] };
}
export interface SeasonCost { v: number; at: string; season: string; /** the season's first night and the last one counted */ first: string; last: string; /** the one that cost the most first */ teams: TeamCost[] }

/** ESPN still has him on the team and lists him as out, but he isn't hurt: he waits for a buyout, was waived or was sent home. */
const DONE = /\b(?:buyout|waived|away from the team)\b/i;
export const idle = (note: string | null | undefined) => DONE.test(note ?? "");

/** A man traded before he played a game this season (Moody, Dec 29 2026): no box score says when he changed teams, the injury report's note does. The team he left is known only when the note names it. */
export interface Dealt { night: string; from?: string }
export function dealtOf(notes: { pid: number; c: string; at: string }[], teams: { id: string; nick: string }[]): Map<number, Dealt> {
  const out = new Map<number, Dealt>(); for (const n of notes) if (DEAL.test(n.c) && !out.has(n.pid)) { const by = /\btraded by the ([A-Z0-9][\w ]*?) to\b/.exec(n.c)?.[1], from = by && teams.find((t) => by === t.nick || by.endsWith(` ${t.nick}`))?.id; out.set(n.pid, { night: new Date(Date.parse(n.at) - 10 * 3600_000).toISOString().slice(0, 10), ...(from ? { from } : {}) }); }
  return out;
}

/** `cup`: nights of the Cup final, by home team. */
export function costOf(all: RatedGame[], value: (pid: number, mpg: number) => number, known: Known, who: (pid: number) => { espn: string; name: string }, abbr: (id: string) => string, cup = new Set<string>(), dealt = new Map<number, Dealt>()): Pick<SeasonCost, "first" | "last" | "teams"> | null {
  const rated = rateTeams(all, value, known), games = all.filter((g) => !cup.has(`${g.night}|${g.home}`) && g.mins.home.size >= 5 && g.mins.away.size >= 5).sort((a, b) => a.night.localeCompare(b.night)); if (!games.length) return null;
  const where = new Map<number, { n: string; t: string }[]>(); for (const g of games) for (const s of ["home", "away"] as const) for (const pid of g.mins[s].keys()) (where.get(pid) ?? where.set(pid, []).get(pid)!).push({ n: g.night, t: g[s] });
  const first = games[0].night, last = games[games.length - 1].night, day = (n: string) => Math.round((dayOf(n) - dayOf(first)) / DAY);
  const teams = [...rated.teams].map(([id, t]) => {
    /** from (not counted) and to (counted): the nights he was this team's to miss */ const men: { pid: number; w: number; from: string; to: string }[] = [];
    for (const [pid, w] of t.regulars) if (w && t.mpg.get(pid)! >= MINUTES) { const other = (where.get(pid) ?? []).filter((x) => x.t !== id).pop()?.n ?? (where.has(pid) ? "" : dealt.get(pid)?.night ?? ""); men.push({ pid, w, from: other > t.after.get(pid)! ? other : t.after.get(pid)!, to: "9" }); }
    for (const [pid, w] of t.left) if (w && t.mpg.get(pid)! >= MINUTES) { const mine = (where.get(pid) ?? []), here = mine.filter((x) => x.t === id); if (here.length) men.push({ pid, w, from: mine[0].t === id && known.was?.has(pid) ? "" : mine.filter((x) => x.t !== id && x.n < here[0].n).pop()?.n ?? here[0].n, to: here[here.length - 1].n }); }
    for (const [pid, x] of dealt) { const mpg = [...(known.back?.values() ?? [])].find((m) => m.has(pid))?.get(pid) ?? 0; if (x.from === id && !where.has(pid) && mpg >= MINUTES) men.push({ pid, w: value(pid, mpg), from: "", to: x.night }); }
    const played = games.filter((g) => g.home === id || g.away === id).map((g) => { const mins = g.home === id ? g.mins.home : g.mins.away, out = men.filter((m) => g.night > m.from && g.night <= m.to && !mins.has(m.pid)); return { n: g.night, out, v: out.reduce((s, m) => s + m.w, 0) }; });
    return { id, full: t.healthy, men, played };
  });
  const every = teams.flatMap((t) => t.played), usual = every.reduce((s, g) => s + g.v, 0) / every.length;
  return { first, last, teams: teams.map(({ id, full, men, played }): TeamCost => {
    let sum = 0; const run = played.map((g): [number, number] => { sum += below((full - g.v) / WIDE) - below((full - usual) / WIDE); return [day(g.n), Math.round(sum * 100)]; });
    const of = (L: typeof played) => men.map((m) => { const k = L.filter((g) => g.out.includes(m)).length; return { ...m, k }; }).filter((m) => m.k).sort((a, b) => b.k * b.w - a.k * a.w);
    const at = (d: number) => { let w = 0; for (const [x, v] of run) { if (x > d) break; w = v; } return w; };
    let from = 0, drop = 0; for (let d = -1; d + STRETCH <= day(last); d++) { const x = at(d + STRETCH) - at(d); if (x < drop) { drop = x; from = d + 1; } }
    const spell = played.filter((g) => day(g.n) >= from && day(g.n) < from + STRETCH), hit = of(spell).filter((m) => m.k > spell.length / 2).slice(0, 3);
    return { abbr: abbr(id), wins: r2(sum), run, men: of(played).slice(0, 4).map((m) => ({ pid: m.pid, ...who(m.pid), missed: m.k })), ...(drop <= -100 * BAD && hit.length ? { worst: { from: day(spell[0].n), to: day(spell[spell.length - 1].n), men: hit.map((m) => ({ pid: m.pid, name: who(m.pid).name })) } } : {}) };
  }).sort((a, b) => a.wins - b.wins || a.abbr.localeCompare(b.abbr)) };
}

const KEY = "hurt:season", qOf = (db: D1Database): Q => async (sql, b = []) => (await db.prepare(sql).bind(...(b as any[])).all<any>()).results;
/** Cron: once an hour, which has last night's games in it by morning. $0: database reads. */
export async function seasonCostTick(env: Env, now = new Date()): Promise<boolean> {
  const m = now.getUTCMinutes(); if (!env.STATS_DB || (m !== 47 && (m % 5 !== 2 || (await readCost(env))))) return false; // within five minutes when there is none yet, or the math changed
  const qs = qOf(env.STATS_DB), qk = qOf(env.DB), { season, prev } = seasonFor(now);
  const [{ games, epm, dpm }, clubs, names, notes, finals] = await Promise.all([seasonGames(qs, qk, season), qs("SELECT espn_id id, abbr, name FROM teams WHERE espn_id IS NOT NULL"), qs("SELECT player_id pid, espn_id espn, name FROM players"), qs("SELECT player_id pid, short_comment c, reported_at at FROM injury_history WHERE kind = 'set' AND short_comment LIKE '%trade%' AND reported_at >= ? ORDER BY reported_at", [`${season.slice(0, 4)}-10-01`]), qk("SELECT night, home FROM game_reports WHERE status='ok' AND season = ? AND phase = 'regular' AND json_extract(facts,'$.home.record') = ''", [season])]);
  const { known, roster } = await knownMen(qs, games, prev, now); for (const r of roster) if (idle(r.c)) { known.on?.delete(r.pid); known.back?.get(String(r.team))?.delete(r.pid); }
  const of = new Map(names.map((p) => [p.pid as number, { espn: String(p.espn), name: p.name as string }])), ab = new Map(clubs.map((t) => [String(t.id), t.abbr as string])), ids = new Map(clubs.map((t) => [t.abbr as string, String(t.id)]));
  const d = costOf(games, (pid, mpg) => worth(epm.get(pid), dpm.get(pid), mpg), known, (pid) => of.get(pid) ?? { espn: "", name: "" }, (id) => ab.get(id) ?? "", new Set(finals.map((f) => `${f.night}|${ids.get(f.home)}`)), dealtOf(notes as any[], clubs.map((t) => ({ id: String(t.id), nick: teamNick(t.name) }))));
  if (d?.teams.length !== 30) return false; // the season's first nights
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ v: SEASON_V, at: now.toISOString(), season, ...d })).run();
  return true;
}
export async function readCost(env: Env): Promise<SeasonCost | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), d = r ? (JSON.parse(r.value) as SeasonCost) : null; return d?.v === SEASON_V ? d : null;
}
