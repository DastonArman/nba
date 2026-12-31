/**
 * /pair/<ESPN id>-<ESPN id>. The page's job: how do these two men, and their team, change when one of them sits.
 * Daston's picks over four rounds of mocks, Dec 29 2026: one table for both men with a face over every With and Without (faded = off the floor), free throw attempts as a row, no arrows ("I do want to fix how non
 * intuitive the arrows are"), then where the team would rank, with offense and defense split out. Since Dec 31 2026 a poster on top says who changes (his pick "3. The other one in gray", seen on five pairs: a sentence there was out on Dec 29). Left out by him: bold only for the big changes, a row for all minutes, the team first.
 * Everything comes from `readPairs` in src/pairs.ts; nothing is worked out here.
 */
import { MARK_CSS, numMark, placeMark, shareMark, stepOf, tint, TINT_CSS } from "./charts";
import type { Env } from "./ingest";
import { pairHref, playerHref } from "./links";
import { findPair, readPairs, type Beside, type Half, type Help, type Pair, type Stat } from "./pairs";
import { heroColors, poster, standing } from "./playerart";
import { pairSay, type Side } from "./pairsay";
import { day, typo } from "./posterpage";
import { HEAD_CSS, headTap, NAME_CSS, nameTap, PAIR, PLACES, TAP_LINE } from "./statnames";
import { caught } from "./log";
import { nick } from "./rows";
import { shortNames } from "./shortnames";
import { standsAt } from "./pairstories";
import { MARKS_V, type Cuts } from "../stats/src/seasonmarks";
import { back, emptyPage, goRows, nav, page, tapNote } from "./ui";

const ROWS: Stat[] = ["pts", "fga", "fta", "ast"];
const RANK = "<p>Where the team would rank out of 30 if it always played the way it did in those minutes.</p><p>Our estimate.</p>";
const mins = (n: number) => (n < 100 ? Math.round(n) : Math.round(n / 10) * 10).toLocaleString("en-US");
const names = (p: Pair): [string, string] => { const s = shortNames([p.a.name, p.b.name]); return [s.get(p.a.name) ?? p.a.name, s.get(p.b.name) ?? p.b.name]; };
/** "Last season and this one", said for the seasons both men were on the team. */
export const spanOf = (seasons: string[], season: string) => (seasons.length > 1 ? "Last season and this one" : seasons[0] === season ? "This season" : "Last season");
const off = (h: string) => `<span class="off">${h}</span>`, pic = (h: Half, team: string, size: number) => `<span class="fc">${poster({ pid: h.pid, team }, size, true, true)}</span>`, go = '<i class="cvr" aria-hidden="true"></i>';
/**
 * The three ways in, all his pick "All three" (Dec 29 2026) after "Only thing im not happy about is the entry point" about a plain row of words. Each shows real numbers before the tap, and a page never gets more than one.
 * On a team's page: its two biggest scorers, and where it would rank with both, one or neither.
 */
export function pairStrip(p: Pair | null, team: string): string {
  if (!p) return ""; const [a, b] = names(p), said = ["Both", `Only ${a}`, `Only ${b}`, "Neither"];
  return `<a class="lu" href="${pairHref(p.a.espn, p.b.espn)}"><h2>With and without ${typo(a)} and ${typo(b)}${go}</h2><span class="g">${p.cells.map((c, i) => { const A = pic(p.a, p.team, 38), B = pic(p.b, p.team, 38); return `<span><span class="fs">${i > 1 ? off(A) : A}${i % 2 ? off(B) : B}</span>${c.place ? placeMark(c.place[0]) : '<b class="nn">–</b>'}<small>${typo(said[i])}</small></span>`; }).join("")}</span><small>Where the ${typo(team)} would rank${p.cells.some((c) => !c.place) ? ". –: too few minutes" : ""}</small></a>`;
}
/** On a player's page: his points with and without each big teammate. The whole row is the way in. */
export function matesTable(l: Beside[], cuts: Cuts = {}, season = ""): string {
  if (!l.length) return ""; const called = shortNames([l[0].me.name, ...l.map((x) => x.mate.name)]), num = (x: number) => { const at = standsAt(cuts, "pts", x); return `<u${tint(at === null ? null : stepOf(at))}>${Math.round(x)}</u>`; };
  return `<section class="wt"><div class="wh"><h2>With and without</h2><p>His points per 75 possessions${season ? `, ${spanOf([...new Set(l.flatMap((x) => x.pair.seasons))], season).toLowerCase()}` : ""}</p><span>With</span><span class="x">Without</span></div>${l.map(({ me, mate, pair }) => `<a href="${pairHref(pair.a.espn, pair.b.espn)}">${pic(mate, pair.team, 40)}<b>${typo(called.get(mate.name) ?? mate.name)}</b><span><i class="vh">with: </i>${num(me.on.pts)}</span><span class="x"><i class="vh">without: </i>${num(me.off.pts)}</span>${go}</a>`).join("")}</section>`;
}
/**
 * On a player's page, under that table: where his teammates shoot from with and without him (his pick "A table" over bars and a court, Dec 29 2026). Every number is a share, so it has a % ("so it's easier to interpret than
 * just numbers like 44 or 17"). A face over each column, faded = off the floor. Each share sits on the color of its standing among other top scorers' teammates (`standOf`; his picks the same day: "Color on both columns", then
 * "maybe we don't need change column if we color both columns"). Only the heading "With him" is bold: "ppl should in their mind want to think about it as emphasizing with them, and the effect they have on their teammates shots".
 */
export function shotsTable(h: Help | null, season: string): string {
  if (!h) return ""; const face = poster({ pid: h.pid, team: h.team }, 40, true, true);
  return `<section class="ts" id="shots" data-row><h2>His teammates’ shots</h2>${tapNote("Share of their shots from each spot", "His teammates’ shots", `${spanOf(h.seasons, season)}. The same teammates both times. Orange is better than other top scorers’ teammates get, blue is worse.`)}<table><thead><tr><td></td><th scope="col" class="x"><span class="fc">${face}</span>With him</th><th scope="col"><span class="fc off">${face}</span>Without</th></tr></thead><tbody>${["Rim", "Other twos", "Threes"].map((spot, i) => `<tr><th scope="row">${spot}</th><td>${shareMark(`${h.on[i]}%`, h.pct.on[i])}</td><td>${shareMark(`${h.off[i]}%`, h.pct.off[i])}</td></tr>`).join("")}</tbody></table></section>`;
}
/** On a game's page before tip, under a team's missing men: the teammate whose scoring changes most without one of them. */
export function stepLine(x: Beside | null): string {
  if (!x) return ""; const n = shortNames([x.me.name, x.mate.name]), me = typo(n.get(x.me.name) ?? x.me.name), mate = typo(n.get(x.mate.name) ?? x.mate.name);
  return `<a class="wo" href="${pairHref(x.pair.a.espn, x.pair.b.espn)}">${pic(x.me, x.pair.team, 40)}<span><b>${me} without ${mate}: ${Math.round(x.me.off.pts)} points</b><small>${Math.round(x.me.on.pts)} with him, per 75 possessions</small></span>${go}</a>`;
}
const GO = ".cvr{flex:none;width:8px;height:8px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:5px}.fc{display:flex;flex:none}";
export const STRIP_PAIR_CSS = `${GO}.lu{display:block;margin-top:32px;color:var(--fg);text-decoration:none}.lu:active,.wt a:active,.wo:active{opacity:.6}.lu h2{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:0 0 12px;color:var(--fg)}.lu .g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;text-align:center}.lu .fs{display:flex;justify-content:center;gap:2px;margin-bottom:8px}.lu .off{display:flex;opacity:.36;filter:grayscale(1)}.lu .pl{font-size:18px}.lu .nn{display:inline-block;padding:5px 0;font-size:18px;line-height:1;font-weight:400;color:var(--mut)}.lu small{display:block;font-size:14px;line-height:1.3;color:var(--mut);margin-top:6px}.lu .g small{overflow-wrap:normal}/* on a small phone a column is as wide as its longest word, so a name is never broken in two */@media(max-width:374px){.lu .g{grid-template-columns:repeat(4,auto);justify-content:space-between;gap:4px}.lu .g>span{display:flex;flex-direction:column;align-items:center}.lu .g small{width:min-content;margin:6px 0 0}.lu .fc svg,.lu .fc img{width:30px;height:30px}.lu .fs{gap:1px}}`;
export const MATES_CSS = `${GO}${TINT_CSS}.wt u{text-decoration:none;box-sizing:border-box;min-width:46px;text-align:center;border-radius:7px;padding:5px 3px;line-height:1.1}.wt{margin-top:32px;--c:64px;font-variant-numeric:tabular-nums}.wt .wh,.wt a{display:grid;grid-template-columns:minmax(0,1fr) var(--c) var(--c) 22px}.wh h2{margin:0;grid-column:1}.wh p{grid-column:1;grid-row:2;margin:0;padding-bottom:8px;font-size:14px;line-height:1.3;color:var(--mut)}.wh span{grid-row:2;align-self:stretch;display:flex;align-items:flex-end;justify-content:center;padding-bottom:8px;font-size:14px;line-height:1.3;color:var(--mut)}.wh span.x{color:var(--fg);font-weight:600}.wt .x{background:#f1f3f7}.wt a{grid-template-columns:40px minmax(0,1fr) var(--c) var(--c) 22px;column-gap:0;align-items:center;min-height:56px;border-top:1px solid var(--line);color:var(--fg);text-decoration:none}.wt a:last-child{border-bottom:1px solid var(--line)}.wt a b{padding:6px 0 6px 10px;font-size:18px;line-height:1.2;font-weight:600}.wt a span:not(.fc){display:flex;align-items:center;justify-content:center;align-self:stretch;font-size:18px}.wt a span.x{font-size:22px;font-weight:700}.wt .cvr{justify-self:end}@media(max-width:350px){.wt{--c:58px}.wt a b{font-size:16px}}`;
export const SHOTS_CSS = `.ts{margin-top:32px;scroll-margin-top:calc(76px + env(safe-area-inset-top))}.ts h2{margin:0}.ts p{margin:4px 0 12px;font-size:14px;line-height:1.4;color:var(--mut)}.ts table{border-collapse:collapse;width:100%;table-layout:fixed;margin:0;font-variant-numeric:tabular-nums}.ts th,.ts td{border:0;padding:0;font-size:18px;text-align:center;font-weight:400;color:var(--fg)}.ts thead th{width:84px;padding:8px 0;font-size:14px;line-height:1.3;color:var(--mut)}.ts thead .fc{justify-content:center;margin-bottom:4px}.ts .off{opacity:.36;filter:grayscale(1)}.ts tbody tr{height:48px;border-top:1px solid var(--line)}.ts tbody tr:last-child{border-bottom:1px solid var(--line)}.ts tbody th{text-align:left;font-weight:600}.ts thead th.x{color:var(--fg);font-weight:600}.ts em{display:inline-block;min-width:52px;padding:4px 7px;box-sizing:border-box;border-radius:7px;font-style:normal;font-weight:700;line-height:1.3}`;
export const STEP_CSS = `${GO}.wo{display:flex;align-items:center;gap:10px;margin:8px 0;padding:10px 12px;background:var(--pale);border-radius:12px;color:var(--fg);text-decoration:none;font-size:16px;line-height:1.35}.wo:active{opacity:.6}.wo>span:not(.fc){flex:1;min-width:0}.wo b{font-weight:700}.wo small{display:block;font-size:14px;color:var(--mut)}`;

/** The poster: he who changes in color, the man off the floor faded behind him; when both change or neither does, both in color with their points. */
export function pairPoster(p: Pair, cuts: Cuts = {}): string {
  const s = pairSay(p, cuts), c = heroColors(p.team), im = (h: Half, size: number, cl: string) => `<span class="im ${cl}">${standing(h.pid, c.jersey, size)}</span>`, [x, y] = s.sides;
  const nums = (a: number, b: number, other = "") => `<div class="n"><span><b>${a}</b><small>with${other ? ` ${typo(other)}` : ""}</small></span><span><b class="g">${b}</b><small>without</small></span></div>`;
  const man = (q: Side) => `<div><b class="nm">${typo(q.name)}</b>${nums(Math.round(q.half.on.pts), Math.round(q.half.off.pts))}${im(q.half, 165, "")}</div>`;
  return `<section class="pp" style="background:${c.back};color:${c.ink}"><h2>${typo(s.title)}</h2><p>${typo(s.under)}</p>${s.kind === "one" ? `<div class="low">${nums(x.with, x.without, y.name)}${im(y.half, 135, "i2 gone")}${im(x.half, 170, "i1")}</div>` : `<div class="two">${[p.a, p.b].map((h) => man(s.sides.find((q) => q.half === h)!)).join("")}</div>`}</section>`;
}
const POSTER_CSS = `.pp{position:relative;overflow:hidden;margin:16px -18px 18px;padding:20px 18px 0}.pp h2{margin:0;color:inherit;font-size:28px;line-height:1.12;font-weight:700;letter-spacing:-.02em;text-wrap:balance}.pp p{margin:8px 0 0;font-size:16px;line-height:1.35;text-wrap:pretty}.pp .n{display:flex;gap:18px;align-items:flex-end;font-variant-numeric:tabular-nums}.pp .n span{display:block}.pp .n b{display:block;font-size:28px;line-height:1;font-weight:400}.pp .n b.g{font-size:44px;font-weight:700}.pp small{display:block;font-size:14px;line-height:1.25;margin-top:4px}.pp .im{line-height:0;pointer-events:none}.pp .low{position:relative;height:178px;margin-top:6px}.pp .low .n{position:absolute;left:0;top:14px;z-index:2}.pp .low .im{position:absolute;bottom:0}.pp .i1{right:-30px;z-index:1}.pp .i2{right:78px}.pp .gone{filter:grayscale(1);opacity:.5}.pp .two{display:grid;grid-template-columns:1fr 1fr;margin:14px -18px 0}.pp .two>div{display:flex;flex-direction:column;align-items:center}.pp .two .n{gap:14px;margin-bottom:8px;text-align:center}.pp .nm{font-size:16px;margin-bottom:6px}`;

/** The rows where more is better sit on the color of where the number stands among this season's regulars (his pick, Dec 29 2026): `standsAt`. */
export function renderPair(p: Pair, team: string, season: string, through: string, cuts: Cuts = {}): string {
  const num = (k: Stat, x: number) => { const at = standsAt(cuts, k, x); return at === null ? String(Math.round(x)) : numMark(String(Math.round(x)), at); };
  const [a, b] = names(p), men: [Half, string, Half, string][] = [[p.a, a, p.b, b], [p.b, b, p.a, a]], face = (h: Half, size: number, off = false) => `<span${off ? ' class="off"' : ""}>${poster({ pid: h.pid, team: p.team }, size, true, true)}</span>`;
  const said = ["Both on", `Only ${a}`, `Only ${b}`, "Neither"], first = p.seasons.length < 2 && p.seasons[0] !== season ? "Last season" : `${spanOf(p.seasons, season)}, through ${day(through)}`;
  return `<h1>${typo(a)} and ${typo(b)}</h1>${pairPoster(p, cuts)}${tapNote(first, "With and without", `Per 75 possessions, about 36 minutes.${cuts.pts ? " Orange is high for the league, blue is low." : ""}`)}${TAP_LINE}
<table class="pt"><thead><tr><td></td>${men.map(([m, n]) => `<th colspan="2" scope="colgroup"><a href="${playerHref(m.espn)}">${face(m, 64)}<b>${typo(n)}</b></a></th>`).join("")}</tr>
<tr class="sb"><td></td>${men.map(([, , o, n]) => `<th scope="col">${face(o, 36)}With<i class="vh"> ${typo(n)}</i></th><th scope="col" class="x">${face(o, 36, true)}Without<i class="vh"> ${typo(n)}</i></th>`).join("")}</tr></thead>
<tbody>${ROWS.map((k) => `<tr data-row><th scope="row">${nameTap(PAIR[k])}</th>${men.map(([m]) => `<td>${num(k, m.on[k])}</td><td class="x">${num(k, m.off[k])}</td>`).join("")}</tr>`).join("")}</tbody></table>
<h2 id="rank">Where the ${typo(team)} would rank</h2><table class="pr" aria-labelledby="rank" data-cols><thead><tr><th scope="col">On the floor</th>${(["overall", "offense", "defense"] as const).map((k) => `<th scope="col">${headTap(PLACES[k], RANK)}</th>`).join("")}</tr></thead>
<tbody>${p.cells.map((c, i) => `<tr><th scope="row"><span class="fs" role="img" aria-label="${typo(said[i])}">${face(p.a, 40, i > 1)}${face(p.b, 40, i % 2 === 1)}</span><small>${mins(c.min)} min</small></th>${c.place ? c.place.map((n) => `<td>${placeMark(n)}</td>`).join("") : '<td colspan="3" class="few">Too few minutes</td>'}</tr>`).join("")}</tbody></table>
<p class="pc end">Ranks are our estimate, out of 30 teams.</p>`;
}
const CSS = `${POSTER_CSS}${MARK_CSS}${NAME_CSS}${HEAD_CSS}.pr .hb{width:100%}.pc{font-size:14px;color:var(--mut);margin:0 0 18px;line-height:1.4}.pc.end{margin:12px 0 0}.pt,.pr{border-collapse:collapse;width:100%;table-layout:fixed;margin:0;font-size:16px;font-variant-numeric:tabular-nums}.pt th,.pr th,.pt td,.pr td{border:0;padding:0;font-weight:400;color:var(--fg)}.pt td,.pr td{text-align:center;font-size:18px}.pt th,.pr th{text-align:left;font-size:16px}
.pt tbody tr,.pr tbody tr{height:44px;border-top:1px solid var(--line)}.pt tbody tr:last-child,.pr tbody tr:last-child{border-bottom:1px solid var(--line)}.pt thead th,.pr thead th{font-size:14px;line-height:1.25;color:var(--mut);text-align:center;vertical-align:bottom;padding-bottom:8px}.pt thead a{display:block;color:var(--fg);text-decoration:none;padding-top:4px}.pt thead a:active{opacity:.6}.pt thead b{display:block;font-size:18px;font-weight:700;margin-top:6px}.pt thead a span{display:flex;justify-content:center}
.pt td,.pt .sb th{width:58px}.pt thead td{width:auto}.pt .sb{border-top:1px solid var(--line)}.pt .sb th{padding-top:8px}.pt .sb span{display:flex;justify-content:center;margin-bottom:4px}.pt .x{background:#f1f3f7}.pt .sb .x{color:var(--fg);font-weight:600}.pt td.x{font-weight:700}.pt .pl{font-size:18px}main .off{opacity:.36;filter:grayscale(1)}
#rank{font-size:18px;margin:28px 0 10px}.pr thead th{width:70px}.pr thead th:first-child{width:auto;text-align:left;vertical-align:middle}.pr tbody th{padding:8px 0 6px}.pr small{display:block;font-size:14px;color:var(--mut);margin-top:2px}.pr td.few{font-size:14px;color:var(--mut)}.fs{display:flex;gap:6px}.fs span{display:flex}
@media(max-width:350px){.pt td,.pt .sb th{width:52px}.pt thead td{width:auto}.pr thead th{width:60px}}`;
export const pairHtml = (p: Pair, team: string, abbr: string, season: string, through: string, cuts: Cuts = {}): Response => page(names(p).join(" and "), `${nav("none")}${back(`/team/${abbr.toLowerCase()}`, "Back").replace("<a ", "<a data-any ")}${renderPair(p, team, season, through, cuts)}`, { css: CSS });
export async function pairPage(env: Env, x: string, y: string, now = new Date()): Promise<Response> {
  const d = await readPairs(env, now), p = d && findPair(d, x, y), [t, c] = p ? await Promise.all([env.STATS_DB!.prepare("SELECT abbr, name FROM teams WHERE espn_id = ?").bind(p.team).first<{ abbr: string; name: string }>(),
    env.STATS_DB!.prepare("SELECT data FROM season_marks WHERE player_id = 0 AND season = ? AND made_from LIKE ?").bind(d.season, `${MARKS_V}/%`).first<{ data: string }>().catch(caught("pair page standings"))]) : [null, null];
  return d && p && t ? pairHtml(p, nick({ short: t.name.replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, "") }), t.abbr, d.season, d.through, c ? JSON.parse(c.data) : {}) : emptyPage("Not found", `${nav("none")}<h1>No numbers for these two</h1><p class="sub">They need more minutes together and apart.</p>${goRows(["/stats", "Stats"])}`);
}
