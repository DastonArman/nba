/**
 * All 30 teams in order on the Stats tab, four ways (Daston, Dec 29 2026: "I want all four, default based on so far this season though"):
 * so far this season, right now, healthy, and the title by the betting odds ("showed as implied title odds or something").
 * The job: who is best. His picks, from pictures: one list at a time, in the Stats tab, points plus the places on offense and defense, title chances as their own list, and the four side by side as a
 * fifth choice, "All", over a separate button ("#2 intrigued me so can you have it be option to show them all together to compare since that's a good view even if not default").
 * Nothing is worked out here: so far is src/rankings.ts, right now and healthy are src/teamsnow.ts, the title is src/titleodds.ts. A list with nothing fresh behind it isn't offered.
 * Places on offense and defense stand beside every list but the title, each worked out for that list's own lineup: the season's places beside Healthy would contradict it. Now and Healthy also say who makes the difference.
 * One table holds all of it, so a tap only sorts rows and shows other columns: every row is the same height in every view, and nothing moves under the thumb.
 */
import { placeMark } from "./charts";
import { readable } from "./gameline";
import { teamHref } from "./links";
import { day, tiedStretch, type Rankings } from "./rankings";
import { shortNames } from "./shortnames";
import type { TeamsNow } from "./teamsnow";
import type { TitleOdds } from "./titleodds";
import { esc, tapNote } from "./ui";
import { HEAD_CSS, headTap, TEAM, type Named } from "./statnames";

interface Spot { place: number; text: string }
export interface List { key: "far" | "now" | "full" | "title"; name: string; /** over its column when all four show */ short: string; say: string; /** what its number is called */ unit: string; at: Map<string, Spot>; /** each team's places on offense and defense in this list; none for the title */ ends?: { off: Map<string, number>; def: Map<string, number> } }

const whole = (v: number) => { const r = Math.round(v); return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : "0"; };
/** Places from the value itself, so equal teams share one. */
const placesOf = (rows: { abbr: string; v: number }[], text: (v: number) => string): Map<string, Spot> => new Map(rows.map((r) => [r.abbr, { place: 1 + rows.filter((x) => x.v > r.v).length, text: text(r.v) }]));

/** What the numbers under a heading mean, opened by a tap on it or on any number under it. */
const POINTS: Named = ["Points", "How many points better or worse they are than an average team in a game. +5 means they would beat an average team by about 5."], CHANCE: Named = ["Chance", "Their chance to win the title, from what US sportsbooks pay. Betting odds, not our view."];
const PLACE = "<p>Their place among the 30 teams. #1 is the best.</p>";
/** The lists that have all of the ranked teams in them. The first is always there. */
export function listsOf(d: Rankings, now: TeamsNow | null, odds: TitleOdds | null): List[] {
  const has = (abbrs: string[]) => { const s = new Set(abbrs); return d.teams.every((t) => s.has(t.abbr)); }, L: List[] = [{ key: "far", name: "So far", short: "So far", say: `All season, through ${day(d.through)}.`, unit: "Points", at: new Map(d.teams.map((t) => [t.abbr, { place: t.place, text: whole(t.rating) }])), ends: d.teams.every((t) => t.off !== null && t.def !== null) ? { off: new Map(d.teams.map((t) => [t.abbr, t.off!])), def: new Map(d.teams.map((t) => [t.abbr, t.def!])) } : undefined }];
  // each lineup's own places at both ends, never the season's repeated (his ask, Dec 28 2026: "who was at full strength or right now better on offense or defense")
  const ends = (off: "off" | "fullOff", def: "def" | "fullDef"): List["ends"] => { const of = (k: typeof off | typeof def) => new Map([...placesOf(now!.teams.map((t) => ({ abbr: t.abbr, v: t[k]! })), whole)].map(([a, x]) => [a, x.place])); return now!.teams.every((t) => Number.isFinite(t[off]) && Number.isFinite(t[def])) ? { off: of(off), def: of(def) } : undefined; };
  if (now && has(now.teams.map((t) => t.abbr))) L.push(
    { key: "now", name: "Right now", short: "Now", say: "With today’s injuries.", unit: "Points", at: placesOf(now.teams.map((t) => ({ abbr: t.abbr, v: t.now })), whole), ends: ends("off", "def") },
    { key: "full", name: "Healthy", short: "Healthy", say: "If nobody were hurt.", unit: "Points", at: placesOf(now.teams.map((t) => ({ abbr: t.abbr, v: t.full })), whole), ends: ends("fullOff", "fullDef") });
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
  const rows = d.teams.map((t) => { const at = of.map((m) => m.get(t.abbr)!), out = gone ? missing(now, t.abbr) : "", back = gone ? returning(now, t.abbr) : "";
    return `<tr data-o="${[...at, at[0]].map((a) => a.place).join()}"><td class="p">${each((_, i) => placeMark(at[i].place))}</td><td class="n"><a href="${teamHref(t.abbr)}"><b><i class="td" style="background:${esc(readable(t.color))}"></i>${esc(t.name)}</b>${gone ? `<small class="on">${esc(out || "No big absences")}</small><small class="of">${esc(back || "Nobody to get back")}</small>` : ""}</a></td><td class="u">${each((_, i) => esc(at[i].text))}</td>${(["off", "def"] as const).map((e) => `<td class="s">${each((l) => { const p = l.ends?.[e].get(t.abbr); return p ? placeMark(p) : ""; })}</td>`).join("")}${many ? at.map((a) => `<td class="c">${placeMark(a.place)}</td>`).join("") : ""}</tr>`; }).join("");
  const kinds = [...L.map((l) => l.key), "all"].join(" ");
  return `<div class="hr"><h2>All 30</h2></div>${d.behind ? `<p class="warn">The latest games aren’t counted yet, so this is out of date.</p>` : ""}
${many ? `<div class="sg rs" id="rs" role="group" aria-label="Which ranking">${L.map((l, i) => `<button type="button" aria-pressed="${!i}"><span>${l.key === "now" ? l.short : l.name}</span></button>`).join("")}<button type="button" aria-pressed="false"><span>All</span></button></div>` : ""}
<div class="rh l0" id="rh"><p aria-live="polite">${each((l) => esc(l.say))}<span class="va">Every list, side by side.</span></p></div>
<table class="rl l0${L.map((l, i) => (l.ends ? "" : ` x${i}`)).join("")}" id="rl" data-cols data-k="${kinds}" data-on="far"><thead><tr><th class="p"><span class="vh">${headTap(["Place", ""], PLACE)}</span></th><th class="n">Team</th><th class="u">${each((l) => headTap(l.unit === "Chance" ? CHANCE : POINTS))}</th><th class="s">${headTap(["Off.", ""], `<p>Their place on offense. ${TEAM.off[1]}</p>`)}</th><th class="s">${headTap(["Def.", ""], `<p>Their place on defense. ${TEAM.def[1]}</p>`)}</th>${many ? L.map((l) => `<th class="c">${headTap([l.short, ""], `<p>${esc(l.say)}</p>${PLACE}`)}</th>`).join("") : ""}</tr></thead><tbody>${rows}</tbody></table>
<div class="ft">${tapNote("Points a game, against an average team", "How teams are ranked", `Blowout minutes are left out.${tied ? ` So far, #${tied.from} to #${tied.to} are close: their order is a rough guess.` : ""}`)}</div>`;
}

export const RANK_CSS = `${HEAD_CSS}.rl .hb{min-height:44px;margin:-6px 0}.rl .u .hb,.rl .s .hb,.rl .c .hb{min-width:0;width:100%}.rs button{flex:1}.rs button span{padding:7px 2px}.rh{display:flex;align-items:center;min-height:44px}.rh p{flex:1;min-width:0;display:grid;align-items:center;margin:0;color:var(--mut);font-size:16px;line-height:1.3}
.rl{table-layout:fixed;width:100%}.rl th{font-size:14px;padding:6px 0;height:34px;box-sizing:border-box;text-align:center}.rl th.n{text-align:left}.rl td{padding:0;height:52px;vertical-align:middle;text-align:center}.rl .p{width:54px;text-align:left}.rl .n{text-align:left}.rl .u{width:54px}.rl .s{width:52px}.rl .c{width:54px}.rl td.u{font-size:18px;font-weight:700;font-variant-numeric:tabular-nums}
.rl td a{display:flex;flex-direction:column;justify-content:center;min-height:52px;text-decoration:none}.rl td a:active{opacity:.55}.rl td a b{display:flex;align-items:center;font-size:18px;font-weight:600;line-height:1.2;white-space:nowrap}.rl small{display:none;margin-left:19px;font-size:14px;line-height:1.25;color:var(--mut);white-space:nowrap}
.rh .v,.rh .va{display:block;grid-area:1/1;visibility:hidden}.rl .v,.rl .c{display:none}${[0, 1, 2, 3].map((i) => `.rl.l${i} .v${i}`).join()}{display:inline}${[0, 1, 2, 3].map((i) => `.rh.l${i} .v${i}`).join()},.rh.all .va{visibility:visible}.rl[data-on=now] .on,.rl[data-on=full] .of{display:block}/* the names run on under the numbers, so the numbers stand level with the team */.rl:is([data-on=now],[data-on=full]) :is(td.u,td.s){vertical-align:top;padding-top:3px}.rl:is([data-on=now],[data-on=full]) td.u{padding-top:5px;line-height:22px}${[0, 1, 2, 3].map((i) => `.rl.x${i}.l${i} .s`).join()}{display:none}
.rl.all .p,.rl.all .u,.rl.all .s,.rl.all .td,.rl.all small{display:none}.rh.all .v{visibility:hidden}.rl.all .c{display:table-cell}@media (max-width:359px){.rl .td{display:none}.rl small{margin-left:0;max-width:234px;overflow:hidden;text-overflow:ellipsis}.rl .p{width:50px}.rl .u{width:44px}.rl[data-on=title] .u{width:60px}.rl td.u{white-space:nowrap}.rs button span{padding:7px 0}}`;

/** A choice only sorts the rows and shows other columns. All four together stay in the order of the season so far. */
export const RANK_JS = `{const r=document.getElementById("rl"),s=document.getElementById("rs");if(r&&s){const h=document.getElementById("rh"),B=[...s.children],K=r.dataset.k.split(" "),T=r.tBodies[0],R=[...T.rows];
B.forEach((b,i)=>b.addEventListener("click",()=>{B.forEach((x,j)=>x.setAttribute("aria-pressed",String(i===j)));const l=K[i]==="all"?"all":"l"+i;r.classList.remove("l0","l1","l2","l3","all");r.classList.add(l);h.className="rh "+l;r.dataset.on=K[i];const at=x=>+x.dataset.o.split(",")[i];T.append(...R.slice().sort((x,y)=>at(x)-at(y)))}))}}`;
