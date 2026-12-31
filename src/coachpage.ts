/**
 * The coaches on the pages: all 30 beside each other (/stats/coaches, his pick "1. Stories, then one habit at a time", Dec 31 2026), one coach (/coach/ESPN's id) and his row on the team page.
 * One coach's page is one case, read top to bottom (his pick "1. Yes, build it", the same day): what experts think, whether our numbers agree, the other side, what else his team does, at most one lineup habit and his closers, where to go next. The case is src/coachcase.ts, the experts' words src/coachsaid.ts, the numbers src/coaches.ts and src/coachsigns.ts; nothing is worked out here.
 * WE NEVER JUDGE HIM OURSELVES: the experts do, and a rank is always about his team, in a direct claim ("2. A claim a row", after gray sentences about shared credit were "too weak and indirect"). Why a coach has a part in it, and how sure a number is, stand behind the tap. Never a raw count of challenges ("20 out of 30 challenges, like no one knows what the hell that means").
 * A coach we have not drawn yet stands as his initials on the team's color. Never clip art for him or for this part of the site ("These are all bad lol", his words on a play board, a whistle and arrows).
 */
import { readAwards, type Awards } from "./awards";
import { readLeague } from "./chapters";
import { seasonHref } from "./chapterspage";
import { caseOf, type Row } from "./coachcase";
import { HABITS, lastName, readCoaches, shown, type Coaches, type Coach, type CoachView, type Habit, type Man } from "./coaches";
import { saidOf, type Entry } from "./coachsaid";
import { placeMark } from "./charts";
import { asRead, LOW_FIRST, TEAM_SIGNS, TOTAL, type Sign } from "./coachsigns";
import { STORY_PAGE_CSS } from "./changetable";
import type { Env } from "./ingest";
import { coachHref, playerHref, teamHref } from "./links";
import { caught } from "./log";
import { coachPid, duo, hasPoster, heroColors, poster, standing } from "./playerart";
import { clockCss, day, ord, POSTER_CSS, POSTER_JS, top, typo } from "./posterpage";
import { readRankings } from "./rankings";
import { shortNames } from "./shortnames";
import { CARD_CSS, statCard, type Scale } from "./statcard";
import { NAME_CSS } from "./statnames";
import { voiceFace } from "./voiceface";
import { back, emptyPage, goRows, nav, opens, page, tapNote } from "./ui";

const TITLE = "Coaches", LEFT_OUT = "Minutes after a game was decided are left out, and overtime is scaled to a normal game.";
/** Each habit's name, and what its number is. */
export const HABIT: Record<Habit, [name: string, means: string]> = {
  subs: ["Substitutions", "How many times a game he sends a player in."], bench: ["Bench’s share of minutes", "The part of all minutes that goes to players who didn’t start."],
  five: ["All five starters together", "Minutes a game with all five starters on the floor."], all: ["Five bench players at once", "Minutes a game with no starter on the floor."], none: ["Both top scorers resting", "Minutes a game with neither of his top two scorers on the floor."],
};
/** Each sign: its button on the page of all 30, and what its number is. */
const SIGN: Record<Sign, [name: string, means: string]> = {
  ch: ["Challenges", "Points his team gained from challenges this season, our estimate and partly luck."], extra: ["Extra shots", "How many more shots a game they get than their opponents."],
  hard: ["Shots they allow", "Points a game they save by making opponents take harder shots than usual."], ft: ["Fouls", "Free throws their opponents get in a game."], ato: ["After timeouts", "Points they scored after timeouts this season, compared with an average team."],
};
/** How a team thing is the coach’s too, in a line a new fan gets. Said beside every one of them (his words: a regular user "wouldn't understand exactly at first why extra shots, "hard shot", and fouls are things to attribute to a coach"). */
const PART: Record<Sign, string> = { ch: "", extra: "Turnovers and rebounds decide it, and coaches work on both.", hard: "A coach picks which shots the defense gives up.", ft: "Coaches teach defending without fouling.", ato: "The coach draws up the play, the players run it." };
/** The small print of each card: what it can't tell. */
const SURE: Record<Sign, string> = {
  ch: "We estimate what each changed call was worth to an average team. A lost timeout isn’t counted. How often a coach wins them changes a lot from month to month.", ato: "It jumps around a lot from month to month, so part of it is luck.",
  extra: "A trip to the free throw line counts as about one shot.", hard: "Judged by where opponents shoot from, not by what went in. Shots at the rim and threes are worth the most.", ft: "Counted at an average pace, so a fast team doesn’t look worse.",
};
const signed = (k: Sign, n: number) => { const v = asRead(k, n), a = k !== "ch" && k !== "ato" ? Math.abs(v).toFixed(1) : `${Math.abs(v)}`; return k === "ft" ? a : `${v > 0 ? "+" : v < 0 ? "−" : ""}${a}`; };
/** The league’s average, which has no sign in front. */
const plain = (k: Sign, n: number) => (k === "ft" ? n.toFixed(1) : `${Math.round(n)}`);
/** What his team does, said outright (his pick "2. A claim a row", Dec 31 2026), by the places that carry a color: 1 to 12, 13 to 18, 19 to 30, and the strongest words on fouls and shots only for the six furthest at each end. Never more than the number shows: a team up in 12th but no better than average is average. */
export function claim(k: (typeof TEAM_SIGNS)[number], place: number, n: number, avg: number): string {
  const d = k === "ft" ? asRead(k, avg) - asRead(k, n) : asRead(k, n), at = place <= 12 && d > 0 ? 0 : place >= 19 && d < 0 ? 2 : 1, far = place <= 6 || place >= 25;
  return { ft: [far ? "Avoid fouls" : "Foul less than most", "Average fouls", far ? "Foul a lot" : "Foul more than most"], hard: [far ? "Force tough shots" : "Force tougher shots than most", "Allow average shots", far ? "Allow easy shots" : "Allow easier shots than most"], extra: ["Get extra shots", "Even in shots", "Give up extra shots"], ato: ["Score well after timeouts", "Average after timeouts", "Score poorly after timeouts"] }[k][at];
}
/** The gray line under it: how much, and beside what. */
const claimFact = (k: (typeof TEAM_SIGNS)[number], n: number, avg: number) => { const v = asRead(k, n), a = signed(k, n).replace(/^[+−]/, ""); return { ft: `${a} free throws allowed a game. Average: ${plain("ft", avg)}`, hard: v ? `About ${a} ${v > 0 ? "fewer" : "more"} points a game for opponents` : "As hard as the average team’s", extra: v ? (v > 0 ? `${a} more a game than opponents` : `Opponents get ${a} more a game`) : "As many as opponents", ato: v ? `${a} point${a === "1" ? "" : "s"} ${v > 0 ? "above" : "below"} average this season` : "As many points as the average team" }[k]; };
/** The number beside it, never with a plus or minus: "0.7 points a game worse than average" (a fresh reader took "+0.5 points" on opponents’ shots for bad news). */
const teamNum = (k: (typeof TEAM_SIGNS)[number], n: number, avg: number): [val: string, unit: string] => { const up = asRead(k, n) >= 0, val = signed(k, n).replace(/^[+−]/, ""); return [val, k === "ft" ? `free throws allowed|average ${plain("ft", avg)}` : k === "extra" ? `${up ? "more" : "fewer"} shots|a game` : k === "hard" ? `points a game|${up ? "better" : "worse"} than average` : `points this season|${up ? "above" : "below"} average`]; };
const initials = (n: string) => { const p = n.replace(/\./g, "").split(" "); return p[0][0] + p[p.length - 1][0]; };
/** His drawing, or his initials on the team’s color until a new coach is drawn. */
export const coachFace = (c: Pick<Coach, "id" | "name" | "team">, size: number) => { const pid = coachPid(c.id); if (hasPoster(pid)) return `<span class="cf">${poster({ pid, team: c.team }, size, true, true)}</span>`; const h = heroColors(c.team); return `<span class="cf" aria-hidden="true" style="width:${size}px;height:${size}px;background:${h.back};color:${h.ink};font-size:${size > 40 ? 18 : 14}px">${initials(c.name)}</span>`; };
export const FACE_CSS = ".cf{flex:none;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:700}";
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** What a story’s poster says over the name. */
const POSTER: Record<Habit, string> = { subs: "Most substitutions", all: "Five bench players at once", five: "Starters together", bench: "Uses his bench most", none: "Rests both stars least" };
export function coachList(d: Coaches): string {
  const by = new Map(d.coaches.map((c) => [c.id, c])), at = (c: CoachView, k: Habit) => c.place[k] ?? 99;
  const rank = (c: CoachView, k: Habit) => (c.v[k] === null ? 0 : sharedPlace(d, c, k)[0]); // two who read the same share a place
  // posters, one large and the rest in pairs, so one left over gives way
  const told = d.stories.slice(0, d.stories.length - ((d.stories.length + 1) % 2)), story = (s: Coaches["stories"][number], i: number) => {
    const c = by.get(s.id)!, h = heroColors(c.team), [big, unit, say] = s.k === "ch" ? [signed("ch", c.signs!.v.ch!), `points from overturned calls<br>Average: ${plain("ch", d.signs!.ch)}`, "Gains the most from challenges"] : [shown(s.k, c.v[s.k]!), `${s.k === "bench" ? "of minutes" : "a game"}<br>Average: ${shown(s.k, d.avg[s.k]).replace(" min", "")}`, POSTER[s.k]];
    return `<a class="ct${i ? "" : " w"}" href="${coachHref(c.id)}" style="background:${h.back};color:${h.ink}"><small>${typo(say)}</small><b>${typo(i ? lastName(c.name) : c.name)}</b><strong>${big}</strong><small>${unit}</small>${standing(coachPid(c.id), h.jersey, i ? 104 : 176)}</a>`;
  };
  // two groups: what he decides, and how his team plays, where the team's name stands first
  type Tab = { name: string; means: string; team?: boolean; at: (c: CoachView) => number; rank: (c: CoachView) => number; val: (c: CoachView) => string; small: (c: CoachView) => string };
  const S = d.signs, sign = (k: Sign): Tab => ({ name: SIGN[k][0], team: k !== "ch", means: `${SIGN[k][1]}${k === "ch" || k === "ft" ? ` Average: ${plain(k, S![k])}.` : ""}${PART[k] ? ` ${PART[k]}` : ""}`, rank: (c) => c.signs?.place[k] ?? 0, at: (c) => { const n = c.signs?.v[k]; return n == null ? 9e3 : (LOW_FIRST[k] ? n : -n) + (TOTAL[k] && c.since ? 1e3 : 0); }, val: (c) => { const n = c.signs?.v[k]; return n == null ? "" : signed(k, n); }, small: (c) => (k !== "ch" ? c.name : `${c.nick}${c.since ? ` since ${day(c.since)}` : ""}`) });
  const tabs: Tab[] = [...(S ? [sign("ch")] : []), ...HABITS.map((k): Tab => ({ name: HABIT[k][0], means: `${HABIT[k][1]} Average: ${shown(k, d.avg[k])}.`, at: (c) => at(c, k), rank: (c) => rank(c, k), val: (c) => (c.v[k] === null ? "" : shown(k, c.v[k]!)), small: (c) => c.nick })), ...(S ? TEAM_SIGNS.map(sign) : [])], first = tabs[0], all = [...d.coaches].sort((a, b) => first.at(a) - first.at(b)), order = tabs.map((t) => { const l = [...d.coaches].sort((a, b) => t.at(a) - t.at(b)); return new Map(l.map((c, i) => [c.id, i])); });
  const row = (c: CoachView) => `<li data-o="${order.map((o) => o.get(c.id))}" data-p="${tabs.map((t) => t.rank(c))}" data-v="${tabs.map((t) => t.val(c)).join("|")}" data-s="${typo(tabs.map((t) => t.small(c)).join("|"))}" data-n="${typo(`${c.name}|${c.nick}`)}"><a href="${coachHref(c.id)}"><i>${first.rank(c) || ""}</i>${coachFace(c, 36)}<span><b>${typo(c.name)}</b><small>${typo(first.small(c))}</small></span><strong${first.val(c) ? "" : ' class="few"'}>${first.val(c) || "Too few games"}</strong></a></li>`;
  return `<h1>${TITLE}</h1>${tapNote(`This season, through ${day(d.through)}`, TITLE, `What each coach does differently${S ? ", and how his team plays. The second part belongs to the players as much as to him" : ""}. ${LEFT_OUT}`)}${told.length ? `<div class="cts">${told.map(story).join("")}</div>` : ""}
<h2 class="t2">All ${d.coaches.length} coaches</h2>${S ? `<div class="sg" id="cg" role="group" aria-label="Pick a part"><button type="button" aria-pressed="true"><span>What he decides</span></button><button type="button" aria-pressed="false"><span>How they play</span></button></div>` : ""}<div class="cs" id="cs" role="group" aria-label="Pick what to compare">${tabs.map((t, i) => `<button type="button" aria-pressed="${!i}"${t.team ? ' data-team hidden' : ""} data-w="${typo(t.means)}">${t.name}</button>`).join("")}</div>
<p class="cw" id="cw" aria-live="polite">${typo(first.means)}</p><ol class="cl" id="cl">${all.map(row).join("")}</ol>`;
}
const LIST_CSS = `${FACE_CSS}.cts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0 30px}.ct{border-radius:18px;padding:14px;position:relative;overflow:hidden;height:190px;box-sizing:border-box;text-decoration:none}.ct:active{opacity:.7}.ct.w{grid-column:1/-1}.cts small{display:block;font-size:14px;line-height:1.3;position:relative;z-index:1;color:inherit;margin:0;text-wrap:balance}.ct b{display:block;font-size:18px;line-height:1.2;letter-spacing:-.02em;margin:2px 0 0;position:relative;z-index:1}.ct strong{display:block;font-size:28px;font-weight:800;letter-spacing:-.04em;line-height:1;margin:10px 0 4px;position:relative;z-index:1}.ct.w b{font-size:22px}.ct.w strong{font-size:44px;margin-top:14px}.ct .st{position:absolute;right:-22px;bottom:-7px}.ct.w .st{right:-4px;bottom:-10px}@media(max-width:374px){.ct{height:222px;padding:12px}.ct .st{width:84px;height:84px;right:-18px;bottom:-5px}.ct.w{height:190px}.ct.w .st{width:140px;height:140px;right:-20px;bottom:-8px}.ct.w strong{font-size:36px}}
.cs{display:flex;gap:8px;overflow-x:auto;margin:10px -18px 0;padding:0 18px;scrollbar-width:none;overscroll-behavior-x:contain}.cs::-webkit-scrollbar{display:none}.cs button{all:unset;box-sizing:border-box;flex:none;min-height:44px;padding:0 14px;display:grid;place-items:center;border-radius:22px;background:var(--pale);font-size:16px;font-weight:600;cursor:pointer;touch-action:manipulation}.sg{margin-top:12px}.cs button[hidden]{display:none}.cs button[aria-pressed=true]{background:var(--fg);color:#fff}.cs button:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}
main .cw{font-size:16px;line-height:1.35;min-height:66px;margin:12px 0 8px;color:var(--fg);text-wrap:pretty}@media(max-width:374px){main .cw{min-height:88px}}.cl{list-style:none;margin:0;padding:0}.cl li{border-top:1px solid var(--line)}.cl a{display:flex;align-items:center;gap:10px;min-height:60px;text-decoration:none;color:var(--fg)}.cl a:active{opacity:.55}.cl i{font-style:normal;flex:none;width:22px;font-size:16px;font-weight:600;color:var(--mut);font-variant-numeric:tabular-nums}.cl a>span:not(.cf){flex:1;min-width:0}.cl b{display:block;font-size:16px;font-weight:600;line-height:1.25}.cl small{display:block;font-size:14px;color:var(--mut);line-height:1.3}.cl strong{flex:none;font-size:18px;white-space:nowrap}.cl strong.few{font-size:14px;font-weight:400;color:var(--mut)}`;
const LIST_JS = `{const l=document.getElementById("cl"),w=document.getElementById("cw"),g=document.getElementById("cg");if(l){const A=[...l.children],s0=document.getElementById("cs"),b=[...s0.children],team=x=>"team" in x.dataset,pick=x=>{const i=b.indexOf(x);b.forEach(y=>y.setAttribute("aria-pressed",String(y===x)));w.textContent=x.dataset.w;const at=r=>+r.dataset.o.split(",")[i];for(const r of A){const v=r.dataset.v.split("|")[i],s=r.querySelector("strong");r.querySelector("b").textContent=r.dataset.n.split("|")[team(x)?1:0];r.querySelector("small").textContent=r.dataset.s.split("|")[i];s.textContent=v||"Too few games";s.className=v?"":"few";r.querySelector("i").textContent=v&&+r.dataset.p.split(",")[i]||""}l.replaceChildren(...A.slice().sort((p,q)=>at(p)-at(q)))};b.forEach(x=>x.addEventListener("click",()=>pick(x)));if(g)[...g.children].forEach((x,j)=>x.addEventListener("click",()=>{[...g.children].forEach(y=>y.setAttribute("aria-pressed",String(y===x)));b.forEach(y=>{y.hidden=team(y)!==!!j});s0.scrollLeft=0;pick(b.find(y=>!y.hidden))}))}}`;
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
/** One sign's card: the number, its place, what it is, and where he stands between the ends of the league. */
function signCard(d: Coaches, c: CoachView, k: Sign): string {
  const s = c.signs!, v = s.v[k]!, place = s.place[k], luck = k === "ch" || k === "ato", nm = (x: CoachView) => (k === "ch" ? lastName(x.name) : x.nick), all = d.coaches.flatMap((x) => (x.signs?.v[k] == null || (TOTAL[k] && x.since) ? [] : [x])).sort((a, b) => (LOW_FIRST[k] ? 1 : -1) * (a.signs!.v[k]! - b.signs!.v[k]!)), best = all[0], worst = all[all.length - 1];
  const scale: Scale | null = place && all.length > 5 ? { v, worst: worst.signs!.v[k]!, mid: d.signs![k], best: best.signs!.v[k]!, who: `${nm(c)} ${signed(k, v)}`, midText: k === "ch" || k === "ft" ? `Average ${plain(k, d.signs![k])}` : k === "extra" ? "Even" : "Average", bestText: best === c ? `Best ${signed(k, v)}` : `Best: ${nm(best)} ${signed(k, best.signs!.v[k]!)}`, p: luck ? 50 : (100 * (31 - place)) / 30 } : null;
  return statCard(SIGN[k][1], { val: k === "ch" ? signed(k, v) : teamNum(k, v, 0)[0], unit: k === "ch" ? `points, won ${s.won} of ${s.of}` : k === "ft" ? "free throws a game" : teamNum(k, v, 0)[1].replace("|", " "), mark: place ? (luck ? `#${place}` : placeMark(place)) : "", of: place ? `of ${all.length} ${k === "ch" ? "coaches" : "teams"}` : "", scale, more: `${PART[k] ? `${PART[k]} ` : ""}${c.since && TOTAL[k] ? "He took over during the season, so a total like this has no place. " : ""}${SURE[k]}` });
}
const habitCard = (d: Coaches, c: CoachView, k: Habit) => { const n = c.v[k]!, w = placeSaid(d, c, k), l = d.coaches.filter((x) => x.v[k] !== null).sort((a, b) => a.v[k]! - b.v[k]!), lo = l[0], hi = l[l.length - 1]; return statCard(HABIT[k][1], { val: shown(k, n), unit: k === "bench" ? "of all minutes" : "a game", mark: /est$/.test(w) ? typo(w) : "", scale: { v: n, worst: lo.v[k]!, mid: d.avg[k], best: hi.v[k]!, who: lastName(c.name), midText: `Average ${shown(k, d.avg[k])}`, bestText: hi === c ? `Most: ${shown(k, n)}` : `Most: ${lastName(hi.name)} ${shown(k, hi.v[k]!)}`, p: 50 }, more: `${k === "none" ? "Only games both played. " : ""}${LEFT_OUT}` }); };
/** One sign as a row of the page: what his team does, said outright, and how much. The two that are mostly luck in one season say so. */
function signRow(d: Coaches, c: CoachView, k: Sign): Row | null {
  const s = d.signs ? c.signs : null, n = s?.place[k], v = s?.v[k]; if (!s || !n || v == null) return null; const a = signed(k, v).replace(/^[+−]/, ""), avg = d.signs![k];
  const [title, under] = k === "ch" ? [n === 1 ? "Gain the most from challenges" : n <= 6 ? "Gain a lot from challenges" : n <= 12 ? "Gain points on challenges" : n >= 19 ? "Gain little from challenges" : "Average on challenges", `About ${a} point${a === "1" ? "" : "s"} from overturned calls. Average: ${plain("ch", avg)}. Partly luck.`]
    : [claim(k, n, v, avg), k === "hard" ? (+a ? `Opponents get ${v > 0 ? "worse" : "better"} looks, worth about ${a} ${v > 0 ? "fewer" : "more"} points a game.` : "Opponents get about the usual looks.") : k === "ato" ? `${claimFact(k, v, avg).replace("above average", "more than average").replace("below average", "less than average")}. Partly luck.` : claimFact(k, v, avg)];
  return { k, n, title, under, means: "", val: "", unit: "", more: "", card: signCard(d, c, k) };
}
const cardFor = (r: Row) => r.card ?? statCard(r.means, { val: r.val, unit: r.unit, mark: r.n ? placeMark(r.n) : "", of: r.n ? "of 30 teams" : "", more: r.more });
/** A row of the case: a rank on its color, or the man it is about, then what and one gray line. A tap opens what the number is. */
const caseRow = (r: Row, c: CoachView): string => line(r.n ? placeMark(r.n) : manFace({ ...r.man!, team: c.team }, 56), r.title, r.under, cardFor(r));
const line = (left: string, title: string, under: string, card: string) => `<div class="gr rk" data-row>${left}<span>${opens("gn", `<b>${typo(title)}</b><small>${typo(under)}</small>`, typo(title), card)}</span></div>`;
/** The one habit on his page, the thing he does most differently with his players. */
function habitRow(d: Coaches, c: CoachView): string {
  const h = c.habits[0]; if (!h) return ""; const flip = h.k === "bench" && h.does.includes("starters"); // "leans on his starters the most": the least for his bench is the most for them
  const said = h.k ? placeSaid(d, c, h.k) : "", at = said.replace(/highest|lowest/i, (w) => { const most = /highest/i.test(w) !== flip, x = most ? "most" : "least"; return w[0] === "H" || w[0] === "L" ? cap(x) : x; });
  const left = h.men.length > 1 ? `<span class="fc">${duo(h.men[0].pid, h.men[1].pid, c.team)}</span>` : h.men.length ? manFace(h.men[0], 56) : `<strong class="nb">${/(M|m)ost|(L|l)east/.test(at) ? at : h.val}</strong>`;
  return line(left, cap(h.does), h.under, h.k ? habitCard(d, c, h.k) : `<p>${typo(h.under)}</p>`);
}
/** What the experts say, whose words they are, and when. */
function expertsHtml(e: Entry | null): string {
  const H = `<h2 class="big">What experts think</h2>`; if (!e) return `<section class="ex">${H}<p class="cz">Our experts haven’t said enough about him this season to sum up.</p></section>`;
  const names = [...new Set(e.who.map((w) => w[0]))], who = names.length === 1 ? names[0] : names.length === 2 ? names.join(" and ") : `${names[0]}, ${names[1]} and ${names.length - 2} more`, faces = names.map((n) => voiceFace(n, 32)).filter(Boolean).slice(0, 4);
  return `<section class="ex">${H}<p class="cz">${typo(e.say)}</p>${opens("exw", `${faces.length ? `<span class="exf">${faces.join("")}</span>` : ""}<span>${typo(who)}</span><i aria-hidden="true">i</i>`, "Who says so", `<p>In our words, from:</p>${e.who.map(([n, show, d]) => `<p><b>${typo(n)}</b><br>${typo(`${cap(show)}, ${day(d)}`)}</p>`).join("")}`)}</section>`;
}
/** What the page needs from elsewhere: the team's record, his place in the Coach of the Year race, and whether the team's season has its chapters yet. */
export interface Beside { record: string | null; race?: { place: number; chance: number } | null; chapters?: boolean }
/** One case from top to bottom (src/coachcase.ts): the experts, whether our numbers agree, the other side, the rest of what his team does, one habit and his closers, where to go next. */
export function renderCoach(d: Coaches, c: CoachView, by: Beside, now: Date): string {
  const pid = coachPid(c.id), f = c.finish, N = d.coaches.length, k = caseOf(d, c, now, (x) => signRow(d, c, x)), H = (t: string, sub = "") => `<h2 class="big">${typo(t)}</h2>${sub ? `<p class="cu">${sub}</p>` : ""}`, rows = (l: Row[]) => l.map((r) => caseRow(r, c)).join("");
  const short = shortNames((f?.men ?? []).map((m) => m.name)), RANKS = `How his ${c.nick} rank out of ${N}`, habit = habitRow(d, c), told = new Set([...k.agree, ...k.other, ...k.stands].map((r) => r.k));
  const shown_ = rows(k.agree) || (k.lineup && habit) ? H("Do our numbers agree?", k.verdict ? `${k.verdict}. ${RANKS}` : "") + (k.lineup ? habit : "") + rows(k.agree) : "", above = told.size > 0;
  // scoring and defending first, they matter most, then best to worst; an average rank says nothing about him, so it waits on the page of all 30
  const rest = [...k.rest, ...(["extra", "hard", "ft", "ato", "ch"] as const).flatMap((x) => { const r = told.has(x) ? null : signRow(d, c, x); return r && (r.n! <= 12 || r.n! >= 19) ? [r] : []; }).sort((a, b) => a.n! - b.n!)];
  const close = f ? `${f.under ? `<p class="cf"><b>${typo(f.title)}</b>${typo(f.under)}</p>` : ""}<p class="cu cv5">Share of the last 5 minutes of close games</p><div class="cg">${f.men.map((m) => `<div data-row>${manFace(m, 56)}${opens("gn", `<b>${m.pct}%</b><small>${typo(short.get(m.name)!)}</small>`, typo(m.name), statCard(`How much of the last five minutes and overtime he was on the floor for, in the ${f.games} close games he could play in.`, { val: `${m.pct}%`, more: "Close means within 5 points for at least a minute of that time." }))}</div>`).join("")}</div>` : "";
  const uses = (k.lineup ? "" : habit) + close, few = c.games < 10 ? `<p class="cz">${c.games ? `He has coached only ${c.games} game${c.games === 1 ? "" : "s"} here so far.` : "He hasn’t coached a game here yet."} What he does differently shows after ten.</p>` : "";
  const more = (href: string, t: string, small = "") => `<a class="er" href="${href}"><span>${typo(t)}${small ? `<small>${small}</small>` : ""}</span></a>`, title = c.name.length > 10 && c.name.split(" ").length === 2 ? c.name.split(" ") : [c.name];
  const next = `${by.chapters ? more(seasonHref(c.abbr), `The ${c.nick}’ season so far`) : more(teamHref(c.abbr), `The ${c.nick}`)}${by.race ? more("/award/coy", "Coach of the Year", `${by.race.place === 1 ? "The favorite" : `${ord(by.race.place)} favorite`}, ${Math.round(100 * by.race.chance)}% chance`) : ""}${more("/stats/coaches", `Compare all ${N} coaches`)}`;
  return `${top({ team: c.team, title, name: c.name, right: c.nick, under: `<a href="${teamHref(c.abbr)}">${typo(c.nick)} coach${c.since ? ` since ${day(c.since)}` : ""}</a>`, art: hasPoster(pid) || by.record ? `${by.record && !c.since ? `<div class="hs"><b>${typo(by.record)}</b><span>this season</span></div>` : ""}${standing(pid, heroColors(c.team).jersey, 270)}` : "", cls: `co2${title.length > 1 ? " tall" : ""}`, href: "/stats/coaches" })}
${expertsHtml(k.said)}${shown_}${k.other.length ? H("The other side", shown_ ? "" : RANKS) + rows(k.other) : ""}${k.stands.length ? H("What stands out", RANKS) + rows(k.stands) : ""}${rest.length ? H(`What ${above ? "else " : ""}his ${c.nick} do`, above ? "" : `Ranks are out of ${N}`) + rows(rest) : ""}${uses ? H("How he uses his players") + (k.lineup ? "" : habit) + close : ""}${few}${H("Keep going")}<div class="nx">${next}</div>`;
}
const COACH_CSS = `main .big{font-size:18px;font-weight:700;margin:32px 0 10px;color:var(--fg)}main .ex .big{margin-top:0}main .cz{margin:0 0 6px;font-size:16px;line-height:1.4;color:var(--fg);text-wrap:pretty}main .cu{font-size:14px;color:var(--mut);margin:-7px 0 12px}
.exw{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-height:44px;font-size:14px;line-height:1.3;color:var(--mut);cursor:pointer;touch-action:manipulation}.exw>span:last-of-type{flex:1;min-width:0}.exw i{flex:none;display:grid;place-items:center;width:17px;height:17px;border:1.3px solid;border-radius:50%;font-size:14px;line-height:1;font-weight:600;font-style:normal}.exf{display:flex;flex:none;padding-right:8px}.exf>*{margin-right:-8px;border:2px solid #fff;border-radius:50%}
.co2{height:calc(372px + env(safe-area-inset-top))}.co2.tall{height:calc(410px + env(safe-area-inset-top))}.co2 .st{position:absolute;right:-30px;bottom:0}.hs{position:absolute;left:18px;bottom:26px;z-index:1}.hs b{display:block;font-size:36px;font-weight:800;letter-spacing:-.04em;line-height:1}.hs span{display:block;font-size:16px;font-weight:600;margin-top:3px}
.gn{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;touch-action:manipulation}.gn:active,.exw:active{opacity:.55}:is(.gn,.exw):focus-visible{outline:2px solid var(--fg);outline-offset:3px;border-radius:6px}.fc{display:flex;flex:none;text-decoration:none}a.fc:active{opacity:.55}.pl2{position:relative;flex:none;display:block;width:48px;height:48px}.pl2 svg{position:absolute;left:0;top:0;min-width:28px}.pl2 svg+svg{left:auto;top:auto;right:0;bottom:0}
.gr{display:flex;align-items:center;gap:14px;padding:11px 0;border-top:1px solid var(--line)}.gr>span:not(.fc){flex:1;min-width:0}.gr .gn b{display:block;font-size:16px;line-height:1.25;text-wrap:balance}.gr small{display:block;font-size:14px;line-height:1.35;color:var(--mut);text-wrap:pretty}.rk>.pl,.rk>.nb{flex:none;display:block;width:64px;box-sizing:border-box;text-align:center;border-radius:12px}.rk>.pl{font-size:22px;font-weight:800;padding:13px 0;letter-spacing:-.03em}.rk>.pl:not([style]),.rk>.nb{background:var(--pale)}.rk>.nb{min-height:54px;padding:4px;display:grid;place-items:center;font-size:16px;line-height:1.2;font-weight:700}.rk .fc{width:64px;justify-content:center}
main .cf{margin:0;padding:14px 0 0;border-top:1px solid var(--line);font-size:14px;line-height:1.35;color:var(--mut)}.cf b{display:block;font-size:16px;line-height:1.25;color:var(--fg);text-wrap:balance}main .cv5{margin:14px 0 10px}main .big+.cv5{margin-top:0}
.cg{display:flex;gap:4px;text-align:center}.cg>div{flex:1;min-width:0}.cg .fc{justify-content:center}.cg b{display:block;font-size:18px;margin-top:6px}.cg small{display:block;font-size:14px;line-height:1.2;letter-spacing:-.02em;color:var(--mut)}.nx .er{display:flex;margin:0}.nx small{display:block;font-size:14px;color:var(--mut);font-weight:400}@media(max-width:374px){.co2 .st{width:215px;height:215px;right:-46px}.hs b{font-size:28px}.cg .poster,.cg svg{width:48px;height:48px}.cg b{font-size:16px}}`;
export const coachHtml = (d: Coaches, c: CoachView, by: Beside, now = new Date()): Response => page(c.name, `${nav("stats")}${renderCoach(d, c, by, now)}`, { css: POSTER_CSS + NAME_CSS + CARD_CSS + COACH_CSS + clockCss(c.team), script: POSTER_JS, about: `What experts think of ${c.name}, and whether the numbers agree` });
/** His place in the race and his chance, while the books still list him with a real one. */
export const raceOf = (a: Awards | null | undefined, id: string): Beside["race"] => { const men = (a?.races.find((r) => r.key === "COY")?.men ?? []).filter((m) => m.now !== null), me = men.find((m) => m.id === id); return me && me.now! >= 0.01 ? { place: 1 + men.filter((m) => m.now! > me.now!).length, chance: me.now! } : null; };
export async function coachPage(env: Env, id: string, now = new Date()): Promise<Response> {
  const [d, r, a, l] = await Promise.all([readCoaches(env, now), readRankings(env, now), readAwards(env, now).catch(caught("coach page race")), readLeague(env, now).catch(caught("coach page chapters"))]), c = d?.coaches.find((x) => x.id === id);
  return c ? coachHtml(d!, c, { record: r?.teams.find((t) => t.abbr === c.abbr)?.record ?? null, race: raceOf(a, id), chapters: !!l?.rows.some((x) => x.abbr === c.abbr) }, now) : emptyPage("Not found", `${nav("stats")}<h1>No such coach</h1><p class="sub">Only the 30 head coaches have a page.</p>${goRows(["/stats/coaches", "All coaches"])}`);
}

/** His row on the team page, with what the experts think of him in a few words. */
export const coachOf = (d: Coaches | null, team: string): CoachView | null => d?.coaches.find((c) => c.team === team) ?? null;
export const coachRow = (c: CoachView | null, now = new Date()): string => (c ? `<h2 class="cq">Coach</h2><a class="co1" href="${coachHref(c.id)}">${coachFace(c, 48)}<span><b>${typo(c.name)}</b><small>${typo(saidOf({ ...c, here: c.facts?.here }, now)?.short ?? "How his team plays, and who finishes close games")}</small></span></a>` : "");
export const COACH_ROW_CSS = `${FACE_CSS}.cq{margin:32px 0 6px;color:var(--fg)}.co1{display:flex;align-items:center;gap:12px;min-height:64px;padding:8px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);text-decoration:none;color:var(--fg)}.co1:active{opacity:.55}.co1 span:last-child{flex:1;min-width:0}.co1 b{display:block;font-size:16px;font-weight:600;line-height:1.25}.co1 small{display:block;font-size:14px;line-height:1.35;color:var(--mut)}.co1:after{content:"";flex:none;width:8px;height:8px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:3px}`;
