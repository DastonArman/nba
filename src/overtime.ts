/**
 * The last part of a player's page and of a team's page: every season as a table, then one stat at a time through this season's games.
 * His picks (Dec 28 and 29 2026): "Tables for each season, but one stat for by game this season", and "2 with an option to show absolute value instead in a selector
 * not too annoying looking and 3". So the table shows one kind of number at a time, and the stats to pick from sit in one row that slides.
 * On a player's page the games share their place with his career: `trends`.
 * It works nothing out: the numbers come from stats/src/seasonmarks.ts, the games from src/gamelog.ts.
 */
import type { End } from "./levels";
import { careerChart, CAREER_CSS, numMark, trendChart, trendRead, TREND_OVER, type Trend } from "./charts";
import type { BoxGame } from "./gamelog";
import { CAREER_JS, GAMES_JS, TOUCH_CSS } from "./touch";
import { HEAD_CSS, headTap, type Named } from "./statnames";
import { esc, opens } from "./ui";

export interface Cell { /** its mark, ready drawn, or "" when it can't be ranked */ mark: string; /** the number with its unit */ val: string; /** where it stands, 0 to 100, so the number keeps the color of its mark when the table is switched (his pick, Dec 29 2026) */ p?: number }
export interface Season { /** 2026-27 */ y: string; gp: number; /** a player's minutes a game, under the season */ min?: number; cells: (Cell | null)[] }
/** Seasons shown before he asks for the rest. */
export const FIRST = 6;
/**
 * `kinds`: what the table can show, the one it opens with first. Newest season on top. Both numbers are always in the cell, so switching moves nothing.
 * The seasons stand beside the part that slides, never on top of it, so a mark and its heading are cut by the same edge and nothing overlaps (his "Fix the UI scrolling
 * overlapping issues", Dec 29 2026). It stops on whole columns. The lines between rows belong to the box around both, so they never break.
 */
export function seasonTable(o: { names: Named[]; seasons: Season[]; kinds: [string, string]; /** what a mark is, in the card of every heading: a tap on a heading or on any number under it opens it */ small: string }): string {
  const S = o.seasons, more = S.length > FIRST, old = (j: number) => (j >= FIRST ? ' class="old"' : ""), games = (s: Season) => `${s.gp} ${s.gp === 1 ? "game" : "games"}`, wide = S.some((s) => s.min != null), under = (s: Season) => (s.min == null ? games(s) : `${s.gp} gm, ${s.min.toFixed(0)} min`); if (!S.length) return "";
  return `<section class="ot"><div class="hd"><h2>By season</h2><div class="sg ks" role="group" aria-label="What the table shows">${o.kinds.map((k, i) => `<button type="button" data-kind="${i}" aria-pressed="${!i}"><span>${esc(k)}</span></button>`).join("")}</div></div>${more ? `<button type="button" class="al" aria-expanded="false">All ${S.length} seasons</button>` : ""}
<div class="tb${S.some((s) => s.cells.some((c) => c?.mark.includes('class="pw"'))) ? " tall" : ""}"><div class="ys${wide ? " mins" : ""}" aria-hidden="true">${S.map((s, j) => `<div${old(j)}>${esc(s.y.slice(2))}<small>${under(s)}</small></div>`).join("")}</div><div class="sx" tabindex="0" role="region" aria-label="Every season, slides sideways"><table class="ht" data-cols><tr><td class="vh">Season</td>${o.names.map((n) => `<th scope="col">${headTap(n, `<p>${esc(n[1])}</p><p class="sm">${esc(o.small)}</p>`)}</th>`).join("")}</tr>${S.map((s, j) => `<tr${old(j)}><th scope="row" class="vh">${esc(s.y)}, ${games(s)}${s.min == null ? "" : `, ${s.min.toFixed(0)} minutes a game`}</th>${s.cells.map((c) => `<td><div><span class="k0">${c?.mark || "–"}</span><span class="k1">${!c ? "–" : c.p === undefined ? esc(c.val) : numMark(esc(c.val), c.p)}</span></div></td>`).join("")}</tr>`).join("")}</table></div></div></section>`;
}

export interface GameStat { name: string; /** the card a tap on the number opens */ means: string; /** the mark for his last ten games, or "" */ mark: string; /** "28 points a game" with the number first */ val: string; unit: string; /** the same ten games as a rate, "29 per 75": what the mark ranks */ rate?: string; trend: Trend }
/** One stat at a time, game by game, with the average of the last ten. A stat with too few games for a line isn't offered. */
export type Night = Pick<BoxGame, "night" | "home" | "oppShort" | "us" | "them">;
/** A game under a finger: the day, "at Kings" and "won 117-111". */
const nightSaid = (at: string, g: Night): string[] => { const d = at.replace(/-/g, ""), day = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6))).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); return [day, `${g.home ? "vs" : "at"} ${g.oppShort}`, `${g.us > g.them ? "won" : "lost"} ${Math.max(g.us, g.them)}-${Math.min(g.us, g.them)}`]; };
interface Part { name: string; html: string; attrs: string }
/** This season's half: a part for each stat that has a line, and what a finger reads. */
function byGame(stats: GameStat[], games: Night[]): { parts: Part[]; attr: string } {
  const S = stats.map((s) => ({ s, chart: trendChart(s.trend) })).filter((x) => x.chart); if (!S.length) return { parts: [], attr: "" };
  const by = new Map(games.map((g) => [g.night, g])), pts = S[0].s.trend.pts, read = pts.every((p) => by.has(p.at)); // every stat counts the same games, so they are listed once
  return { attr: read ? ` data-games="${esc(JSON.stringify(pts.map((p) => nightSaid(p.at, by.get(p.at)!))))}"` : "", parts: S.map(({ s, chart }) => ({ name: s.name, attrs: read ? ` data-v="${esc(JSON.stringify(trendRead(s.trend)))}" data-u="${esc(s.unit.replace(/ a game$/, ""))}"${s.trend.thirds ? ` data-ten="Average of ${TREND_OVER} games"` : ""}` : "", html: `${readout(s.name, s.means, `${s.mark}<span><b>${esc(s.val)}</b> ${esc(s.unit)}<small>${s.rate ? `Last ${TREND_OVER} games: ${esc(s.rate)}` : `Average of the last ${TREND_OVER}`}</small></span>`)}${chart}` })) };
}
/** The number over a chart, and the card it opens. A finger on the chart rewrites what is in it, never the card. */
const readout = (name: string, means: string, inside: string) => opens("rd", inside, esc(name), `<p>${esc(means)}</p>`, true);
const chips = (names: { name: string; in?: string }[]) => (names.length > 1 ? `<div class="cs" role="group" aria-label="Pick a stat">${names.map((x, i) => `<button type="button" data-stat="${esc(x.name)}"${x.in ? ` data-in="${x.in}"` : ""} aria-pressed="${!i}">${esc(x.name)}</button>`).join("")}</div>` : "");
export function gamePicker(stats: GameStat[], games: Night[]): string {
  const { parts, attr } = byGame(stats, games); if (!parts.length) return "";
  return `<section class="gp" id="trends"${attr}><h2>This season, game by game</h2>${chips(parts)}<div class="gw">${parts.map((p, i) => `<div data-of="${esc(p.name)}"${p.attrs}${i ? " hidden" : ""}>${p.html}</div>`).join("")}</div></section>`;
}

/** One stat over his career. `v`: what the line draws, a percentile or a rating; `said`: the mark (safe HTML) and the plain words for each season. */
export interface CareerStat { name: string; v: (number | null)[]; /** null: a percentile */ color: string | null; said: { mark: string; val: string; unit: string }[]; means: string; /** one line under the chart, only when the line can't be read without it */ note?: string; /** DARKO: `said` is the level and his number, and the chart has the levels behind it (src/levels.ts) */ end?: End; /** the whole line in one sentence, over it */ tale?: string }
export interface Years { y: string; /** null when we don't know his birthday */ age: number | null; gp: number }
/**
 * A player's stats over time in one place (his picks, Dec 29 2026: "1 + 3", a switch between Career and This season over one row of stats, and his age along the bottom). DARKO's three are stats of their own in the row, "not overlaid on the overall DARKO number";
 * nobody has them game by game, so they are only there under Career. A first-year player has no career to draw: he keeps the games alone.
 */
export function trends(career: CareerStat[], years: Years[], stats: GameStat[], games: Night[]): string {
  const x = years.map((s) => +s.y.slice(0, 4)), aged = years.every((s) => s.age != null), under = years.map((s) => (aged ? String(s.age) : `’${s.y.slice(-2)}`));
  const line = (s: Years) => `${s.y}${aged ? `, age ${s.age}` : ""}, ${s.gp} ${s.gp === 1 ? "game" : "games"}`, rd = (c: CareerStat, i: number) => { const q = c.said[i]; return c.end ? `<span><b>${esc(q.val)}</b><small>${esc(line(years[i]))}</small></span>${q.unit ? `<em>${esc(q.unit)}<small>${esc(c.name)}</small></em>` : ""}` : `${q.mark}<span><b>${esc(q.val)}</b> ${esc(q.unit)}<small>${esc(line(years[i]))}</small></span>`; };
  const C = career.map((c, k) => ({ c, chart: careerChart({ x, under, aged, v: c.v, color: c.color, label: `${c.name} by season`, end: c.end }, `cr${k}`) })).filter((q) => q.chart); if (!C.length) return gamePicker(stats, games);
  const { parts, attr } = byGame(stats, games), both = parts.length > 0, inC = new Set(C.map((q) => q.c.name)), inG = new Set(parts.map((p) => p.name)), names = C.map((q) => q.c.name);
  // each view keeps its own order: a stat only the games have goes right after the one before it there
  parts.forEach((p, i) => { if (!inC.has(p.name)) names.splice(i ? names.indexOf(parts[i - 1].name) + 1 : names.length, 0, p.name); });
  const row = names.map((name) => ({ name, in: !both || (inC.has(name) && inG.has(name)) ? undefined : inC.has(name) ? "c" : "g" })), N = years.length - 1;
  return `<section class="gp" id="trends" data-mode="c" data-under="${esc(JSON.stringify(aged ? years.map((s) => `age ${s.age}`) : years.map((s) => s.y)))}"${attr}><div class="hd"><h2>${both ? "Trends" : "Career"}</h2>${both ? `<div class="sg ks" role="group" aria-label="Career or this season">${[["c", "Career"], ["g", "This season"]].map(([k, w], i) => `<button type="button" data-go="${k}" aria-pressed="${!i}"><span>${w}</span></button>`).join("")}</div>` : ""}</div>${chips(row)}<div class="gw">${C.map(({ c, chart }) => `<div data-of="c${esc(c.name)}" data-c="${esc(JSON.stringify(years.map((_, i) => rd(c, i))))}"${c.name === row[0].name ? "" : " hidden"}>${c.tale ? `<p class="tale">${esc(c.tale)}</p>` : ""}${readout(c.name, c.means, rd(c, N))}${chart}${c.note ? `<p class="note">${esc(c.note)}</p>` : ""}</div>`).join("")}${parts.map((p) => `<div data-of="g${esc(p.name)}"${p.attrs} hidden>${p.html}</div>`).join("")}</div></section>`;
}

/** Goes after STRIP_CSS and TREND_CSS (src/charts.ts). */
export const OVER_CSS = `.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.ot,.gp{margin-top:32px}.ot h2,.gp h2{margin:0}.hd{display:flex;justify-content:space-between;align-items:center;min-height:44px}
.al{all:unset;box-sizing:border-box;min-height:44px;display:flex;align-items:center;padding:0 8px;font-size:16px;color:var(--mut);cursor:pointer}.ks button:focus-visible,.al:focus-visible,.cs button:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}
.al{width:max-content;padding:0 16px;margin-top:4px;background:var(--pale);border-radius:22px;color:var(--fg)}.al[aria-expanded=true]{color:var(--fg)}.ot:not(.all) .old{display:none!important}
.tb{--h:46px;--r:52px;--w:84px;display:flex;margin-right:-18px;background:repeating-linear-gradient(var(--line) 0 1px,transparent 1px var(--r)) 0 var(--h)/100% calc(100% - var(--h)) no-repeat}.ys{flex:none;width:72px;padding-top:var(--h);font-size:16px;font-weight:600;line-height:1.25}.ys div{height:var(--r);box-sizing:border-box;padding-top:8px;white-space:nowrap}.ys.mins{width:104px}.ys small{display:block;font-size:14px;font-weight:400;color:var(--mut)}
.sx{flex:1;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none;position:relative;container-type:inline-size}.sx::-webkit-scrollbar,.cs::-webkit-scrollbar{display:none}.sx.off{-webkit-mask:linear-gradient(90deg,transparent,#000 14px);mask:linear-gradient(90deg,transparent,#000 14px)}
.ht{display:block;width:max-content;font-size:16px;text-align:center;padding-right:calc(var(--c)/2)}.ht{--c:calc(100cqw/3.5)}.ht tbody{display:block}.ht tr{display:flex;height:var(--r);align-items:center}.ht tr:first-child{height:var(--h)}.ht tr>:not(.vh){box-sizing:border-box;flex:none;width:var(--c);padding:0 3px;border:0;scroll-snap-align:start}.ht tr>.vh{position:absolute;padding:0;border:0}.ht th{font-size:14px;font-weight:600;line-height:1.15;color:var(--fg);text-align:center}.ht td div{display:grid;place-items:center}.tb.tall{--r:78px}.tall .ht tr:not(:first-child){align-items:flex-start;padding-top:7px;box-sizing:border-box}.tall .ht td div{place-items:start center}.ht td span{grid-area:1/1;white-space:nowrap}.ht tr>:not(.vh){animation:cut linear both;animation-timeline:view(inline);animation-range:exit 0% exit 22%}@keyframes cut{to{opacity:0}}.ot:not(.k) .k1,.ot.k .k0{visibility:hidden}
@container(max-width:260px){.ht{--c:calc(100cqw/2.5)}}@container(min-width:400px){.ht{--c:calc(100cqw/5.5)}}
.cs{display:flex;gap:8px;overflow-x:auto;margin:10px -18px 0;padding:0 18px;scrollbar-width:none;overscroll-behavior-x:contain}.cs button{all:unset;box-sizing:border-box;flex:none;min-height:44px;padding:0 14px;display:grid;place-items:center;border-radius:22px;background:var(--pale);font-size:16px;font-weight:600;cursor:pointer}.cs button[aria-pressed=true]{background:var(--fg);color:#fff}
.gw{margin-top:16px;display:grid}.gw>div{grid-area:1/1;min-width:0}.gw>[hidden]{display:block;visibility:hidden}.ht .hb{width:100%;min-width:0}.rd{cursor:pointer;touch-action:manipulation;display:flex;align-items:center;gap:12px;margin:0 0 10px;min-height:48px;font-size:18px;line-height:1.3}.rd span b{font-size:22px}.rd small{display:block;font-size:14px;color:var(--mut)}.rd .dt{box-sizing:border-box;flex:none;min-width:64px;text-align:center;font-size:16px;font-weight:700;line-height:1;border-radius:10px;padding:12px 8px;background:var(--fg);color:#fff;white-space:nowrap}.rd em{margin-left:auto;text-align:right;font-style:normal;font-size:16px;color:var(--mut);white-space:nowrap;font-variant-numeric:tabular-nums}.tale{margin:0 0 8px;font-size:22px;font-weight:700;line-height:1.25;letter-spacing:-.02em;text-wrap:balance}.tale+.rd span b{font-size:18px;font-weight:600}.gp[data-mode=c] [data-in=g],.gp[data-mode=g] [data-in=c]{display:none}.gw .note{margin:8px 0 0}${HEAD_CSS}${CAREER_CSS}${TOUCH_CSS}`;
/** Listens on its own buttons only, so it needs nothing from the page. */
export const OVER_JS = `for(const t of document.querySelectorAll(".ot"))t.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.kind){const k=b.dataset.kind==="1";t.classList.toggle("k",k);for(const x of t.querySelectorAll("[data-kind]"))x.setAttribute("aria-pressed",String(x===b))}else{const on=t.classList.toggle("all");b.setAttribute("aria-expanded",String(on))}});
for(const x of document.querySelectorAll(".sx"))x.addEventListener("scroll",()=>x.classList.toggle("off",x.scrollLeft>2),{passive:true});
for(const g of document.querySelectorAll(".gp")){const L=[...g.querySelectorAll("[data-stat]")],pick=b=>{for(const x of L)x.setAttribute("aria-pressed",String(x===b));const w=(g.dataset.mode||"")+b.dataset.stat;for(const d of g.querySelectorAll("[data-of]"))d.hidden=d.dataset.of!==w};let kept=null;
g.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.stat){kept=null;pick(b)}else if(b.dataset.go&&b.dataset.go!==g.dataset.mode){const on=L.find(x=>x.getAttribute("aria-pressed")==="true")||L[0],m=b.dataset.go,has=x=>!x.dataset.in||x.dataset.in===m;g.dataset.mode=m;for(const x of g.querySelectorAll("[data-go]"))x.setAttribute("aria-pressed",String(x===b));const to=kept&&has(kept)?kept:has(on)?on:L.find(has);kept=to===on||to===kept?null:on;pick(to);const r=to.closest(".cs");if(r)r.scrollLeft=Math.max(0,to.offsetLeft-r.offsetLeft-18)}})}${GAMES_JS}${CAREER_JS}`;
