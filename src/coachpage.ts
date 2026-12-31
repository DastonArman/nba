/**
 * The coaches on the pages: all 30 beside each other (/stats/coaches, his pick "1. Stories, then one habit at a time", Dec 31 2026), one coach (/coach/ESPN's id, his pick "1. Habits": what he does differently in words, no chart of a normal night; laid out like a player’s page after "This formating and UI for sure need to be improved to get to level of polish as other pages"), and his row on the team page.
 * The numbers, the words and who counts are src/coaches.ts; nothing is worked out here. What a coach does is never called good or bad: that waits for a summary of what experts think. The signs of good coaching are src/coachsigns.ts: the two that are mostly luck in one season (challenges, after timeouts) are large and never on a color, the three that hold up are the colored places. How sure a number is stands in the card a tap opens, never on the page.
 * A coach we have not drawn yet stands as his initials on the team's color. Never clip art for him or for this part of the site ("These are all bad lol", his words on a play board, a whistle and arrows).
 */
import { HABITS, lastName, readCoaches, shown, type Coaches, type Coach, type CoachView, type Habit, type HabitRow, type Man } from "./coaches";
import { placeMark } from "./charts";
import { asRead, LOW_FIRST, SIGNS, type Sign } from "./coachsigns";
import { STORY_PAGE_CSS } from "./changetable";
import type { Env } from "./ingest";
import { playerHref, teamHref } from "./links";
import { coachPid, duo, hasPoster, heroColors, poster, standing } from "./playerart";
import { clockCss, day, ord, POSTER_CSS, POSTER_JS, three, top, typo } from "./posterpage";
import { readRankings } from "./rankings";
import { shortNames } from "./shortnames";
import { CARD_CSS, statCard, type Scale } from "./statcard";
import { NAME_CSS, TAP_LINE } from "./statnames";
import { back, emptyPage, goRows, nav, opens, page, tapNote } from "./ui";

const TITLE = "Coaches", LEFT_OUT = "Minutes after a game was decided are left out, and overtime is scaled to a normal game.";
export const coachHref = (id: string) => `/coach/${encodeURIComponent(id)}`;
/** Each habit's name, and what its number is. */
export const HABIT: Record<Habit, [name: string, means: string]> = {
  subs: ["Substitutions", "How many times a game he sends a player in."], bench: ["Bench’s share of minutes", "The part of all minutes that goes to players who didn’t start."],
  five: ["All five starters together", "Minutes a game with all five starters on the floor."], all: ["Five bench players at once", "Minutes a game with no starter on the floor."], none: ["Both top scorers resting", "Minutes a game with neither of his top two scorers on the floor."],
};
/** Each sign: its button on the page of all 30, and what its number is. Named so that #1 is clearly the good end. */
const SIGN: Record<Sign, [name: string, means: string]> = {
  ch: ["Challenges", "Points his team gained from challenges this season, our estimate."], ato: ["After timeouts", "Points his team scores per 100 possessions after a timeout."],
  extra: ["More shots", "How many more shots his team gets than opponents, per 100 possessions."], hard: ["Hard shots", "Points an average team would score on 100 of the shots his opponents take, by where they shoot from. Low is good."], ft: ["Few fouls", "Free throws his opponents get for every 100 shots they take. Low is good."],
};
/** The small print of each card: what it can't tell. */
const SURE: Record<Sign, string> = {
  ch: "We estimate what each changed call was worth to an average team. A lost timeout isn’t counted. How often a coach wins them changes a lot from month to month.", ato: "It jumps around a lot from month to month, so part of it is luck.",
  extra: "A team gets more shots by losing the ball less and getting more rebounds. A trip to the free throw line counts as about one shot. The players have a part in it too.", hard: "Shots at the rim and threes are worth the most. The players have a part in it too.", ft: "The players have a part in it too.",
};
const signed = (k: Sign, n: number) => { const v = asRead(k, n); return k === "extra" || k === "ch" ? `${v > 0 ? "+" : v < 0 ? "−" : ""}${k === "ch" ? Math.abs(v) : Math.abs(v).toFixed(1)}` : k === "hard" ? v.toFixed(1) : `${v}`; };
/** The league’s average, which has no sign in front. */
const plain = (k: Sign, n: number) => (k === "hard" ? n.toFixed(1) : `${Math.round(n)}`);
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
    const c = by.get(s.id)!, h = heroColors(c.team), [big, unit, say] = s.k === "ch" ? [`${c.signs!.won} of ${c.signs!.of}`, `won, about ${signed("ch", c.signs!.v.ch!)} points`, "Gains the most from challenges"] : [shown(s.k, c.v[s.k]!), `${s.k === "bench" ? "of minutes" : "a game"}<br>Average: ${shown(s.k, d.avg[s.k]).replace(" min", "")}`, POSTER[s.k]];
    return `<a class="ct${i ? "" : " w"}" href="${coachHref(c.id)}" style="background:${h.back};color:${h.ink}"><small>${typo(say)}</small><b>${typo(i ? lastName(c.name) : c.name)}</b><strong>${big}</strong><small>${unit}</small>${standing(coachPid(c.id), h.jersey, i ? 104 : 176)}</a>`;
  };
  // the signs come first, once the plays have been read
  type Tab = { name: string; means: string; at: (c: CoachView) => number; rank: (c: CoachView) => number; val: (c: CoachView) => string; small: (c: CoachView) => string };
  const S = d.signs, signs: Tab[] = !S ? [] : SIGNS.map((k) => ({ name: SIGN[k][0], means: `${SIGN[k][1]}${k === "extra" ? "" : ` Average: ${plain(k, S[k])}.`}`, rank: (c) => c.signs?.place[k] ?? 0, at: (c) => { const n = c.signs?.v[k]; return n == null ? 9e3 : (LOW_FIRST[k] ? n : -n) + (k === "ch" && c.since ? 1e3 : 0); }, val: (c) => { const n = c.signs?.v[k]; return n == null ? "" : signed(k, n); }, small: (c) => (k === "ch" && c.signs ? `Won ${c.signs.won} of ${c.signs.of}${c.since ? ` since ${day(c.since)}` : ""}` : c.nick) }));
  const tabs: Tab[] = [...signs, ...HABITS.map((k): Tab => ({ name: HABIT[k][0], means: `${HABIT[k][1]} The average: ${shown(k, d.avg[k])}.`, at: (c) => at(c, k), rank: (c) => rank(c, k), val: (c) => (c.v[k] === null ? "" : shown(k, c.v[k]!)), small: (c) => c.nick }))], first = tabs[0], all = [...d.coaches].sort((a, b) => first.at(a) - first.at(b)), order = tabs.map((t) => { const l = [...d.coaches].sort((a, b) => t.at(a) - t.at(b)); return new Map(l.map((c, i) => [c.id, i])); });
  const row = (c: CoachView) => `<li data-o="${order.map((o) => o.get(c.id))}" data-p="${tabs.map((t) => t.rank(c))}" data-v="${tabs.map((t) => t.val(c)).join("|")}" data-s="${typo(tabs.map((t) => t.small(c)).join("|"))}"><a href="${coachHref(c.id)}"><i>${first.rank(c) || ""}</i>${coachFace(c, 36)}<span><b>${typo(c.name)}</b><small>${typo(first.small(c))}</small></span><strong${first.val(c) ? "" : ' class="few"'}>${first.val(c) || "Too few games"}</strong></a></li>`;
  return `<h1>${TITLE}</h1>${tapNote(`This season, through ${day(d.through)}`, TITLE, `${S ? "The first five are signs of good coaching, the rest is what each coach does differently. " : "What each coach does differently. "}${LEFT_OUT}`)}${told.length ? `<div class="cts">${told.map(story).join("")}</div>` : ""}
<h2 class="t2">All ${d.coaches.length} coaches</h2><div class="cs" id="cs" role="group" aria-label="Pick what to compare">${tabs.map((t, i) => `<button type="button" aria-pressed="${!i}" data-w="${typo(t.means)}">${t.name}</button>`).join("")}</div>
<p class="cw" id="cw" aria-live="polite">${typo(first.means)}</p><ol class="cl" id="cl">${all.map(row).join("")}</ol>`;
}
const LIST_CSS = `${FACE_CSS}.cts{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px 0 30px}.ct{border-radius:18px;padding:14px;position:relative;overflow:hidden;height:190px;box-sizing:border-box;text-decoration:none}.ct:active{opacity:.7}.ct.w{grid-column:1/-1}.cts small{display:block;font-size:14px;line-height:1.3;position:relative;z-index:1;color:inherit;margin:0;text-wrap:balance}.ct b{display:block;font-size:18px;line-height:1.2;letter-spacing:-.02em;margin:2px 0 0;position:relative;z-index:1}.ct strong{display:block;font-size:28px;font-weight:800;letter-spacing:-.04em;line-height:1;margin:10px 0 4px;position:relative;z-index:1}.ct.w b{font-size:22px}.ct.w strong{font-size:44px;margin-top:14px}.ct .st{position:absolute;right:-22px;bottom:-7px}.ct.w .st{right:-4px;bottom:-10px}@media(max-width:374px){.ct{height:222px;padding:12px}.ct .st{width:84px;height:84px;right:-18px;bottom:-5px}.ct.w{height:190px}.ct.w .st{width:140px;height:140px;right:-20px;bottom:-8px}.ct.w strong{font-size:36px}}
.cs{display:flex;gap:8px;overflow-x:auto;margin:10px -18px 0;padding:0 18px;scrollbar-width:none;overscroll-behavior-x:contain}.cs::-webkit-scrollbar{display:none}.cs button{all:unset;box-sizing:border-box;flex:none;min-height:44px;padding:0 14px;display:grid;place-items:center;border-radius:22px;background:var(--pale);font-size:16px;font-weight:600;cursor:pointer;touch-action:manipulation}.cs button[aria-pressed=true]{background:var(--fg);color:#fff}.cs button:focus-visible{outline:2px solid var(--fg);outline-offset:-2px}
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
/** One sign's card: the number, its place, what it is, and where he stands between the ends of the league. */
function signCard(d: Coaches, c: CoachView, k: Sign): string {
  const s = c.signs!, v = s.v[k]!, place = s.place[k], luck = k === "ch" || k === "ato", all = d.coaches.flatMap((x) => (x.signs?.v[k] == null || (k === "ch" && x.since) ? [] : [x])).sort((a, b) => (LOW_FIRST[k] ? 1 : -1) * (a.signs!.v[k]! - b.signs!.v[k]!)), best = all[0], worst = all[all.length - 1];
  const scale: Scale | null = place && all.length > 5 ? { v, worst: worst.signs!.v[k]!, mid: d.signs![k], best: best.signs!.v[k]!, who: `${lastName(c.name)} ${signed(k, v)}`, midText: `Average ${plain(k, d.signs![k])}`, bestText: best === c ? `Best ${signed(k, v)}` : `Best: ${lastName(best.name)} ${signed(k, best.signs!.v[k]!)}`, p: luck ? 50 : (100 * (31 - place)) / 30 } : null;
  return statCard(SIGN[k][1], { val: signed(k, v), unit: k === "ch" ? `points, won ${s.won} of ${s.of}` : "", mark: place ? (luck ? `#${place}` : placeMark(place)) : "", of: place ? `of ${all.length} coaches` : "", scale, more: `${c.since && k === "ch" ? "He took over during the season, so a total like this has no place. " : ""}${SURE[k]}` });
}
const habitCard = (d: Coaches, c: CoachView, k: Habit) => { const n = c.v[k]!, w = placeSaid(d, c, k), l = d.coaches.filter((x) => x.v[k] !== null).sort((a, b) => a.v[k]! - b.v[k]!), lo = l[0], hi = l[l.length - 1]; return statCard(HABIT[k][1], { val: shown(k, n), unit: k === "bench" ? "of all minutes" : "a game", mark: /est$/.test(w) ? typo(w) : "", scale: { v: n, worst: lo.v[k]!, mid: d.avg[k], best: hi.v[k]!, who: lastName(c.name), midText: `Average ${shown(k, d.avg[k])}`, bestText: hi === c ? `Most: ${shown(k, n)}` : `Most: ${lastName(hi.name)} ${shown(k, hi.v[k]!)}`, p: 50 }, more: `${k === "none" ? "Only games both played. " : ""}${LEFT_OUT}` }); };
/** A row in the shape of a finished game's reasons: a face, what, one gray line, and one number. A tap opens what the number is. */
const row = (face: string, say: string, under: string, big: string, unit: string, card: string) => `<div class="gr" data-row>${face}<span>${opens("gn", `<b>${typo(say)}</b><small>${typo(under)}</small>`, typo(say), card)}</span><strong>${big}<small>${typo(unit)}</small></strong></div>`;
export function renderCoach(d: Coaches, c: CoachView, record: string | null): string {
  const known = c.v.subs !== null, s = d.signs ? c.signs : null, pid = coachPid(c.id), S = d.signs!, f = c.finish, most = s?.place.ch === 1 && d.stories[0]?.k === "ch" && d.stories[0].id === c.id;
  const short = shortNames([...(f?.men ?? []), ...(c.changed ?? []), ...c.habits.flatMap((h) => h.men)].map((m) => m.name)), call = (m: Man) => typo(short.get(m.name)!), first = most ? null : c.habits[0], rest = c.habits.filter((h) => h !== first);
  const [say, why] = !known ? [c.games ? `Only ${c.games} game${c.games === 1 ? "" : "s"} here so far` : "Hasn’t coached a game here yet", "What he does differently shows after ten."] : most ? [`About ${asRead("ch", s!.v.ch!)} points gained from challenges`, `The most of any coach. The average is ${asRead("ch", S.ch)}.`] : first ? [cap(first.does), first.under] : ["Coaches close to the average", "None of his habits is far from what most coaches do."];
  const big = (k: Sign, n: string, what: string, small = "") => opens("hb1", `<b>${n}</b><span>${what}</span>${small ? `<small>${small}</small>` : ""}`, SIGN[k][0], signCard(d, c, k));
  const nums = s ? `<div class="hs">${s.of ? big("ch", `${s.won} of ${s.of}`, `challenge${s.of === 1 ? "" : "s"} won`) : ""}${s.v.ato !== null ? big("ato", `${asRead("ato", s.v.ato)}`, "points after timeouts", `per 100 possessions${s.place.ato ? `, #${s.place.ato}` : ""}`) : ""}</div>` : "";
  const places = s?.place.extra && s.place.hard && s.place.ft ? three([[s.place.extra, SIGN.extra[0], `${signed("extra", s.v.extra!)} per 100 possessions`, [SIGN.extra[0], signCard(d, c, "extra")]], [s.place.hard, SIGN.hard[0], "for opponents, by location", [SIGN.hard[0], signCard(d, c, "hard")]], [s.place.ft, SIGN.ft[0], `${signed("ft", s.v.ft!)} free throws per 100 shots`, [SIGN.ft[0], signCard(d, c, "ft")]]], 30) : "";
  // his other habits, then where he is near an end of the league without it being a habit worth a sentence
  const told = new Set(c.habits.map((h) => h.k)), face = (h: HabitRow) => (h.men.length > 1 ? `<span class="fc">${duo(h.men[0].pid, h.men[1].pid, c.team)}</span>` : h.men.length ? manFace(h.men[0], 48) : ""), also = [
    ...rest.map((h) => row(face(h), cap(h.does), h.small.replace(/^The average/, "Average").replace(/\.$/, ""), h.val, h.unit, h.k ? habitCard(d, c, h.k) : `<p>${typo(h.under)}</p>`)),
    ...HABITS.flatMap((k) => { const w = placeSaid(d, c, k); return told.has(k) || !/est$/.test(w) || (k === "all" && c.v[k]! < d.avg[k]) ? [] : [row("", HABIT[k][0], `Average: ${shown(k, d.avg[k])}`, shown(k, c.v[k]!), w, habitCard(d, c, k))]; })].slice(0, 3);
  const under = f?.under ? `${f.title}. ${f.under}` : "", finish = f ? `<h2 class="big">Who finishes close games</h2><p class="cu">Share of the last 5 minutes</p><div class="cg">${f.men.map((m) => `<div data-row>${manFace(m, 56)}${opens("gn", `<b>${m.pct}%</b><small>${call(m)}</small>`, typo(m.name), statCard(`How much of the last five minutes and overtime he was on the floor for, in the ${f.games} close games he could play in.`, { val: `${m.pct}%`, more: "Close means within 5 points for at least a minute of that time." }))}</div>`).join("")}</div>${under ? `<p class="ce">${typo(under)}</p>` : ""}` : "";
  const moved = c.changed?.length ? `<h2 class="big">Whose minutes changed</h2><p class="cu">Last 10 games</p>${c.changed.map((m) => row(manFace(m, 48), short.get(m.name)!, m.under, `${m.now} min`, `was ${m.was} before`, statCard("Minutes a game over the last 10 games, beside the ones before them this season.", { val: `${m.now}`, unit: `minutes a game, was ${m.was}` }))).join("")}` : "";
  const title = c.name.length > 10 && c.name.split(" ").length === 2 ? c.name.split(" ") : [c.name];
  return `${top({ team: c.team, title, name: c.name, right: c.nick, under: `<a href="${teamHref(c.abbr)}">${typo(c.nick)} coach${c.since ? ` since ${day(c.since)}` : ""}</a>${record ? `<br>${typo(record)}${c.since ? " this season" : ""}` : ""}`, art: hasPoster(pid) || nums ? nums + standing(pid, heroColors(c.team).jersey, 270) : "", cls: "co2", href: "/stats/coaches" })}
<h2 class="cy">${typo(say)}</h2><p class="cz">${typo(why)}</p>${places ? TAP_LINE : ""}${places}${finish}${also.length ? `<h2 class="big">Also different</h2>${also.join("")}` : ""}${moved}<p class="me"><a class="er" href="/stats/coaches">Compare all ${d.coaches.length} coaches</a></p>`;
}
const COACH_CSS = `main .cy{font-size:22px;font-weight:700;letter-spacing:-.02em;line-height:1.2;margin:0 0 6px;color:var(--fg);text-wrap:balance}main .cz{margin:0 0 20px;font-size:16px;line-height:1.4;color:var(--fg);text-wrap:pretty}main .big{font-size:18px;font-weight:700;margin:32px 0 10px;color:var(--fg)}main .cu{font-size:14px;color:var(--mut);margin:-7px 0 12px}main .ce{font-size:14px;line-height:1.4;color:var(--mut);margin:14px 0 0;text-wrap:pretty}
.co2 .st{position:absolute;right:-30px;bottom:0}.hs{position:absolute;left:18px;bottom:26px;z-index:1}.hb1{all:unset;display:block;cursor:pointer;touch-action:manipulation}.hb1~.hb1{margin-top:16px}.hb1:active,.gn:active{opacity:.55}.hb1:focus-visible{outline:2px solid;outline-offset:4px;border-radius:6px}.hs b{display:block;font-size:36px;font-weight:800;letter-spacing:-.04em;line-height:1}.hs span{display:block;font-size:16px;font-weight:600;margin-top:3px}.hs small{display:block;font-size:14px}
.gn{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;touch-action:manipulation}.gn:focus-visible{outline:2px solid var(--fg);outline-offset:3px;border-radius:6px}.fc{display:flex;flex:none;text-decoration:none}a.fc:active{opacity:.55}.pl2{position:relative;flex:none;display:block;width:48px;height:48px}.pl2 svg{position:absolute;left:0;top:0;min-width:28px}.pl2 svg+svg{left:auto;top:auto;right:0;bottom:0}
.gr{display:flex;align-items:center;gap:12px;padding:11px 0;border-top:1px solid var(--line)}.gr>span:not(.fc){flex:1;min-width:0}.gr b{display:block;font-size:16px;line-height:1.25;text-wrap:balance}.gr small{display:block;font-size:14px;line-height:1.35;color:var(--mut);text-wrap:pretty}.gr strong{flex:none;text-align:right;font-size:18px;white-space:nowrap}.gr strong small{font-weight:400}
.cg{display:flex;gap:4px;text-align:center}.cg>div{flex:1;min-width:0}.cg .fc{justify-content:center}.cg b{display:block;font-size:18px;margin-top:6px}.cg small{display:block;font-size:14px;line-height:1.2;letter-spacing:-.02em;color:var(--mut)}@media(max-width:374px){.co2 .st{width:215px;height:215px;right:-46px}.hs b{font-size:28px}.hs small{max-width:130px}.hb1~.hb1{margin-top:10px}.cg .poster,.cg svg{width:48px;height:48px}.cg b{font-size:16px}}`;
export const coachHtml = (d: Coaches, c: CoachView, record: string | null): Response => page(c.name, `${nav("stats")}${renderCoach(d, c, record)}`, { css: POSTER_CSS + NAME_CSS + CARD_CSS + COACH_CSS + clockCss(c.team), script: POSTER_JS, about: `What ${c.name} does differently as a coach` });
export async function coachPage(env: Env, id: string, now = new Date()): Promise<Response> {
  const [d, r] = await Promise.all([readCoaches(env, now), readRankings(env, now)]), c = d?.coaches.find((x) => x.id === id);
  return c ? coachHtml(d!, c, r?.teams.find((t) => t.abbr === c.abbr)?.record ?? null) : emptyPage("Not found", `${nav("stats")}<h1>No such coach</h1><p class="sub">Only the 30 head coaches have a page.</p>${goRows(["/stats/coaches", "All coaches"])}`);
}

/** His row on the team page, with what he does most differently. */
export const coachOf = (d: Coaches | null, team: string): CoachView | null => d?.coaches.find((c) => c.team === team) ?? null;
export const coachRow = (c: CoachView | null): string => (c ? `<h2 class="cq">Coach</h2><a class="co1" href="${coachHref(c.id)}">${coachFace(c, 48)}<span><b>${typo(c.name)}</b><small>${typo(c.habits[0] ? cap(c.habits[0].does) : c.finish?.under ? c.finish.title : "His habits, and who finishes close games")}</small></span></a>` : "");
export const COACH_ROW_CSS = `${FACE_CSS}.cq{margin:32px 0 6px;color:var(--fg)}.co1{display:flex;align-items:center;gap:12px;min-height:64px;padding:8px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line);text-decoration:none;color:var(--fg)}.co1:active{opacity:.55}.co1 span:last-child{flex:1;min-width:0}.co1 b{display:block;font-size:16px;font-weight:600;line-height:1.25}.co1 small{display:block;font-size:14px;line-height:1.35;color:var(--mut)}.co1:after{content:"";flex:none;width:8px;height:8px;border:solid var(--mut);border-width:2px 2px 0 0;transform:rotate(45deg);margin-right:3px}`;
