/**
 * Who is missing and what it does to a team, on a game's page before tip and on a team's page. The job: who is out, and is it a lot.
 * His picks, Dec 29 2026: "2 Each rank labeled", "but work in the player photos, and put injury info above how team performs with and without injury". It replaced bars of points for each player ("Its kinda noisy and I maybe regret it a bit")
 * and two places with an arrow between them ("it's a mystery to most ppl what that mean"). So: no points per player, no arrow, and each place on its own line with its words beside it.
 * Every number is `readNow`'s (src/teamsnow.ts); nothing is added up here. Both places are among the other 29 teams at full strength, so injuries can only hold a rank or lower it ("How can a team be better WITH injuries ? Seems counter intuitive", Dec 29).
 * The Stats tab's "Now" asks something else, who is best tonight with every team's injuries in (the Suns, Dec 28: #17 there). So the words here are "without them", never "now" or "tonight". When a star may still play, the lines are with him and without him.
 * Today's list only: never on a game that has started or an older one.
 */
import type { HurtTap } from "./hurtcard";
import { placeMark } from "./charts";
import { shortHurt } from "./hurt";
import type { Avail, OutRow } from "./livepack";
import { poster } from "./playerart";
import { shortNames } from "./shortnames";
import { placesNow, type Absent, type TeamNow, type TeamsNow } from "./teamsnow";
import { esc, opens } from "./ui";

/** Under this a man's loss is too small for the team page's box, and a team's list doesn't count him (src/ranklists.ts uses the same cut). */
export const SMALL = 0.5;
/** Worth this many points, a man gets his picture and his own row. A team's biggest two do anyway, so a team with only small absences still shows who. */
const STAR = 2;
const DOUBT: Partial<Record<Avail, string>> = { doubtful: "doubtful", questionable: "questionable", unclear: "no word yet" };
const may = (m: Absent) => m.avail === "questionable" || m.avail === "unclear";
type Man = Absent;
const big = (t: TeamNow): Man[] => t.men.filter((m) => m.cost >= SMALL);
/** The biggest man who may or may not play, when he is big enough to say the place both ways. */
const doubt = (t: TeamNow) => t.men.filter((m) => m.worth >= STAR && may(m)).sort((a, b) => b.worth - a.worth)[0];
/** Where a team this good would stand among the other 29 with everyone in. */
const among = (d: TeamsNow, t: TeamNow, v: number) => 1 + d.teams.filter((x) => x !== t && x.full > v + 1e-9).length;
/** The team's place with everyone in and with today's list. The other teams are at full strength both times, so missing players can only hold a place or lower it. */
export const placesHurt = (d: TeamsNow, t: TeamNow): { full: number; hurt: number } => ({ full: among(d, t, t.full), hurt: among(d, t, t.now) });
/** The team's place if he sits and if he plays; everyone else stays as listed. */
export const eitherWay = (d: TeamsNow, t: TeamNow, m: Absent): { sits: number; plays: number } => ({ sits: among(d, t, t.now - (m.worth - m.cost)), plays: among(d, t, t.now + m.cost) });
const and = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`);

/** The places, one to a line. */
function ranks(d: TeamsNow, t: TeamNow): string {
  const p = placesHurt(d, t), q = doubt(t), e = q && eitherWay(d, t, q), row = (l: string, n: number) => `<div class="wr"><span>${esc(l)}</span>${placeMark(n)}</div>`, all = "If nobody were hurt";
  if (!big(t).length) return row("NBA rank", p.full);
  if (q && e && e.sits !== e.plays) return `${big(t).length > 1 ? row(all, p.full) : ""}${row(`NBA rank if ${q.name} plays`, e.plays)}${row("If he sits", e.sits)}`;
  return `${row(all, p.full)}${row(`Without ${t.men.filter((m) => m.cost > 0).length > 1 ? "them" : "him"}`, p.hurt)}`;
}
/** Who is missing, biggest loss first: pictures for those who matter, everyone else on a line. A man in doubt is never called out. */
function missing(men: Man[], extra: string[], team: string | number, faces = STAR, tap: HurtTap = (_, x) => x): string {
  const own = men.filter((m, i) => m.worth >= faces || (i < 2 && m.cost >= SMALL)), rest = men.filter((m) => !own.includes(m)), say = (m: Man) => tap(m.name, esc(`${m.name}${m.what ? ` (${shortHurt(m.what)})` : ""}`)), out = [...rest.filter((m) => m.avail === "out").map(say), ...extra], unsure = rest.filter((m) => m.avail !== "out").map(say);
  const line = (l: string, n: string[]) => (n.length ? `<p class="wl">${l}: ${and(n)}</p>` : "");
  return `${own.map((m) => { const what = shortHurt(m.what ?? "", 40), word = [DOUBT[m.avail], what].filter(Boolean).join(", "); return tap(m.name, `<span class="wm">${poster({ pid: m.pid, team }, 44, true, true)}<span><b>${esc(m.name)}</b>${word ? `<small>${esc(word[0].toUpperCase() + word.slice(1))}</small>` : ""}</span></span>`, "wmb"); }).join("")}${line(own.some((m) => m.avail === "out") ? "Also out" : "Out", out)}${line(own.some((m) => m.avail !== "out") ? "Also in doubt" : "In doubt", unsure)}`;
}
const NOTE = "Ranks are our estimate, against the other 29 teams at full strength.";

interface CostSide { /** ESPN team id, for the pictures */ id: string; abbr: string; name: string }
/** The game page's "Who's out" before tip. `out` is the read's own list: a regular on it whose loss costs nothing is still named. Null when the saved numbers don't cover the league; the page then keeps its list in words. */
export function costRows(d: TeamsNow | null, g: { away: CostSide; home: CostSide }, out: OutRow[], /** who scores more without one of these men (src/pairs.ts), drawn */ steps: (abbr: string, missing: Absent[]) => string = () => "", tap?: HurtTap): string | null {
  const sides = (["away", "home"] as const).map((s) => ({ s, t: d?.teams.find((t) => t.abbr === g[s].abbr) })); if (!d || sides.some((x) => !x.t || !placesNow(d, x.t.abbr))) return null;
  return sides.map(({ s, t }) => {
    const men: Man[] = t!.men.filter((m) => m.cost > 0).map((m) => ({ ...m, what: out.find((o) => o.side === s && o.name === m.name)?.what || m.what })), extra = out.filter((o) => o.side === s && o.regular && o.avail === "out" && !t!.men.some((m) => m.name === o.name)).map((o) => (tap ?? ((_, x) => x))(o.name, esc(`${o.name}${o.what ? ` (${shortHurt(o.what)})` : ""}`)));
    return `<div class="co"><h4>${esc(g[s].name)}</h4>${missing(men, extra, g[s].id, STAR, tap) || `<p class="wl">Nobody out</p>`}${steps(t!.abbr, big(t!))}<div class="wk">${ranks(d, t!)}</div></div>`;
  }).join("") + `<p class="wl we">${NOTE}</p>`;
}

/** The team page's box under the three places; a tap shows everyone missing. "" when nobody who matters is missing. */
export function costBox(d: TeamsNow | null, abbr: string, team: string | number, tap?: HurtTap): string {
  const t = d?.teams.find((x) => x.abbr === abbr), men = t?.men.filter((m) => m.cost > 0) ?? []; if (!d || !t || !big(t).length || !placesNow(d, abbr)) return "";
  const said = shortNames(t.men.map((m) => m.name)), short = (n: string) => said.get(n) ?? n, n = men.length, sure = men.every((m) => m.avail === "out"), top = men.slice(0, 2).map((m) => short(m.name));
  const head = n === 1 ? `${top[0]} is ${sure ? "out" : men[0].avail === "unclear" ? "in doubt" : DOUBT[men[0].avail]}` : `${n} players out${sure ? "" : " or in doubt"}, led by ${top.join(" and ")}`;
  return opens("cb", `<span><b>${esc(head)}</b>${ranks(d, t)}</span><i aria-hidden="true"></i>`, sure ? "Who’s out" : "Who’s out or in doubt", `${missing(men, [], team, 0, tap)}<p class="cn">${NOTE}</p>`);
}

export const COST_CSS = `.co+.co{margin-top:28px}.co h4{margin:0 0 6px;font-size:18px;font-weight:700;color:var(--fg)}.wm{display:flex;align-items:center;gap:12px;padding:5px 0}.wm>span{min-width:0;font-size:16px;line-height:1.3;color:var(--fg)}.wm b{display:block;font-weight:600}.wm small{font-size:16px;color:var(--mut)}.wmb{all:unset;display:block;width:100%;cursor:pointer;-webkit-tap-highlight-color:transparent}.wmb:active{opacity:.55}.wmb:focus-visible{outline:3px solid #2f6bff}.wl,.tfi .wl{margin:5px 0;font-size:16px;line-height:1.4;color:var(--mut);text-wrap:pretty}.wk{margin-top:8px}
.wr{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:36px;font-size:16px;line-height:1.3;color:var(--fg)}/* a player row on the game page is .pl too, so the place says all of its own look */.wr .pl{display:inline-block;box-sizing:border-box;flex:none;min-width:48px;text-align:center;border:0;border-radius:7px;padding:5px 7px;font-size:16px;font-weight:700;line-height:1;letter-spacing:0;margin:0}.wl.we{margin-top:16px;font-size:14px}
.cb{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;margin-top:18px;padding:13px 14px;background:var(--pale);border-radius:12px;font-size:16px;line-height:1.35;color:var(--fg);cursor:pointer}.cb:active{opacity:.6}.cb:focus-visible{outline:2px solid var(--fg)}.cb>span{flex:1;min-width:0}.cb>span>b{display:block;font-weight:600;margin-bottom:4px}.cb .wl{margin:2px 0 0}.cb>i{flex:none;width:8px;height:8px;margin:-4px 5px 0 0;border:solid var(--mut);border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .2s}.cb[aria-expanded=true]>i{transform:translateY(4px) rotate(-135deg)}.tfi .cn{margin:14px 0 0;font-size:14px;color:var(--mut)}`;
