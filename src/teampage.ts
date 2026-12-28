/**
 * /team/<abbreviation>. The page's job: how good are they really right now, and what makes them that way. His pick "Poster" (Dec 28 2026).
 * The three places come from the rankings page's own saved list, the ten skills from `teamNumbers`, the stars and who is out from the stats database. $0, no model.
 * Five-man lineups are left out: a team's most used five has only about 200 possessions by New Year, which is noise.
 */
import { expertsSay, type Said } from "./expertsay";
import { boxGames, type BoxGame } from "./gamelog";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { availOf } from "./livepack";
import { caught } from "./log";
import { comingGames, nextFor } from "./nextgame";
import { playerHref } from "./links";
import { avg, clockCss, day, gameTable, ord, part, POSTER_CSS, POSTER_JS, saidHtml, statusOf, three, top, typo } from "./posterpage";
import { hasPoster, heroColors, standing } from "./playerart";
import { readRankings, type RankedTeam } from "./rankings";
import { nick } from "./rows";
import { shortNames } from "./shortnames";
import { todaysStars } from "./stars";
import { emptyPage, esc, nav, page } from "./ui";
import { placeOf, teamNumbers, type Counts, type TeamNums } from "../stats/src/teamnums";

export interface Man { espn: string; pid: number; name: string; short: string; min: number; pts: number; played: number; missed: number; status: { word: string; out: boolean } | null; part: string }
export interface TeamView {
  id: string; abbr: string; nick: string; record: string; rank: RankedTeam | null; next: { text: string; href: string | null } | null; games: BoxGame[];
  /** the roster's regulars, most minutes first */ men: Man[]; /** in the order src/stars.ts gives them */ stars: Man[]; places: Partial<Record<Skill, number>>; said: Said[];
}
/** What a team does well or badly, in a fan's words, and the other way around. How well opponents shoot threes is mostly luck, so it isn't here. */
const SKILLS = { otov: ["Forcing turnovers", "Forcing turnovers"], tov: ["Keeping the ball", "Turning it over"], othrees: ["Giving up few threes", "Giving up threes"], tp: ["Making threes", "Making threes"], rimpct: ["Finishing at the rim", "Finishing at the rim"], orimpct: ["Protecting the rim", "Protecting the rim"],
  oreb: ["Offensive rebounds", "Offensive rebounds"], dreb: ["Defensive rebounds", "Defensive rebounds"], ftr: ["Getting to the line", "Getting to the line"], oftr: ["Not fouling", "Fouling too much"] } as const satisfies Partial<Record<keyof TeamNums, readonly [string, string]>>;
type Skill = keyof typeof SKILLS;
/** Fewest games with and without a star before the two records stand side by side, and the least a teammate has to score without him to be named. */
const EACH = 5, SCORES = 8, GAMES = 10;

export async function teamView(env: Env, abbr: string, now = new Date()): Promise<TeamView | null> {
  const S = env.STATS_DB; if (!S || !/^[A-Z]{2,4}$/.test(abbr)) return null;
  const qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results, qs = async (sql: string, b: unknown[] = []) => (await S.prepare(sql).bind(...b).all<any>()).results, season = seasonOf(now);
  const [T, box, ranks, stars, roster, totals, coming] = await Promise.all([
    qs("SELECT espn_id id, name FROM teams WHERE abbr = ?", [abbr]), boxGames(qk, season, [abbr]), readRankings(env, now).catch(caught("team page rankings")), todaysStars(env, now).catch(caught("team page stars")),
    qs("SELECT p.player_id pid, p.espn_id espn, p.name, i.status, i.short_comment c, i.reported_at ra FROM players p JOIN teams t ON t.espn_id = p.team_espn_id LEFT JOIN injury_latest i ON i.player_id = p.player_id WHERE t.abbr = ? AND p.active = 1 AND p.espn_id IS NOT NULL", [abbr]),
    qs("SELECT t.abbr, l.split, l.vals FROM stat_latest l JOIN teams t ON t.team_id = l.entity_id WHERE l.source='pbpstats' AND l.dataset='team_totals' AND l.season=? AND l.phase='regular' AND l.entity_kind='team' AND l.split IN ('team','opponent')", [season]).catch(caught("team page skills")),
    comingGames(env, now).catch(caught("team page next game"))]);
  if (!T[0]) return null;
  const games = box.get(abbr)!, short = String(T[0].name).replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, ""), called = shortNames(roster.map((r) => r.name)), rank = ranks?.teams.find((t) => t.abbr === abbr) ?? null;
  const men: Man[] = roster.map((r) => {
    const L = games.flatMap((g) => { const l = g.lines.get(r.espn); return l ? [l] : []; }), missed = [...games].reverse().findIndex((g) => g.lines.has(r.espn));
    return { espn: r.espn, pid: r.pid, name: r.name, short: called.get(r.name) ?? r.name, played: L.length, missed: missed < 0 ? games.length : missed, min: L.length ? avg(L.map((l) => l.min)) : 0, pts: L.length ? avg(L.map((l) => l.pts)) : 0, status: r.status ? statusOf(availOf(String(r.status), String(r.c ?? ""), now, r.ra, missed < 0 ? games.length : missed), missed < 0 ? games.length : missed) : null, part: part(r.c) };
  }).sort((a, b) => b.min - a.min);
  const own = new Map<string, Counts>(), opp = new Map<string, Counts>(); for (const r of totals ?? []) (r.split === "team" ? own : opp).set(r.abbr, JSON.parse(r.vals));
  const N = new Map([...own].filter(([t]) => opp.has(t)).map(([t, v]) => [t, teamNumbers(v, opp.get(t)!)])), me = N.get(abbr), places: TeamView["places"] = {};
  if (me && N.size === 30 && me.games >= GAMES) for (const k of Object.keys(SKILLS) as Skill[]) places[k] = placeOf([...N.values()], me, k);
  const city = String(T[0].name).slice(0, -short.length - 1), key = String(T[0].name).toLowerCase();
  const said = await expertsSay(qk, { key, about: [short, nick({ short }), city, ...(abbr === "OKC" ? ["OKC"] : abbr === "PHI" ? ["Sixers"] : [])], team: true, names: men.map((m) => m.name) }, now).catch(caught("team page quotes"));
  const wins = games.filter((g) => g.us > g.them).length;
  return { id: String(T[0].id), abbr, nick: nick({ short }), record: rank?.record ?? `${wins}-${games.length - wins}`, rank, next: nextFor(coming ?? [], abbr, now, new Set(games.map((g) => g.id))), games, men,
    stars: (stars?.teams[String(T[0].id)] ?? []).flatMap((s) => men.find((m) => m.pid === s.pid) ?? []), places, said: said ?? [] };
}

const w0 = Math.round, record = (G: BoxGame[]) => `${G.filter((g) => g.us > g.them).length}-${G.filter((g) => g.us < g.them).length}`;
/** The record without a star and with him, and who scores more when he sits. The biggest star who is out goes first, then one who has missed enough games. Records only, never his worth: the gap is mostly noise at this size. */
export function without(v: Pick<TeamView, "stars" | "men" | "games">): { title: string; line: string } | null {
  const fits = v.stars.filter((s) => s.played >= EACH && v.games.length - s.played >= EACH), s = fits.find((x) => x.status?.out) ?? fits[0]; if (!s) return null;
  const on = v.games.filter((g) => g.lines.has(s.espn)), off = v.games.filter((g) => !g.lines.has(s.espn)), pts = (G: BoxGame[], m: Man) => { const l = G.flatMap((g) => g.lines.get(m.espn)?.pts ?? []); return { n: l.length, p: l.length ? w0(avg(l)) : 0 }; };
  const up = v.men.filter((m) => m !== s).map((m) => ({ m, a: pts(on, m), b: pts(off, m) })).filter((x) => x.a.n >= EACH && x.b.n >= EACH && x.b.p >= SCORES && x.b.p - x.a.p >= 2).sort((x, y) => y.b.p - y.a.p - (x.b.p - x.a.p) || y.b.p - x.b.p).slice(0, 2);
  return { title: `${record(off)} without ${s.short}, ${record(on)} with him`, line: up.length ? `${up.map((x, i) => (i ? `${x.m.short} ${x.b.p}, up from ${x.a.p}` : `${x.m.short} scores ${x.b.p} a game without him, up from ${x.a.p}`)).join(". ")}.` : "" };
}
function skillsHtml(places: TeamView["places"]): string {
  const r = (Object.keys(places) as Skill[]).map((k) => ({ k, p: places[k]! })).sort((a, b) => a.p - b.p); if (r.length < 6) return "";
  const col = (h: string, x: typeof r, i: 0 | 1) => `<div><h2>${h}</h2>${x.map((y) => `<p>${SKILLS[y.k][i]} <b>${ord(y.p)}</b></p>`).join("")}</div>`;
  return `<div class="gb">${col("Best at", r.slice(0, 3), 0)}${col("Worst at", r.slice(-3).reverse(), 1)}</div>`;
}
const said1 = (m: Man) => (m.status ? `${m.status.word}${m.part && m.status.word !== "Out last game" ? `, ${m.part}` : ""}` : m.played ? `${w0(m.pts)} points` : "");
const DRAWN = { 1: 200, 2: 160, 3: 128, 4: 104 } as const;
export function renderTeam(v: TeamView): string {
  const c = heroColors(v.id), faces = v.stars.filter((s) => hasPoster(s.pid)).slice(0, 4), size = DRAWN[faces.length as 1 | 2 | 3 | 4], r = v.rank, w = without(v);
  const art = faces.length ? `<div class="trio" style="grid-template-columns:repeat(${faces.length},minmax(0,1fr));background:linear-gradient(transparent ${size}px,#fff ${size}px)">${faces.map((m) => `<a href="${playerHref(m.espn)}">${standing(m.pid, c.jersey, size, !!m.status?.out)}<b>${typo(m.short)}</b><span>${esc(said1(m))}</span></a>`).join("")}</div>` : "";
  const next = v.next ? (v.next.href ? `<a href="${v.next.href}">${typo(v.next.text)}</a>` : typo(v.next.text)) : "", five = v.games.slice(-5).reverse(), men = v.men.filter((m) => m.played >= Math.min(3, v.games.length) && m.played).slice(0, 10);
  const places = r ? three([[ord(r.place), "overall", `${ord(r.byRecord)} by record`], ...(r.off && r.def ? ([[ord(r.off), "offense", "of 30"], [ord(r.def), "defense", "of 30"]] as [string, string, string][]) : [])]) : "";
  return `${top({ team: v.id, title: [v.nick], name: v.nick, right: v.record, under: `${esc(v.record)}${next ? `<br>${next}` : ""}`, art, cls: "tm", href: "/rankings" })}
${places}${w ? `<h2>${typo(w.title)}</h2>${w.line ? `<p>${typo(w.line)}</p>` : ""}` : ""}${skillsHtml(v.places)}
${gameTable(five, ["Score"], (g) => day(g.night), (g) => [`${g.us > g.them ? "<b>W</b>" : "L"} ${g.us}-${g.them}`])}
${men.length ? `<table class="gt men"><tr><th scope="col"><h2>Who plays</h2></th><th scope="col" class="n">Min</th><th scope="col" class="n">Pts</th></tr>${men.map((m) => `<tr><td><a href="${playerHref(m.espn)}">${typo(m.name)}${m.status ? ` <em>${m.status.word}</em>` : ""}</a></td><td class="n">${w0(m.min)}</td><td class="n">${w0(m.pts)}</td></tr>`).join("")}</table>` : ""}${saidHtml(v.said)}`;
}
const CSS = `.hero.tm{height:auto}.trio{display:grid;margin:14px -18px 0;padding:0 6px;position:relative;z-index:1}.trio a{display:block;min-width:0;text-align:center;text-decoration:none;color:var(--fg);padding-bottom:4px}.trio a:active{opacity:.6}.trio .st{margin:0 auto;max-width:none}.trio b{display:block;font-size:16px;line-height:1.25;margin-top:9px}.trio span{display:block;font-size:14px;line-height:1.3;color:var(--mut)}
.gb{display:grid;grid-template-columns:1fr 1fr;gap:0 22px;margin-top:26px}.gb h2{margin:0 0 4px}.gb p{display:flex;justify-content:space-between;gap:8px;margin:0;padding:9px 0;border-top:1px solid var(--line);font-size:15px;line-height:1.3}
@media(max-width:350px){.gb{gap:0 14px}}`;
export const teamHtml = (v: TeamView): Response => page(v.nick, `${nav("none")}${renderTeam(v)}`, { css: POSTER_CSS + CSS + clockCss(v.id), script: POSTER_JS });
export async function teamPage(env: Env, abbr: string, now = new Date()): Promise<Response> {
  const v = await teamView(env, abbr.toUpperCase(), now);
  return v ? teamHtml(v) : emptyPage("Not found", `${nav("none")}<h1>There’s no such team</h1><p class="sub">Pick one from the <a href="/rankings">team rankings</a>.</p>`);
}
