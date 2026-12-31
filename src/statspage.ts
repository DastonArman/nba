/**
 * /stats, the fourth tab. Daston, Dec 28 2026: looking up "a team or player or across the league" that you already have in mind "should probably become its own tab", and "Games tab can then stay about games".
 * It opens on tiles, one for each view, and each view is a page of its own (his pick "1. Tiles", Dec 29 2026, over one long page and a menu). He turned down more buttons on top: it should "open up and show more different views of data or
 * different things we make over time without having to shove it into the very top selector". A NEW VIEW IS ONE MORE TILE in `statsHtml` and an address under /stats, never a button. They are "buttons to select to go enter a page that you're
 * probably looking for", with "a little preview" (his words, after the first drawing "looks like a refrigerator"): a name and ONE picture, no rows of numbers and no outlines. Team rankings and Best players are the main ones, large and stacked ("I do kind of want the main
 * ones maybe to be more prominent"); every other view is a small tile with a picture that belongs only to it. His picks: the map for the teams, a trophy for the awards (never the graph), a shaded and an unshaded player for With and without. A new view's picture is his to pick.
 * A tile works nothing out. Best players stays the list of the best ("the players one needs to be about the top players").
 * The job: get to any team's or player's page in a tap or a few letters, or see how the league stands. His picks (Dec 29 2026): versions "2+3" of the mocks as one page, each team with its places on
 * offense and defense, and the name "Stats".
 *
 * How it stays apart from Ask: a name here opens a page at once and nothing is written back. The box is one line with a magnifying glass; Ask keeps its large typing area and its arrow.
 * The map puts every team at its real points per 100 possessions, a point the same distance both ways, so the dots never move: only the letters beside them do (`mapSpots`).
 * Nothing is worked out when the page opens: the teams are the saved rankings (src/rankings.ts), the names and the best players are saved once an hour (`peopleTick`). $0: database reads.
 */
import { readLeague } from "./chapters";
import { CHAPTERS } from "./chapterspage";
import { AWARD_CSS, awardList, readAwards, type Awards } from "./awards";
import { readTeams, teamPosters } from "./awardteams";
import { MARK_CSS, placeMark, STRIP_WIDTHS, textWidth, valueMark } from "./charts";
import { readable } from "./gameline";
import { readStories, type Stories } from "./pairstories";
import { readChanged, type Changed } from "./changed";
import { readRim, type Rim } from "./rim";
import { readYoung, type Young } from "./young";
import { regularMinutes } from "../stats/src/seasonmarks";
import type { Env } from "./ingest";
import { findBar, findBox, FIND_BOX_CSS, FIND_JS, LIST_FIND_CSS, LIST_FIND_JS, plainKey } from "./listfind";
import { playerHref, teamHref } from "./links";
import { seasonOf } from "./live";
import { poster } from "./playerart";
import { SORTED, METRIC } from "./statnames";
import { STORY_PAGE_CSS } from "./changetable";
import { yearsOld } from "./insights";
import { caught } from "./log";
import { bestStories, playerStories, TOLD_V, type BestStory } from "./playerstories";
import { day, readRankings, type RankedTeam } from "./rankings";
import { RANK_CSS, RANK_JS, rankLists } from "./ranklists";
import { shortName, shortNames } from "./shortnames";
import { STYLES, readStyles } from "./stylespage";
import type { Styles } from "./styles";
import { readNow, type TeamsNow } from "./teamsnow";
import { readTitleOdds, type TitleOdds } from "./titleodds";
import { back, emptyPage, esc, goRows, ICON, nav, opens, page, tapNote, topLine } from "./ui";

const KEY = "stats:people", PEOPLE_V = 3, HOUR = 3600_000;
/**
 * The list of players: everyone with regular minutes (`regularMinutes`, the rule his own page follows: one good week is not a season), with EPM overall and at both ends, like the table on Dunks & Threes ("a very, very valuable look for me").
 * This many are drawn at first and the rest come by themselves while scrolling, already in the page. Never a button: "look what Instagram does. It doesn't make you hit a button to load more stuff" (Daston, Dec 29 2026).
 */
export const TOP = 25;

type Three = [all: number, off: number, def: number];
export interface Best { pid: number; espn: string; name: string; abbr: string; team: string; /** points he adds per 100 possessions (EPM, Dunks & Threes): overall, offense, defense */ epm: Three; /** his places among everyone with the minutes, the same as on his own page */ place: Three }
export interface People { v: number; at: string; season: string; /** the day the points-added numbers are from */ asOf: string | null; teams: [abbr: string, name: string][]; players: [espn: string, name: string, abbr: string][]; best: Best[]; /** how many players had the minutes */ of: number; /** the stories over the list (src/playerstories.ts), and the version of their rules */ told?: { v: number; list: BestStory[] } }

export async function buildPeople(env: Env, now: Date): Promise<People> {
  const season = seasonOf(now), all = async (sql: string, ...b: unknown[]) => (await env.STATS_DB!.prepare(sql).bind(...b).all<any>()).results;
  const [teams, players, vals, snap, marks] = await Promise.all([
    all("SELECT espn_id id, abbr, name FROM teams"),
    all("SELECT player_id pid, name, espn_id espn, team_espn_id team, birth_date born FROM players WHERE active = 1 AND team_espn_id IS NOT NULL AND espn_id IS NOT NULL ORDER BY name"),
    all("SELECT entity_id pid, source, json_extract(vals,'$.tot') tot, json_extract(vals,'$.off') off, json_extract(vals,'$.def') def, json_extract(vals,'$.Minutes') min, json_extract(vals,'$.GamesPlayed') gp FROM stat_latest WHERE entity_kind = 'player' AND season = ? AND phase = 'regular' AND ((source = 'dunksandthrees' AND dataset = 'epm') OR (source = 'pbpstats' AND dataset = 'totals' AND split = 'player'))", season),
    all("SELECT MAX(source_as_of) a FROM snapshots WHERE source = 'dunksandthrees' AND dataset = 'epm' AND season = ? AND status = 'ok'", season),
    all("SELECT m.player_id pid, json_extract(m.data,'$.s.pts[0]') pts, json_extract(m.data,'$.s.pts[1]') pct, NOT EXISTS (SELECT 1 FROM season_marks b WHERE b.player_id = m.player_id AND b.season < m.season) rookie FROM season_marks m WHERE m.season = ? AND m.player_id > 0", season).catch((e) => { caught("best players stories")(e); return []; }),
  ]);
  const abbr = new Map(teams.map((t) => [String(t.id), t.abbr as string])), epm = new Map<number, Three>(), min = new Map<number, number>(), played: number[] = [];
  for (const v of vals) if (v.source === "pbpstats") { min.set(v.pid, Number(v.min) || 0); if (Number(v.gp) > 0) played.push(Number(v.gp)); } else if ([v.tot, v.off, v.def].every((x) => typeof x === "number" && Number.isFinite(x))) epm.set(v.pid, [v.tot, v.off, v.def]);
  const on = players.filter((p) => abbr.has(String(p.team))), floor = regularMinutes(played), can = new Set([...epm.keys()].filter((id) => played.length > 0 && (min.get(id) ?? 0) >= floor)), every = [...can].map((id) => epm.get(id)!);
  const best = on.filter((p) => can.has(p.pid)).sort((a, b) => epm.get(b.pid)![0] - epm.get(a.pid)![0]).map((p) => ({ pid: p.pid as number, espn: String(p.espn), name: p.name as string, abbr: abbr.get(String(p.team))!, team: String(p.team), epm: epm.get(p.pid)!.map((x) => Math.round(x * 10) / 10) as Three, place: epm.get(p.pid)!.map((x, i) => 1 + every.filter((e) => e[i] > x).length) as Three }));
  const born = new Map(on.map((p) => [p.pid, p.born])), mark = new Map(marks.map((m) => [m.pid, m]));
  const told = playerStories(best.map((b) => { const m = mark.get(b.pid); return { ...b, age: yearsOld(born.get(b.pid), now), pts: m?.pts ?? null, pct: m?.pct ?? null, rookie: !!m?.rookie }; }), can.size);
  return { told: { v: TOLD_V, list: told }, v: PEOPLE_V, at: now.toISOString(), season, asOf: snap[0]?.a?.slice(0, 10) ?? null, teams: teams.map((t) => [t.abbr, t.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1])), players: on.map((p) => [String(p.espn), p.name, abbr.get(String(p.team))!] as [string, string, string]), best, of: can.size };
}
const savedPeople = async (env: Env): Promise<People | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); const p = r ? (JSON.parse(r.value) as People) : null; return p && p.v >= 2 ? p : null; };
/** Cron: once an hour, and at once when nothing is saved yet. A trade or a signing is on the page within the hour. */
export async function peopleTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 10 !== 3 || !env.STATS_DB) return false;
  const old = await savedPeople(env); if (old?.v === PEOPLE_V && old.told?.v === TOLD_V && old.season === seasonOf(now) && +now - Date.parse(old.at) < HOUR - 60_000) return false;
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify(await buildPeople(env, now))).run();
  return true;
}
/** A list saved by an older version still finds names; its players wait for the next save, minutes later. */
export const readPeople = async (env: Env, now = new Date()): Promise<People | null> => { const p = await savedPeople(env); return p && p.season === seasonOf(now) ? (p.v === PEOPLE_V ? p : { ...p, best: [] }) : null; };

// ---------- the map ----------
const R = 6, /** the ring around the picked team, its line included: letters start outside it */ RING = 9, EDGE_X = 22, EDGE_Y = 24, FONT = 14, TALL = 12, WORDS = ["Better defense ↑", "Good at both", "Bad at both", "Better offense →"];
export interface Spot { abbr: string; /** the dot, at the team's real numbers */ x: number; y: number; /** top left corner of its letters */ lx: number; ly: number; w: number; /** the letters stand off the dot, joined by a line */ lead: boolean }
export interface MapSpots { W: number; H: number; /** px for one point per 100 possessions, the same both ways */ k: number; avg: { x: number; y: number }; grid: { x: number[]; y: number[] }; spots: Spot[]; /** letters that cover other letters, and letters that cover another team's dot: both 0 when the map is right */ bad: [letters: number, dots: number] }
type Box = { x: number; y: number; w: number; h: number };
const over = (a: Box, b: Box, m: number) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + m) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + m);
/**
 * Where everything on the map goes at one width. A dot is never moved: more offense is further right, better defense (fewer points allowed) further up, and a point is the same distance both ways.
 * Each team's letters try every spot around its dot, nearest first, and settle where they cover no other letters, no other dot and none of the four corner words.
 */
export function mapSpots(teams: { abbr: string; o: number; d: number }[], W: number): MapSpots {
  const os = teams.map((t) => t.o), ds = teams.map((t) => t.d), o0 = Math.min(...os), d0 = Math.min(...ds), k = (W - 2 * EDGE_X) / Math.max(1, Math.max(...os) - o0), H = 2 * EDGE_Y + (Math.max(...ds) - d0) * k;
  const X = (o: number) => EDGE_X + (o - o0) * k, Y = (d: number) => EDGE_Y + (d - d0) * k, mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const P = teams.map((t) => {
    const x = X(t.o), y = Y(t.d), w = textWidth(t.abbr, FONT, 700), opts: (Box & { d: number; cost: number })[] = [];
    for (const d of [0, 5, 11, 18, 26]) for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; opts.push({ x: x + Math.cos(a) * (RING + 3 + d + w / 2) - w / 2, y: y + Math.sin(a) * (R + 8 + d * 0.8) - TALL / 2, w, h: TALL, d, cost: d * 1.6 + (i % 8 ? (i % 4 ? 1.5 : 0.8) : 0) }); }
    return { abbr: t.abbr, x, y, w, opts, i: 0 };
  });
  const words: Box[] = WORDS.map((s, i) => { const w = textWidth(s, FONT) + 6; return { x: i % 2 ? W - w : 0, y: i < 2 ? 0 : H - 17, w, h: 17 }; }), dot = (p: { x: number; y: number }): Box => ({ x: p.x - R, y: p.y - R, w: 2 * R, h: 2 * R });
  const cost = (p: (typeof P)[0], j: number) => {
    const b = p.opts[j]; let c = b.cost + (b.x < 0 || b.x + b.w > W || b.y < 0 || b.y + b.h > H ? 900 : 0);
    for (const w of words) c += over(b, w, 2) * 20;
    for (const q of P) if (q !== p) { if (over(b, dot(q), 1) > 0) c += 200; if (over(b, q.opts[q.i], 2) > 0) c += 240; }
    return c;
  };
  for (let n = 0; n < 80; n++) { let moved = false; for (const p of P) { let bi = p.i, bc = cost(p, p.i); p.opts.forEach((_, j) => { const c = cost(p, j); if (c < bc - 1e-6) { bc = c; bi = j; } }); if (bi !== p.i) { p.i = bi; moved = true; } } if (!moved) break; }
  let letters = 0, dots = 0;
  for (const p of P) for (const q of P) if (p !== q) { if (p.abbr < q.abbr && over(p.opts[p.i], q.opts[q.i], 0) > 0) letters++; if (over(p.opts[p.i], dot(q), 0) > 0) dots++; }
  const step = (lo: number, hi: number) => { const out: number[] = []; for (let v = Math.ceil(lo / 5) * 5; v <= hi; v += 5) out.push(v); return out; };
  return { W, H, k, avg: { x: X(mean(os)), y: Y(mean(ds)) }, grid: { x: step(o0 - EDGE_X / k, o0 + (W - EDGE_X) / k).map(X), y: step(d0 - EDGE_Y / k, d0 + (H - EDGE_Y) / k).map(Y) }, spots: P.map((p) => { const b = p.opts[p.i]; return { abbr: p.abbr, x: p.x, y: p.y, lx: b.x, ly: b.y, w: p.w, lead: b.d > 0 }; }), bad: [letters, dots] };
}
type Mapped = RankedTeam & { off: number; def: number; o: number; d: number };
const f1 = (n: number) => n.toFixed(1);
function drawMap(T: Mapped[], W: number, first: string): string {
  const m = mapSpots(T, W), color = new Map(T.map((t) => [t.abbr, readable(t.color)]));
  const lines = m.grid.x.map((x) => `<line class="gr" x1="${f1(x)}" x2="${f1(x)}" y2="${f1(m.H)}"/>`).join("") + m.grid.y.map((y) => `<line class="gr" y1="${f1(y)}" y2="${f1(y)}" x2="${W}"/>`).join("") + `<line class="av" x1="${f1(m.avg.x)}" x2="${f1(m.avg.x)}" y2="${f1(m.H)}"/><line class="av" y1="${f1(m.avg.y)}" y2="${f1(m.avg.y)}" x2="${W}"/>`;
  const words = `<text y="12">${WORDS[0]}</text><text x="${W}" y="12" text-anchor="end">${WORDS[1]}</text><text y="${f1(m.H - 4)}">${WORDS[2]}</text><text x="${W}" y="${f1(m.H - 4)}" text-anchor="end">${WORDS[3]}</text>`;
  const leads = m.spots.filter((s) => s.lead).map((s) => `<line class="ld" x1="${f1(s.x)}" y1="${f1(s.y)}" x2="${f1(s.lx + s.w / 2)}" y2="${f1(s.ly + TALL / 2)}"/>`).join("");
  const dots = m.spots.map((s) => `<g data-a="${esc(s.abbr)}"${s.abbr === first ? ' class="on"' : ""}><circle class="rg" cx="${f1(s.x)}" cy="${f1(s.y)}" r="${RING - 1}"/><circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="${R}" fill="${color.get(s.abbr)}"/></g>`).join("");
  const names = m.spots.map((s) => `<text class="n" x="${f1(s.lx)}" y="${f1(s.ly + 11)}">${esc(s.abbr)}</text>`).join("");
  return `<svg viewBox="0 0 ${W} ${f1(m.H)}" role="img" aria-label="Every team by points scored and allowed per 100 possessions">${lines}${words}${leads}${dots}${names}</svg>`;
}
const MAP_CSS = `.mp{container-type:inline-size;max-width:560px;cursor:pointer;touch-action:manipulation}.mp svg{display:none;width:100%;overflow:visible}.mp text{font:400 ${FONT}px Wix,system-ui,sans-serif;fill:var(--mut)}.mp .n{font-weight:700;fill:var(--fg);letter-spacing:-.02em;paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}.mp .gr{stroke:#eceff3}.mp .av{stroke:#9aa3b0;stroke-width:1.5}.mp .ld{stroke:#9aa3b0}.mp g circle{stroke:#fff;stroke-width:1.5}.mp .rg{fill:none;stroke:var(--fg);stroke-width:2;display:none}.mp g.on .rg{display:block}
${STRIP_WIDTHS.map((w, i) => `@container ${i ? `(min-width:${w}px)` : ""}${i && STRIP_WIDTHS[i + 1] ? " and " : ""}${STRIP_WIDTHS[i + 1] ? `(max-width:${STRIP_WIDTHS[i + 1] - 0.01}px)` : ""}{.mp svg:nth-child(${i + 1}){display:block}}`).join("")}`;

// ---------- the page ----------
const dotOf = (color: string) => `<i class="td" style="background:${esc(color)}"></i>`;
const signed = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
/** What the line over the map says about one team. */
const readOf = (t: Mapped) => `<a href="${teamHref(t.abbr)}"><b>${esc(t.name)}</b></a><span>${placeMark(t.off)} offense ${placeMark(t.def)} defense</span>`;
const nickOf = (full: string) => (/Trail Blazers$/.test(full) ? "Trail Blazers" : full.split(" ").pop()!);

function teamsPart(d: Awaited<ReturnType<typeof readRankings>>, now: TeamsNow | null, odds: TitleOdds | null): { html: string; reads: Record<string, string> } {
  if (!d?.teams.length) return { html: `<p>No rankings yet. They start once every team has played ten games, and fill in by themselves.</p>`, reads: {} };
  const T = d.teams.filter((t): t is Mapped => t.off !== null && t.def !== null && typeof t.o === "number" && typeof t.d === "number"), whole = T.length === 30;
  const reads = whole ? Object.fromEntries(T.map((t) => [t.abbr, readOf(t)])) : {};
  const map = whole ? `<p class="ms" id="ms" aria-live="polite">${readOf(T[0])}</p><div class="mp" id="mp">${STRIP_WIDTHS.map((w) => drawMap(T, w, T[0].abbr)).join("")}</div><div class="mk">${tapNote(`Points per 100 possessions${d.statsAsOf ? `, through ${day(new Date(Date.parse(d.statsAsOf) - 86400_000).toISOString().slice(0, 10))}` : ""}`, "The map", "A square is 5 points each way. Tap a team to read its numbers.")}</div>` : "";
  return { reads, html: map + rankLists(d, now, odds) };
}
function playersPart(p: People | null, teamOf: (abbr: string) => { name: string; color: string }): string {
  if (!p?.best.length) return `<p>The list of the best players isn’t ready yet. It fills in by itself.</p>`;
  const short = shortNames(p.best.map((b) => b.name)), full = new Map(p.teams), keyOf = (name: string, abbr: string) => { const s = short.get(name) ?? shortName(name); return esc(plainKey(`${name} ${s === name ? "" : s} ${full.get(abbr) ?? ""} ${teamOf(abbr).name} ${abbr}`).replace(/\s+/g, " ")); };
  const row = (b: Best) => { const t = teamOf(b.abbr), nick = short.get(b.name) ?? b.name; return `<li data-o="${b.place}" data-t="${esc(b.abbr)}" data-k="${keyOf(b.name, b.abbr)}"><a href="${playerHref(b.espn)}"><i class="rk">${b.place[0]}</i>${poster({ pid: b.pid, team: b.team }, 36, true, true)}<span><b>${esc(nick)}</b><small>${dotOf(t.color)}${esc(t.name)}</small></span>${b.epm.map((v, i) => valueMark(signed(v), b.place[i], p.of)).join("")}</a></li>`; };
  // someone typed who isn't in the list: he is on a roster but hasn't played enough. He gets a line that says so and opens his page, instead of "nobody"
  const ranked = new Set(p.best.map((b) => b.espn)), rest = p.players.filter(([espn]) => !ranked.has(espn)).map(([espn, name, abbr]) => { const t = teamOf(abbr); return `<li data-t="${esc(abbr)}" data-k="${keyOf(name, abbr)}"><a href="${playerHref(espn)}"><i class="rk"></i><span><b>${esc(name)}</b><small>${dotOf(t.color)}${esc(t.name)}</small></span><small class="few">Too few minutes</small></a></li>`; }).join("");
  const told = bestStories(p.told?.list ?? []);
  return `${told && `<p class="sub">So far this season. Players with regular minutes.</p>${told}<h2 class="t2">Every player</h2>`}${findBar(p.teams.map(([abbr]) => ({ abbr, ...teamOf(abbr) })))}<p class="sub bh">${opens("mw", "EPM", METRIC.epm[0], `<p>${esc(METRIC.epm[1])}</p><p>${esc(METRIC.oepm[0])} counts only offense, ${esc(METRIC.depm[0])} only defense.</p><p>Orange is high among players with regular minutes, blue is low.</p>`)} from <a href="https://dunksandthrees.com/epm">Dunks &amp; Threes</a>${p.asOf ? `, ${day(p.asOf)}` : ""}</p>
<div class="bs" id="bs" role="group" aria-label="Sort by">${(["epm", "oepm", "depm"] as const).map((k, i) => `<button type="button" aria-pressed="${!i}" data-w="${esc(SORTED[k])}">${METRIC[k][0]}</button>`).join("")}</div><p class="bw" id="bw" aria-live="polite">${esc(SORTED.epm)}</p>
<ol class="bps" id="bp">${p.best.slice(0, TOP).map(row).join("")}</ol><template id="bt">${p.best.slice(TOP).map(row).join("")}</template><template id="bn">${rest}</template><p id="bz" aria-live="polite" hidden>Nobody by that name. Try a last name.</p><i id="be"></i>`;
}

const DOT_CSS = `.td{width:11px;height:11px;border-radius:6px;flex:none;display:inline-block;margin-right:8px}`;
const FRONT_CSS = `h1{margin-bottom:12px}#sb[hidden],.fr[hidden]{display:none}
${FIND_BOX_CSS}
.fr{margin-top:6px;min-height:60vh}.fr a{display:flex;align-items:center;min-height:52px;border-bottom:1px solid var(--line);text-decoration:none;font-size:18px;font-weight:600}.fr a:active{opacity:.55}.fr small{margin-left:auto;padding-left:10px;font-weight:400;font-size:14px;color:var(--mut);white-space:nowrap}.fr p{color:var(--mut);margin:14px 0}
${DOT_CSS}
.tm,.tl{box-sizing:border-box;border-radius:18px;background:var(--pale);text-decoration:none;touch-action:manipulation}.tm:active,.tl:active{opacity:.55}.tm h2,.tl h2{margin:0}
.tm{display:flex;align-items:center;gap:8px;height:124px;margin-top:10px;padding:0 16px}.tm:first-child{margin-top:14px}.tm>span:first-child{flex:1;min-width:0}.tm p{margin:2px 0 0;max-width:140px;font-size:14px;line-height:1.3;color:var(--mut)}.tm>svg{flex:none}
.gd{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;margin-top:10px}.tl{display:flex;flex-direction:column;height:112px;padding:12px 14px 14px;overflow:hidden}.tl h2{font-size:16px;font-weight:600;line-height:22px;white-space:nowrap}.tl>span{flex:1;display:flex;align-items:flex-end;justify-content:center}
.gf{display:flex;align-items:flex-end}.gf svg{position:relative;box-shadow:0 0 0 2px var(--pale);border-radius:50%}.gf svg+svg{margin-left:-11px}.fs{display:flex;flex:none}.fs svg{position:relative;box-shadow:0 0 0 2px var(--pale)}.tm .fs svg{width:64px;height:64px}.tm .fs svg+svg{margin-left:-15px}.fs svg:nth-child(1){z-index:3}.fs svg:nth-child(2){z-index:2}.tl .fs svg{width:54px;height:54px}.tl .fs svg+svg{margin-left:-5px;opacity:.32}
@media(max-width:374px){.tl{padding:12px 12px 14px}.tl h2{letter-spacing:-.045em}.tm .fs svg{width:49px;height:49px}.tm .fs svg+svg{margin-left:-11px}}`;
const VIEW_CSS = `${DOT_CSS}
${MARK_CSS}
.ms{margin:0 0 8px;min-height:56px}.ms a{display:inline-block;text-decoration:none;font-size:18px;line-height:26px}.ms a b:after{content:" ›";color:var(--mut);font-weight:400}.ms span{display:block;white-space:nowrap;color:var(--mut);font-size:16px}.ms .pl{margin:0 4px 0 8px}.ms span .pl:first-child{margin-left:0}.mk{margin:2px 0 0}
.hr{display:flex;align-items:baseline;gap:10px;margin:28px 0 6px}.hr h2{margin:0}.hr span{color:var(--mut);font-size:16px}
.ft{margin-top:6px}.bh{font-size:14px;margin:0 0 6px}
.bps a:active{opacity:.55}.bps{list-style:none;margin:0;padding:0}.bps li{border-top:1px solid var(--line)}.bps a{display:flex;align-items:center;gap:10px;min-height:58px;text-decoration:none}.bps span{flex:1;min-width:0}.bps span b{font-size:18px;font-weight:600;display:block;line-height:1.25}.bps small{display:flex;align-items:center;font-size:14px;color:var(--mut)}.bps small .td{width:9px;height:9px;margin-right:6px}.bps em{font-style:normal;font-size:18px;font-weight:600;font-variant-numeric:tabular-nums}
.bps a{gap:7px}.rk{font-style:normal;flex:none;min-width:30px;white-space:nowrap;letter-spacing:-.03em;color:var(--mut);font-size:16px;font-weight:600;font-variant-numeric:tabular-nums}.bps a>em{flex:none;width:46px;box-sizing:border-box;padding:6px 0;border-radius:7px;text-align:center;font-size:16px;font-weight:700;line-height:1.1}.bps a>em+em{margin-left:-3px}
.bs{display:flex;justify-content:flex-end}main .bw{font-size:14px;line-height:1.4;min-height:40px;margin:0 0 8px}.mw{all:unset;cursor:pointer;color:var(--fg);font-weight:600;padding:12px 6px 12px 0;margin:-12px -6px -12px 0}.mw:active{opacity:.55}.mw:focus-visible{outline:2px solid var(--fg)}.bs button{all:unset;box-sizing:border-box;width:50px;height:44px;line-height:1.2;text-align:center;font-size:14px;color:var(--mut);cursor:pointer;touch-action:manipulation}.bs button:first-child{width:58px}.bs{margin-right:-2px}.bs button[aria-pressed=true]{color:var(--fg);font-weight:700;text-decoration:underline;text-underline-offset:4px}.bs button:focus-visible{outline:2px solid var(--fg)}@media(max-width:359px){.bps svg{display:none}}#be{display:block;height:1px}.bh a{color:inherit}
${MAP_CSS}${RANK_CSS}`;

/** A list of three is as tall as a list of 255 to the page, so nothing jumps while someone types. */
const PLAYERS_CSS = `main .sub.bh{margin:0 0 6px}.bps{min-height:100vh}.bps:empty{display:none}#bz{color:var(--mut);margin:0;padding:14px 0 100vh;border-top:1px solid var(--line)}#bz[hidden]{display:none}.few{white-space:nowrap}.bps a{padding:5px 0;box-sizing:border-box}`;

/** Every listener is on something the page owns, so leaving the page ends it (src/app.ts). A tap moves nothing: the switch, the box and the line over the map all keep their place. */
const findJs = (find: [key: string, name: string, under: string, color: string, href: string][]) => `{const F=${JSON.stringify(find)},$=i=>document.getElementById(i),q=$("fq"),r=$("fr"),b=$("sb");
const E=s=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const look=()=>{const t=q.value.trim().toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f.'’]/g,"");r.hidden=!t;b.hidden=!!t;if(!t)return;const m=[];for(const f of F)if((" "+f[0]).includes(" "+t)){m.push(f);if(m.length>7)break}
r.innerHTML=m.length?m.map(f=>'<a href="'+f[4]+'"><i class="td" style="background:'+f[3]+'"></i>'+E(f[1])+"<small>"+E(f[2])+"</small></a>").join(""):"<p>Nobody by that name. Try a last name.</p>"};
${FIND_JS}box(q,look)}`;
/** The list, its order and what is asked for. The numbers beside the names stay each man's place in the league, however few lines are left. */
const PLAYERS_JS = `{const $=i=>document.getElementById(i);const bp=$("bp");if(bp){const A=[...bp.children,...$("bt").content.children],N=[...$("bn").content.children],be=$("be"),bz=$("bz"),bs=[...$("bs").children];let L=A,O=A,n=bp.children.length;const io=new IntersectionObserver(e=>{if(!e.at(-1).isIntersecting||n>=L.length)return;bp.append(...L.slice(n,n+${TOP}));n+=${TOP};io.unobserve(be);io.observe(be)},{rootMargin:"0px 0px 1600px"});io.observe(be);
const redraw=()=>{L=O.filter(narrow);if(typed)L.push(...N.filter(narrow));bz.hidden=!!L.length;bz.textContent=team?"Nobody by that name on this team. Try all teams.":"Nobody by that name. Try a last name.";n=${TOP};bp.replaceChildren(...L.slice(0,n));io.unobserve(be);io.observe(be)};
bs.forEach((x,i)=>x.addEventListener("click",()=>{bs.forEach((y,j)=>y.setAttribute("aria-pressed",String(i===j)));$("bw").textContent=x.dataset.w;const at=r=>+r.dataset.o.split(",")[i];O=A.slice().sort((a,b)=>at(a)-at(b));for(const r of A)r.querySelector(".rk").textContent=r.dataset.o.split(",")[i];redraw()}));
${LIST_FIND_JS}}}`;
const mapJs = (reads: Record<string, string>) => `{const S=${JSON.stringify(reads)},$=i=>document.getElementById(i),mp=$("mp"),ms=$("ms");if(mp)mp.addEventListener("click",e=>{let best=null,d=1e9;for(const g of mp.querySelectorAll("g[data-a]")){const c=g.lastElementChild.getBoundingClientRect();if(!c.width)continue;const k=Math.hypot(c.x+c.width/2-e.clientX,c.y+c.height/2-e.clientY);if(k<d){d=k;best=g.dataset.a}}
if(!best||!S[best])return;for(const g of mp.querySelectorAll("g[data-a]"))g.classList.toggle("on",g.dataset.a===best);ms.innerHTML=S[best]})}`;

/** What each view is called, on its tile and on its page, and its address. */
export const VIEWS = { teams: "Team rankings", players: "Best players", awards: "Awards" } as const;
export type View = keyof typeof VIEWS;
export const viewHref = (v: View) => `/stats/${v}`;
/** A view that tells stories shows who its first one is about: him, and the teammate he plays without, faded (as on a pair's page). The view saves it; nothing is worked out here. */
export interface Story { title: string; href: string; pid: number; without: number; team: string }

/** "With and without" (src/withpage.ts): the man its lead story is about, beside the teammate he plays without. */
export const withTile = (d: Stories | null): Story[] => { const s = d?.stories.find((q) => q.b); return s ? [{ title: "With and without", href: "/stats/with", pid: s.a.pid, without: s.b!.pid, team: s.team }] : []; };

/** A view that only needs its name and a picture. Its picture is his to pick: the crossing lines for Most changed, the best rim defender's face for Rim defense (Dec 29 2026). */
export interface Tile { title: string; href: string; picture: string }
/** Last season on the left, this one on the right: one goes up, one goes down. */
const SLOPES = `<svg width="86" height="62" viewBox="0 0 86 62" aria-hidden="true" fill="none" stroke-linecap="round" stroke-width="5"><path d="M10 14L76 48" stroke="#8db9e4"/><path d="M10 48L76 14" stroke="#f0893c"/><g stroke="none"><circle cx="10" cy="14" r="7" fill="#8db9e4"/><circle cx="76" cy="48" r="7" fill="#8db9e4"/><circle cx="10" cy="48" r="7" fill="#f0893c"/><circle cx="76" cy="14" r="7" fill="#f0893c"/></g></svg>`;
export const changedTile = (d: Changed | null): Tile[] => (d?.stories.length ? [{ title: "Most changed", href: "/stats/changed", picture: SLOPES }] : []);
/** Three who are rising, small to large (his pick "1. Growing faces", Dec 31 2026); with fewer than three nobody grows, so the first of the top 25 stand in. */
export const youngTile = (d: Young | null): Tile[] => { if (!d) return []; const pids = [...new Set([...d.up.map((m) => m.pid), ...d.list])].slice(0, 3).reverse(), men = pids.flatMap((p) => d.men.filter((m) => m.pid === p)); return men.length === 3 ? [{ title: "Next stars", href: "/stats/next", picture: `<span class="gf">${men.map((m, i) => poster({ pid: m.pid, team: m.team }, [34, 44, 60][i], true, true)).join("")}</span>` }] : []; };
export const rimTile = (d: Rim | null): Tile[] => (d?.men.length ? [{ title: "Rim defense", href: "/stats/rim", picture: faces([d.men[0]]) }] : []);

/** A season in parts, for Season in chapters: up, down, up (his pick "1. Line in pieces", Dec 31 2026, over three posters and an open book). */
const PIECES = `<svg width="128" height="58" viewBox="0 0 128 58" aria-hidden="true" fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 44L18 34L28 38L40 14" stroke="#f0893c"/><path d="M52 18L62 36L70 32L82 50" stroke="#9aa3b0"/><path d="M94 46L104 32L112 36L122 10" stroke="#f0893c"/></svg>`;
export const chaptersTile = (d: { rows: unknown[] } | null): Tile[] => (d?.rows.length ? [{ title: CHAPTERS, href: "/stats/chapters", picture: PIECES }] : []);
/** Where three teams' shots come from, rim, midrange and threes: the one that lives at the rim, the one in the midrange and the one from three. */
export function shotBars(s: Styles): string {
  const L = s.league, color = ["#f0893c", "#c9d0da", "#8db9e4"], bar = (a: string, y: number) => { const h = s.teams[a]; let x = 0; return [h.rim.v, h.mid.v, h.threes.v].map((v, i) => { const w = 1.24 * v, r = `<rect x="${f1(x)}" y="${y}" width="${f1(w - 2)}" height="14" rx="3" fill="${color[i]}"/>`; x += w; return r; }).join(""); };
  return `<svg width="124" height="62" viewBox="0 0 124 62" aria-hidden="true">${[L.rim, L.mid, L.threes].map((l, i) => bar(l.most[0], 4 + i * 20)).join("")}</svg>`;
}
export const stylesTile = (s: Styles | null, picture = s ? shotBars(s) : ""): Tile[] => (s ? [{ title: STYLES, href: "/stats/styles", picture }] : []);

type Ranked = Awaited<ReturnType<typeof readRankings>>;
const teamsOf = (d: Ranked, p: People | null) => { const ranked = new Map((d?.teams ?? []).map((t) => [t.abbr, t])), full = new Map(p?.teams ?? []); return (abbr: string) => ({ name: ranked.get(abbr)?.name ?? nickOf(full.get(abbr) ?? abbr), color: ranked.has(abbr) ? readable(ranked.get(abbr)!.color) : "#9aa3b0" }); };
const tile = (href: string, title: string, picture: string) => `<a class="tl" href="${href}"><h2>${esc(title)}</h2><span>${picture}</span></a>`;
const main = (v: View, say: string, picture: string) => `<a class="tm" href="${viewHref(v)}"><span><h2>${VIEWS[v]}</h2><p>${esc(say)}</p></span>${picture}</a>`;
const faces = (men: { pid: number; team: string }[]) => `<span class="fs">${men.map((m) => poster(m, 64, true, true)).join("")}</span>`;
/** The map of the teams with no names on it: the same dots at the same real points, a point the same distance both ways. */
export function smallMap(d: Ranked): string {
  const T = (d?.teams ?? []).filter((t) => typeof t.o === "number" && typeof t.d === "number"); if (T.length < 30) return "";
  const S = 100, m = 5, o = T.map((t) => t.o!), a = T.map((t) => t.d!), mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2, k = (S - 2 * m) / Math.max(1, Math.max(...o) - Math.min(...o), Math.max(...a) - Math.min(...a));
  const X = (v: number) => f1(S / 2 + (v - mid(o)) * k), Y = (v: number) => f1(S / 2 + (v - mid(a)) * k), mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  return `<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" aria-hidden="true"><path d="M${X(mean(o))} 0V${S}M0 ${Y(mean(a))}H${S}" stroke="#aab2be" stroke-width="1.3"/>${T.map((t) => `<circle cx="${X(t.o!)}" cy="${Y(t.d!)}" r="3.4" fill="${readable(t.color)}" stroke="#fff" stroke-width=".8"/>`).join("")}</svg>`;
}
/** The awards' picture (his pick "A trophy", Dec 29 2026, over the favorite's face): our own cup, no real trophy. */
const TROPHY = `<svg width="62" height="62" viewBox="0 0 100 100" aria-hidden="true"><path d="M27 20H11c0 20 6 30 21 33M73 20h16c0 20-6 30-21 33" fill="none" stroke="#b98516" stroke-width="7"/><path d="M25 9h50c0 34-5 52-25 54C30 61 25 43 25 9z" fill="#e0ae36"/><path d="M50 9h25c0 34-5 52-25 54z" fill="#c89320" opacity=".56"/><path d="M33 16c0 18 2 29 8 36" fill="none" stroke="#f6dc92" stroke-width="5" stroke-linecap="round"/><path d="M45 62h10l3 15H42z" fill="#b98516"/><path d="M29 77h42v14H29z" fill="#2a3140"/><path d="M50 77h21v14H50z" fill="#1a202c"/></svg>`;

/** The tab itself: the box, and a tile for each view: the main two, then the rest in pairs. */
export function statsHtml(d: Ranked, p: People | null, awards: Awards | null = null, stories: Story[] = [], more: Tile[] = []): Response {
  const ranked = d?.teams ?? [], teamOf = teamsOf(d, p), names = p?.teams ?? ranked.map((t) => [t.abbr, t.name] as [string, string]);
  const find: Parameters<typeof findJs>[0] = [...names.map(([abbr, name]) => { const t = teamOf(abbr); return [plainKey(`${name} ${t.name} ${abbr}`), name, "Team", t.color, teamHref(abbr)] as [string, string, string, string, string]; }),
    ...(p?.players ?? []).map(([espn, name, abbr]) => { const t = teamOf(abbr), short = shortName(name); return [plainKey(short === name ? name : `${name} ${short}`), name, t.name, t.color, playerHref(espn)] as [string, string, string, string, string]; })];
  const big = main("teams", ranked.length ? "All 30, offense and defense" : "Starts after ten games each", smallMap(d)) + main("players", p?.best.length ? "In order of EPM" : "Fills in by itself soon", p?.best.length ? faces(p.best.slice(0, 3)) : "");
  const small = stories.map((s) => tile(s.href, s.title, faces([{ pid: s.pid, team: s.team }, { pid: s.without, team: s.team }]))).join("") + (awards ? tile(viewHref("awards"), VIEWS.awards, TROPHY) : "") + more.map((t) => tile(t.href, t.title, t.picture)).join("");
  return page("Stats", `${nav("stats")}${topLine("<h1>Stats</h1>")}${findBox("fq", "Player or team", "Find a player or team")}<div class="fr" id="fr" hidden></div>
<div id="sb">${big}${small ? `<div class="gd">${small}</div>` : ""}</div>`, { css: FRONT_CSS, script: findJs(find), about: "Every team and player, and how the league stands" });
}
export const statsPage = async (env: Env, now = new Date()): Promise<Response> => { const [d, p, awards, st, ch, rim, how, yg, seasons] = await Promise.all([readRankings(env, now), readPeople(env, now), readAwards(env, now), readStories(env, now), readChanged(env, now), readRim(env, now), readStyles(env, now), readYoung(env, now), readLeague(env, now)]); return statsHtml(d, p, awards, withTile(st), [...changedTile(ch), ...rimTile(rim), ...stylesTile(how), ...youngTile(yg), ...chaptersTile(seasons)]); };

// ---------- the views ----------
const view = (v: View, inner: string, css: string, script: string, about: string) => page(VIEWS[v], `${nav("stats")}${back("/stats", "Stats")}<h1>${VIEWS[v]}</h1>${inner}`, { css, script, about });
export const teamsHtml = (d: Ranked, now: TeamsNow | null = null, odds: TitleOdds | null = null): Response => { const t = teamsPart(d, now, odds); return view("teams", t.html, VIEW_CSS, mapJs(t.reads) + RANK_JS, "The whole league in order, and at both ends"); };
export const playersHtml = (d: Ranked, p: People | null): Response => view("players", playersPart(p, teamsOf(d, p)), VIEW_CSS + (p?.told?.list.length ? STORY_PAGE_CSS : "") + LIST_FIND_CSS + PLAYERS_CSS, PLAYERS_JS, "Everyone with regular minutes, on offense and on defense");
export const awardsHtml = (a: Awards | null, more = ""): Response => (a ? view("awards", awardList(a, more), AWARD_CSS, "", "Who is favored for each award") : emptyPage("Awards", `${nav("stats")}<h1>No award odds yet</h1><p class="sub">They come back with the season.</p>${goRows(["/stats", "Stats"])}`));
export async function viewPage(env: Env, v: string, now = new Date()): Promise<Response> {
  if (v === "teams") { const [d, men, odds] = await Promise.all([readRankings(env, now), readNow(env, now), readTitleOdds(env, now)]); return teamsHtml(d, men, odds); }
  if (v === "players") { const [d, p] = await Promise.all([readRankings(env, now), readPeople(env, now)]); return playersHtml(d, p); }
  const [a, t] = await Promise.all([readAwards(env, now), readTeams(env, now)]); return awardsHtml(a, teamPosters(t, now));
}
