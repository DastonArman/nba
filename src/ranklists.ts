/**
 * All 30 teams in order on the Stats tab, four ways (Daston, Dec 29 2026: "I want all four, default based on so far this season though"):
 * so far this season, right now, healthy, and the title by the betting odds ("showed as implied title odds or something").
 * The job: who is best. His picks, from pictures: one list at a time, in the Stats tab, points plus the places on offense and defense, title chances as their own list, and the four side by side as a
 * fifth choice, "All", over a separate button ("#2 intrigued me so can you have it be option to show them all together to compare since that's a good view even if not default").
 * Nothing is worked out here: so far is src/rankings.ts, right now and healthy are src/teamsnow.ts, the title is src/titleodds.ts. A list with nothing fresh behind it isn't offered.
 * Places on offense and defense stand beside every list but the title, each worked out for that list's own lineup: the season's places beside Healthy would contradict it. Now and Healthy also say who makes the difference.
 * The number is the adjusted net rating, called that and explained by a tap on it, and the overall place stands beside offense and defense (his words, Dec 30 2026, after Deanna didn't get "Points": "I do want to see overall ranking next to offensive and defensive rating and not put overall ranking on side ... maybe we call it net rating of some sort"). The places come first and the number last: his pick from two pictures, the same night.
 * Headings part the list into levels a new fan knows, contenders first (src/teamlevels.ts), in each list but the title and All. A heading is a row that sorts just ahead of its first place, so the switch carries it along.
 * One table holds all of it, so a tap only sorts rows and shows other columns: every row is the same height in every view, and nothing moves under the thumb.
 */
import { placeMark } from "./charts";
import { readable } from "./gameline";
import { teamHref } from "./links";
import { day, tiedStretch, type Rankings } from "./rankings";
import { shortNames } from "./shortnames";
import type { TeamsNow } from "./teamsnow";
import type { TitleOdds } from "./titleodds";
import { NET, TEAM } from "./statnames";
import { TEAM_LEVELS } from "./teamlevels";
import { esc, opens } from "./ui";

interface Spot { place: number; text: string }
export interface List { key: "far" | "now" | "full" | "title"; name: string; /** over its column when all four show */ short: string; say: string; /** what its number is called */ unit: string; at: Map<string, Spot>; /** each team's places on offense and defense in this list; none for the title */ ends?: { off: Map<string, number>; def: Map<string, number> } }

const whole = (v: number) => { const r = Math.round(v); return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : "0"; };
/** Places from the value itself, so equal teams share one. */
const placesOf = (rows: { abbr: string; v: number }[], text: (v: number) => string): Map<string, Spot> => new Map(rows.map((r) => [r.abbr, { place: 1 + rows.filter((x) => x.v > r.v).length, text: text(r.v) }]));

const PLACE = "<p>Their place among the 30 teams. #1 is the best.</p>";
/** The lists that have all of the ranked teams in them. The first is always there. */
export function listsOf(d: Rankings, now: TeamsNow | null, odds: TitleOdds | null): List[] {
  const has = (abbrs: string[]) => { const s = new Set(abbrs); return d.teams.every((t) => s.has(t.abbr)); }, L: List[] = [{ key: "far", name: "So far", short: "So far", say: `All season, through ${day(d.through)}.`, unit: NET[0], at: new Map(d.teams.map((t) => [t.abbr, { place: t.place, text: whole(t.rating) }])), ends: d.teams.every((t) => t.off !== null && t.def !== null) ? { off: new Map(d.teams.map((t) => [t.abbr, t.off!])), def: new Map(d.teams.map((t) => [t.abbr, t.def!])) } : undefined }];
  // each lineup's own places at both ends, never the season's repeated (his ask, Dec 28 2026: "who was at full strength or right now better on offense or defense")
  const ends = (off: "off" | "fullOff", def: "def" | "fullDef"): List["ends"] => { const of = (k: typeof off | typeof def) => new Map([...placesOf(now!.teams.map((t) => ({ abbr: t.abbr, v: t[k]! })), whole)].map(([a, x]) => [a, x.place])); return now!.teams.every((t) => Number.isFinite(t[off]) && Number.isFinite(t[def])) ? { off: of(off), def: of(def) } : undefined; };
  if (now && has(now.teams.map((t) => t.abbr))) L.push(
    { key: "now", name: "Right now", short: "Now", say: "With today’s injuries.", unit: NET[0], at: placesOf(now.teams.map((t) => ({ abbr: t.abbr, v: t.now })), whole), ends: ends("off", "def") },
    { key: "full", name: "Healthy", short: "Healthy", say: "If nobody were hurt.", unit: NET[0], at: placesOf(now.teams.map((t) => ({ abbr: t.abbr, v: t.full })), whole), ends: ends("fullOff", "fullDef") });
  // from April on a team that is out has no price: its chance is nothing
  if (odds?.teams.length) { const c = new Map(odds.teams.map((t) => [t.team, t.chance])); L.push({ key: "title", name: "Title", short: "Title", say: `Betting odds, not our view. ${odds.source.split(",")[0]}, ${day(odds.day)}.`, unit: "Chance", at: placesOf(d.teams.map((t) => ({ abbr: t.abbr, v: c.get(t.abbr) ?? 0 })), (v) => (v < 0.01 ? "<1%" : `${Math.round(100 * v)}%`)) }); }
  return L;
}

/** Who is counted out right now, the best first: "Out: Wemby, Fox +1". Someone who may still play is in it too, because half of him is taken off. */
export function missing(now: TeamsNow | null, abbr: string): string {
  const men = (now?.teams.find((t) => t.abbr === abbr)?.men ?? []).filter((m) => m.cost >= 0.5), short = shortNames(men.map((m) => m.name)), sure = men.every((m) => m.avail === "out");
  return men.length ? `${sure ? "Out" : "Out or in doubt"}: ${men.slice(0, sure ? 2 : 1).map((m) => short.get(m.name) ?? m.name).join(", ")}${men.length > (sure ? 2 : 1) ? ` +${men.length - (sure ? 2 : 1)}` : ""}` : "";
}

/** Who a healthy team would get back, the best first: "With Chet, J-Dub +3". */
export function returning(now: TeamsNow | null, abbr: string): string {
  const men = (now?.teams.find((t) => t.abbr === abbr)?.men ?? []).filter((m) => m.cost >= 0.5), short = shortNames(men.map((m) => m.name));
  return men.length ? `With ${men.slice(0, 2).map((m) => short.get(m.name) ?? m.name).join(", ")}${men.length > 2 ? ` +${men.length - 2}` : ""}` : "";
}

export function rankLists(d: Rankings & { behind: boolean }, now: TeamsNow | null, odds: TitleOdds | null): string {
  const L = listsOf(d, now, odds), many = L.length > 1, tied = tiedStretch(d.teams), of = L.map((l) => l.at), gone = L.some((l) => l.key === "now");
  const each = (f: (l: List, i: number) => string) => L.map((l, i) => `<span class="v v${i}">${f(l, i)}</span>`).join("");
  const best = (l: List, last = false) => { const v = d.teams.map((t) => ({ n: t.name, a: l.at.get(t.abbr)! })).sort((x, y) => x.a.place - y.a.place); return v[last ? v.length - 1 : 0]; };
  // a tap says the number in a sentence, for the lineup of the list it stands in
  const WHO: Record<string, string> = { far: "All season", now: "With the players who can play today", full: "If nobody were hurt" };
  const say = (l: List, name: string, a: Spot) => { const n = a.text.replace(/^[+−]/, ""), how = n === "0" ? "about as good as an average team" : `${n} point${n === "1" ? "" : "s"} ${a.text[0] === "+" ? "better" : "worse"} than an average team`; return l.key === "title" ? esc(a.text) : opens("nr", esc(a.text), `${esc(name)}: ${esc(a.text)}`, `<p>${WHO[l.key]}, the ${esc(name)} ${l.key === "far" ? "have been" : "are"} ${how} over one full game, about 100 possessions.</p><p>${esc(NET[2])}</p>`); };
  const head = (l: List) => (l.key === "title" ? opens("nh", l.unit, "Chance to win the title", "<p>Their chance to win the title, from what US sportsbooks pay. Betting odds, not our view.</p>") : opens("nh", "Adj. net<br>rating", NET[0], `<p>${esc(NET[1])}</p><p>${esc(NET[2])}</p><p>An average team is 0. Best: ${esc(best(l).n)}, ${esc(best(l).a.text)}. Worst: ${esc(best(l, true).n)}, ${esc(best(l, true).a.text)}.${l.key === "far" && tied ? ` #${tied.from} to #${tied.to} are close, so their order is a rough guess.` : ""}</p>`));
  const num = (name: string, at: Spot[]) => `<td class="u">${each((l, i) => say(l, name, at[i]))}</td>`;
  const rows = d.teams.map((t) => { const at = of.map((m) => m.get(t.abbr)!), out = gone ? missing(now, t.abbr) : "", back = gone ? returning(now, t.abbr) : "";
    return `<tr data-o="${[...at, at[0]].map((a) => a.place).join()}"><td class="n"><a href="${teamHref(t.abbr)}"><b><i class="td" style="background:${esc(readable(t.color))}"></i>${esc(t.name)}</b>${gone ? `<small class="on">${esc(out || "No big absences")}</small><small class="of">${esc(back || "Nobody to get back")}</small>` : ""}</a></td><td class="p">${each((_, i) => placeMark(at[i].place))}</td>${(["off", "def"] as const).map((e) => `<td class="s">${each((l) => { const p = l.ends?.[e].get(t.abbr); return p ? placeMark(p) : ""; })}</td>`).join("")}${num(t.name, at)}${many ? at.map((a) => `<td class="c">${placeMark(a.place)}</td>`).join("") : ""}</tr>`; }), heads = TEAM_LEVELS.map(([, group], i) => ({ first: (TEAM_LEVELS[i - 1]?.[0] ?? 0) + 1, row: `<tr class="lvh" data-o="${[...L, L[0]].map(() => (TEAM_LEVELS[i - 1]?.[0] ?? 0) + 0.5).join()}"><th class="n" scope="rowgroup">${group}</th></tr>` }));
  const body = d.teams.map((t, i) => heads.filter((h) => h.first <= t.place && !(i && h.first <= d.teams[i - 1].place)).map((h) => h.row).join("") + rows[i]).join("");
  const uh = `<th class="u">${each(head)}</th>`, kinds = [...L.map((l) => l.key), "all"].join(" ");
  return `<div class="hr"><h2>All 30</h2></div>${d.behind ? `<p class="warn">The latest games aren’t counted yet, so this is out of date.</p>` : ""}
${many ? `<div class="sg rs" id="rs" role="group" aria-label="Which ranking">${L.map((l, i) => `<button type="button" aria-pressed="${!i}"><span>${l.key === "now" ? l.short : l.name}</span></button>`).join("")}<button type="button" aria-pressed="false"><span>All</span></button></div>` : ""}
<div class="rh l0" id="rh"><p aria-live="polite">${each((l) => esc(l.say))}<span class="va">Every list, side by side.</span></p></div>
<table class="rl l0${L.map((l, i) => (l.ends ? "" : ` x${i}`)).join("")}" id="rl" data-cols data-k="${kinds}" data-on="far"><thead><tr><th class="n">Team</th><th class="p">${each((l) => { const n = l.key === "title" ? "Rank" : "Overall"; return opens("nh", n, n, PLACE); })}</th>${([["Off<i>ense</i><u>.</u>", "Offense", TEAM.off[1]], ["Def<i>ense</i><u>.</u>", "Defense", TEAM.def[1]]] as const).map(([x, n, means]) => `<th class="s">${opens("nh", x, n, `<p>Their place among the 30 teams on ${n.toLowerCase()}. ${means}</p>`)}</th>`).join("")}${uh}${many ? L.map((l) => `<th class="c">${opens("nh", l.short, l.name, `<p>${esc(l.say)}</p>${PLACE}`)}</th>`).join("") : ""}</tr></thead><tbody>${body}</tbody></table>`;
}

export const RANK_CSS = `.rs button{flex:1}.rs button span{padding:7px 2px}.rh{display:flex;align-items:center;min-height:44px}.rh p{flex:1;min-width:0;display:grid;align-items:center;margin:0;color:var(--mut);font-size:16px;line-height:1.3}
.rl{table-layout:fixed;width:100%}.rl th{font-size:14px;padding:4px 0;height:46px;box-sizing:border-box;text-align:center}.rl th.n{text-align:left}.rl td{padding:0;height:52px;vertical-align:middle;text-align:center}.rl .p{width:58px}.rl .n{text-align:left}.rl .u{width:62px}.rl .s{width:60px}.rl th{white-space:nowrap}.rl th i{font-style:normal}.rl th u{display:none}.nr,.nh{all:unset;box-sizing:border-box;cursor:pointer;touch-action:manipulation}.nr{display:block;width:100%;line-height:44px;text-align:center}.nh{width:100%;min-height:44px;display:flex;align-items:center;justify-content:center;line-height:1.15;text-align:center;padding:3px 0}.nr:active,.nh:active{opacity:.55}.nr:focus-visible,.nh:focus-visible{outline:2px solid var(--fg);border-radius:6px}.rl .c{width:54px}.rl td.u{font-size:18px;font-weight:700;font-variant-numeric:tabular-nums}
.rl td a{display:flex;flex-direction:column;justify-content:center;min-height:52px;text-decoration:none}.rl td a:active{opacity:.55}.rl td a b{display:flex;align-items:center;font-size:18px;font-weight:600;line-height:1.2;white-space:nowrap}.rl small{display:none;margin-left:19px;font-size:14px;line-height:1.25;color:var(--mut);white-space:nowrap}
.rh .v,.rh .va{display:block;grid-area:1/1;visibility:hidden}.rl .v,.rl .c{display:none}${[0, 1, 2, 3].map((i) => `.rl.l${i} .v${i}`).join()}{display:inline}${[0, 1, 2, 3].map((i) => `.rh.l${i} .v${i}`).join()},.rh.all .va{visibility:visible}.rl[data-on=now] .on,.rl[data-on=full] .of{display:block}/* a level over its teams: the cell is as narrow as a name, its words run on */.rl tr.lvh th{height:auto;padding:22px 0 8px;border:0;font-size:18px;font-weight:700;color:var(--fg);overflow:visible}.rl[data-on=title] .lvh,.rl[data-on=all] .lvh{display:none}/* the names run on under the numbers, so the numbers stand level with the team */.rl:is([data-on=now],[data-on=full]) :is(td.p,td.s){vertical-align:top;padding-top:3px}.rl:is([data-on=now],[data-on=full]) td.u{vertical-align:top;padding-top:3px}.rl:is([data-on=now],[data-on=full]) .nr{line-height:32px}${[0, 1, 2, 3].map((i) => `.rl.x${i}.l${i} .s`).join()}{display:none}
.rl.all .p,.rl.all .u,.rl.all .s,.rl.all .td,.rl.all small{display:none}.rh.all .v{visibility:hidden}.rl.all .c{display:table-cell}@media (max-width:359px){.rl .td{display:none}.rl small{margin-left:0;width:max-content;max-width:234px;overflow:hidden;text-overflow:ellipsis}.rl .p{width:52px}.rl .s{width:52px}.rl .u{width:50px}.rl th i{display:none}.rl th u{display:inline;text-decoration:none}.rl[data-on=title] .u{width:60px}.rl td.u{white-space:nowrap}.rs button span{padding:7px 0}}`;

/** A choice only sorts the rows and shows other columns. All four together stay in the order of the season so far. */
export const RANK_JS = `{const r=document.getElementById("rl"),s=document.getElementById("rs");if(r&&s){const h=document.getElementById("rh"),B=[...s.children],K=r.dataset.k.split(" "),T=r.tBodies[0],R=[...T.rows];
B.forEach((b,i)=>b.addEventListener("click",()=>{B.forEach((x,j)=>x.setAttribute("aria-pressed",String(i===j)));const l=K[i]==="all"?"all":"l"+i;r.classList.remove("l0","l1","l2","l3","all");r.classList.add(l);h.className="rh "+l;r.dataset.on=K[i];const at=x=>+x.dataset.o.split(",")[i];T.append(...R.slice().sort((x,y)=>at(x)-at(y)))}))}}`;
