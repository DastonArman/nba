/**
 * One basketball idea a week, from real games: what it is, the numbers behind it, and one thing to look for in the next game (Daston's yes, Dec 31 2026: "Yes, start with mocks").
 * His picks the same night, by card: a small table, over a court of dots and four screens to tap through; Jokic's teammates first; the idea comes from the games they'll likely watch; a tile on News and a line on that
 * game's page; after the game one line there that says whether it happened; a new one every Monday morning, live by itself.
 *
 * The words are in src/ideas.data.ts, every number is worked out here, and nobody checks an idea by hand, so an idea is SHOWN ONLY WHILE ITS NUMBERS HOLD (`holds`): the difference is still there over last season and this one, and it
 * showed up in at least two of three single games. An idea that shows up in half the games is a coin flip for whoever looks for it that night.
 *
 * `k` is what is counted. "mates": where a man's teammates shoot from with him and without him, the same numbers as on his page (`aroundOf` in src/pairs.ts). "rim": what opponents do at the rim with him and without him (src/rim.ts).
 * A single game is judged on the two whole numbers its line prints, over the minutes before it was decided, and only with enough possessions both ways (`ON`, `OFF`). $0, no model.
 */
import { goFace } from "./nametap";
import { floorOf, unpackFloor, type Stretch } from "./floor";
import { IDEAS } from "./ideas.data";
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { nightOf as nightNow, seasonOf, tipET, type LiveGame } from "./live";
import { comingGames, type Coming } from "./nextgame";
import { aroundOf, nightOf, seasonBefore, type Man, type TeamGameRow } from "./pairs";
import { spanOf } from "./pairpage";
import { cutout, heroColors, poster, standing } from "./playerart";
import { day, typo } from "./posterpage";
import { rimMen, rimOf, type RimGame, type RimRow } from "./rim";
import { topColor } from "./app";
import { back, emptyPage, goRows, nav, page, tapNote } from "./ui";
import { unpack, type GamePlays } from "../stats/src/plays";

export type Kind = "mates" | "rim";
export interface Idea {
  /** the Monday it starts, YYYY-MM-DD */ week: string; k: Kind; /** the man, by ESPN id */ espn: string;
  title: string; /** the sentence under it */ under: string; why: string; /** what to look for, on its page */ watch: string; /** the same on a game's page, in a few words */ line: string; /** after a game */ yes: string; no: string;
}
/** With him, then without him. */
type Two = [number, number];
/** One game, rounded as printed. Null: too few possessions with him or without him. */
export type Seen = Two | null;
export interface Found { v: number; sig: string; pid: number; name: string; /** ESPN's id and letters */ team: string; abbr: string; season: string; seasons: string[]; through: string; rows: Two[]; /** points a shot from each spot, the whole league this season */ worth?: number[]; /** single games it showed up in, out of the ones that can be judged */ yes: number; of: number; holds: boolean; /** this week's games by ESPN id */ seen: Record<string, Seen> }

/** Raise when a number is worked out differently. */
export const IDEA_V = 1;
/** Possessions in one game with him and without him before it says anything. */
const ON = 20, OFF = 15;
const MIN_GAMES = 30, MOST = 0.66, DAY = 86400_000, keyOf = (week: string) => `idea:${week}`;
const later = (d: string, days: number) => new Date(Date.parse(`${d}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10), dashed = (ymd: string) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}`;
/** The idea of the week a day belongs to. A day ends at 6 AM in New York, so Monday's idea comes with the morning. */
export const ideaOn = (night: string, ideas = IDEAS): Idea | null => ideas.find((i) => i.week <= night && night < later(i.week, 7)) ?? null;
export const ideaNow = (now: Date, ideas = IDEAS) => ideaOn(dashed(nightNow(now)), ideas);

// ---------- the numbers ----------
const r0 = Math.round, sure = (n: number[]) => n[0] >= ON && n[1] >= OFF;
/** Of his teammates' shots in one game, the share that were twos away from the rim. */
export function matesIn(rows: Stretch[], espn: string): Seen {
  const n = [0, 0], twos = [0, 0], shots = [0, 0];
  for (const r of rows) { const k = r.five.includes(espn) ? 0 : 1; n[k] += r.n; r.five.forEach((id, i) => { if (id === espn) return; const d = r.did[i]; twos[k] += d[4]; shots[k] += d[0] + d[2] + d[4]; }); }
  return sure(n) && shots[0] && shots[1] ? [r0((100 * twos[0]) / shots[0]), r0((100 * twos[1]) / shots[1])] : null;
}
/** Opponents' shots at the rim per 100 possessions in one game. */
export function rimIn(g: RimGame, espn: string): Seen {
  const on = g.m[espn] ?? [0, 0, 0, 0, 0, 0], off = g.t.map((v, i) => v - on[i]), att = (s: number[]) => r0((100 * (s[1] + s[3])) / s[0]);
  return sure([on[0], off[0]]) ? [att(on), att(off)] : null;
}
/** Both ideas are about something there is more of without him. */
export const happened = (s: Two) => s[1] > s[0];
export function seenIn(i: Pick<Idea, "k" | "espn">, g: GamePlays, team: string): Seen {
  return i.k === "mates" ? matesIn(floorOf(g).teams.find((t) => t.team === team)?.rows ?? [], i.espn) : (() => { const r = rimOf(g).find((t) => t.team === team); return r ? rimIn(r.row, i.espn) : null; })();
}
/** Is what the words say still true, and does it show up on most nights? The row that is judged is the last one of "mates" and the first of "rim". */
const holdsUp = (k: Kind, rows: Two[], yes: number, of: number) => of >= MIN_GAMES && yes / of >= MOST && (k === "mates" ? rows[2][1] - rows[2][0] >= 3 && rows[0][0] > rows[0][1] && rows[1][0] > rows[1][1] : rows[0][1] - rows[0][0] >= 2);

type Row = { season: string; night: string; data: string };
async function numbers(env: Env, i: Idea, m: Man, seasons: string[]): Promise<Pick<Found, "rows" | "worth" | "yes" | "of" | "seasons" | "through"> | null> {
  const all = async <T>(sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).all<T>()).results, spans = new Map<string, { team: string; first: string; last: string }[]>();
  const own = await all<{ season: string; espn: string; team: string; first: string; last: string }>("SELECT * FROM floor_spans WHERE espn = ? AND season IN (?,?)", m.espn, ...seasons); for (const r of own) { const k = `${r.season}|${r.espn}`; (spans.get(k) ?? spans.set(k, []).get(k)!).push(r); }
  const count = (l: { night: string; s: Seen }[]) => { const j = l.flatMap((x) => (x.s ? [x.s] : [])); return { yes: j.filter(happened).length, of: j.length, through: l.reduce((d, x) => (x.night > d ? x.night : d), "") }; };
  if (i.k === "mates") {
    const [saved, w] = await Promise.all([all<Row>("SELECT season, night, data FROM floor_games WHERE team = ? AND season IN (?,?)", m.team, ...seasons),
      all<Record<string, number>>("SELECT SUM(json_extract(d.value,'$[0]')) tpa, SUM(json_extract(d.value,'$[1]')) tpm, SUM(json_extract(d.value,'$[2]')) ra, SUM(json_extract(d.value,'$[3]')) rm, SUM(json_extract(d.value,'$[4]')) ma, SUM(json_extract(d.value,'$[5]')) mm FROM floor_games g, json_each(g.data,'$.r') r, json_each(r.value,'$[6]') d WHERE g.season = ?", seasons[0])]);
    const games: TeamGameRow[] = saved.map((g) => ({ season: g.season, night: g.night, rows: unpackFloor(g.data) })), a = aroundOf(m, games, spans, seasons), t = w[0]; if (!a || !t?.ra || !t.tpa || !t.ma) return null;
    const here = games.filter((g) => (spans.get(`${g.season}|${m.espn}`) ?? []).some((x) => x.team === m.team && g.night >= x.first && g.night <= x.last)), { on, off } = a.said;
    return { rows: [[on[0], off[0]], [on[2], off[2]], [on[1], off[1]]], worth: [(2 * t.rm) / t.ra, (3 * t.tpm) / t.tpa, (2 * t.mm) / t.ma], seasons: a.said.seasons, ...count(here.map((g) => ({ night: g.night, s: matesIn(g.rows, m.espn) }))) };
  }
  const games: RimRow[] = (await all<Row & { team: string }>("SELECT team, season, night, data FROM rim_games WHERE season IN (?,?) AND team IN (SELECT team FROM floor_spans WHERE espn = ?)", ...seasons, m.espn)).map((g) => ({ team: g.team, season: g.season, night: g.night, row: JSON.parse(g.data) }));
  const him = rimMen([{ ...m, pos: "C" }], games, spans, seasons)[0]; if (!him) return null;
  const here = games.filter((g) => (spans.get(`${g.season}|${m.espn}`) ?? []).some((x) => x.team === g.team && g.night >= x.first && g.night <= x.last));
  return { rows: [[r0(him.on.att), r0(him.off.att)], [r0(him.on.pts), r0(him.off.pts)]], seasons: seasons.filter((s) => spans.has(`${s}|${m.espn}`)), ...count(here.map((g) => ({ night: g.night, s: rimIn(g.row, m.espn) }))) };
}

const saved = async (env: Env, week: string): Promise<Found | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(keyOf(week)).first<{ value: string }>(); const f = r ? (JSON.parse(r.value) as Found) : null; return f?.v === IDEA_V ? f : null; };
/**
 * Cron, every five minutes: looks for finished games of this week (their play list is there within the quarter hour), and works the season's numbers out again when a new night has been added to them.
 * Until noon on Monday it also finishes the week before, whose last game can end after midnight.
 */
export async function ideaTick(env: Env, now = new Date(), ideas = IDEAS): Promise<string[]> {
  if (!env.STATS_DB || now.getUTCMinutes() % 5 !== 3) return [];
  const i = ideaNow(now, ideas), before = ideaNow(new Date(+now - 6 * 3600_000), ideas), did: string[] = [];
  if (!i && now.getUTCMinutes() === 3 && ideas.length && dashed(nightNow(now)) >= ideas[0].week) console.error("no idea for this week in src/ideas.data.ts");
  for (const x of i === before ? [i] : [i, before]) if (x && (await renew(env, x, now))) did.push(x.week);
  return did;
}
async function renew(env: Env, i: Idea, now: Date): Promise<boolean> {
  const S = env.STATS_DB!, [old, p] = await Promise.all([saved(env, i.week), S.prepare("SELECT p.player_id pid, p.espn_id espn, p.name, p.team_espn_id team, t.abbr FROM players p JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.espn_id = ? AND p.active = 1").bind(i.espn).first<Man & { abbr: string }>()]);
  if (!p) return false; const m = { ...p, espn: String(p.espn), team: String(p.team) }, season = seasonOf(now), seasons = [season, seasonBefore(season)];
  const [n, games] = await Promise.all([env.DB.prepare(`SELECT COUNT(*) n, MAX(night) last FROM ${i.k === "mates" ? "floor_games" : "rim_games"} WHERE team = ?`).bind(m.team).first<{ n: number; last: string }>(),
    S.prepare("SELECT event_id id, tip_utc tip FROM game_plays WHERE status = 'ok' AND (home_espn_id = ?1 OR away_espn_id = ?1) AND tip_utc >= ?2 AND tip_utc < ?3 ORDER BY tip_utc").bind(m.team, i.week, later(i.week, 9)).all<{ id: string; tip: string }>()]);
  const sig = [IDEA_V, m.team, season, n?.n, n?.last].join(":"), todo = games.results.filter((g) => !(old && g.id in old.seen) && ideaOn(nightOf(g.tip), [i])); if (old?.sig === sig && !todo.length) return false;
  let f = old; if (f?.sig !== sig) {
    const x = await numbers(env, i, m, seasons), holds = !!x && holdsUp(i.k, x.rows, x.yes, x.of); if (!holds) console.error("this week's idea doesn't hold, so it isn't shown");
    f = { v: IDEA_V, sig, pid: m.pid, name: m.name, team: m.team, abbr: m.abbr, season, ...(x ?? { rows: [], yes: 0, of: 0, seasons: [], through: "" }), holds, seen: old?.seen ?? {} };
  }
  for (const g of todo) { const r = await S.prepare("SELECT data FROM game_plays WHERE event_id = ?").bind(g.id).first<{ data: number[] }>(); if (r) f!.seen[g.id] = seenIn(i, await unpack(r.data), m.team); }
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(keyOf(i.week), JSON.stringify(f)).run(); return true;
}
export interface Week { idea: Idea; found: Found }
/** Null when there is none, its numbers don't hold, or it is switched off (`jobs_settings` `week_idea` = `off`). */
async function read(env: Env, idea: Idea | null): Promise<Week | null> { if (!idea) return null; const [found, on] = await Promise.all([saved(env, idea.week), getSetting(env, "week_idea")]); return found?.holds && on !== "off" ? { idea, found } : null; }
export const readIdea = (env: Env, now = new Date()) => read(env, ideaNow(now));
/** For a game's page: the idea of the week it is played in. */
export const ideaFor = async (env: Env, tip: string) => read(env, ideaOn(nightOf(tip)));

// ---------- the pages ----------
export const IDEA = "This week’s idea";
const ROWS: Record<Kind, { head: string; names: string[]; /** a share or a count */ unit: string; note: string | [string, string] }> = {
  mates: { head: "Where his teammates shoot from", names: ["At the rim", "Threes", "Long twos and floaters"], unit: "%", note: "Share of their shots" },
  rim: { head: "Opponents at the rim", names: ["Shots", "Points"], unit: "", note: ["Per 100 possessions", "About a full game."] },
};
const href = (i: Idea) => `/idea/${i.week}`;
export const ideaTile = (w: Week | null): string => { if (!w) return ""; const c = heroColors(w.found.team); return `<a class="fi" href="${href(w.idea)}" style="background:${c.back};color:${c.ink}"><span><b>${IDEA}</b><strong>${typo(w.idea.title)}</strong></span>${cutout({ pid: w.found.pid }, c.jersey, 122)}</a>`; };
export const TILE_CSS = `.fi{display:flex;align-items:flex-end;gap:8px;box-sizing:border-box;min-height:122px;border-radius:18px;padding:0 4px 0 16px;margin-top:10px;overflow:hidden;text-decoration:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent}.fi:active{opacity:.55}.fi span{flex:1;min-width:0;align-self:flex-start;padding:14px 0 16px}.fi b{display:block;font-size:16px;font-weight:600}.fi strong{display:block;font-size:22px;line-height:1.16;letter-spacing:-.02em;margin-top:6px;text-wrap:pretty}.fi svg{flex:none;display:block}`;

/** The next game he may play, in words: "Knicks at Nuggets", "Saturday, 5 PM". None once the week is over. */
export function nextUp(i: Idea, f: Pick<Found, "abbr" | "seen">, games: Coming[], now: Date): { who: string; when: string; id: string; today: boolean } | null {
  const g = games.filter((x) => (x.home === f.abbr || x.away === f.abbr) && !(x.id in f.seen) && Date.parse(x.start) > +now - 3 * 3600_000 && ideaOn(nightOf(x.start), [i])).sort((a, b) => a.start.localeCompare(b.start))[0]; if (!g) return null;
  const tip = new Date(g.start), today = nightNow(tip) === nightNow(now);
  return { who: `${g.awayNick} at ${g.homeNick}`, when: +tip <= +now ? "on now" : `${today ? "today" : tip.toLocaleDateString("en-US", { weekday: "long", timeZone: "America/New_York" })}, ${tipET(g.start).replace(":00", "").replace(/ ET$/, "")}`, id: g.id, today };
}
export function ideaBody(w: Week, games: Coming[], now: Date): string {
  const { idea: i, found: f } = w, c = heroColors(f.team), t = ROWS[i.k], next = nextUp(i, f, games, now), span = `${spanOf(f.seasons, f.season)}, through ${day(f.through)}`;
  const row = ([a, b]: Two, n: number) => `<div class="w"><span>${t.names[n]}${f.worth ? `<small>${f.worth[n].toFixed(1)} points a shot</small>` : ""}</span><b>${a}${t.unit}</b><span>${b}${t.unit}</span></div>`;
  const count = `It happened in ${f.yes} of ${f.of} games.`, over = !next && dashed(nightNow(now)) >= later(i.week, 7);
  return `<div class="ih" style="background:${c.back};color:${c.ink}">${back("/news", "News")}<small>${IDEA}</small><h1>${typo(i.title)}</h1><div><p>${typo(i.under)}</p>${standing(f.pid, c.jersey, 170)}</div></div>
<p class="iw">${typo(i.why)}</p><h2 class="ib">${t.head}</h2>${typeof t.note === "string" ? `<p class="iq">${t.note}</p>` : tapNote(t.note[0], t.head, t.note[1])}<div class="w k"><span></span><span>With him</span><span>Without him</span></div>${f.rows.map(row).join("")}<p class="iq">${span}</p>
<section class="it"><h2>${over ? "What to watch for" : "Watch for it"}</h2>${next ? `<small>${next.today ? `<a href="/game/${next.id}">${typo(next.who)}</a>` : typo(next.who)}, ${next.when}</small>` : ""}<p>${typo(i.watch)}</p>${tapNote(count, "How a game is judged", `Only games where he played and sat long enough to compare, before the game was decided. ${span}.`)}</section>`;
}
const IDEA_CSS = `.ih{margin:calc(-16px - env(safe-area-inset-top)) -18px 0;padding:calc(12px + env(safe-area-inset-top)) 18px 0;overflow:hidden}.ih .back{color:inherit;margin-top:0}.ih small{display:block;font-size:16px;font-weight:600}.ih h1{font-size:28px;line-height:1.14;margin:4px 0 0;letter-spacing:-.03em;text-wrap:balance}.ih>div{display:flex;align-items:flex-end;gap:4px;margin-top:8px}.ih p{flex:1;align-self:flex-start;margin:0;padding:4px 0 20px;font-size:18px;font-weight:500;line-height:1.36;text-wrap:pretty}.ih svg.st{flex:none;margin-right:-14px;display:block}
.iw{font-size:18px;line-height:1.42;margin:20px 0 0;text-wrap:pretty}.ib{font-size:22px;margin:26px 0 6px}.w{display:grid;grid-template-columns:minmax(0,1fr) 84px 92px;align-items:center;min-height:52px;border-top:1px solid var(--line);font-size:18px}.w>:not(:first-child){text-align:center}.w>:first-child{line-height:1.22;padding:8px 0}.w small{display:block;font-size:14px;color:var(--mut);margin-top:2px}.w.k{border:0;min-height:30px;font-size:14px;color:var(--mut)}.w.k>:first-child{padding:0}.iq{font-size:14px;color:var(--mut);margin:8px 0 0}
.ib+.iq{margin:0 0 4px}.it{background:var(--pale);border-radius:18px;padding:16px 16px 10px;margin-top:24px}.it h2{font-size:22px;margin:0}.it p{font-size:18px;line-height:1.4;margin:8px 0 4px;text-wrap:pretty}.it small{font-size:14px;color:var(--mut);display:block;margin-top:2px}.it small a{color:inherit;text-decoration:none}`;
export const ideaHtml = (w: Week, games: Coming[], now: Date): Response => page(w.idea.title, `${nav("news")}${ideaBody(w, games, now)}`, { css: topColor(heroColors(w.found.team).back) + IDEA_CSS, about: w.idea.under });
/** /idea is this week's; /idea/2026-12-28 stays where it is. */
export async function ideaPage(env: Env, week?: string, now = new Date()): Promise<Response> {
  const i = week ? IDEAS.find((x) => x.week === week && x.week <= dashed(nightNow(now))) ?? null : ideaNow(now), [w, games] = await Promise.all([read(env, i), comingGames(env, now)]);
  return w ? ideaHtml(w, games, now) : emptyPage(IDEA, `${nav("news")}${back("/news", "News")}<h1>${IDEA}</h1><p class="sub">There isn’t one here. A new idea comes on Monday mornings.</p>${goRows(["/news", "News"])}`);
}

/**
 * On the page of any game his team plays that week, on the Game tab under the reasons: what to look for until the final, then whether it happened. Nothing when he isn't playing, and nothing between the buzzer and the play list.
 * `out`: he is out or doubtful tonight.
 */
export function ideaLine(w: Week | null | undefined, g: Pick<LiveGame, "id" | "state" | "period" | "home" | "away" | "players">, out = false): string {
  if (!w || ![String(g.home.id), String(g.away.id)].includes(w.found.team)) return "";
  const { idea: i, found: f } = w, s = f.seen[g.id], him = g.players.find((p) => p.id === i.espn), sat = g.state === "pre" ? out : g.period > 1 && !him?.min; if (sat || (g.state === "post" && s === undefined)) return "";
  const say = g.state !== "post" ? ["Watch for it", i.line, i.k === "mates" ? "Those are the worst shots, and his teammates take fewer with him." : "Opponents stay away from the rim with him on the floor."]
    : !s ? ["What we said to watch for", i.line, "Too few minutes with him or without him to tell."] : [happened(s) ? "Yes, it happened" : "It didn’t happen", happened(s) ? i.yes : i.no, i.k === "mates" ? `${s[1]}% of his teammates’ shots without him, ${s[0]}% with him` : `${s[1]} opponents’ shots there per 100 possessions without him, ${s[0]} with him`];
  return `<div class="sec">${say[0]}</div><div class="wi">${goFace(f.pid, poster({ pid: f.pid, team: f.team }, 48, true, true))}<a href="${href(i)}"><b>${typo(say[1])}</b><small>${typo(say[2])}</small></a></div>`;
}
export const LINE_CSS = `.wi{display:grid;grid-template-columns:48px minmax(0,1fr);gap:12px;align-items:center;min-height:64px;padding:8px 0}.wi a{color:inherit;text-decoration:none;-webkit-tap-highlight-color:transparent}.wi a:active{opacity:.55}.wi b{display:block;font-size:16px;line-height:1.3}.wi small{display:block;text-wrap:balance;font-size:14px;line-height:1.35;color:var(--mut);margin-top:2px}`;
