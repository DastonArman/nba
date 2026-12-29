/**
 * What missing players cost a team, on a game's page before tip and on a team's page. The job: is it a lot, and who is it down to.
 * His picks, Dec 29 2026: bars for the players ("3 Bars", over two totals side by side), and the change in rank for the size ("2 Change in rank", over a comparison with a typical team), after
 * "okay, 11 points. So what does that mean? Really? How do I know, is that a lot or a little?" So a team's total in points is never printed by itself.
 * Every number is `readNow`'s (src/teamsnow.ts); nothing is added up here. A place says where the team stands with everyone in and with today's list, the same two places as on the Stats tab.
 * Other teams are hurt too, so a team can lose a player and still move up (the Suns, Dec 28: #21 healthy, #17 that night). Then a line says why. A man who may still play has a dashed bar, and the line gives the place either way.
 * Today's list only: never on a game that has started or an older one.
 */
import { placeMark } from "./charts";
import type { Avail, OutRow } from "./livepack";
import { shortNames } from "./shortnames";
import { placesNow, type Absent, type TeamNow, type TeamsNow } from "./teamsnow";
import { esc, opens } from "./ui";

/** Under this a man is named without a bar, and a team's list doesn't count him (src/ranklists.ts uses the same cut). */
export const SMALL = 0.5;
/** A bar is never drawn on a smaller scale than this many points, so one small absence doesn't look like a star's. */
const SCALE = 5;
const DOUBT: Partial<Record<Avail, string>> = { doubtful: "doubtful", questionable: "questionable", unclear: "no word yet" };
const may = (m: Absent) => m.avail === "questionable" || m.avail === "unclear", r0 = Math.round;
/** "right shoulder AC joint sprain" is too long beside a bar: the part of the body, or the words when they are short. */
export function shortHurt(said: string): string {
  const what = said.replace(/^(?:left|right) /i, "");
  if (what.length <= 12) return what;
  return /\b(?:ACL|MCL|Achilles|hamstring|quad|groin|calf|knee|ankle|foot|toe|hip|oblique|ribs?|shoulder|elbow|wrist|hand|finger|thumb|neck|back|concussion|labrum)\b/i.exec(what)?.[0] ?? "";
}
const NOTE = "Points a game the team is worse without him. Our estimate: one player’s number can be off by about 3.";
type Man = Absent;
const big = (t: TeamNow): Man[] => t.men.filter((m) => m.cost >= SMALL);
/** The biggest man who may or may not play. */
const doubt = (t: TeamNow) => big(t).filter(may).sort((a, b) => b.worth - a.worth)[0];
/** The team's place if he sits and if he plays; everyone else stays as listed. */
export function eitherWay(d: TeamsNow, t: TeamNow, m: Absent): { sits: number; plays: number } {
  const at = (v: number) => 1 + d.teams.filter((x) => x !== t && x.now > v + 1e-9).length;
  return { sits: at(t.now - (m.worth - m.cost)), plays: at(t.now + m.cost) };
}
const names = (d: TeamsNow, abbrs: string[]) => shortNames(d.teams.filter((t) => abbrs.includes(t.abbr)).flatMap((t) => t.men.map((m) => m.name)));

/** What the two places alone would leave unclear, or "". */
export function whyLine(d: TeamsNow, t: TeamNow, short: (n: string) => string): string {
  const p = placesNow(d, t.abbr), q = doubt(t); if (!p || !big(t).length) return "";
  if (q) { const e = eitherWay(d, t, q); return e.sits !== e.plays ? `#${e.sits} if ${short(q.name)} sits, #${e.plays} if he plays.` : `#${e.sits} whether or not ${short(q.name)} plays.`; }
  return p.now < p.full ? "Up only because others are hurt more." : p.now === p.full ? "No change, because others are hurt too." : "";
}
const move = (d: TeamsNow, abbr: string, word: string) => { const p = placesNow(d, abbr); return p ? `<span class="mv">${placeMark(p.full)}<u>healthy</u><s aria-hidden="true">→</s>${placeMark(p.now)}<u>${word}</u></span>` : ""; };
function bars(men: Man[], extra: string[], short: (n: string) => string, scale: number, color: string, /** a line between the big ones and the small */ mid = ""): string {
  const small = [...men.filter((m) => m.cost > 0 && m.cost < SMALL).map((m) => m.name), ...extra];
  return `${men.filter((m) => m.cost >= SMALL).map((m) => { const word = DOUBT[m.avail] ?? shortHurt(m.what ?? ""); return `<div class="cr"><span>${esc(short(m.name))}</span><div><i${may(m) ? ' class="ck"' : ""} style="--w:${(m.worth / scale).toFixed(3)};--c:${esc(color)}"></i><b>${Math.max(1, r0(m.worth))}</b>${word ? `<em>${esc(word)}</em>` : ""}</div></div>`; }).join("")}${mid}${small.length ? `<p class="cu">Under 1 point: ${small.map((n) => esc(short(n))).join(", ")}</p>` : ""}`;
}
const scaleOf = (men: Man[]) => Math.max(SCALE, ...men.map((m) => m.worth));

/** The game page's "Who's out" before tip. `out` is the read's own list: a regular on it whose loss costs nothing is still named. Null when the saved numbers don't cover the league; the page then keeps its list in words. */
export function costRows(d: TeamsNow | null, g: { away: { abbr: string; name: string; color: string }; home: { abbr: string; name: string; color: string } }, out: OutRow[], word: "today" | "tonight", /** who scores more without one of these men (src/pairs.ts), drawn */ steps: (abbr: string, missing: Absent[]) => string = () => ""): string | null {
  const sides = (["away", "home"] as const).map((s) => ({ s, t: d?.teams.find((t) => t.abbr === g[s].abbr) })); if (!d || sides.some((x) => !x.t || !placesNow(d, x.t.abbr))) return null;
  const said = names(d, sides.map((x) => x.t!.abbr)), also = shortNames(out.map((o) => o.name)), short = (n: string) => said.get(n) ?? also.get(n) ?? n, scale = scaleOf(sides.flatMap((x) => x.t!.men.filter((m) => m.cost > 0)));
  return sides.map(({ s, t }) => {
    const men: Man[] = t!.men.filter((m) => m.cost > 0).map((m) => ({ ...m, what: out.find((o) => o.side === s && o.name === m.name)?.what || m.what })), extra = out.filter((o) => o.side === s && o.regular && o.avail === "out" && !t!.men.some((m) => m.name === o.name)).map((o) => o.name), why = whyLine(d, t!, short);
    return `<div class="co"><h4><span>${esc(g[s].name)}</span>${men.some((m) => m.cost >= SMALL) ? move(d, t!.abbr, word) : `<span class="no">${men.length || extra.length ? "No big absences" : "Nobody out"}</span>`}</h4>${why ? `<p class="cy">${esc(why)}</p>` : ""}${bars(men, extra, short, scale, g[s].color, steps(t!.abbr, big(t!)))}</div>`;
  }).join("") + (sides.some((x) => big(x.t!).length) ? `<p class="cu ce">${NOTE}</p>` : "");
}

/** The team page's box under the three places; a tap shows who it is down to. "" when nobody who matters is missing. */
export function costBox(d: TeamsNow | null, abbr: string, color: string): string {
  const t = d?.teams.find((x) => x.abbr === abbr), men = t ? big(t) : []; if (!d || !t || !men.length || !placesNow(d, abbr)) return "";
  const said = names(d, [abbr]), short = (n: string) => said.get(n) ?? n, n = men.length, sure = men.every((m) => m.avail === "out"), top = men.slice(0, 2).map((m) => short(m.name));
  const head = n === 1 ? `${top[0]} is ${sure ? "out" : men[0].avail === "unclear" ? "in doubt" : DOUBT[men[0].avail]}` : `${n} players out${sure ? "" : " or in doubt"}, led by ${top.join(" and ")}`, why = whyLine(d, t, short);
  return opens("cb", `<span><b>${esc(head)}</b>${move(d, abbr, "right now")}${why ? `<small>${esc(why)}</small>` : ""}</span><i aria-hidden="true">›</i>`, "What each one costs", `${bars(t.men.filter((m) => m.cost > 0), [], short, scaleOf(men), color)}<p class="cn">${NOTE}</p>`);
}

export const COST_CSS = `.mv{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;font-weight:400}.mv u,.mv s{text-decoration:none;color:var(--mut);font-size:14px}/* a player row on the game page is .pl too, so the place says all of its own look */.mv .pl{display:inline-block;box-sizing:border-box;flex:none;min-width:44px;text-align:center;border:0;border-radius:7px;padding:5px 7px;font-size:16px;font-weight:700;line-height:1;letter-spacing:0}.co+.co{margin-top:18px}.co h4{display:flex;justify-content:space-between;align-items:center;min-height:30px;margin:4px 0;font-size:16px;font-weight:700;color:var(--fg)}.co .no{font-weight:400;color:var(--mut);font-size:16px}.cy,.cu{margin:4px 0;font-size:16px;line-height:1.35;color:var(--mut)}
.ce{margin-top:14px;font-size:14px}.cr{display:grid;grid-template-columns:114px minmax(0,1fr);gap:8px;align-items:center;height:32px;font-size:16px;color:var(--fg);white-space:nowrap}.cr>span{overflow:hidden;text-overflow:ellipsis}.cr div{display:flex;align-items:center;gap:7px;min-width:0}.cr i{flex:none;box-sizing:border-box;height:16px;border-radius:4px;background:var(--c);width:max(4px,calc(var(--w)*48%))}.cr i.ck{background:none;border:2px dashed var(--c)}.cr b{font-weight:600}.cr em{font-style:normal;font-size:16px;color:var(--mut);overflow:hidden;text-overflow:ellipsis}
.cb{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;margin-top:18px;padding:13px 14px;background:var(--pale);border-radius:12px;font-size:16px;line-height:1.35;color:var(--fg);cursor:pointer}.cb:active{opacity:.6}.cb:focus-visible{outline:2px solid var(--fg)}.cb>span>b{display:block;font-weight:600;margin-bottom:8px}.cb small{display:block;margin-top:7px;font-size:16px;color:var(--mut)}.cb>i{font-style:normal;font-size:22px;color:var(--mut)}#sheet .cu{font-size:16px;color:var(--mut)}#sheet .cn{margin-top:14px}
@media(max-width:359px){.cr{grid-template-columns:98px minmax(0,1fr);font-size:16px}.cr i{width:max(4px,calc(var(--w)*36%))}.co h4{flex-wrap:wrap}}`;
