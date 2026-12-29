/**
 * /pair/<ESPN id>-<ESPN id>. The page's job: how do these two men, and their team, change when one of them sits.
 * Daston's picks over four rounds of mocks, Dec 29 2026: one table for both men with a face over every With and Without (faded = off the floor), free throw attempts as a row, no arrows ("I do want to fix how non
 * intuitive the arrows are"), then where the team would rank, with offense and defense split out. Left out by him: a sentence on top, bold only for the big changes, a row for all minutes, the team first.
 * Everything comes from `readPairs` in src/pairs.ts; nothing is worked out here.
 */
import { MARK_CSS, placeMark } from "./charts";
import type { Env } from "./ingest";
import { pairHref, playerHref } from "./links";
import { findPair, readPairs, type Half, type Pair, type Stat } from "./pairs";
import { poster } from "./playerart";
import { day, typo } from "./posterpage";
import { nick } from "./rows";
import { shortNames } from "./shortnames";
import { back, emptyPage, nav, page } from "./ui";

const ROWS: [Stat, string][] = [["pts", "Points"], ["fga", "Shots"], ["fta", "FTA"], ["ast", "Assists"]];
const mins = (n: number) => (n < 100 ? Math.round(n) : Math.round(n / 10) * 10).toLocaleString("en-US");
const names = (p: Pair): [string, string] => { const s = shortNames([p.a.name, p.b.name]); return [s.get(p.a.name) ?? p.a.name, s.get(p.b.name) ?? p.b.name]; };
/** "Last season and this one", said for the seasons both men were on the team. */
export const spanOf = (seasons: string[], season: string) => (seasons.length > 1 ? "Last season and this one" : seasons[0] === season ? "This season" : "Last season");
/** The row on a team's page that leads here. */
export const pairRow = (p: Pair | null): string => { if (!p) return ""; const [a, b] = names(p); return `<a class="er pw" href="${pairHref(p.a.espn, p.b.espn)}">${typo(a)} and ${typo(b)}, together and apart</a>`; };

export function renderPair(p: Pair, team: string, season: string, through: string): string {
  const [a, b] = names(p), men: [Half, string, Half, string][] = [[p.a, a, p.b, b], [p.b, b, p.a, a]], face = (h: Half, size: number, off = false) => `<span${off ? ' class="off"' : ""}>${poster({ pid: h.pid, team: p.team }, size, true, true)}</span>`;
  const said = ["Both on", `Only ${a}`, `Only ${b}`, "Neither"], first = p.seasons.length < 2 && p.seasons[0] !== season ? "Last season" : `${spanOf(p.seasons, season)}, through ${day(through)}`;
  return `<h1>${typo(a)} and ${typo(b)}</h1><p class="pc">${first}. Per 75 possessions, about 36 minutes.</p>
<table class="pt"><thead><tr><td></td>${men.map(([m, n]) => `<th colspan="2" scope="colgroup"><a href="${playerHref(m.espn)}">${face(m, 64)}<b>${typo(n)}</b></a></th>`).join("")}</tr>
<tr class="sb"><td></td>${men.map(([, , o, n]) => `<th scope="col">${face(o, 36)}With<i class="vh"> ${typo(n)}</i></th><th scope="col" class="x">${face(o, 36, true)}Without<i class="vh"> ${typo(n)}</i></th>`).join("")}</tr></thead>
<tbody>${ROWS.map(([k, n]) => `<tr><th scope="row">${n}</th>${men.map(([m]) => `<td>${Math.round(m.on[k])}</td><td class="x">${Math.round(m.off[k])}</td>`).join("")}</tr>`).join("")}</tbody></table>
<h2 id="rank">Where the ${typo(team)} would rank</h2><table class="pr" aria-labelledby="rank"><thead><tr><th scope="col">On the floor</th><th scope="col">Overall</th><th scope="col">Offense</th><th scope="col">Defense</th></tr></thead>
<tbody>${p.cells.map((c, i) => `<tr><th scope="row"><span class="fs" role="img" aria-label="${typo(said[i])}">${face(p.a, 40, i > 1)}${face(p.b, 40, i % 2 === 1)}</span><small>${mins(c.min)} min</small></th>${c.place ? c.place.map((n) => `<td>${placeMark(n)}</td>`).join("") : '<td colspan="3" class="few">Too few minutes</td>'}</tr>`).join("")}</tbody></table>
<p class="pc end">Ranks are our estimate, out of 30 teams.</p>`;
}
const CSS = `${MARK_CSS}.pc{font-size:14px;color:var(--mut);margin:0 0 18px;line-height:1.4}.pc.end{margin:12px 0 0}.pt,.pr{border-collapse:collapse;width:100%;table-layout:fixed;margin:0;font-size:16px;font-variant-numeric:tabular-nums}.pt th,.pr th,.pt td,.pr td{border:0;padding:0;font-weight:400;color:var(--fg)}.pt td,.pr td{text-align:center;font-size:18px}.pt th,.pr th{text-align:left;font-size:16px}
.pt tbody tr,.pr tbody tr{height:44px;border-top:1px solid var(--line)}.pt tbody tr:last-child,.pr tbody tr:last-child{border-bottom:1px solid var(--line)}.pt thead th,.pr thead th{font-size:14px;line-height:1.25;color:var(--mut);text-align:center;vertical-align:bottom;padding-bottom:8px}.pt thead a{display:block;color:var(--fg);text-decoration:none;padding-top:4px}.pt thead a:active{opacity:.6}.pt thead b{display:block;font-size:18px;font-weight:700;margin-top:6px}.pt thead a span{display:flex;justify-content:center}
.pt td,.pt .sb th{width:58px}.pt thead td{width:auto}.pt .sb{border-top:1px solid var(--line)}.pt .sb th{padding-top:8px}.pt .sb span{display:flex;justify-content:center;margin-bottom:4px}.pt .x{background:#f1f3f7}.pt .sb .x{color:var(--fg);font-weight:600}.pt td.x{font-size:22px;font-weight:700}main .off{opacity:.36;filter:grayscale(1)}
#rank{font-size:18px;margin:28px 0 10px}.pr thead th{width:70px}.pr thead th:first-child{width:auto;text-align:left}.pr tbody th{padding:8px 0 6px}.pr small{display:block;font-size:14px;color:var(--mut);margin-top:2px}.pr td.few{font-size:14px;color:var(--mut)}.fs{display:flex;gap:6px}.fs span{display:flex}
@media(max-width:350px){.pt td,.pt .sb th{width:52px}.pt thead td{width:auto}.pr thead th{width:60px}}`;
export const pairHtml = (p: Pair, team: string, abbr: string, season: string, through: string): Response => page(names(p).join(" and "), `${nav("none")}${back(`/team/${abbr.toLowerCase()}`, "Back").replace("<a ", "<a data-any ")}${renderPair(p, team, season, through)}`, { css: CSS });
export async function pairPage(env: Env, x: string, y: string, now = new Date()): Promise<Response> {
  const d = await readPairs(env, now), p = d && findPair(d, x, y), t = p && (await env.STATS_DB!.prepare("SELECT abbr, name FROM teams WHERE espn_id = ?").bind(p.team).first<{ abbr: string; name: string }>());
  return d && p && t ? pairHtml(p, nick({ short: t.name.replace(/^.* (?=Trail Blazers$)|^.* (?!Blazers)/, "") }), t.abbr, d.season, d.through) : emptyPage("Not found", `${nav("none")}<h1>No numbers for these two</h1><p class="sub">They need more minutes together and apart. Pick a team in <a href="/stats">Stats</a>.</p>`);
}
