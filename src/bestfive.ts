/**
 * The five best performances of a night, each measured against the player's own season: the only home of both the order and the drawing (idea "The night's 5 best performances",
 * Daston, Dec 27 2026; his picks Dec 28: the look "His season", placed "With the games", then "1+4" of five small changes: a face beside the name, and shorter rows without the result).
 * Everyone has a picture: his poster, or his team's jersey until he is drawn (src/playerart.ts).
 *
 * One number per box score, John Hollinger's game score (`gameScore`). His usual = the average of his earlier games this season. The order is this game plus how far it beat his usual:
 * by the first alone it is the same stars every night, by the second alone it is bench players. A game has to be good by itself (LEAST) and better than usual, and the player needs
 * SEEN earlier games, so a night can have fewer than five (4 of 50 nights from Nov 5 to Dec 27 2026 did). The page shows points and the rest of his line, never the number itself.
 *
 * Mornings (`bestOf`): worked out by the cron from the saved game reports, so the page reads one row. During games (`bestTonight`): the games home has just loaded, against the
 * same saved season. $0: database reads, no model, no fetch.
 */
import type { Env } from "./ingest";
import { DOTS_CSS, seasonDots } from "./charts";
import { BOX_V, type GameReport } from "./gamereport";
import { elapsedFrac, nightOf, seasonOf, type LiveGame, type PlayerLine } from "./live";
import { hasPoster, poster, POSTERS } from "./playerart";
import { esc } from "./ui";

export type Box = Pick<PlayerLine, "pts" | "fgm" | "fga" | "ftm" | "fta" | "oreb" | "reb" | "ast" | "stl" | "blk" | "pf" | "to">;
/** Hollinger's game score: https://www.basketball-reference.com/about/glossary.html */
export const gameScore = (p: Box): number => p.pts + 0.4 * p.fgm - 0.7 * p.fga - 0.4 * (p.fta - p.ftm) + 0.7 * p.oreb + 0.3 * (p.reb - p.oreb) + p.stl + 0.7 * p.ast + 0.7 * p.blk - 0.4 * p.pf - p.to;

export const LEAST = 18, SEEN = 5, MOST = 5;
/** Raise when the rule or what is saved changes. */
const BEST_V = 1;
/** Moved in on the face as well: "Make the face image slightly bigger even to be more clear" (Daston, Dec 28 2026). */
const FACE = 56;
/** `id`: ESPN's player id. `h`: his earlier games this season, in whole numbers. `rank`: where this game stands among all of them, 1 = best. */
export interface Best { id: string; game: string; gs: number; rank: number; h: number[] }
export type Seen = Record<string, number[]>;
/** Our own poster's player id, by ESPN id, for the players who have one. */
export type Faces = Record<string, number>;

/** `share` = how much of the game has been played: a man with 30 at halftime is measured against half his usual. */
export function bestFive(now: { id: string; game: string; gs: number; share?: number }[], seen: Seen): Best[] {
  return now.flatMap((p) => {
    const h = seen[p.id] ?? []; if (h.length < SEEN || !(p.gs >= LEAST)) return [];
    const usual = (h.reduce((a, b) => a + b, 0) / h.length) * (p.share ?? 1); if (p.gs <= usual) return [];
    return [{ by: 2 * p.gs - usual, b: { id: p.id, game: p.game, gs: Math.round(10 * p.gs) / 10, rank: 1 + h.filter((v) => v > p.gs).length, h: h.map(Math.round) } }];
  }).sort((a, b) => b.by - a.by || (a.b.id < b.b.id ? -1 : 1)).slice(0, MOST).map((x) => x.b);
}

/* ---------- worked out ahead ---------- */
const NIGHTS = "best:nights", SEASON = "best:season";
const FIELDS = ["pts", "fgm", "fga", "ftm", "fta", "oreb", "reb", "ast", "stl", "blk", "pf", "to"] as const;
const dash = (ymd: string) => ymd.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");

/** Every finished night's five, and everyone's games before `tonight`. */
export async function buildBest(env: Env, season: string, tonight: string): Promise<{ nights: Record<string, Best[]>; by: Seen }> {
  const rows = (await env.DB.prepare(`SELECT event_id id, night, (SELECT json_group_array(json_array(json_extract(p.value,'$.id'),json_extract(p.value,'$.min'),${FIELDS.map((f) => `json_extract(p.value,'$.${f}')`).join(",")})) FROM json_each(facts,'$.players') p) l
    FROM game_reports WHERE status='ok' AND season=? AND v>=? ORDER BY night, event_id`).bind(season, BOX_V).all<{ id: string; night: string; l: string }>()).results;
  const nights: Record<string, Best[]> = {}, all: Seen = {}; let by: Seen | null = null;
  for (let i = 0; i < rows.length;) {
    const night = rows[i].night, on: { id: string; game: string; gs: number }[] = [];
    if (!by && night >= tonight) by = copy(all);
    for (; i < rows.length && rows[i].night === night; i++) for (const [id, min, ...x] of JSON.parse(rows[i].l) as [string, number, ...number[]][]) if (min > 0) on.push({ id, game: rows[i].id, gs: gameScore(Object.fromEntries(FIELDS.map((f, k) => [f, x[k]])) as unknown as Box) });
    nights[night] = bestFive(on, all);
    for (const p of on) (all[p.id] ??= []).push(p.gs);
  }
  return { nights, by: by ?? copy(all) };
}
/** One decimal is plenty for the order and keeps the saved row small. */
const copy = (s: Seen): Seen => Object.fromEntries(Object.entries(s).filter(([, h]) => h.length >= SEEN).map(([id, h]) => [id, h.map((v) => Math.round(10 * v) / 10)]));

async function facesOf(env: Env): Promise<Faces> {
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
  const [{ nights, by }, faces] = await Promise.all([buildBest(env, season, tonight), facesOf(env).catch((e) => { console.warn("faces for the best performances:", e); return {}; })]), save = (k: string, v: unknown) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(k, JSON.stringify(v));
  await env.DB.batch([save(NIGHTS, { season, nights, faces }), save(SEASON, { sig, before: tonight, by, faces })]);
  return true;
}

/** Everyone's games before tonight, or null when they aren't worked out for tonight yet: saying nothing beats a wrong "best of his season". `day` = YYYYMMDD. */
export async function earlier(env: Env, day: string, now = new Date()): Promise<{ by: Seen; faces: Faces } | null> {
  if (day !== nightOf(now)) return null;
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ? AND json_extract(value,'$.before') = ?").bind(SEASON, dash(day)).first<{ value: string }>();
  return r ? (JSON.parse(r.value) as { by: Seen; faces: Faces }) : null;
}

/* ---------- on the page ---------- */
// His full name, not the short one: "a spot where you have room" (Daston, Dec 29 2026). A long one takes two lines beside the picture on a narrow phone, so no row grows.
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
/** What stands out most in the rest of his line, or his shooting when nothing does. */
export function also(p: Box & Pick<PlayerLine, "tpm">): string {
  const x: [number, string][] = [];
  if (p.ast >= 5) x.push([p.ast / 7, count(p.ast, "assist")]); if (p.reb >= 7) x.push([p.reb / 9, count(p.reb, "rebound")]); if (p.tpm >= 5) x.push([p.tpm / 5, count(p.tpm, "three")]);
  if (p.fga >= 10 && p.fgm / p.fga >= 0.7) x.push([p.fgm === p.fga ? 3 : (1.5 * p.fgm) / p.fga, `${p.fgm} of ${p.fga} shots`]);
  if (p.stl >= 3) x.push([p.stl / 3, count(p.stl, "steal")]); if (p.blk >= 3) x.push([p.blk / 3, count(p.blk, "block")]);
  return x.sort((a, b) => b[0] - a[0])[0]?.[1] ?? `${p.fgm} of ${p.fga} shots`;
}
type Shown = Pick<LiveGame, "id" | "home" | "away" | "state" | "players">;
function section(title: string, best: Best[], games: Map<string, Shown>, faces: Faces): string {
  const l = best.flatMap((b) => { const g = games.get(b.game), p = g?.players.find((x) => x.id === b.id); return g && p ? [{ b, g, p }] : []; }); if (!l.length) return "";
  const row = ({ b, g, p }: (typeof l)[number]) => { const n = b.h.length + 1, place = b.rank === 1 ? `Best of his ${n} games` : `${nth(b.rank)} best of his ${n} games`;
    return `<a href="/game/${esc(g.id)}"><span class="ba"><strong>${poster({ pid: faces[b.id], team: g[p.side].id }, FACE, true, true)}<span>${esc(p.full)}</span></strong><b>${count(p.pts, "point")}</b></span>${seasonDots(b.h, b.gs, g[p.side].color ?? null, `Better than ${b.h.length + 1 - b.rank} of his ${b.h.length} earlier games`)}<span class="bb"><em>${g.state === "in" ? "Still playing" : place}</em><small>${also(p)}</small></span></a>`; };
  return `<div class="bf"><h2 class="gh">${title}</h2><p>Each dot is one of his games this season, better ones further right. The big dot is this one.</p>${l.map(row).join("")}<p>Ranked by his whole box score and how far it beat his usual game.</p></div>`;
}
/** A finished night's five, from the row the cron saved and the night's reports. "" when that night isn't worked out. */
export async function bestOf(env: Env, night: string, reports: GameReport[]): Promise<string> {
  if (!/^\d{4}-\d\d-\d\d$/.test(night)) return "";
  const r = await env.DB.prepare(`SELECT json_extract(value, '$.nights."' || ? || '"') b, json_extract(value, '$.faces') f FROM kb_report WHERE key = ?`).bind(night, NIGHTS).first<{ b: string | null; f: string | null }>();
  return r?.b ? section("Best performances", JSON.parse(r.b), new Map(reports.map((g) => [g.id, g])), JSON.parse(r.f ?? "{}")) : "";
}
/** The five best so far, from the games home has just read. A finished game still saved the old way has no steals or blocks and is left out until it is reworked. */
export function bestTonight(games: LiveGame[], { by, faces }: { by: Seen; faces: Faces }, now: Date, /** every game of the night is finished */ over = false): string {
  const on = games.filter((g) => g.state !== "pre").flatMap((g) => g.players.filter((p) => p.min > 0 && Number.isFinite(p.stl + p.blk + p.oreb)).map((p) => ({ id: p.id, game: g.id, gs: gameScore(p), share: g.state === "in" ? elapsedFrac(g.period, g.clock) : 1 })));
  const late = +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(now), when = late >= 17 || late < 6 ? "tonight" : "today";
  return section(over ? "Best performances" : `Best so far ${when}`, bestFive(on, by), new Map(games.map((g) => [g.id, g])), faces);
}

export const BEST_CSS = `${DOTS_CSS}.bf{margin-top:34px}.bf h2.gh{margin:0;padding-bottom:8px;min-height:0;border-bottom:2px solid var(--fg)}.bf p{color:var(--mut);font-size:14px;line-height:1.4;margin:10px 0 0}
.bf a{display:block;padding:10px 0 9px;border-bottom:1px solid var(--line);text-decoration:none;color:inherit}.bf a:last-of-type{border:0}.bf a:active{opacity:.55}.ba,.bb{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:4px 10px}
.ba{flex-wrap:nowrap}.ba>b{flex:none}.ba strong{min-width:0;display:flex;align-items:center;gap:10px;font-size:18px;letter-spacing:-.015em;line-height:1.3}.ba b{font-size:16px;font-weight:600}.ba strong>span{min-width:0;text-wrap:balance}.ba:has(svg){align-items:center}.bb em{font-style:normal;font-size:14px;line-height:1.4;font-weight:600}.bb small{font-size:14px;line-height:1.4;color:var(--mut)}
/* every row is as tall as the next: three lines of a name still fit beside the picture, and the line under the dots never wraps */.ba{height:${FACE}px}.bb{flex-wrap:nowrap;white-space:nowrap}@media(max-width:350px){.ba strong{font-size:16px;line-height:1.15}.bb{gap:8px;letter-spacing:-.01em}}`;
