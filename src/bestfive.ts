/**
 * The best performances of a night, at most five: the only home of who is listed, why, and the drawing (idea "The night's 5 best performances", Daston, Dec 27 2026; it lives "With the games").
 *
 * WHY HE IS HERE comes first (his words, Dec 30 2026: "it should be more clear why exactly you are highlighting a player as especially unique and note worthy (not just filling in shit just to
 * fill it in)"). A man is listed for one stat of his box score that is rare for him: big by itself (`STATS`), at most one earlier game this season had more, and at most two had as much. That stat
 * is his reason, and the graph shows that same stat ("why you highlight one stat but graph another stat? Confusing"). The whole game has to be good too: a game score (John Hollinger's, `gameScore`)
 * of LEAST and better than his usual. HUGE points always count, so a star's 46 isn't missed because he has had more. On 42 nights from Nov 15 to Dec 29 2026, 30 had five and one had nobody:
 * fewer than five is right on a quiet night, never fill it up.
 * The order is his game score plus how far it beat his usual: by the first alone it is the same stars every night, by the second alone it is bench players. The score itself is never shown.
 *
 * Mornings (`bestOf`): worked out by the cron from the saved game reports, so the page reads one row. During games (`bestTonight`): the games home has just loaded, against the
 * same saved season. $0: database reads, no model, no fetch.
 */
import { playerHref } from "./links";
import { nick } from "./rows";
import type { Env } from "./ingest";
import { DOTS_CSS, seasonDots } from "./charts";
import { BOX_V, type GameReport } from "./gamereport";
import { elapsedFrac, nightOf, seasonOf, type LiveGame, type PlayerLine } from "./live";
import { hasPoster, poster, POSTERS } from "./playerart";
import { esc, typo } from "./ui";

export type Box = Pick<PlayerLine, "pts" | "fgm" | "fga" | "ftm" | "fta" | "oreb" | "reb" | "ast" | "stl" | "blk" | "pf" | "to">;
/** Hollinger's game score: https://www.basketball-reference.com/about/glossary.html */
export const gameScore = (p: Box): number => p.pts + 0.4 * p.fgm - 0.7 * p.fga - 0.4 * (p.fta - p.ftm) + 0.7 * p.oreb + 0.3 * (p.reb - p.oreb) + p.stl + 0.7 * p.ast + 0.7 * p.blk - 0.4 * p.pf - p.to;

export const LEAST = 18, SEEN = 10, MOST = 5, HUGE = 45;
/** The fewest earlier games for a HUGE night, and for anyone to be saved at all. */
const FEW = 5;
/** The stats a man can be listed for, and the least that is big by itself. When two are equally rare the first one here is his reason. The order is also the order they are saved in. */
export const STATS = [["pts", 25, "point"], ["reb", 12, "rebound"], ["ast", 9, "assist"], ["tpm", 6, "three"], ["stl", 5, "steal"], ["blk", 5, "block"]] as const;
export type Line = Pick<PlayerLine, (typeof STATS)[number][0]>;
/** Raise when the rule or what is saved changes. */
const BEST_V = 2;
/** Moved in on the face as well: "Make the face image slightly bigger even to be more clear" (Daston, Dec 28 2026). */
const FACE = 56;
/** `id`: ESPN's player id. `stat`: his reason, its place in STATS. `v`: how many. `h`: the same stat in his earlier games this season. `top`: nobody else had as many points that night. */
export interface Best { id: string; game: string; stat: number; v: number; h: number[]; top?: true }
/** Game scores of his earlier games. */
export type Seen = Record<string, number[]>;
/** His earlier games again: one list for each of STATS. */
export type Past = Record<string, number[][]>;
/** Our own poster's player id, by ESPN id, for the players who have one. */
export type Faces = Record<string, number>;
type Now = { id: string; game: string; gs: number; share?: number; line: Line };

const more = (h: number[], v: number) => h.filter((x) => x > v).length, rare = (h: number[], v: number) => more(h, v) <= 1 && h.filter((x) => x >= v).length <= 2;
/** `share` = how much of the game has been played: a man with 30 at halftime is measured against half his usual game. */
export function bestFive(now: Now[], seen: Seen, past: Past): Best[] {
  const most = Math.max(0, ...now.map((p) => p.line.pts)), alone = now.filter((p) => p.line.pts === most).length === 1;
  return now.flatMap((p) => {
    const g = seen[p.id] ?? [], h = past[p.id]; if (!h || g.length < FEW) return [];
    const usual = (g.reduce((a, b) => a + b, 0) / g.length) * (p.share ?? 1), good = g.length >= SEEN && p.gs >= LEAST && p.gs > usual;
    const why = STATS.map(([k, least], i) => ({ i, v: p.line[k], least })).filter((s) => good && s.v >= s.least && rare(h[s.i], s.v)).sort((a, b) => more(h[a.i], a.v) - more(h[b.i], b.v) || a.i - b.i)[0]
      ?? (p.line.pts >= HUGE ? { i: 0, v: p.line.pts } : null);
    return why ? [{ by: 2 * p.gs - usual, b: { id: p.id, game: p.game, stat: why.i, v: why.v, h: h[why.i], ...(why.i === 0 && alone && why.v === most ? { top: true as const } : {}) } }] : [];
  }).sort((a, b) => b.by - a.by || (a.b.id < b.b.id ? -1 : 1)).slice(0, MOST).map((x) => x.b);
}

/* ---------- worked out ahead ---------- */
const NIGHTS = "best:nights", SEASON = "best:season";
const FIELDS = ["pts", "fgm", "fga", "ftm", "fta", "oreb", "reb", "ast", "stl", "blk", "pf", "to", "tpm"] as const;
const dash = (ymd: string) => ymd.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");

/** Every finished night's five, and everyone's games before `tonight`. */
export async function buildBest(env: Env, season: string, tonight: string): Promise<{ nights: Record<string, Best[]>; by: Seen; past: Past }> {
  const rows = (await env.DB.prepare(`SELECT event_id id, night, (SELECT json_group_array(json_array(json_extract(p.value,'$.id'),json_extract(p.value,'$.min'),${FIELDS.map((f) => `json_extract(p.value,'$.${f}')`).join(",")})) FROM json_each(facts,'$.players') p) l
    FROM game_reports WHERE status='ok' AND season=? AND v>=? ORDER BY night, event_id`).bind(season, BOX_V).all<{ id: string; night: string; l: string }>()).results;
  const nights: Record<string, Best[]> = {}, all: Seen = {}, had: Past = {}; let by: Seen | null = null, past: Past | null = null;
  for (let i = 0; i < rows.length;) {
    const night = rows[i].night, on: Now[] = [];
    if (!by && night >= tonight) { by = copy(all); past = structuredClone(had); }
    for (; i < rows.length && rows[i].night === night; i++) for (const [id, min, ...x] of JSON.parse(rows[i].l) as [string, number, ...number[]][]) if (min > 0) { const line = Object.fromEntries(FIELDS.map((f, k) => [f, x[k]])) as unknown as Box & Line; on.push({ id, game: rows[i].id, gs: gameScore(line), line }); }
    nights[night] = bestFive(on, all, had).map((b) => ({ ...b, h: [...b.h] }));
    for (const p of on) { (all[p.id] ??= []).push(p.gs); const h = (had[p.id] ??= STATS.map(() => [])); STATS.forEach(([k], i) => h[i].push(p.line[k])); }
  }
  return { nights, by: by ?? copy(all), past: past ?? had };
}
/** One decimal is plenty for the order and keeps the saved row small. Ask reads this list too (src/answerform.ts). */
const copy = (s: Seen): Seen => Object.fromEntries(Object.entries(s).filter(([, h]) => h.length >= FEW).map(([id, h]) => [id, h.map((v) => Math.round(10 * v) / 10)]));

/** One letter a game, because home reads this row every time it is drawn: "0" is none, "1" is one, and on through the alphabet. */
export const pack = (p: Past): Record<string, string[]> => Object.fromEntries(Object.entries(p).map(([id, h]) => [id, h.map((l) => String.fromCharCode(...l.map((v) => 48 + v)))]));
export const unpack = (p: Record<string, string[]>): Past => Object.fromEntries(Object.entries(p).map(([id, h]) => [id, h.map((l) => [...l].map((c) => c.charCodeAt(0) - 48))]));

/** Our own posters by ESPN id, for everyone who has one. */
export async function facesOf(env: Env): Promise<Faces> {
  if (!env.STATS_DB) return {};
  const r = await env.STATS_DB.prepare("SELECT espn_id id, player_id pid FROM players WHERE espn_id IS NOT NULL").all<{ id: string; pid: number }>();
  return Object.fromEntries(r.results.filter((p) => hasPoster(p.pid)).map((p) => [String(p.id), p.pid]));
}
/** Cron, every five minutes: works it out again when a game was added or corrected, and when the day turns. Waits while over 5% of the games haven't been reworked to hold what it needs: "best of his 30 games" would be wrong. */
export async function bestTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 5 !== 3) return false;
  const season = seasonOf(now), tonight = dash(nightOf(now));
  const r = await env.DB.prepare("SELECT COUNT(*) n, MAX(saved_at) at, SUM(v < ?2) old FROM game_reports WHERE status='ok' AND season=?1").bind(season, BOX_V).first<{ n: number; at: number | null; old: number | null }>();
  if (!r?.n || (r.old ?? 0) > r.n / 20) return false;
  const sig = `${BEST_V}:${season}:${tonight}:${r.n}:${r.at}:${r.old ?? 0}:${POSTERS}`;
  if ((await env.DB.prepare("SELECT json_extract(value,'$.sig') sig FROM kb_report WHERE key = ?").bind(SEASON).first<{ sig: string }>())?.sig === sig) return false;
  const [{ nights, by, past }, faces] = await Promise.all([buildBest(env, season, tonight), facesOf(env).catch((e) => { console.warn("faces for the best performances:", e); return {}; })]), save = (k: string, v: unknown) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(k, JSON.stringify(v));
  await env.DB.batch([save(NIGHTS, { season, nights, faces }), save(SEASON, { sig, before: tonight, by, past: pack(past), faces })]);
  return true;
}

export interface Earlier { by: Seen; past: Past; faces: Faces }
/** Everyone's games before tonight, or null when they aren't worked out for tonight yet: saying nothing beats a wrong "best of his season". `day` = YYYYMMDD. */
export async function earlier(env: Env, day: string, now = new Date()): Promise<Earlier | null> {
  if (day !== nightOf(now)) return null;
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ? AND json_extract(value,'$.before') = ?").bind(SEASON, dash(day)).first<{ value: string }>();
  const s = r && (JSON.parse(r.value) as { by: Seen; past?: Record<string, string[]>; faces: Faces });
  return s?.past ? { by: s.by, past: unpack(s.past), faces: s.faces } : null;
}

/* ---------- on the page ---------- */
// His full name, not the short one: "a spot where you have room" (Daston, Dec 29 2026). 
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
/** His reason in words. It always says how rare the number is, never only that it is big. */
export function reason({ v, h, top }: Pick<Best, "v" | "h" | "top">): string {
  const n = more(h, v); return top && !rare(h, v) ? "The most by anyone" : n ? `His ${nth(n + 1)} most this season` : h.includes(v) ? "Ties his most this season" : "His most this season";
}
/** The rest of his line, without the stat he is listed for: his points, then what he has three or more of. */
export function also(p: Line & Pick<PlayerLine, "fgm" | "fga">, stat: number, most = 3): string {
  const l = STATS.flatMap(([k, , w], i) => (i !== stat && p[k] >= (i ? 3 : 1) ? [count(p[k], w)] : [])).slice(0, most);
  return l.join(", ") || `${p.fgm} of ${p.fga} shots`;
}
type Shown = Pick<LiveGame, "id" | "home" | "away" | "state" | "players">;
function section(title: string, best: Best[], games: Map<string, Shown>, faces: Faces): string {
  const l = best.flatMap((b) => { const g = games.get(b.game), p = g?.players.find((x) => x.id === b.id); return g && p && STATS[b.stat] ? [{ b, g, p }] : []; }); if (!l.length) return "";
  const row = ({ b, g, p }: (typeof l)[number]) => { const on = g.state === "in", unit = STATS[b.stat][2];
    const his = (x: string) => `<a class="toman" href="${playerHref(b.id)}">${x}</a>`; // his name and picture open his page, the rest of the row the game
    return `<div class="hasgo"><a class="rowgo" href="/game/${esc(g.id)}" aria-label="${esc(`${nick(g.away)} at ${nick(g.home)}`)}"></a><span class="ba">${his(poster({ pid: faces[b.id], team: g[p.side].id }, FACE, true, true)).replace('">', '" tabindex="-1" aria-hidden="true">')}<span><strong>${his(typo(p.full))}</strong><b>${count(b.v, unit)}</b><small>${reason(b)}</small></span></span>${seasonDots(b.h, b.v, g[p.side].color ?? null, unit)}<span class="bb">${on ? "Still playing:" : "Also"} ${also(p, b.stat, on ? 2 : 3)}</span></div>`; };
  return `<div class="bf"><h2 class="gh">${title}</h2>${l.map(row).join("")}</div>`;
}
/** A finished night's five, from the row the cron saved and the night's reports. "" when that night isn't worked out. */
export async function bestOf(env: Env, night: string, reports: GameReport[]): Promise<string> {
  if (!/^\d{4}-\d\d-\d\d$/.test(night)) return "";
  const r = await env.DB.prepare(`SELECT json_extract(value, '$.nights."' || ? || '"') b, json_extract(value, '$.faces') f FROM kb_report WHERE key = ?`).bind(night, NIGHTS).first<{ b: string | null; f: string | null }>();
  return r?.b ? section("Best performances", JSON.parse(r.b), new Map(reports.map((g) => [g.id, g])), JSON.parse(r.f ?? "{}")) : "";
}
/** The five best so far, from the games home has just read. A finished game still saved the old way has no steals or blocks and is left out until it is reworked. */
export function bestTonight(games: LiveGame[], { by, past, faces }: Earlier, now: Date, /** every game of the night is finished */ over = false): string {
  const on = games.filter((g) => g.state !== "pre").flatMap((g) => g.players.filter((p) => p.min > 0 && Number.isFinite(p.stl + p.blk + p.oreb)).map((p) => ({ id: p.id, game: g.id, gs: gameScore(p), line: p, share: g.state === "in" ? elapsedFrac(g.period, g.clock) : 1 })));
  const late = +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(now), when = late >= 17 || late < 6 ? "tonight" : "today";
  return section(over ? "Best performances" : `Best so far ${when}`, bestFive(on, by, past), new Map(games.map((g) => [g.id, g])), faces);
}

/* every row is as tall as the next: name, stat and reason are one line each, the graph has one height, and the last line never wraps */
export const BEST_CSS = `${DOTS_CSS}.bf{margin-top:34px}.bf h2.gh{margin:0;padding-bottom:8px;min-height:0;border-bottom:2px solid var(--fg)}
.bf>div{padding:14px 0;border-bottom:1px solid var(--line)}.bf>div:last-of-type{border:0}.ba>a.toman.toman.toman{flex:none;display:flex}.ba>a.toman.toman.toman:before{inset:0}.ba{display:flex;align-items:center;gap:12px;white-space:nowrap}.ba>span{min-width:0}
.ba strong,.ba b,.ba small{display:block}.ba strong{font-size:18px;line-height:1.25;letter-spacing:-.015em}.ba b{font-size:16px;font-weight:600;line-height:1.35}.ba small{font-size:14px;line-height:1.35;color:var(--mut)}.bb{display:block;font-size:14px;line-height:1.4;margin-top:6px;white-space:nowrap}
@media(max-width:350px){.ba strong{font-size:16px;line-height:1.4}}`;
