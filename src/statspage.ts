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
import { readBestAt } from "./bestat";
import { bestTile } from "./bestpage";
import { readLeague, type LeagueRow } from "./chapters";
import { CHAPTERS } from "./chapterspage";
import { AWARD_CSS, awardList, readAwards, type Awards } from "./awards";
import { readTeams, teamPosters } from "./awardteams";
import { MARK_CSS, placeMark, STRIP_WIDTHS, textWidth } from "./charts";
import { readable } from "./gameline";
import { readStories, type Stories } from "./pairstories";
import { readChanged, type Changed } from "./changed";
import { readRim, type Rim } from "./rim";
import { readCoaches, type Coaches } from "./coaches";
import { readYoung, type Young } from "./young";
import { readData, recordsTile, RECORDS_HREF, saidOf } from "./recordspage";
import { regularMinutes } from "../stats/src/seasonmarks";
import type { Env } from "./ingest";
import { findBar, findBox, FIND_BOX_CSS, FIND_JS, LIST_FIND_CSS, LIST_FIND_JS, plainKey } from "./listfind";
import { playerHref, teamHref } from "./links";
import { seasonOf } from "./live";
import { coachPid, cutout, heroColors, poster } from "./playerart";
import { SORTED, METRIC } from "./statnames";
import { todaysStars } from "./stars";
import { rankStories } from "./rankstories";
import { TOP_CSS, topStories, type TopStory } from "./topstories";
import { yearsOld } from "./insights";
import { caught } from "./log";
import { bestStories, playerStories, TOLD_V, type BestStory } from "./playerstories";
import { day, readRankings, type RankedTeam } from "./rankings";
import { RANK_CSS, RANK_JS, rankLists } from "./ranklists";
import { shortName, shortNames } from "./shortnames";
import { STYLES, readStyles } from "./stylespage";
import { kindOf, type Styles } from "./styles";
import { readNow, type TeamsNow } from "./teamsnow";
import { readTitleOdds, type TitleOdds } from "./titleodds";
import { back, emptyPage, esc, goRows, ICON, nav, opens, page, tapNote, topLine } from "./ui";

const KEY = "stats:people", PEOPLE_V = 3, HOUR = 3600_000;
/**
 * The list of players: everyone with regular minutes (`regularMinutes`, the rule his own page follows: one good week is not a season), with their places by EPM overall and at both ends and the exact number small under each (his pick "1. Places first", Jan 1 2027: Deanna couldn't tell what +0.6 is), like the table on Dunks & Threes ("a very, very valuable look for me").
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

function teamsPart(d: Awaited<ReturnType<typeof readRankings>>, now: TeamsNow | null, odds: TitleOdds | null, told: TopStory[], /** the page of misleading records has numbers */ records = false): { html: string; reads: Record<string, string> } {
  if (!d?.teams.length) return { html: `<p>No rankings yet. They start once every team has played ten games, and fill in by themselves.</p>`, reads: {} };
  const T = d.teams.filter((t): t is Mapped => t.off !== null && t.def !== null && typeof t.o === "number" && typeof t.d === "number"), whole = T.length === 30;
  const reads = whole ? Object.fromEntries(T.map((t) => [t.abbr, readOf(t)])) : {};
  const map = whole ? `<p class="ms" id="ms" aria-live="polite">${readOf(T[0])}</p><div class="mp" id="mp">${STRIP_WIDTHS.map((w) => drawMap(T, w, T[0].abbr)).join("")}</div><div class="mk">${tapNote(`Points per 100 possessions${d.statsAsOf ? `, through ${day(new Date(Date.parse(d.statsAsOf) - 86400_000).toISOString().slice(0, 10))}` : ""}`, "The map", "A square is 5 points each way. Tap a team to read its numbers.")}</div>` : "";
  return { reads, html: `${told.length ? `${topStories(told)}${records ? `<a class="er" href="${RECORDS_HREF}">All misleading records</a>` : ""}<h2 class="t2 tw">Every team</h2>` : ""}${map}${rankLists(d, now, odds)}` };
}
function playersPart(p: People | null, teamOf: (abbr: string) => { name: string; color: string }): string {
  if (!p?.best.length) return `<p>The list of the best players isn’t ready yet. It fills in by itself.</p>`;
  const short = shortNames(p.best.map((b) => b.name)), full = new Map(p.teams), keyOf = (name: string, abbr: string) => { const s = short.get(name) ?? shortName(name); return esc(plainKey(`${name} ${s === name ? "" : s} ${full.get(abbr) ?? ""} ${teamOf(abbr).name} ${abbr}`).replace(/\s+/g, " ")); };
  const row = (b: Best) => { const t = teamOf(b.abbr), nick = short.get(b.name) ?? b.name; return `<li data-o="${b.place}" data-t="${esc(b.abbr)}" data-k="${keyOf(b.name, b.abbr)}"><a href="${playerHref(b.espn)}">${poster({ pid: b.pid, team: b.team }, 36, true, true)}<span><b>${esc(nick)}</b><small>${dotOf(t.color)}${esc(t.name)}</small></span>${b.epm.map((v, i) => `<span class="pv">${placeMark(b.place[i], p.of)}<small>${signed(v)}</small></span>`).join("")}</a></li>`; };
  // someone typed who isn't in the list: he is on a roster but hasn't played enough. He gets a line that says so and opens his page, instead of "nobody"
  const ranked = new Set(p.best.map((b) => b.espn)), rest = p.players.filter(([espn]) => !ranked.has(espn)).map(([espn, name, abbr]) => { const t = teamOf(abbr); return `<li data-t="${esc(abbr)}" data-k="${keyOf(name, abbr)}"><a href="${playerHref(espn)}"><span><b>${esc(name)}</b><small>${dotOf(t.color)}${esc(t.name)}</small></span><small class="few">Too few minutes</small></a></li>`; }).join("");
  const told = bestStories(p.told?.list ?? []);
  return `${told && `<p class="sub">So far this season. Players with regular minutes.</p>${told}<h2 class="t2">Every player</h2>`}${findBar(p.teams.map(([abbr]) => ({ abbr, ...teamOf(abbr) })))}<p class="sub bh">${opens("mw", "EPM", METRIC.epm[0], `<p>${esc(METRIC.epm[1])}</p><p>${esc(METRIC.oepm[0])} counts only offense, ${esc(METRIC.depm[0])} only defense.</p><p>Orange is high among players with regular minutes, blue is low.</p>`)} from <a href="https://dunksandthrees.com/epm">Dunks &amp; Threes</a>${p.asOf ? `, ${day(p.asOf)}` : ""}</p>
<div class="bs" id="bs" role="group" aria-label="Sort by">${(["epm", "oepm", "depm"] as const).map((k, i) => `<button type="button" aria-pressed="${!i}" data-w="${esc(SORTED[k](p.of))}">${["Overall", "Offense", "Defense"][i]}</button>`).join("")}</div><p class="bw" id="bw" aria-live="polite">${esc(SORTED.epm(p.of))}</p>
<ol class="bps" id="bp">${p.best.slice(0, TOP).map(row).join("")}</ol><template id="bt">${p.best.slice(TOP).map(row).join("")}</template><template id="bn">${rest}</template><p id="bz" aria-live="polite" hidden>Nobody by that name. Try a last name.</p><i id="be"></i>`;
}

const DOT_CSS = `.td{width:11px;height:11px;border-radius:6px;flex:none;display:inline-block;margin-right:8px}`;
const FRONT_CSS = `h1{margin-bottom:12px}#sb[hidden],.fr[hidden]{display:none}
${FIND_BOX_CSS}
.fr{margin-top:6px;min-height:60vh}.fr a{display:flex;align-items:center;min-height:52px;border-bottom:1px solid var(--line);text-decoration:none;font-size:18px;font-weight:600}.fr a:active{opacity:.55}.fr small{margin-left:auto;padding-left:10px;font-weight:400;font-size:14px;color:var(--mut);white-space:nowrap}.fr p{color:var(--mut);margin:14px 0}
${DOT_CSS}
.tm,.tl{box-sizing:border-box;border-radius:18px;background:var(--pale);text-decoration:none;touch-action:manipulation}.tm:active,.tl:active{opacity:.55}.tm h2,.tl h2{margin:0}
.tm{position:relative;overflow:hidden;display:flex;align-items:center;gap:8px;height:124px;margin-top:10px;padding:0 16px}.tm:first-child{margin-top:14px}.tm>span:first-child{flex:1;min-width:0}.tm p{margin:2px 0 0;text-wrap:balance;font-size:14px;line-height:1.3;color:var(--mut)}.tm>svg{flex:none}.tm[href$=teams]{background:#0c1220;color:#fff}.tm[href$=teams] p{color:#c3cad4}.tm circle{stroke:#fff;stroke-width:1.1}.tm[href$=players]{background:#bfe1f6}.tm[href$=players] p{color:#33405a}
.gd{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;margin-top:10px}.tl{position:relative;isolation:isolate;display:flex;flex-direction:column;height:128px;padding:12px 14px 14px;overflow:hidden}.tl h2{position:relative;z-index:1;font-size:16px;font-weight:700;line-height:22px;white-space:nowrap}.tl>span:not(.mn,.wo){flex:1;display:flex;align-items:flex-end;justify-content:center}
.mn{position:absolute;right:0;bottom:0;line-height:0}.fs{position:relative;align-self:stretch;flex:none;width:150px}.fs .mn:nth-child(1){right:76px;z-index:3}.fs .mn:nth-child(2){right:28px;z-index:2}.fs .mn:nth-child(3){right:-20px}.wo .mn:first-child{right:-8px;opacity:.38}.wo .mn:last-child{right:52px}.cup{position:absolute;right:18px;bottom:10px}
@media(max-width:374px){.tl{padding:12px 12px 14px}.tl h2{font-size:14px;letter-spacing:-.045em}.mn{transform:scale(.86);transform-origin:100% 100%}.fs{width:126px}.fs .mn{transform:scale(.8)}.wo .mn:last-child{right:46px}.cup{right:14px;height:72px;width:auto}}`;
const VIEW_CSS = `${DOT_CSS}
${MARK_CSS}
.ms{margin:0 0 8px;min-height:56px}.ms a{display:inline-block;text-decoration:none;font-size:18px;line-height:26px}.ms a b:after{content:" ›";color:var(--mut);font-weight:400}.ms span{display:block;white-space:nowrap;color:var(--mut);font-size:16px}.ms .pl{margin:0 4px 0 8px}.ms span .pl:first-child{margin-left:0}.mk{margin:2px 0 0}
.hr{display:flex;align-items:baseline;gap:10px;margin:28px 0 6px}.hr h2{margin:0}.hr span{color:var(--mut);font-size:16px}
.ft{margin-top:6px}.bh{font-size:14px;margin:0 0 6px}
.bps a:active{opacity:.55}.bps{list-style:none;margin:0;padding:0}.bps li{border-top:1px solid var(--line)}.bps a{display:flex;align-items:center;gap:10px;min-height:58px;text-decoration:none}.bps span{flex:1;min-width:0}.bps span b{font-size:18px;font-weight:600;display:block;line-height:1.25}.bps small{display:flex;align-items:center;font-size:14px;color:var(--mut)}.bps small .td{width:9px;height:9px;margin-right:6px}.bps em{font-style:normal;font-size:18px;font-weight:600;font-variant-numeric:tabular-nums}
.bps a{gap:7px}.bps .pv{flex:none;width:54px;text-align:center}.pv+.pv{margin-left:-1px}.bps .pv .pl{display:block;min-width:0;padding:6px 0}.bps .pv small{justify-content:center;margin-top:3px;font-variant-numeric:tabular-nums}
.bs{display:flex;justify-content:flex-end}main .bw{font-size:14px;line-height:1.4;min-height:40px;margin:0 0 8px}.mw{all:unset;cursor:pointer;color:var(--fg);font-weight:600;padding:12px 6px 12px 0;margin:-12px -6px -12px 0}.mw:active{opacity:.55}.mw:focus-visible{outline:2px solid var(--fg)}.bs button{all:unset;box-sizing:border-box;width:60px;height:44px;white-space:nowrap;letter-spacing:-.02em;text-align:center;font-size:14px;color:var(--mut);cursor:pointer;touch-action:manipulation}.bs{margin-right:-3px}.bs button[aria-pressed=true]{color:var(--fg);font-weight:700;text-decoration:underline;text-underline-offset:4px}.bs button:focus-visible{outline:2px solid var(--fg)}@media(max-width:359px){.bps svg{display:none}}#be{display:block;height:1px}.bh a{color:inherit}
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
bs.forEach((x,i)=>x.addEventListener("click",()=>{bs.forEach((y,j)=>y.setAttribute("aria-pressed",String(i===j)));$("bw").textContent=x.dataset.w;const at=r=>+r.dataset.o.split(",")[i];O=A.slice().sort((a,b)=>at(a)-at(b));redraw()}));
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

/**
 * A view's tile: a poster in one team's color with one man on it, the one its page opens with (his picks "2. Color posters", then "3. One star each", Dec 31 2026, over painted things and over groups of
 * faces, after "Icon kinda ugly tho" and "These are all bad lol" on pictures drawn in code: never draw one in code again). A new tile is `{ title, href, ...starOf(man) }`. Without `back` it stays gray.
 */
export interface Tile { title: string; href: string; picture: string; back?: string; ink?: string }
/** One man on his team's color, standing on the bottom edge. */
export const starOf = (m: { pid: number; team: string }): Pick<Tile, "picture" | "back" | "ink"> => { const h = heroColors(m.team); return { picture: `<span class="mn">${cutout(m, h.jersey, 92)}</span>`, back: h.back, ink: h.ink }; };
export const changedTile = (d: Changed | null): Tile[] => (d?.stories.length ? [{ title: "Most changed", href: "/stats/changed", ...starOf(d.stories[0]) }] : []);
export const rimTile = (d: Rim | null): Tile[] => (d?.men.length ? [{ title: "Rim defense", href: "/stats/rim", ...starOf(d.men[0]) }] : []);
/** Next stars: the riser with the big spot on its page this morning, otherwise the first one there. */
export const youngTile = (d: Young | null): Tile[] => { const pid = d && (d.led[d.led.length - 1] ?? d.up[0]?.pid ?? d.list[0]), m = d?.men.find((x) => x.pid === pid); return m ? [{ title: "Next stars", href: "/stats/next", ...starOf(m) }] : []; };
/** Coaches: Steve Kerr on Warriors gold, the picture Daston said yes to (Dec 31 2026). Without him, the coach the page opens with. */
export const coachTile = (d: Coaches | null): Tile[] => { if (!d?.stories.length) return []; const c = d.coaches.find((x) => x.name === "Steve Kerr") ?? d.coaches.find((x) => x.id === d.stories[0].id)!; return [{ title: "Coaches", href: "/stats/coaches", ...starOf({ pid: coachPid(c.id), team: c.team }) }]; };

/** Season in chapters: the man of the newest chapter, never one who is out (gray). */
export const chaptersTile = (d: { rows: LeagueRow[] } | null): Tile[] => { const m = d && ([...d.rows].sort((a, b) => b.a.localeCompare(a.a) || a.nick.localeCompare(b.nick)).find((r) => !r.gray && r.pid) ?? d.rows[0]); return m ? [{ title: CHAPTERS, href: "/stats/chapters", ...starOf({ pid: m.pid, team: m.id }) }] : []; };
/** How teams play: the best player after the three on Best players whose team has one clear way to play (Shai and the one on one Thunder on Dec 31 2026, the man in the picture Daston said yes to). */
export const stylesTile = (s: Styles | null, best: Best[] = []): Tile[] => { if (!s) return []; const m = best.slice(3).find((b) => s.teams[b.abbr] && kindOf(s.teams[b.abbr]).habit); return [{ title: STYLES, href: "/stats/styles", picture: "", ...(m && starOf(m)) }]; };

type Ranked = Awaited<ReturnType<typeof readRankings>>;
const teamsOf = (d: Ranked, p: People | null) => { const ranked = new Map((d?.teams ?? []).map((t) => [t.abbr, t])), full = new Map(p?.teams ?? []); return (abbr: string) => ({ name: ranked.get(abbr)?.name ?? nickOf(full.get(abbr) ?? abbr), color: ranked.has(abbr) ? readable(ranked.get(abbr)!.color) : "#9aa3b0" }); };
const tile = (t: Tile) => `<a class="tl" href="${t.href}"${t.back ? ` style="background:${t.back};color:${t.ink}"` : ""}><h2>${esc(t.title)}</h2>${t.back ? t.picture : `<span>${t.picture}</span>`}</a>`;
const main = (v: View, say: string, picture: string) => `<a class="tm" href="${viewHref(v)}"><span><h2>${VIEWS[v]}</h2><p>${esc(say)}</p></span>${picture}</a>`;
/** The best three side by side, the first one in front. */
const three = (men: { pid: number; team: string }[]) => `<span class="fs">${men.map((m) => `<span class="mn">${cutout(m, heroColors(m.team).jersey, 98)}</span>`).join("")}</span>`;
/** A man and the teammate he plays without, faded. */
const without = (s: Story): Tile => { const h = heroColors(s.team), him = (pid: number, size: number) => `<span class="mn">${cutout({ pid }, h.jersey, size)}</span>`; return { title: s.title, href: s.href, back: h.back, ink: h.ink, picture: `<span class="wo">${him(s.without, 82)}${him(s.pid, 90)}</span>` }; };
/** The map of the teams with no names on it: the same dots at the same real points, a point the same distance both ways. */
export function smallMap(d: Ranked): string {
  const T = (d?.teams ?? []).filter((t) => typeof t.o === "number" && typeof t.d === "number"); if (T.length < 30) return "";
  const S = 100, m = 5, o = T.map((t) => t.o!), a = T.map((t) => t.d!), mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2, k = (S - 2 * m) / Math.max(1, Math.max(...o) - Math.min(...o), Math.max(...a) - Math.min(...a));
  const X = (v: number) => f1(S / 2 + (v - mid(o)) * k), Y = (v: number) => f1(S / 2 + (v - mid(a)) * k), mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  return `<svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" aria-hidden="true"><path d="M${X(mean(o))} 0V${S}M0 ${Y(mean(a))}H${S}" stroke="#aab2be" stroke-width="1.3"/>${T.map((t) => `<circle cx="${X(t.o!)}" cy="${Y(t.d!)}" r="3.4" fill="${readable(t.color)}" stroke="#fff" stroke-width=".8"/>`).join("")}</svg>`;
}
/** The awards' picture (his pick "A trophy", Dec 29 2026, over the favorite's face), painted since Dec 31: our own cup, no real trophy. A new painting gets a new number: phones keep each one for a year. */
const CUP = `<img class="cup" src="/f/cup-1.webp" width="65" height="84" alt="">`;

/** The tab itself: the box, and a tile for each view: the main two, then the rest in pairs. */
export function statsHtml(d: Ranked, p: People | null, awards: Awards | null = null, stories: Story[] = [], more: Tile[] = []): Response {
  const ranked = d?.teams ?? [], teamOf = teamsOf(d, p), names = p?.teams ?? ranked.map((t) => [t.abbr, t.name] as [string, string]);
  const find: Parameters<typeof findJs>[0] = [...names.map(([abbr, name]) => { const t = teamOf(abbr); return [plainKey(`${name} ${t.name} ${abbr}`), name, "Team", t.color, teamHref(abbr)] as [string, string, string, string, string]; }),
    ...(p?.players ?? []).map(([espn, name, abbr]) => { const t = teamOf(abbr), short = shortName(name); return [plainKey(short === name ? name : `${name} ${short}`), name, t.name, t.color, playerHref(espn)] as [string, string, string, string, string]; })];
  const big = main("teams", ranked.length ? "All 30, offense and defense" : "Starts after ten games each", smallMap(d)) + main("players", p?.best.length ? "In order of EPM" : "Fills in by itself soon", p?.best.length ? three(p.best.slice(0, 3)) : "");
  const small = [...stories.map(without), ...(awards ? [{ title: VIEWS.awards, href: viewHref("awards"), picture: CUP, back: "#0c1220", ink: "#fff" }] : []), ...more].map(tile).join("");
  return page("Stats", `${nav("stats")}${topLine("<h1>Stats</h1>")}${findBox("fq", "Player or team", "Find a player or team")}<div class="fr" id="fr" hidden></div>
<div id="sb">${big}${small ? `<div class="gd">${small}</div>` : ""}</div>`, { css: FRONT_CSS, script: findJs(find), about: "Every team and player, and how the league stands" });
}
export const statsPage = async (env: Env, now = new Date()): Promise<Response> => { const [d, p, awards, st, ch, rim, co, how, yg, seasons, bs, recs] = await Promise.all([readRankings(env, now), readPeople(env, now), readAwards(env, now), readStories(env, now), readChanged(env, now), readRim(env, now), readCoaches(env, now), readStyles(env, now), readYoung(env, now), readLeague(env, now), readBestAt(env, now), readData(env, now)]); return statsHtml(d, p, awards, withTile(st), [...recordsTile(recs), ...bestTile(bs, starOf), ...changedTile(ch), ...rimTile(rim), ...coachTile(co), ...stylesTile(how, p?.best), ...youngTile(yg), ...chaptersTile(seasons)]); };

// ---------- the views ----------
const view = (v: View, inner: string, css: string, script: string, about: string) => page(VIEWS[v], `${nav("stats")}${back("/stats", "Stats")}<h1>${VIEWS[v]}</h1>${inner}`, { css, script, about });
export const teamsHtml = (d: Ranked, now: TeamsNow | null = null, odds: TitleOdds | null = null, told: TopStory[] = [], records = false): Response => { const t = teamsPart(d, now, odds, told, records); return view("teams", t.html, (told.length ? `${TOP_CSS}main .tw{margin-bottom:12px}` : "") + VIEW_CSS, mapJs(t.reads) + RANK_JS, "The whole league in order, and at both ends"); };
export const playersHtml = (d: Ranked, p: People | null): Response => view("players", playersPart(p, teamsOf(d, p)), VIEW_CSS + (p?.told?.list.length ? TOP_CSS : "") + LIST_FIND_CSS + PLAYERS_CSS, PLAYERS_JS, "Everyone with regular minutes, on offense and on defense");
export const awardsHtml = (a: Awards | null, more = ""): Response => (a ? view("awards", awardList(a, more), AWARD_CSS, "", "Who is favored for each award") : emptyPage("Awards", `${nav("stats")}<h1>No award odds yet</h1><p class="sub">They come back with the season.</p>${goRows(["/stats", "Stats"])}`));
export async function viewPage(env: Env, v: string, now = new Date()): Promise<Response> {
  if (v === "teams") { const [d, men, odds, stars, league, ids, recs] = await Promise.all([readRankings(env, now), readNow(env, now), readTitleOdds(env, now), todaysStars(env, now), readLeague(env, now), env.STATS_DB?.prepare("SELECT espn_id id, abbr FROM teams WHERE espn_id IS NOT NULL").all<{ id: string; abbr: string }>(), readData(env, now)]), first = recs && saidOf(recs).lead; return teamsHtml(d, men, odds, d ? rankStories(d, men, stars?.teams ?? {}, new Map((ids?.results ?? []).map((t) => [t.abbr, String(t.id)])), league?.rows ?? [], first && { abbr: first.abbr, title: first.title, under: `${first.nums!.rows[0][1]}, but they’ve played like ${first.nums!.rows[1][1]}. ${first.why}` }) : [], !!recs); }
  if (v === "players") { const [d, p] = await Promise.all([readRankings(env, now), readPeople(env, now)]); return playersHtml(d, p); }
  const [a, t] = await Promise.all([readAwards(env, now), readTeams(env, now)]); return awardsHtml(a, teamPosters(t, now));
}
