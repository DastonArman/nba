/**
 * /stats/with, "With and without". The page's job: which players in the league really change when a key teammate sits, and what that says about them; then every change, to look through yourself.
 * Daston's picks, Dec 29 2026: a lead story and the rest ("that's the list of insights"), and the table under them on the same page, one stat at a time. He likes the titles, "like interpretable, like, this is what this player does";
 * the line under one must say what its number is, "more clear that we're talking about the rate of scoring with and without the player", so that Deanna gets it cold. Everything comes from `readStories`.
 * A tap on With, Without or Change sorts, a second tap turns it around. It opens on the biggest change either way, "so even if someone has a big drop, they also might show up there".
 */
import { shortNames } from "./shortnames";
import type { Env } from "./ingest";
import { pairHref, playerHref } from "./links";
import type { Stat } from "./pairs";
import { readStories, type Change, type Stories, type Story } from "./pairstories";
import { heroColors, poster, standing } from "./playerart";
import { day, typo } from "./posterpage";
import { back, emptyPage, nav, page } from "./ui";

/** How many lines are drawn at first; the rest come while scrolling. */
const FIRST = 25;
const TABS: [Stat, string][] = [["pts", "Points"], ["fga", "Shots"], ["fta", "FTA"], ["ast", "Assists"]];
const RATE: Record<Stat, (n: number) => string> = { pts: (n) => `Scores at a rate of ${n} points a game`, ast: (n) => `Passes at a rate of ${n} assists a game`, fga: (n) => `Shoots at a rate of ${n} shots a game`, fta: (n) => `Gets to the line at a rate of ${n} free throws a game` };
const NOUN: Record<Stat, string> = { pts: "points a game", ast: "assists a game", fga: "shots a game", fta: "free throws a game" };
/** What the number under a title means, whole. */
export const under = (s: Story): string => (s.stat === "threes" ? `Threes are ${s.with}% of their shots with him on the floor, ${s.without}% without him` : `${RATE[s.stat](s.without)} without ${s.b!.short} on the floor, ${s.with} with him`);
const hrefOf = (s: Story) => (s.b ? pairHref(s.a.espn, s.b.espn) : playerHref(s.a.espn)), face = (pid: number, team: string, size: number) => `<span class="fc">${poster({ pid, team }, size, true, true)}</span>`;

function lead(s: Story): string {
  const c = heroColors(s.team), him = standing(s.a.pid, c.jersey, 190), k = s.stat, b = s.b?.short;
  const rank = s.place && s.place <= 10 && (k === "pts" || k === "ast") ? `His ${k === "pts" ? "scoring" : "passing"} rate for 36 minutes a night. ${s.place === 1 ? "Nobody" : `Only ${s.place - 1} player${s.place > 2 ? "s" : ""}`} in the league ${s.place === 2 ? (k === "pts" ? "scores" : "passes") : k === "pts" ? (s.place === 1 ? "scores" : "score") : s.place === 1 ? "passes" : "pass"} at a higher one.` : "";
  const nums = k === "threes" ? "" : `<span class="ln"><span><b>${s.with}</b><small>${NOUN[k]}<br>with ${typo(b!)} on the floor</small></span><span><b class="bg">${s.without}</b><small>${NOUN[k]}<br>without him</small></span></span>`;
  return `<a class="ld${him ? "" : " no"}" href="${hrefOf(s)}" style="background:${c.back};color:${c.ink}"><b class="lh">${typo(s.title)}</b><span class="lt">${nums}${k === "threes" ? `<small>${typo(under(s))}.</small>` : rank ? `<small>${rank.trim()}</small>` : ""}</span>${him ? `<span class="lp">${him}</span>` : ""}</a>`;
}
const row = (s: Story) => `<a class="sr" href="${hrefOf(s)}">${face(s.a.pid, s.team, 56)}<span><b>${typo(s.title)}</b><small>${typo(under(s))}</small></span></a>`;
/** The first lines are drawn here. The script fills copies of one of them from `data`, so a face travels once and not once for every stat and teammate. */
/** The teammate under a name is his short name ("without Luka"): two full names fold to three lines at phone width. */
const shorts = (d: Stories) => shortNames(d.men.map((m) => m[2]));
const line = (d: Stories, [i, j, on, off, sure]: Change, short = shorts(d)) => { const [espn, pid, name, team] = d.men[i], [mateEspn, , full] = d.men[j], mate = short.get(full) ?? full, n = off - on; return `<a class="tr" href="${pairHref(espn, mateEspn)}">${face(pid, team, 36)}<span class="nm"><b>${typo(name)}</b><small>without ${typo(mate)}</small></span><span><i class="vh">with: </i><u>${on}</u></span><span><i class="vh">without: </i><u>${off}</u></span><span class="x${sure ? "" : " un"}"><i class="vh">change: </i><u>${n > 0 ? "+" : n ? "−" : ""}${Math.abs(n)}</u><i class="vh">${sure ? "" : ", could be luck"}</i></span></a>`; };
const data = (d: Stories, short = shorts(d)) => JSON.stringify({ m: d.men.map(([espn, pid, name, team]) => [espn, name.replaceAll("'", "’"), poster({ pid, team }, 36, true, true), (short.get(name) ?? name).replaceAll("'", "’")]), r: TABS.filter(([k]) => d.all[k].length).map(([k]) => d.all[k]) }).replaceAll("<", "\\u003c");

export function renderWith(d: Stories): string {
  const [first, ...rest] = d.stories, tabs = TABS.filter(([k]) => d.all[k].length);
  return `<h1>With and without</h1><p class="sub">Who changes most when a key teammate sits. Last season and this one, through ${day(d.through)}.</p>${first ? lead(first) + rest.map(row).join("") : ""}
${tabs.length ? `<h2 class="t2">Every change</h2><p class="sub">Each team’s four top scorers. Rates for a full game, about 36 minutes. Gray changes could be luck.</p><div class="sg st" id="ws" role="group" aria-label="Which stat">${tabs.map(([, n], i) => `<button type="button" aria-pressed="${!i}"><span>${n}</span></button>`).join("")}</div>
<p class="wo" id="wo" aria-live="polite">${ORDERS[2][0]}</p><div class="tr th" id="wh"><span></span><span></span>${["With", "Without", "Change"].map((n, i) => `<button type="button"${i > 1 ? ' class="x on"' : ""}>${n}</button>`).join("")}</div><div id="wl">${d.all[tabs[0][0]].slice(0, FIRST).map((c) => line(d, c)).join("")}</div><i id="we"></i><script type="application/json" id="wd">${data(d)}</script>` : ""}`;
}
/** What the line over the table says for each heading, tap by tap. */
const ORDERS = [["Highest with the teammate first", "Lowest with the teammate first"], ["Highest without the teammate first", "Lowest without the teammate first"], ["Biggest change first, up or down", "Biggest rise first", "Biggest drop first"]];
const JS = `{const l=document.getElementById("wl");if(l){const O=${JSON.stringify(ORDERS)},{m:M,r:R}=JSON.parse(document.getElementById("wd").textContent),e=document.getElementById("we"),o=document.getElementById("wo"),b=[...document.getElementById("ws").children],h=[...document.getElementById("wh").querySelectorAll("button")],one=l.firstElementChild.cloneNode(true);let t=0,c=2,k=0,L=R[0],n=${FIRST};
const row=([i,j,a,z,s])=>{const x=one.cloneNode(true),u=x.querySelectorAll("u"),d=z-a,g=x.lastElementChild;x.href="/pair/"+M[i][0]+"-"+M[j][0];x.firstElementChild.innerHTML=M[i][2];x.querySelector("b").textContent=M[i][1];x.querySelector("small").textContent="without "+M[j][3];u[0].textContent=a;u[1].textContent=z;u[2].textContent=(d>0?"+":d?"−":"")+Math.abs(d);g.className=s?"x":"x un";g.lastElementChild.textContent=s?"":", could be luck";return x};
const io=new IntersectionObserver(x=>{if(!x.at(-1).isIntersecting||n>=L.length)return;l.append(...L.slice(n,n+${FIRST}).map(row));n+=${FIRST};io.unobserve(e);io.observe(e)},{rootMargin:"0px 0px 1600px"});io.observe(e);
const v=([,,a,z])=>{const d=[a,z,z-a][c];return c==2?k?k==1?-d:d:-Math.abs(d):k?d:-d};
const go=()=>{L=R[t].slice().sort((a,z)=>v(a)-v(z));n=${FIRST};l.replaceChildren(...L.slice(0,n).map(row));o.textContent=O[c][k];b.forEach((y,j)=>y.setAttribute("aria-pressed",String(j===t)));h.forEach((y,j)=>y.classList.toggle("on",j===c));io.unobserve(e);io.observe(e)};
b.forEach((x,i)=>x.addEventListener("click",()=>{t=i;go()}));h.forEach((x,i)=>x.addEventListener("click",()=>{k=i===c?(k+1)%O[i].length:0;c=i;go()}))}}`;
const CSS = `.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.nm,a.tr>span{position:relative}h1{margin-bottom:4px}main .sub{font-size:14px;line-height:1.4;color:var(--mut);margin:0 0 20px}.fc{display:flex;flex:none}.ld,.sr,a.tr{color:var(--fg);text-decoration:none}.ld:active,.sr:active,a.tr:active{opacity:.6}
.ld{display:grid;grid-template-columns:minmax(0,1fr) 138px;margin:0 -18px;padding:20px 0 0 18px;overflow:hidden}.ld.no{grid-template-columns:minmax(0,1fr);padding-right:18px}.lh{grid-column:1/-1;padding-right:18px;font-size:28px;line-height:1.1;letter-spacing:-.02em;font-weight:700}.lt small{display:block;font-size:14px;line-height:1.3}.lt>small{padding-bottom:18px;max-width:230px}.ln{display:flex;gap:14px;align-items:flex-start;margin:14px 0 12px}.ln>span{flex:0 1 104px}.ln small{margin-top:4px}.ln b{display:flex;align-items:flex-end;height:42px;font-size:28px;font-weight:400;line-height:1.1}.ln .bg{font-size:44px;font-weight:700;line-height:1}.lp{align-self:end;display:flex}.lp svg{width:100%;height:auto;display:block;margin-bottom:-5%}
.sr{display:flex;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)}.sr b{display:block;font-size:18px;line-height:1.25}.sr small{display:block;font-size:14px;line-height:1.35;color:var(--mut);margin-top:2px}
.t2{font-size:22px;margin:36px 0 2px;color:var(--fg)}main .t2+.sub{margin-bottom:14px}.st{margin-bottom:6px}.sg.st button span{padding-left:4px;padding-right:4px}
.tr{display:grid;grid-template-columns:36px minmax(0,1fr) 42px 60px 60px;align-items:center;min-height:60px;border-top:1px solid var(--line);font-size:18px;text-align:center;font-variant-numeric:tabular-nums}.th{min-height:44px;border:0}.th button{all:unset;box-sizing:border-box;height:44px;text-align:center;font-size:14px;color:var(--mut);cursor:pointer;touch-action:manipulation}.th button:focus-visible{outline:2px solid var(--fg)}.th button.on{color:var(--fg);font-weight:700;text-decoration:underline;text-underline-offset:4px}main .wo{margin:10px 0 0;font-size:14px;line-height:1.4;color:var(--fg)}.tr .x{align-self:stretch;display:flex;align-items:center;justify-content:center;background:#f1f3f7;font-weight:700}.tr .x.un{font-weight:400;color:var(--mut)}.tr.th .x{font-weight:400}.tr.th .x.on{font-weight:700}.tr u{text-decoration:none}.nm{text-align:left;padding:8px 4px 8px 10px;min-width:0}.nm b{display:block;font-size:16px;line-height:1.2}.nm small{display:block;font-size:14px;line-height:1.25;color:var(--mut)}#wl{min-height:80vh}#we{display:block;height:1px}
@media(max-width:350px){.tr>.fc,.th>span:first-child{display:none}.tr{grid-template-columns:minmax(0,1fr) 42px 60px 58px}.nm{padding-left:0}.ld{grid-template-columns:minmax(0,1fr) 92px}.ln{gap:10px}}`;
export const withHtml = (d: Stories): Response => page("With and without", `${nav("stats")}${back("/stats", "Stats")}${renderWith(d)}`, { css: CSS, script: JS, about: "Who changes most when a key teammate sits" });
export async function withPage(env: Env, now = new Date()): Promise<Response> {
  const d = await readStories(env, now); return d && (d.stories.length || d.all.pts.length) ? withHtml(d) : emptyPage("With and without", `${nav("stats")}<h1>With and without</h1><p class="sub">Not enough games yet to say who changes without a teammate. See <a href="/stats">Stats</a> for how the league stands.</p>`);
}
