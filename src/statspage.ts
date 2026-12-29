/**
 * /stats, the fourth tab. Daston, Dec 28 2026: looking up "a team or player or across the league" that you already have in mind "should probably become its own tab", and "Games tab can then stay about games".
 * The job: get to any team's or player's page in a tap or a few letters, or see how the league stands. His picks (Dec 29 2026): versions "2+3" of the mocks as one page, each team with its places on
 * offense and defense, and the name "Stats".
 *
 * How it stays apart from Ask: a name here opens a page at once and nothing is written back. The box is one line with a magnifying glass; Ask keeps its large typing area and its arrow.
 * The map puts every team at its real points per 100 possessions, a point the same distance both ways, so the dots never move: only the letters beside them do (`mapSpots`).
 * Nothing is worked out when the page opens: the teams are the saved rankings (src/rankings.ts), the names and the best players are saved once an hour (`peopleTick`). $0: database reads.
 */
import { percentColor, STRIP_WIDTHS, textWidth } from "./charts";
import { readable } from "./gameline";
import type { Env } from "./ingest";
import { playerHref, teamHref } from "./links";
import { seasonOf } from "./live";
import { hasPoster, poster } from "./playerart";
import { day, readRankings, tiedStretch, type RankedTeam } from "./rankings";
import { shortName } from "./shortnames";
import { esc, ICON, nav, page } from "./ui";

const KEY = "stats:people", PEOPLE_V = 1, HOUR = 3600_000;
/** Who can be on the list of best players: this many minutes for every game the busiest player has played. One good week is not a season. */
export const MIN_A_GAME = 12.5, TOP = 25;
/** How far a team's record has to be from its place before the row says so. */
const PLACES = 5;

export interface Best { pid: number; espn: string; name: string; abbr: string; team: string; /** points he adds per 100 possessions (EPM, Dunks & Threes) */ epm: number }
export interface People { v: number; at: string; season: string; /** the day the points-added numbers are from */ asOf: string | null; teams: [abbr: string, name: string][]; players: [espn: string, name: string, abbr: string][]; best: Best[]; /** how many players had the minutes */ of: number }

export async function buildPeople(env: Env, now: Date): Promise<People> {
  const season = seasonOf(now), all = async (sql: string, ...b: unknown[]) => (await env.STATS_DB!.prepare(sql).bind(...b).all<any>()).results;
  const [teams, players, vals, snap] = await Promise.all([
    all("SELECT espn_id id, abbr, name FROM teams"),
    all("SELECT player_id pid, name, espn_id espn, team_espn_id team FROM players WHERE active = 1 AND team_espn_id IS NOT NULL AND espn_id IS NOT NULL ORDER BY name"),
    all("SELECT entity_id pid, source, json_extract(vals,'$.tot') tot, json_extract(vals,'$.Minutes') min, json_extract(vals,'$.GamesPlayed') gp FROM stat_latest WHERE entity_kind = 'player' AND season = ? AND phase = 'regular' AND ((source = 'dunksandthrees' AND dataset = 'epm') OR (source = 'pbpstats' AND dataset = 'totals' AND split = 'player'))", season),
    all("SELECT MAX(source_as_of) a FROM snapshots WHERE source = 'dunksandthrees' AND dataset = 'epm' AND season = ? AND status = 'ok'", season),
  ]);
  const abbr = new Map(teams.map((t) => [String(t.id), t.abbr as string])), epm = new Map<number, number>(), min = new Map<number, number>(); let most = 0;
  for (const v of vals) if (v.source === "pbpstats") { min.set(v.pid, Number(v.min) || 0); most = Math.max(most, Number(v.gp) || 0); } else if (Number.isFinite(v.tot) && v.tot !== null) epm.set(v.pid, Number(v.tot));
  const on = players.filter((p) => abbr.has(String(p.team))), can = on.filter((p) => epm.has(p.pid) && most > 0 && (min.get(p.pid) ?? 0) >= MIN_A_GAME * most);
  const best = can.sort((a, b) => epm.get(b.pid)! - epm.get(a.pid)!).slice(0, TOP).map((p) => ({ pid: p.pid as number, espn: String(p.espn), name: p.name as string, abbr: abbr.get(String(p.team))!, team: String(p.team), epm: Math.round(epm.get(p.pid)! * 10) / 10 }));
  return { v: PEOPLE_V, at: now.toISOString(), season, asOf: snap[0]?.a?.slice(0, 10) ?? null, teams: teams.map((t) => [t.abbr, t.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1])), players: on.map((p) => [String(p.espn), p.name, abbr.get(String(p.team))!] as [string, string, string]), best, of: can.length };
}
const savedPeople = async (env: Env): Promise<People | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); const p = r ? (JSON.parse(r.value) as People) : null; return p?.v === PEOPLE_V ? p : null; };
/** Cron: once an hour, and at once when nothing is saved yet. A trade or a signing is on the page within the hour. */
export async function peopleTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 10 !== 3 || !env.STATS_DB) return false;
  const old = await savedPeople(env); if (old && old.season === seasonOf(now) && +now - Date.parse(old.at) < HOUR - 60_000) return false;
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify(await buildPeople(env, now))).run();
  return true;
}
export const readPeople = async (env: Env, now = new Date()): Promise<People | null> => { const p = await savedPeople(env); return p && p.season === seasonOf(now) ? p : null; };

// ---------- the map ----------
const R = 6, EDGE_X = 22, EDGE_Y = 24, FONT = 14, TALL = 12, WORDS = ["Better defense ↑", "Good at both", "Bad at both", "Better offense →"];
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
    for (const d of [0, 5, 11, 18, 26]) for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; opts.push({ x: x + Math.cos(a) * (R + 3 + d + w / 2) - w / 2, y: y + Math.sin(a) * (R + 8 + d * 0.8) - TALL / 2, w, h: TALL, d, cost: d * 1.6 + (i % 8 ? (i % 4 ? 1.5 : 0.8) : 0) }); }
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
  const dots = m.spots.map((s) => `<g data-a="${esc(s.abbr)}"${s.abbr === first ? ' class="on"' : ""}><circle class="rg" cx="${f1(s.x)}" cy="${f1(s.y)}" r="10"/><circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="${R}" fill="${color.get(s.abbr)}"/></g>`).join("");
  const names = m.spots.map((s) => `<text class="n" x="${f1(s.lx)}" y="${f1(s.ly + 11)}">${esc(s.abbr)}</text>`).join("");
  return `<svg viewBox="0 0 ${W} ${f1(m.H)}" role="img" aria-label="Every team by points scored and allowed per 100 possessions">${lines}${words}${leads}${dots}${names}</svg>`;
}
const MAP_CSS = `.mp{container-type:inline-size;max-width:560px;cursor:pointer;touch-action:manipulation}.mp svg{display:none;width:100%;overflow:visible}.mp text{font:400 ${FONT}px Wix,system-ui,sans-serif;fill:var(--mut)}.mp .n{font-weight:700;fill:var(--fg);letter-spacing:-.02em;paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}.mp .gr{stroke:#eceff3}.mp .av{stroke:#9aa3b0;stroke-width:1.5}.mp .ld{stroke:#9aa3b0}.mp g circle{stroke:#fff;stroke-width:1.5}.mp .rg{fill:none;stroke:var(--fg);stroke-width:2;display:none}.mp g.on .rg{display:block}
${STRIP_WIDTHS.map((w, i) => `@container ${i ? `(min-width:${w}px)` : ""}${i && STRIP_WIDTHS[i + 1] ? " and " : ""}${STRIP_WIDTHS[i + 1] ? `(max-width:${STRIP_WIDTHS[i + 1] - 0.01}px)` : ""}{.mp svg:nth-child(${i + 1}){display:block}}`).join("")}`;

// ---------- the page ----------
/** A place out of `of`, on its color: "#8" (his rule, Dec 29 2026). The same mark as `placeMark` on the player and team pages. */
const mark = (n: number, of = 30) => { const c = percentColor(Math.round((100 * (of - n)) / Math.max(1, of - 1))); return `<b class="pm" style="background:${c};color:${c === "#2b6cb0" ? "#fff" : "#0c1220"}">#${n}</b>`; };
const dotOf = (color: string) => `<i class="td" style="background:${esc(color)}"></i>`;
const signed = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
/** What the line over the map says about one team. */
const readOf = (t: Mapped) => `<a href="${teamHref(t.abbr)}"><b>${esc(t.name)}</b></a><span>${mark(t.off)} offense ${mark(t.def)} defense</span>`;
const nickOf = (full: string) => (/Trail Blazers$/.test(full) ? "Trail Blazers" : full.split(" ").pop()!);
/** How a name is matched: small letters, no accents, dots or apostrophes, so "doncic", "pj" and "deaaron" all find their man. */
export const plainKey = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.'’]/g, "");

function teamsPart(d: Awaited<ReturnType<typeof readRankings>>): { html: string; reads: Record<string, string> } {
  if (!d?.teams.length) return { html: `<p>No rankings yet. They start once every team has played ten games, and fill in by themselves.</p>`, reads: {} };
  const T = d.teams.filter((t): t is Mapped => t.off !== null && t.def !== null && typeof t.o === "number" && typeof t.d === "number"), whole = T.length === 30, tied = tiedStretch(d.teams);
  const reads = whole ? Object.fromEntries(T.map((t) => [t.abbr, readOf(t)])) : {};
  const map = whole ? `<p class="ms" id="ms" aria-live="polite">${readOf(T[0])}</p><div class="mp" id="mp">${STRIP_WIDTHS.map((w) => drawMap(T, w, T[0].abbr)).join("")}</div><p class="sub mk">Points per 100 possessions${d.statsAsOf ? `, through ${day(new Date(Date.parse(d.statsAsOf) - 86400_000).toISOString().slice(0, 10))}` : ""}. A square is 5 points. Tap a team to read it.</p>` : "";
  const row = (t: RankedTeam) => `${tied?.from === t.place ? `<tr class="tie"><td colspan="4">#${tied.from} to #${tied.to} are close. Their order is a rough guess.</td></tr>` : ""}<tr><td>${mark(t.place)}</td><td><a href="${teamHref(t.abbr)}"><b>${dotOf(readable(t.color))}${esc(t.name)}</b><small>${esc(t.record)}${Math.abs(t.byRecord - t.place) >= PLACES ? `<br>#${t.byRecord} by record` : ""}</small></a></td><td>${t.off === null ? "" : mark(t.off)}</td><td>${t.def === null ? "" : mark(t.def)}</td></tr>`;
  return { reads, html: `${map}<div class="hr"><h2>All 30</h2><span>Through ${day(d.through)}</span></div>${d.behind ? `<p class="warn">The latest games aren’t counted yet, so this is out of date.</p>` : ""}
<table class="tt"><thead><tr><th>Rank</th><th>Team</th><th>Offense</th><th>Defense</th></tr></thead><tbody>${d.teams.map(row).join("")}</tbody></table><p class="sub ft">Ranked by scoring margin and opponent, not wins. Blowout minutes are left out.</p>` };
}
function playersPart(p: People | null, teamOf: (abbr: string) => { name: string; color: string }): string {
  if (!p?.best.length) return `<p>The list of the best players isn’t ready yet. It fills in by itself.</p>`;
  const faces = p.best.some((b) => hasPoster(b.pid));
  return `<p class="sub bh">Points he adds per 100 possessions (EPM)${p.asOf ? `, as of ${day(p.asOf)}` : ""}. The ${p.of} players with regular minutes.</p><ol class="bps">${p.best.map((b, i) => { const t = teamOf(b.abbr); return `<li><a href="${playerHref(b.espn)}">${mark(i + 1, p.of)}${poster({ pid: b.pid, team: b.team }, 40, true, true) || (faces ? `<i class="np"></i>` : "")}<span><b>${esc(b.name)}</b><small>${dotOf(t.color)}${esc(t.name)}</small></span><em>${signed(b.epm)}</em></a></li>`; }).join("")}</ol>`;
}

const CSS = `h1{margin-bottom:12px}#sb[hidden],.pn[hidden],.fr[hidden]{display:none}
.fd{display:flex;align-items:center;gap:10px;height:48px;padding:0 14px;border-radius:14px;background:var(--pale);color:var(--mut)}.fd svg{flex:none}.fd input{all:unset;flex:1;min-width:0;height:48px;font:inherit;font-size:17px;color:var(--fg)}.fd input::placeholder{color:var(--mut)}.fd:focus-within{outline:2px solid var(--fg)}.fd input::-webkit-search-cancel-button{display:none}
.fr{margin-top:6px;min-height:60vh}.fr a{display:flex;align-items:center;min-height:52px;border-bottom:1px solid var(--line);text-decoration:none;font-size:17px;font-weight:600}.fr a:active,.tt a:active,.bps a:active{opacity:.55}.fr small{margin-left:auto;padding-left:10px;font-weight:400;font-size:14px;color:var(--mut);white-space:nowrap}.fr p{color:var(--mut);margin:14px 0}
.td{width:11px;height:11px;border-radius:6px;flex:none;display:inline-block;margin-right:8px}
.pm{display:inline-block;box-sizing:border-box;flex:none;min-width:44px;text-align:center;border-radius:7px;padding:5px 7px;font-size:16px;font-weight:700;line-height:1;white-space:nowrap}
.sw{margin:14px 0 18px}.sw button{flex:1}
.ms{margin:0 0 8px;min-height:56px}.ms a{display:inline-block;text-decoration:none;font-size:19px;line-height:26px}.ms a b:after{content:" ›";color:var(--mut);font-weight:400}.ms span{display:block;white-space:nowrap;color:var(--mut);font-size:15px}.ms .pm{margin:0 4px 0 8px}.ms span .pm:first-child{margin-left:0}.mk{font-size:14px;margin:8px 0 0}
.hr{display:flex;align-items:baseline;gap:10px;margin:28px 0 6px}.hr h2{margin:0}.hr span{color:var(--mut);font-size:15px}
.tt{table-layout:fixed}.tt th{font-size:14px;padding:8px 0}.tt th:nth-child(1){width:56px}.tt th:nth-child(n+3){width:68px;text-align:center}.tt td{padding:0;vertical-align:middle}.tt td:nth-child(n+3){text-align:center}.tt td a{display:block;padding:8px 0;text-decoration:none}.tt td a b{font-size:17px;font-weight:600;display:flex;align-items:center}.tt small{display:block;margin-left:19px;font-size:14px;color:var(--mut)}.tt .tie td{padding:14px 0 10px;font-size:15px;color:var(--mut)}
.ft{font-size:14px;margin-top:16px}.bh{font-size:14px;margin:0 0 6px}
.bps{list-style:none;margin:0;padding:0}.bps li{border-top:1px solid var(--line)}.bps a{display:flex;align-items:center;gap:10px;min-height:58px;text-decoration:none}.bps span{flex:1;min-width:0}.bps span b{font-size:17px;font-weight:600;display:block;line-height:1.25}.bps small{display:flex;align-items:center;font-size:14px;color:var(--mut)}.bps small .td{width:9px;height:9px;margin-right:6px}.bps em{font-style:normal;font-size:17px;font-weight:600;font-variant-numeric:tabular-nums}.np{width:40px;flex:none}
${MAP_CSS}`;

/** Every listener is on something the page owns, so leaving the page ends it (src/app.ts). A tap moves nothing: the switch, the box and the line over the map all keep their place. */
const script = (find: [key: string, name: string, under: string, color: string, href: string][], reads: Record<string, string>) => `{const F=${JSON.stringify(find)},S=${JSON.stringify(reads)},$=i=>document.getElementById(i),q=$("fq"),r=$("fr"),b=$("sb");
const E=s=>s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const look=()=>{const t=q.value.trim().toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f.'’]/g,"");r.hidden=!t;b.hidden=!!t;if(!t)return;const m=[];for(const f of F)if((" "+f[0]).includes(" "+t)){m.push(f);if(m.length>7)break}
r.innerHTML=m.length?m.map(f=>'<a href="'+f[4]+'"><i class="td" style="background:'+f[3]+'"></i>'+E(f[1])+"<small>"+E(f[2])+"</small></a>").join(""):"<p>Nobody by that name. Try a last name.</p>"};
q.addEventListener("input",look);if(q.value)look();
const sw=[...b.querySelectorAll(".sw button")],pn=[...b.querySelectorAll(".pn")];sw.forEach((x,i)=>x.addEventListener("click",()=>{sw.forEach((y,j)=>y.setAttribute("aria-pressed",String(i===j)));pn.forEach((p,j)=>{p.hidden=i!==j})}));
const mp=$("mp"),ms=$("ms");if(mp)mp.addEventListener("click",e=>{let best=null,d=1e9;for(const g of mp.querySelectorAll("g[data-a]")){const c=g.lastElementChild.getBoundingClientRect();if(!c.width)continue;const k=Math.hypot(c.x+c.width/2-e.clientX,c.y+c.height/2-e.clientY);if(k<d){d=k;best=g.dataset.a}}
if(!best||!S[best])return;for(const g of mp.querySelectorAll("g[data-a]"))g.classList.toggle("on",g.dataset.a===best);ms.innerHTML=S[best]})}`;

export function statsHtml(d: Awaited<ReturnType<typeof readRankings>>, p: People | null): Response {
  const ranked = new Map((d?.teams ?? []).map((t) => [t.abbr, t])), full = new Map(p?.teams ?? []);
  const teamOf = (abbr: string) => ({ name: ranked.get(abbr)?.name ?? nickOf(full.get(abbr) ?? abbr), color: ranked.has(abbr) ? readable(ranked.get(abbr)!.color) : "#9aa3b0" });
  const names = p?.teams ?? [...ranked.values()].map((t) => [t.abbr, t.name] as [string, string]);
  const find: Parameters<typeof script>[0] = [...names.map(([abbr, name]) => { const t = teamOf(abbr); return [plainKey(`${name} ${t.name} ${abbr}`), name, "Team", t.color, teamHref(abbr)] as [string, string, string, string, string]; }),
    ...(p?.players ?? []).map(([espn, name, abbr]) => { const t = teamOf(abbr), short = shortName(name); return [plainKey(short === name ? name : `${name} ${short}`), name, t.name, t.color, playerHref(espn)] as [string, string, string, string, string]; })];
  const teams = teamsPart(d);
  return page("Stats", `${nav("stats")}<h1>Stats</h1><label class="fd">${ICON.find}<input type="search" id="fq" placeholder="Player or team" aria-label="Find a player or team" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label><div class="fr" id="fr" hidden></div>
<div id="sb"><div class="sg sw" role="group" aria-label="Teams or players"><button type="button" aria-pressed="true"><span>Teams</span></button><button type="button" aria-pressed="false"><span>Players</span></button></div>
<div class="pn">${teams.html}</div><div class="pn" hidden>${playersPart(p, teamOf)}</div></div>`, { css: CSS, script: script(find, teams.reads), about: "Every team and player, and how the league stands" });
}
export const statsPage = async (env: Env, now = new Date()): Promise<Response> => { const [d, p] = await Promise.all([readRankings(env, now), readPeople(env, now)]); return statsHtml(d, p); };
