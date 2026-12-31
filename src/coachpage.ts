/**
 * The coaches on the pages: all 30 beside each other (/stats/coaches, his pick "1. Stories, then one habit at a time", Dec 31 2026), one coach (/coach/ESPN's id, his pick "1. Habits": what he does differently in words, no chart of a normal night), and his row on the team page.
 * The numbers, the words and who counts are src/coaches.ts; nothing is worked out here. What a coach does is never called good or bad: that waits for a summary of what experts think. Under it stand the signs of good coaching (src/coachsigns.ts, his pick "1. In words", Dec 31 2026).
 * A coach we have not drawn yet stands as his initials on the team's color. Never clip art for him or for this part of the site ("These are all bad lol", his words on a play board, a whistle and arrows).
 */
import { HABITS, lastName, readCoaches, shown, type Coach, type Coaches, type CoachView, type Habit, type HabitRow, type Man } from "./coaches";
import { placeMark } from "./charts";
import { asRead, LOW_FIRST, signLines, SIGNS, type Sign } from "./coachsigns";
import { STORY_PAGE_CSS } from "./changetable";
import type { Env } from "./ingest";
import { playerHref, teamHref } from "./links";
import { coachPid, duo, hasPoster, heroColors, poster } from "./playerart";
import { clockCss, day, ord, POSTER_CSS, POSTER_JS, top, typo } from "./posterpage";
import { readRankings } from "./rankings";
import { shortNames } from "./shortnames";
import { NAME_CSS, nameTap } from "./statnames";
import { back, emptyPage, goRows, nav, page, tapNote } from "./ui";

const TITLE = "Coaches", LEFT_OUT = "Minutes after a game was decided are left out, and overtime is scaled to a normal game.";
export const coachHref = (id: string) => `/coach/${encodeURIComponent(id)}`;
/** Each habit's name, and what its number is. */
export const HABIT: Record<Habit, [name: string, means: string]> = {
  subs: ["Substitutions", "How many times a game he sends a player in."], bench: ["Bench’s share of minutes", "The part of all minutes that goes to players who didn’t start."],
  five: ["All five starters together", "Minutes a game with all five starters on the floor."], all: ["Five bench players at once", "Minutes a game with no starter on the floor."], none: ["Both top scorers resting", "Minutes a game with neither of his top two scorers on the floor."],
};
/** Each sign on the page of all 30: its button, and what its number is. */
const SIGN: Record<Sign, [name: string, means: string]> = {
  ch: ["Challenges", "Points his team gained from challenges this season, our estimate."], ato: ["After timeouts", "Points per 100 possessions after a timeout. It jumps around a lot, so it may be luck."],
  extra: ["Extra shots", "Shots per 100 possessions more than opponents get."], hard: ["Opponents’ shots", "What 100 opponents’ shots are worth in points, going by the spots. Low is good."], ft: ["Opponents’ free throws", "Free throws for every 100 opponents’ shots. Low is good."],
};
const signed = (k: Sign, n: number) => { const v = asRead(k, n); return k === "extra" || k === "ch" ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${k === "ch" ? Math.abs(v) : Math.abs(v).toFixed(1)}` : k === "hard" ? v.toFixed(1) : `${v}`; };
const SIGN_NOTE = "Challenges: our estimate of what each call was worth once it was changed, for an average team. A lost timeout isn’t counted. Scoring after timeouts and the share of challenges won change a lot from month to month, so their places have no color. The other three are things Nate Duncan judges coaches on. They hold up over a season, though the players have a part in them too.";
const initials = (n: string) => { const p = n.replace(/\./g, "").split(" "); return p[0][0] + p[p.length - 1][0]; };
/** His drawing, or his initials on the team’s color until a new coach is drawn. */
export const coachFace = (c: Pick<Coach, "id" | "name" | "team">, size: number) => { const pid = coachPid(c.id); if (hasPoster(pid)) return `<span class="cf">${poster({ pid, team: c.team }, size, true, true)}</span>`; const h = heroColors(c.team); return `<span class="cf" aria-hidden="true" style="width:${size}px;height:${size}px;background:${h.back};color:${h.ink};font-size:${size > 40 ? 18 : 14}px">${initials(c.name)}</span>`; };
export const FACE_CSS = ".cf{flex:none;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:700}";
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function coachList(d: Coaches): string {
  const by = new Map(d.coaches.map((c) => [c.id, c])), at = (c: CoachView, k: Habit) => c.place[k] ?? 99;
  const rank = (c: CoachView, k: Habit) => (c.v[k] === null ? 0 : sharedPlace(d, c, k)[0]); // two who read the same share a place
  const story = (s: Coaches["stories"][number]) => { const c = by.get(s.id)!; return `<a class="sr" href="${coachHref(c.id)}">${coachFace(c, 56)}<span><b>${typo(`${lastName(c.name)} ${s.does}`)}</b><small>${typo(s.under)}</small></span></a>`; };
  // the signs come first, once the plays have been read
  type Tab = { name: string; means: string; at: (c: CoachView) => number; rank: (c: CoachView) => number; val: (c: CoachView) => string; small: (c: CoachView) => string };
  const S = d.signs, signs: Tab[] = !S ? [] : SIGNS.map((k) => ({ name: SIGN[k][0], means: `${SIGN[k][1]}${k === "extra" ? "" : ` The average: ${k === "hard" ? S[k].toFixed(1) : Math.round(S[k])}.`}`, rank: (c) => c.signs?.place[k] ?? 0, at: (c) => { const n = c.signs?.v[k]; return n == null ? 9e3 : (LOW_FIRST[k] ? n : -n) + (k === "ch" && c.since ? 1e3 : 0); }, val: (c) => { const n = c.signs?.v[k]; return n == null ? "" : signed(k, n); }, small: (c) => (k === "ch" && c.signs ? `Won ${c.signs.won} of ${c.signs.of}${c.since ? ` since ${day(c.since)}` : ""}` : c.nick) }));
  const tabs: Tab[] = [...signs, ...HABITS.map((k): Tab => ({ name: HABIT[k][0], means: `${HABIT[k][1]} The average: ${shown(k, d.avg[k])}.`, at: (c) => at(c, k), rank: (c) => rank(c, k), val: (c) => (c.v[k] === null ? "" : shown(k, c.v[k]!)), small: (c) => c.nick }))], first = tabs[0], all = [...d.coaches].sort((a, b) => first.at(a) - first.at(b)), order = tabs.map((t) => { const l = [...d.coaches].sort((a, b) => t.at(a) - t.at(b)); return new Map(l.map((c, i) => [c.id, i])); });
  const row = (c: CoachView) => `<li data-o="${order.map((o) => o.get(c.id))}" data-p="${tabs.map((t) => t.rank(c))}" data-v="${tabs.map((t) => t.val(c)).join("|")}" data-s="${typo(tabs.map((t) => t.small(c)).join("|"))}"><a href="${coachHref(c.id)}"><i>${first.rank(c) || ""}</i>${coachFace(c, 36)}<span><b>${typo(c.name)}</b><small>${typo(first.small(c))}</small></span><strong${first.val(c) ? "" : ' class="few"'}>${first.val(c) || "Too few games"}</strong></a></li>`;
  return `<h1>${TITLE}</h1>${tapNote(`This season, through ${day(d.through)}`, TITLE, `${S ? `${SIGN_NOTE} The rest is what each coach does differently. There, minutes` : "What each coach does differently. Minutes"}${LEFT_OUT.slice(7)}`)}${d.stories.map(story).join("")}
<h2 class="t2">All ${d.coaches.length} coaches</h2><div class="cs" id="cs" role="group" aria-label="Pick what to compare">${tabs.map((t, i) => `<button type="button" aria-pressed="${!i}" data-w="${typo(t.means)}">${t.name}</button>`).join("")}</div>
<p class="cw" id="cw" aria-live="polite">${typo(first.means)}</p><ol class="cl" id="cl">${all.map(row).join("")}</ol>`;
}
const LIST_CSS = `${FACE_CSS}.cs{display:flex;gap:8px;overflow-x:auto;margin:10px -18px 0;padding:0 18px;scrollbar-width:none;overscroll-behavior-x:contain}.cs::-webkit-scrollbar{display:none}.cs button{all:unset;box-sizing:border-box;flex:none;min-height:44px;padding:0 14px;display:grid;place-items:center;border-radius:22px;background:var(--pale);font-size:16px;font-weight:600;cursor:pointer;touch-action:manipulation}.cs button[aria-pressed=true]{background:var(--fg);color:#fff}.cs button:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}
main .cw{font-size:16px;line-height:1.35;min-height:44px;margin:12px 0 8px;color:var(--fg);text-wrap:pretty}@media(max-width:374px){main .cw{min-height:66px}}.cl{list-style:none;margin:0;padding:0}.cl li{border-top:1px solid var(--line)}.cl a{display:flex;align-items:center;gap:10px;min-height:60px;text-decoration:none;color:var(--fg)}.cl a:active{opacity:.55}.cl i{font-style:normal;flex:none;width:22px;font-size:16px;font-weight:600;color:var(--mut);font-variant-numeric:tabular-nums}.cl a>span:not(.cf){flex:1;min-width:0}.cl b{display:block;font-size:16px;font-weight:600;line-height:1.25}.cl small{display:block;font-size:14px;color:var(--mut);line-height:1.3}.cl strong{flex:none;font-size:18px;white-space:nowrap}.cl strong.few{font-size:14px;font-weight:400;color:var(--mut)}`;
const LIST_JS = `{const l=document.getElementById("cl"),w=document.getElementById("cw");if(l){const A=[...l.children],b=[...document.getElementById("cs").children];b.forEach((x,i)=>x.addEventListener("click",()=>{b.forEach((y,j)=>y.setAttribute("aria-pressed",String(i===j)));w.textContent=x.dataset.w;const at=r=>+r.dataset.o.split(",")[i];for(const r of A){const v=r.dataset.v.split("|")[i],s=r.querySelector("strong");r.querySelector("small").textContent=r.dataset.s.split("|")[i];s.textContent=v||"Too few games";s.className=v?"":"few";r.querySelector("i").textContent=v?r.dataset.p.split(",")[i]:""}l.replaceChildren(...A.slice().sort((p,q)=>at(p)-at(q)))}))}}`;
export const coachesHtml = (d: Coaches): Response => page(TITLE, `${nav("stats")}${back("/stats", "Stats")}${coachList(d)}`, { css: STORY_PAGE_CSS + LIST_CSS, script: LIST_JS, about: "What each coach does differently, all 30 side by side" });
export async function coachesPage(env: Env, now = new Date()): Promise<Response> {
  const d = await readCoaches(env, now); return d ? coachesHtml(d) : emptyPage(TITLE, `${nav("stats")}<h1>${TITLE}</h1><p class="sub">Not enough games yet to compare the coaches.</p>${goRows(["/stats", "Stats"])}`);
}

const manFace = (m: Man, size: number) => `<a class="fc" href="${playerHref(m.espn)}" aria-label="${typo(m.name)}">${poster({ pid: m.pid, team: m.team }, size, true, true)}</a>`;
/** His place from the top and from the bottom by the number as printed, and how many others read the same. */
function sharedPlace(d: Coaches, c: CoachView, k: Habit): [hi: number, lo: number, same: number] {
  const as = (n: number) => (k !== "subs" && k !== "bench" && n < 0.5 ? 0 : Math.round(n)), n = as(c.v[k]!), l = d.coaches.flatMap((x) => (x.v[k] === null ? [] : [as(x.v[k]!)])); return [1 + l.filter((x) => x > n).length, 1 + l.filter((x) => x < n).length, l.filter((x) => x === n).length - 1];
}
/** "3rd highest", or that he is like most. */
export function placeSaid(d: Coaches, c: CoachView, k: Habit): string {
  const n = c.v[k]; if (n === null) return "Too few games"; const [hi, lo, others] = sharedPlace(d, c, k); if (shown(k, n) === shown(k, d.avg[k]) || (hi > 8 && lo > 8)) return "Average";
  return others >= 6 ? `Like ${others} others` : hi <= 8 ? (hi === 1 ? "Highest" : `${ord(hi)} highest`) : lo === 1 ? "Lowest" : `${ord(lo)} lowest`;
}
export function renderCoach(d: Coaches, c: CoachView, record: string | null): string {
  const last = lastName(c.name), known = c.v.subs !== null, [first, ...rest] = c.habits, him = `<span data-names="off">${typo(last)}</span>`;
  const row = (h: HabitRow) => `<div class="cr">${h.men.length > 1 ? `<span class="fc">${duo(h.men[0].pid, h.men[1].pid, c.team)}</span>` : h.men.length ? manFace(h.men[0], 48) : coachFace(c, 48)}<span><b>${typo(cap(h.does))}</b><small>${typo(h.small)}</small></span><strong>${h.val}<small>${h.unit}</small></strong></div>`;
  const say = !known ? [`${him} has coached ${c.games ? `only ${c.games} game${c.games === 1 ? "" : "s"}` : "no games"} here`, "What he does differently shows after ten."] : first ? [`${him} ${typo(first.does)}`, typo(first.under)] : [`${him} coaches close to the average`, "None of his habits is far from what most coaches do."];
  const f = c.finish, called = shortNames(f?.men.map((m) => m.name) ?? []), finish = f ? `<h2 class="big">${typo(f.title)}</h2><p class="cu">${f.under ? `${typo(f.under)}<br>` : ""}Share of the last 5 minutes in ${f.games} close games:</p><div class="cg">${f.men.map((m) => `<div>${manFace(m, 52)}<b>${m.pct}%</b><small>${typo(called.get(m.name)!)}</small></div>`).join("")}</div>` : "";
  const moved = c.changed ? `<h2 class="big">Whose minutes changed</h2><p class="cu">The last 10 games, compared with the ones before.</p>${c.changed.length ? c.changed.map((m) => `<div class="cr">${manFace(m, 48)}<span><b>${typo(m.name)}</b><small>${typo(m.under)}</small></span><strong>${m.now}, was ${m.was}<small>minutes a game</small></strong></div>`).join("") : `<p class="cu">Nobody’s by much.</p>`}` : "";
  const g = d.signs && c.signs ? signLines(c.signs, d.signs, c.since) : [], signs = g.length ? `<h2 class="big">Signs of good coaching</h2>${tapNote("Places are out of 30 coaches", "Signs of good coaching", SIGN_NOTE)}${g.map((l) => `<div class="cn"><span><b>${typo(l.says)}</b>${l.under ? `<small>${typo(l.under)}</small>` : ""}</span>${l.place === null ? "<i></i>" : l.luck ? `<b class="pn">#${l.place}</b>` : placeMark(l.place)}</div>`).join("")}` : "";
  const beside = known ? `<h2 class="big">Beside the other coaches</h2>${tapNote("Per game, this season", "Beside the other coaches", LEFT_OUT)}${HABITS.map((k) => `<div class="cb">${nameTap(HABIT[k])}<b>${c.v[k] === null ? "" : shown(k, c.v[k]!)}</b><small>${placeSaid(d, c, k)}</small></div>`).join("")}` : "";
  return `${top({ team: c.team, title: [c.name], name: c.name, right: c.nick, under: `<a href="${teamHref(c.abbr)}">${typo(c.nick)} coach${c.since ? ` since ${day(c.since)}` : ""}</a>${record ? `<br>${typo(record)}${c.since ? " this season" : ""}` : ""}`, art: "", cls: "", href: "/stats/coaches" })}
<h2 class="cy">${say[0]}</h2><p class="cz">${say[1]}</p>${rest.length ? `<div class="ch">${rest.map(row).join("")}</div>` : ""}${finish}${moved}${signs}${beside}<p class="me"><a class="er" href="/stats/coaches">Compare all ${d.coaches.length} coaches</a></p>`;
}
const COACH_CSS = `${FACE_CSS}main .cy{font-size:28px;font-weight:800;letter-spacing:-.03em;line-height:1.12;margin:0 0 8px;color:var(--fg);text-wrap:balance}main .cz{font-size:16px;line-height:1.4;margin:0;color:var(--fg);text-wrap:pretty}.ch{margin-top:20px}main .big{font-size:18px;font-weight:700;margin:32px 0 4px;color:var(--fg)}main .cu{font-size:14px;line-height:1.4;color:var(--mut);margin:0 0 10px}
.fc{display:flex;flex:none;text-decoration:none}.fc:active{opacity:.55}.cr{display:flex;align-items:center;gap:12px;padding:12px 0;border-top:1px solid var(--line)}.cr>span:not(.fc):not(.cf){flex:1;min-width:0}.cr b{display:block;font-size:16px;line-height:1.25}.cr small{display:block;font-size:14px;line-height:1.35;color:var(--mut);margin-top:2px;text-wrap:pretty}.cr strong{flex:none;width:104px;text-align:right;font-size:18px;white-space:nowrap}.cr strong small{font-weight:400;letter-spacing:-.02em}
.cn{display:grid;grid-template-columns:minmax(0,1fr) 52px;gap:12px;align-items:center;border-top:1px solid var(--line);padding:12px 0}.cn span b{display:block;font-size:16px;line-height:1.25}.cn small{display:block;font-size:14px;line-height:1.35;color:var(--mut);margin-top:2px;text-wrap:pretty}.cn>:last-child{justify-self:end}.cn .pl,.pn{box-sizing:border-box;min-width:46px;text-align:center;font-size:16px;font-weight:700;padding:5px 6px;border-radius:8px}
.cg{display:flex;flex-wrap:wrap;gap:12px 4px;text-align:center}.cg>div{flex:1;min-width:min-content}.cg .fc{justify-content:center}.cg b{display:block;font-size:16px;margin-top:6px}.cg small{display:block;font-size:14px;line-height:1.2;letter-spacing:-.03em}
.cb{display:grid;grid-template-columns:minmax(0,1fr) auto 98px;gap:10px;align-items:center;border-top:1px solid var(--line);min-height:46px}.cb .nmb{padding:6px 0;box-sizing:border-box}.cb b{font-size:16px;white-space:nowrap}.cb small{font-size:14px;color:var(--mut);text-align:right;white-space:nowrap}@media(max-width:374px){.cr strong{width:84px;font-size:16px}.cr strong small{white-space:normal}.cb{grid-template-columns:minmax(0,1fr) auto 90px;gap:6px}}`;
export const coachHtml = (d: Coaches, c: CoachView, record: string | null): Response => page(c.name, `${nav("stats")}${renderCoach(d, c, record)}`, { css: POSTER_CSS + NAME_CSS + COACH_CSS + clockCss(c.team), script: POSTER_JS, about: `What ${c.name} does differently as a coach` });
export async function coachPage(env: Env, id: string, now = new Date()): Promise<Response> {
  const [d, r] = await Promise.all([readCoaches(env, now), readRankings(env, now)]), c = d?.coaches.find((x) => x.id === id);
  return c ? coachHtml(d!, c, r?.teams.find((t) => t.abbr === c.abbr)?.record ?? null) : emptyPage("Not found", `${nav("stats")}<h1>No such coach</h1><p class="sub">Only the 30 head coaches have a page.</p>${goRows(["/stats/coaches", "All coaches"])}`);
}

/** His row on the team page, with what he does most differently. */
export const coachOf = (d: Coaches | null, team: string): CoachView | null => d?.coaches.find((c) => c.team === team) ?? null;
export const coachRow = (c: CoachView | null): string => (c ? `<h2 class="cq">Coach</h2><a class="co1" href="${coachHref(c.id)}">${coachFace(c, 48)}<span><b>${typo(c.name)}</b><small>${typo(c.habits[0] ? cap(c.habits[0].does) : c.finish?.under ? c.finish.title : "His habits, and who finishes close games")}</small></span></a>` : "");
export const COACH_ROW_CSS = `${FACE_CSS}.cq{margin:32px 0 6px;color:var(--fg)}.co1{display:flex;align-items:center;gap:12px;min-height:64px;padding:8px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);text-decoration:none;color:var(--fg)}.co1:active{opacity:.55}.co1 span:last-child{flex:1;min-width:0}.co1 b{display:block;font-size:16px;font-weight:600;line-height:1.25}.co1 small{display:block;font-size:14px;line-height:1.35;color:var(--mut)}.co1:after{content:"";flex:none;width:8px;height:8px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:3px}`;
