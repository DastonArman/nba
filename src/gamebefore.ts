/**
 * A game's page before tip, Game tab. The job: in five seconds know who should win, why, and who is missing (his pick "3. Stars on top, reasons", Dec 30 2026, after "This view feels kinda sucky as well, not easy to interpret the key info imo").
 * A headline, one picture in the spot where the lead graph comes once the game starts (each team's chance, its color as wide as that chance, and its stars on it, looking at the other team, gray when out), then the reasons in the shape of the live page's (`reasonList`, src/gamereasons.ts).
 * Rules only, never a model, and nothing is worked out here that has a home: the chance is src/winchance.ts, stars src/stars.ts, who is missing and each team's strength tonight src/teamsnow.ts, the places src/injurycost.ts and
 * src/gamesheet.ts, tonight's questions src/gameplan.ts (one that is a reason too is said once, as the reason, and its card says why).
 * A row's picture is the man it is about or, for a team's row, the one or two of that team's men who can play tonight and do the most of it (`behind`; never an empty jersey, his words, Dec 30 2026: "that generic image sucks to see imo"). Its card names them and says why them.
 * Offense and defense are for the men who can play tonight: over the season the Rockets were #1 on offense, on Dec 30 without Durant and VanVleet #25. So their labels say "tonight".
 */
import type { Env } from "./ingest";
import type { HurtTap } from "./hurtcard";
import type { LiveGame } from "./live";
import { becauseOf, stillAsked, type Ask, type MenAsk, type TeamAsk } from "./gameplan";
import { placeMark } from "./charts";
import { shortHurt } from "./hurt";
import { eitherWay, placesHurt, SMALL } from "./injurycost";
import { playerHref } from "./links";
import { who } from "./livewhy";
import { cutout, duo, hasPoster, heroColors, looks, poster, standing } from "./playerart";
import { nick } from "./rows";
import { goFace } from "./nametap";
import { shortNames } from "./shortnames";
import { playingOf, type Playing, type Star } from "./stars";
import type { Best } from "./statspage";
import { clashes, type Clash, type Habit, type Styles } from "./styles";
import type { Absent, TeamNow, TeamsNow } from "./teamsnow";
import { esc, opens, typo } from "./ui";
import { chanceCard, chanceOf } from "./winchance";

type S = "away" | "home";
const SIDES = ["away", "home"] as const, other = (s: S): S => (s === "home" ? "away" : "home");
export interface Tonight {
  /** saved before tip, home minus away; never printed */ margin: number | null; /** each played last night */ b2b: Record<S, boolean> | null; asks: Ask[] | null; /** players.player_id by ESPN id, for the men in the questions */ pids: Record<string, number>;
  /** by ESPN team id */ stars: Record<string, Star[]> | null; /** for a team without stars: its best by EPM */ best: Best[]; now: TeamsNow | null; tap?: HurtTap; /** the start of the written read, for the weeks before a chance is shown */ said?: string; /** how all 30 teams play (src/styles.ts) */ styles?: Styles | null; /** both teams' men by ESPN team id, for the faces beside a team's reason */ men?: Record<string, TeamMan[]> | null;
}
export type G = Pick<LiveGame, "home" | "away" | "state" | "period" | "clock" | "players" | "teams">;

/* ---------- who should win ---------- */
/** From this chance a team "should win", from the next it is a big favorite; under the first nobody is favored enough to say why. */
const SOME = 56, CLEAR = 65, BIG = 80, COUNT = ["", "one", "two", "three", "four", "five", "six", "seven", "eight"];
export interface Man { pid: number; /** for his page */ espn?: string; name: string; playing: Playing; what: string; star: boolean; /** how big a star (`Star.power`), 0 when nobody rated him */ power: number }
/** The men in the picture (beside "may play" only the part of the body fits): a team's stars, or its two best players when it has none. */
export function facesOf(g: Pick<G, S>, s: S, t: Tonight): Man[] {
  const listed = t.now?.teams.find((x) => x.abbr === g[s].abbr)?.men ?? [], what = (pid: number, sure = true) => { const w = listed.find((m) => m.pid === pid)?.what ?? ""; return shortHurt(w, sure ? undefined : 0) || (/trade/.test(w) ? w : ""); }, stars = t.stars?.[g[s].id] ?? [];
  if (!t.stars) return []; // the list is missing or hours old: nobody is shown as playing
  if (stars.length) return stars.map((m) => ({ pid: m.pid, espn: m.espn, name: m.name, playing: m.playing, what: m.playing === "playing" ? "" : what(m.pid, m.playing === "out"), star: !m.fill, power: m.power }));
  return t.best.filter((m) => String(m.team) === g[s].id).slice(0, 2).map((m) => { const a = listed.find((x) => x.pid === m.pid), playing = playingOf(a?.avail ?? null); return { pid: m.pid, espn: m.espn, name: m.name, playing, what: playing === "playing" ? "" : what(m.pid, playing === "out"), star: false, power: 0 }; });
}
/** Who should win, and how it is said, here and on the preview page (src/previewpage.ts). Null in the weeks before a chance is shown. */
export function leadOf(g: Pick<G, S>, margin: number | null): { fav: S | null; lead: string } | null {
  const c = chanceOf(margin, g); if (!c) return null;
  const s: S = c.home >= c.away ? "home" : "away", n = `The ${nick(g[s])}`;
  return { fav: c[s] >= SOME ? s : null, lead: c[s] >= BIG ? `${n} are big favorites` : c[s] >= CLEAR ? `${n} should win` : c[s] >= SOME ? `${n} are slight favorites` : "A coin flip" };
}
export function headOf(g: Pick<G, S>, t: Tonight): string {
  const c = chanceOf(t.margin, g), said = leadOf(g, t.margin); if (!c || !said) return t.said ?? "";
  const s: S = c.home >= c.away ? "home" : "away", { lead } = said;
  const out = SIDES.map((x) => facesOf(g, x, t).filter((m) => m.star && m.playing === "out")), all = out.flat(), [one] = all;
  if (!all.length) return lead;
  // "even with" when only the favorite is missing someone, so nobody reads the other team's trouble into it
  const both = out[0].length > 0 && out[1].length > 0, own = c[s] >= SOME && !both && out[s === "away" ? 0 : 1].length > 0;
  return `${lead}, ${own ? "even with" : "with"} ${all.length === 1 ? shortNames([one.name]).get(one.name) : `${COUNT[all.length]} ${both ? "" : own ? "of their " : `${nick(g[out[0].length ? "away" : "home"])} `}stars`} out`;
}

/* ---------- the picture ---------- */
const DOUBT: Record<Exclude<Playing, "playing" | "out">, string> = { maybe: "may play", doubtful: "doubtful" };
/** A star with this much of the biggest one's power is his equal: Embiid and LeBron beside Maxey, Brunson beside Towns, nobody beside Tatum, Luka or Wemby. */
const EQUAL = 2 / 3;
/**
 * Who stands where (his words, Dec 30 2026: "I don't like how always the primary star is ahead of the behind one, some teams should be more equal between the 2-3 players and not one guy blocked"). Equals are one size, side by side;
 * a star without an equal is larger and, of three or four, second from the left with someone on each side. `place` says where on his team's color.
 */
export function lineup(l: Man[]): { man: Man; big: boolean; size: number }[] {
  const men = l.slice(0, 4), n = men.length, top = Math.max(0, ...men.map((m) => m.power)), is = (m: Man) => m.power >= EQUAL * top, bigs = men.filter(is), rest = men.filter((m) => !is(m)), alone = bigs.length === 1 && n > 1;
  const order = alone && n > 2 ? [rest[0], bigs[0], ...rest.slice(1)] : [...bigs, ...rest], [one, equal, small] = n > 3 ? [100, 80, 74] : [112, n === 2 ? 106 : 98, 86];
  return order.map((man) => ({ man, big: is(man), size: n === 1 || (alone && is(man)) ? one : is(man) ? equal : small }));
}
/** The picture as drawn at 390 px; everything in it is a share of this, so it only grows and shrinks. A head with its hair takes `HEAD` of its drawing's width. */
const WIDE = 354, TALL = 132, HEAD = 0.6, NARROW = 13, SMALLEST = 62;
/**
 * Where each man stands on a color `wide` px wide, from its left edge (his pick "1. Own color, stacked", Dec 30 2026, after "it's not clear on bulls Celtics poster who is on which team even"): nobody ever stands on the other team's color.
 * One row while its faces stay large enough to recognize (`SMALLEST` px on average), otherwise rows of one or two: the Bulls' 19% holds two stars, one above the other. No head is ever behind another or past the edge.
 */
export function place(l: Man[], wide: number): { man: Man | null; size: number; /** his middle */ x: number; /** the part of the color that is his to tap */ w: number; row: number; rows: number }[] {
  const men = lineup(l), n = men.length, room = wide - 6; if (!n) return [{ man: null, size: Math.min(112, wide * 1.5), x: wide / 2, w: wide, row: 0, rows: 1 }];
  const sum = men.reduce((t, m) => t + m.size, 0), grow = Math.min(116 / Math.max(...men.map((m) => m.size)), 1.2, room / (HEAD * sum)), cell = (cols: number) => Math.min(room / cols / HEAD, (TALL / Math.ceil(n / cols)) * 1.12);
  const cols = [1, 2].filter((c) => c < n).sort((a, b) => cell(b) - cell(a))[0];
  if (cols && (grow * sum) / n < SMALLEST && cell(cols) > (grow * sum) / n) return men.map((m, j) => { const row = Math.floor(j / cols), here = Math.min(cols, n - row * cols); return { man: m.man, size: cell(cols), x: wide / 2 + ((j % cols) - (here - 1) / 2) * (room / cols), w: room / cols, row, rows: Math.ceil(n / cols) }; });
  let at = (wide - HEAD * grow * sum) / 2; return men.map((m) => { const w = HEAD * grow * m.size, x = at + w / 2; at += w; return { man: m.man, size: m.size * grow, x, w, row: 0, rows: 1 }; });
}
function picture(g: Pick<G, S>, t: Tonight): string {
  const men = { away: facesOf(g, "away", t), home: facesOf(g, "home", t) }, c = chanceOf(t.margin, g); if (!men.away.length && !men.home.length && !c) return "";
  const called = shortNames([...men.away, ...men.home].map((m) => m.name)), tap: HurtTap = t.tap ?? ((_, x) => x);
  // the names under the picture go in the order of the faces
  const row = (l: Man[]) => lineup(l).map((x) => x.man);
  // each color is as wide as the chance (his ask, Dec 30 2026), down to the narrowest that still holds a face
  const k = { away: heroColors(g.away.id), home: heroColors(g.home.id) }, share = Math.min(100 - NARROW, Math.max(NARROW, c ? c.away : 50));
  // the visitor stands left and looks right, home looks back at him: a drawing that looks the other way is turned around
  const one = (x: ReturnType<typeof place>[number], s: S, wide: number) => { const m = x.man, gone = m?.playing === "out", px = Math.round(x.size), turn = looks(m?.pid) === (s === "away" ? "left" : "right"); // a tap anywhere on him opens his page (his ask, Dec 30 2026: "When you tap in a player name or their photo outline, can that open up their player page?"). The names below are the same links, so a screen reader skips these
    return `${m?.espn ? `<a class="bman" href="${playerHref(m.espn)}" tabindex="-1" aria-hidden="true" style="left:${((100 * x.x) / wide).toFixed(1)}%;width:${((100 * x.w) / wide).toFixed(1)}%;height:calc(${px}px*var(--u))"></a>` : ""}<i${gone ? ' class="gone"' : ""} style="left:${((100 * x.x) / wide).toFixed(1)}%;--f:${turn ? -1 : 1}">${hasPoster(m?.pid) ? standing(m!.pid, k[s].jersey, px, gone) : cutout({ pid: null }, k[s].jersey, px)}</i>`; };
  const half = (s: S) => {
    const p = s === "away" ? share : 100 - share, wide = (WIDE * p) / 100, l = place(men[s], wide), rows = l[0].rows;
    return `<span class="bback" style="width:${p}%;background:${k[s].back}">${Array.from({ length: rows }, (_, r) => `<span class="brow">${l.filter((x) => x.row === r).map((x) => one(x, s, wide)).join("")}</span>`).join("")}</span>`;
  };
  // his name opens his page; the gray words beside it what is wrong with him. Without a link the whole of it does
  const name = (m: Man) => {
    const w = m.playing === "playing" ? "" : m.playing === "out" ? m.what || "out" : [DOUBT[m.playing], m.what].filter(Boolean).join(", "), n = `<span${m.playing === "out" ? ' class="x"' : ""}>${esc(called.get(m.name)!)}</span>`, why = w ? `<small>${esc(w)}</small>` : "";
    return `<span class="bn1">${m.espn ? `<a href="${playerHref(m.espn)}">${n}</a>${why ? ` ${tap(m.pid, why)}` : ""}` : why ? tap(m.pid, `${n} ${why}`) : n}</span>`;
  };
  // the numbers stand over the colors, because a small chance leaves no room in its own. A tap on them, or on the color beside the men (`data-row`), says where they come from
  const pic = `${c ? opens("bpct", SIDES.map((s) => `<span><b>${c[s]}%</b> to win</span>`).join(""), "Chance to win", chanceCard) : ""}<span class="bpic">${half("away")}${half("home")}</span>`;
  return `<div class="bpo"${c ? " data-row" : ""}>${pic}</div><div class="bnm">${SIDES.map((s) => `<p>${row(men[s]).map(name).join("")}</p>`).join("")}</div>${also(g, t, men, tap)}`;
}
/** Everyone else whose loss costs his team something. The full list is on the Players tab. */
function also(g: Pick<G, S>, t: Tonight, men: Record<S, Man[]>, tap: HurtTap): string {
  const lines = SIDES.map((s) => {
    const l = t.now?.teams.find((x) => x.abbr === g[s].abbr)?.men.filter((m) => m.cost >= SMALL && !men[s].some((x) => x.pid === m.pid)) ?? [], out = l.filter((m) => m.avail === "out"), unsure = l.filter((m) => m.avail !== "out"), called = shortNames(l.map((m) => m.name));
    const say = (x: Absent[]) => `${x.slice(0, 3).map((m) => tap(m.pid ?? m.name, esc(`${called.get(m.name)}${m.what && shortHurt(m.what) ? ` (${shortHurt(m.what)})` : ""}`))).join(", ")}${x.length > 3 ? ` and ${x.length - 3} more` : ""}`;
    const gone = men[s].some((m) => m.playing === "out"); return [out.length ? `${gone ? "Also out" : "Out"} for the ${esc(nick(g[s]))}: ${say(out)}.` : "", unsure.length ? `${out.length ? "In doubt" : `In doubt for the ${esc(nick(g[s]))}`}: ${say(unsure)}.` : ""].filter(Boolean).join(" ");
  }).filter(Boolean);
  return lines.map((x) => `<p class="bal">${x}</p>`).join("");
}

/* ---------- the reasons ---------- */
export interface Reason { /** whom it helps */ side: S; /** the men it is about, in their own team's colors; without them the row is about a team, `of` or the one it helps (`behind`) */ man?: { pids: (number | null)[]; of: S }; of?: S; say: string; under: string; /** a place out of 30, or a number as text */ num?: number | string; unit?: string; /** what a tap explains, plain text */ more: string[]; w: number; k: string }
const EACH = 3, REST = 2, EVEN = 4;
/** Points per 100 possessions between an offense and the defense it meets before one is said to beat the other: about 1 matchup in 7. */
const GAP = 3.5;
const ROWS: Record<TeamAsk["k"], { /** of the team it helps */ say: string; /** what the other team is bad at */ bad: string; unit: string; /** it helps the team that defends */ flip?: true }> = {
  "or+": { say: "should get second chances", bad: "at defensive rebounds", unit: "off. rebounds" }, "or-": { say: "should clean up the misses", bad: "at offensive rebounds", unit: "def. rebounds", flip: true },
  "to+": { say: "should take care of the ball", bad: "at forcing turnovers", unit: "fewest turnovers" }, "to-": { say: "should force turnovers", bad: "at avoiding turnovers", unit: "forcing turnovers", flip: true },
  "ft+": { say: "should live at the line", bad: "at keeping teams off the line", unit: "FT attempts" }, "ft-": { say: "should keep them off the line", bad: "at getting to the line", unit: "limiting FTs", flip: true },
  "tp+": { say: "should get their threes up", bad: "at limiting threes", unit: "3PT attempts" },
};
const TONIGHT = "Places are our estimate for the men who can play tonight, against the other 29 teams at full strength.";
/** The place at one end of a team as it is tonight, among the other 29 at full strength (`x`, itself left out). */
export const endPlace = (d: TeamsNow, x: TeamNow, now: number, f: "fullOff" | "fullDef"): number => 1 + d.teams.filter((y) => y !== x && (y[f] ?? -99) > now + 1e-9).length;
/** Every reason there is, biggest first. */
export function reasonsOf(g: G, t: Tonight): Reason[] {
  const out: Reason[] = [], d = t.now, T = Object.fromEntries(SIDES.map((s) => [s, d?.teams.find((x) => x.abbr === g[s].abbr)])) as Record<S, TeamNow | undefined>, us = (s: S) => nick(g[s]);
  const c = chanceOf(t.margin, g), whole = d?.teams.length === 30 && T.away && T.home;
  if (whole) {
    const at = (x: TeamNow, now: number | undefined, f: "fullOff" | "fullDef") => endPlace(d, x, now!, f);
    for (const s of SIDES) {
      const a = T[s]!, b = T[other(s)]!, o = other(s); if ([a.off, a.def, b.off, b.def].some((x) => x == null)) continue;
      for (const [mine, theirs, me, it, say, word, meets] of [[a.off!, b.def!, at(a, a.off, "fullOff"), at(b, b.def, "fullDef"), "should score plenty", "offense", "defense"], [a.def!, b.off!, at(a, a.def, "fullDef"), at(b, b.off, "fullOff"), "should shut them down", "defense", "offense"]] as const)
        if (mine - theirs >= GAP && me <= 14 && it >= 17) out.push({ side: s, say: `${us(s)} ${say}`, under: `${us(o)} are #${it} on ${meets}`, num: me, unit: `${word} tonight`, more: [`${us(s)} are #${me} on ${word} tonight. ${us(o)} are #${it} on ${meets}.`, TONIGHT], w: mine - theirs, k: word });
    }
    const p = { away: placesHurt(d, T.away!), home: placesHurt(d, T.home!) }, s: S = T.home!.now >= T.away!.now ? "home" : "away", o = other(s), hurt = p[o].hurt - p[o].full >= 6 && T[o]!.full - T[o]!.now - (T[s]!.full - T[s]!.now) >= 3;
    if (p[o].hurt - p[s].hurt >= 3) out.push({ side: s, .../* "the better team" beside a blue #24 reads as a mistake: a favorite from the lower half is only facing a weaker one */ (p[s].hurt > 15 ? { of: o, say: `${us(o)} are the weaker team`, under: hurt ? `#${p[o].full} with everyone. ${us(s)} are #${p[s].hurt}` : `${us(s)} are #${p[s].hurt} tonight`, num: p[o].hurt } : { say: `${us(s)} are the better team`, under: hurt ? `${us(o)} are #${p[o].hurt} tonight, #${p[o].full} with everyone` : `${us(o)} are #${p[o].hurt} tonight`, num: p[s].hurt }), unit: "team tonight", more: [`${us(s)} are the #${p[s].hurt} team tonight and ${us(o)} #${p[o].hurt}. With everyone in they would be #${p[s].full} and #${p[o].full}.`, TONIGHT], w: hurt ? 6 : 0.5, k: "better" });
    const doubt = SIDES.flatMap((x) => T[x]!.men.filter((m) => m.worth >= 2 && (m.avail === "questionable" || m.avail === "unclear")).map((m) => ({ x, m }))).sort((a, b) => b.m.worth - a.m.worth)[0];
    if (doubt && c) {
      const { x, m } = doubt, e = eitherWay(d, T[x]!, m), sign = x === "home" ? 1 : -1, plays = chanceOf(t.margin! + sign * m.cost, g)![x], sits = chanceOf(t.margin! - sign * (m.worth - m.cost), g)![x], fav = c[x] >= 50, n = shortNames([m.name]).get(m.name)!;
      if (plays - sits >= 4) out.push({ side: fav ? other(x) : x, man: { pids: [m.pid ?? null], of: x }, /* the picture says "may play", so an even game says what hangs on it, never the same fact the other way around */ say: Math.max(c.away, c.home) < SOME ? `Whether ${n} plays` : `${n} may ${fav ? "not play" : "play"}`, under: `${us(x)} are ${plays}% to win with him, ${sits}% without`, more: [`${m.name} is in doubt${m.what ? ` (${shortHurt(m.what, 40)})` : ""}. With him the ${us(x)} are ${plays}% to win and the #${e.plays} team tonight, without him ${sits}% and #${e.sits}.`, TONIGHT], w: m.worth + 2, k: "doubt" });
    }
  }
  if (t.b2b && t.b2b.away !== t.b2b.home) { const s: S = t.b2b.home ? "away" : "home"; out.push({ side: s, say: `${us(s)} are the rested team`, under: `${us(other(s))} played last night`, more: [`${us(other(s))} played last night and ${us(s)} didn’t. A second game in two nights costs a team about 1.5 points.`], w: 1.5, k: "rest" }); }
  const gone = SIDES.flatMap((s) => T[s]?.men ?? []); let i = 0;
  for (const a of stillAsked(t.asks, gone)) {
    const more = [becauseOf(a, g)]; // never the question too: the title says it already
    if (a.k !== "men") { const r = ROWS[a.k], s = r.flip ? other(a.side) : a.side, [me, it] = r.flip ? [a.r[1], a.r[0]] : a.r; out.push({ side: s, say: `${us(s)} ${r.say}`, under: `${us(other(s))} are #${it} ${r.bad}`, num: me, unit: r.unit, more, w: 4 - i++, k: a.k }); continue; }
    const m = a as MenAsk, called = shortNames([...m.men.map((x) => x.name), m.out.name]), n = m.men.map((x) => called.get(x.name)!), y = called.get(m.out.name)!, sum = (f: (x: MenAsk["men"][number]) => number) => Math.round(m.men.reduce((q, x) => q + f(x), 0)), avg = sum((x) => x.avg), went = m.n >= 2 && m.men.every((x) => x.went != null) ? sum((x) => x.went!) : null;
    if (went != null && went <= avg) continue; // no better without him is no reason; the question stays in the full preview
    if (went == null && !m.lead) continue;
    out.push({ side: a.side, man: { pids: (m.lead ? m.men.slice(0, 1) : m.men).map((x) => t.pids[x.id] ?? null), of: a.side }, say: m.lead || n.length === 1 ? `${n[0]} ${m.lead ? "leads" : "steps up"} without ${y}` : `${n.join(" and ")} step up without ${y}`, under: went == null ? `${y}’s ${Math.round(m.out.avg)} pts a game are missing` : `${n.length > 1 ? "Together, in" : "In"} the last ${m.n} games without him. Usually ${avg}`, num: String(went ?? avg), unit: "pts a game", more, w: 3.2, k: "men" });
  }
  return out.sort((a, b) => b.w - a.w);
}
/** What the page shows: why the favorite should win and the other team's best chance, or what decides an even game. "Better team" is only filler, unless injuries made it so. */
export function pick(g: G, t: Tonight): { head: string; rows: Reason[] }[] {
  const all = reasonsOf(g, t), c = chanceOf(t.margin, g), fav: S | null = c && Math.max(c.home, c.away) >= SOME ? (c.home > c.away ? "home" : "away") : null, trim = (l: Reason[], most: number, least: number) => { const real = l.filter((r) => r.k !== "better" || r.w > 1); return (real.length < least ? l : real).slice(0, most); };
  if (!fav) return [{ head: "What decides it", rows: trim(all, EVEN, 2) }].filter((x) => x.rows.length);
  const dog = other(fav), F = who(g[fav]), D = who(g[dog]), own = `${D.n[0].toUpperCase()}${D.n.slice(1)}${D.n.endsWith("s") ? "’" : "’s"}`;
  return [{ head: `Why ${F.n} should win`, rows: trim(all.filter((r) => r.side === fav), EACH, 2) }, { head: `${own} best chance`, rows: trim(all.filter((r) => r.side === dog && r.k !== "better"), REST, 0) }].filter((x) => x.rows.length);
}

/* ---------- the faces beside a team's reason ---------- */
/** A man's season per game, and his EPM at each end. */
export interface TeamMan { pid: number; name: string; gp: number; min: number; oreb: number; dreb: number; stl: number; fta: number; tpa: number; ast: number; off: number | null; def: number | null }
type Stat = "oreb" | "dreb" | "stl" | "fta" | "tpa" | "ast"; type End = "off" | "def" | "both";
/** What a team's reason comes down to, and whose it is: a count of his, or his EPM over his minutes where no count says it (keeping a team off the line has none of its own). */
const DOES: Record<string, Stat | End> = { "or+": "oreb", "or-": "dreb", "to+": "ast", "to-": "stl", "ft+": "fta", "ft-": "def", "tp+": "tpa", offense: "off", defense: "def", better: "both", rest: "both" };
const COUNTS: Record<Stat, string> = { oreb: "offensive rebounds", dreb: "defensive rebounds", stl: "steals", fta: "free throw attempts", tpa: "three-point attempts", ast: "assists" }, BEST: Record<End, [of: string, by: string]> = { off: ["on offense", "Off. EPM"], def: ["on defense", "Def. EPM"], both: ["", "EPM"] };
/** Like the live page (`ALONE` in src/livewhy.ts): with this share of the team's count he stands alone. */
const ALONE = 0.3, /** games before a man's averages count */ GAMES = 5;
const pairOf = (l: number[]) => [...l].sort((a, b) => a - b).join();
/** Who stands beside a team's reason: only men who should play tonight, most of it first, and the line for its card that says why them. `was` = the pairs already on the page: the same two never stand side by side again, the next man takes the second one's place. */
export function behind(r: Reason, g: Pick<G, S>, t: Tonight, was: Set<string> = new Set()): { pids: number[]; alone: boolean; why: string } | null {
  const s = r.of ?? r.side, does = DOES[r.k], hurt = new Map(t.now?.teams.find((x) => x.abbr === g[s].abbr)?.men.map((m) => [m.pid, m.avail])), men = (t.men?.[g[s].id] ?? []).filter((m) => m.gp >= GAMES && hasPoster(m.pid) && playingOf(hurt.get(m.pid) ?? null) === "playing"); if (r.man || !does) return null;
  const counted = does in COUNTS ? (does as Stat) : null, v = (m: TeamMan): number | null => (counted ? m[counted] : m.off == null || m.def == null ? null : ((does === "both" ? m.off + m.def : m[does as "off" | "def"]!) * m.min) / 48);
  const l = men.map((m) => ({ m, v: v(m) })).filter((x): x is { m: TeamMan; v: number } => x.v != null && (counted ? x.v > 0 : true)).sort((a, b) => b.v - a.v || b.m.min - a.m.min), x = l[0]; if (!x) return null;
  const y = l.slice(1, 4).find((q) => !was.has(pairOf([x.m.pid, q.m.pid]))) ?? l[1], next = y === l[1];
  const alone = !y || (!!counted && x.v >= ALONE * l.reduce((n, q) => n + q.v, 0)), one = (q: { m: TeamMan; v: number }) => `${q.m.name} (${q.v.toFixed(1)})`;
  const [of, by] = BEST[does as End] ?? [];
  return { pids: [x, y].flatMap((q) => (q ? [q.m.pid] : [])), alone, why: counted ? `${next ? "Most" : "Among the most"} ${COUNTS[counted]} a game for the ${nick(g[s])}: ${one(x)}${y ? ` and ${one(y)}` : ""}.` : `Pictured: ${x.m.name}${y ? ` and ${y.m.name}, ${next ? "who add the most" : "two of the men who add the most"} ` : ", who adds the most "}${of ? `${of} ` : ""}for the ${nick(g[s])}, by ${by} and minutes.` };
}

/* ---------- how the styles match up ---------- */
/** Whose face stands for a team in a style: the man who does the most of it, or its best on offense. */
const MOST_OF: Partial<Record<Habit, string>> = { ast: "to+", threes: "tp+", ftr: "ft+", oreb: "or+" };
/** Under the reasons, at most three rows and only when the two styles really differ (his pick "1. On the Game tab", Dec 31 2026): most games have none or one. What to watch for, never whom it helps. */
function styleRows(g: G, t: Tonight, said: string[]): string {
  const h = t.styles?.teams, a = h?.[g.away.abbr], b = h?.[g.home.abbr]; if (!a || !b) return "";
  const face = (c: Clash, x: string, much: boolean) => { const s: S = nick(g.away) === x ? "away" : "home", r = { side: s, say: "", under: "", more: [], w: 0, k: (much && MOST_OF[c.k]) || "offense" }; return { pid: behind(r, g, t)?.pids[0] ?? null, team: g[s].id }; };
  const row = (c: Clash) => { const f = c.teams.map((x, i) => face(c, x, !i)), pic = f.length > 1 ? `<span class="pl2">${f.map((m) => goFace(m.pid, poster(m, 28, true, true))).join("")}</span>` : goFace(f[0].pid, poster(f[0], 48, true, true)); return opens("hr rr", `${pic}<span><b>${typo(c.title)}</b><small>${typo(c.under)}</small></span>`, typo(c.title), `<p>${typo(`${c.under}.`)}</p><p>Something to watch for. This season, how two styles differ has said nothing about who wins.</p>`); };
  const l = clashes({ nick: nick(g.away), h: a }, { nick: nick(g.home), h: b }, said); return l.length ? `<div class="sec">How the styles match up</div>${l.map(row).join("")}` : "";
}

/** The whole tab. `full` = the written preview, behind one row (HTML). */
export function beforeTip(g: G, t: Tonight, full = "", /** the week’s idea, when one of these teams shows it (src/weekidea.ts) */ idea = ""): string {
  const head = headOf(g, t), groups = pick(g, t), shown = (r: Reason) => (r.man?.pids ?? []).filter((x): x is number => hasPoster(x)), was = new Set(groups.flatMap((x) => x.rows).map(shown).filter((l) => l.length === 1).flat()), pairs = new Set<string>();
  // like the live page, nobody stands alone twice: at his second reason the next man joins him
  const row = (r: Reason) => {
    const b = behind(r, g, t, pairs), own = shown(r), pids = own.length ? own : b ? (b.alone && !was.has(b.pids[0]) ? b.pids.slice(0, 1) : b.pids) : [], team = g[r.man?.of ?? r.of ?? r.side].id; if (b && pids.length === 1) was.add(pids[0]); if (pids.length > 1) pairs.add(pairOf(pids));
    return opens("hr rr", `${pids.length > 1 ? duo(pids[0], pids[1], team, goFace) : goFace(pids[0], poster({ pid: pids[0], team }, 48, true, true))}<span><b>${typo(r.say)}</b><small>${typo(r.under)}</small></span>${r.num === undefined ? "" : `<strong>${typeof r.num === "number" ? placeMark(r.num) : esc(r.num)}<small>${esc(r.unit!)}</small></strong>`}`, typo(r.say), [...r.more, ...(b ? [b.why] : [])].map((x) => `<p>${typo(x)}</p>`).join(""));
  };
  return `${head ? `<p class="bhd">${typo(head)}</p>` : ""}${picture(g, t)}${groups.map((x) => `<div class="sec">${typo(x.head)}</div>${x.rows.map(row).join("")}`).join("")}${styleRows(g, t, groups.flatMap((x) => x.rows.map((r) => r.k)))}${idea}${full}`;
}
/** Both teams' men with this season's averages, by ESPN team id. */
export async function menFor(env: Env, teams: string[], season: string): Promise<Record<string, TeamMan[]>> {
  if (!env.STATS_DB) return {};
  const n = (k: string) => `json_extract(t.vals,'$.${k}')`, r = await env.STATS_DB.prepare(`SELECT p.team_espn_id team, p.player_id pid, p.name, ${n("GamesPlayed")} gp, ${n("Minutes")} min, ${n("OffRebounds")} oreb, ${n("DefRebounds")} dreb, ${n("Steals")} stl, ${n("FTA")} fta, ${n("FG3A")} tpa, ${n("Assists")} ast, json_extract(e.vals,'$.off') off, json_extract(e.vals,'$.def') def
    FROM players p JOIN stat_latest t ON t.entity_id = p.player_id AND t.entity_kind = 'player' AND t.source = 'pbpstats' AND t.dataset = 'totals' AND t.season = ?2 AND t.phase = 'regular' AND t.split = 'player' LEFT JOIN stat_latest e ON e.entity_id = p.player_id AND e.entity_kind = 'player' AND e.source = 'dunksandthrees' AND e.dataset = 'epm' AND e.season = ?2
    WHERE p.active = 1 AND p.team_espn_id IN (SELECT value FROM json_each(?1))`).bind(JSON.stringify(teams), season).all<Record<string, any>>();
  return perGame(r.results);
}
/** Season totals as they are saved, turned into averages. */
export function perGame(rows: Record<string, any>[]): Record<string, TeamMan[]> {
  const out: Record<string, TeamMan[]> = {};
  for (const x of rows) { const gp = Number(x.gp) || 0, a = (k: string) => (gp ? (Number(x[k]) || 0) / gp : 0); (out[String(x.team)] ??= []).push({ pid: x.pid, name: x.name, gp, min: a("min"), oreb: a("oreb"), dreb: a("dreb"), stl: a("stl"), fta: a("fta"), tpa: a("tpa"), ast: a("ast"), off: x.off ?? null, def: x.def ?? null }); }
  return out;
}
/** Who played last night, and the ids of the men in the questions. */
export async function readTired(db: D1Database, id: string): Promise<Record<S, boolean> | null> {
  const r = await db.prepare("SELECT json_extract(facts, '$.b2b') b FROM pregame_estimates WHERE event_id = ?").bind(id).first<{ b: string | null }>().catch((e) => { if (/no such table/.test(String(e))) return null; throw e; });
  return r?.b ? JSON.parse(r.b) : null;
}
export async function pidsFor(env: Env, asks: Ask[] | null | undefined): Promise<Record<string, number>> {
  const ids = (asks ?? []).flatMap((a) => (a.k === "men" ? a.men.map((m) => m.id) : [])); if (!ids.length || !env.STATS_DB) return {};
  return Object.fromEntries((await env.STATS_DB.prepare("SELECT espn_id e, player_id p FROM players WHERE espn_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<{ e: string; p: number }>()).results.map((r) => [String(r.e), r.p]));
}

/** The reasons are set a hair tighter than the rest: at 390 px "Lakers are the better team" and "Rockets are #20 on defense" missed one line by 2 to 7 px. */
export const BEFORE_CSS = `.bhd{font-size:22px;font-weight:700;line-height:1.24;letter-spacing:-.025em;margin:20px 0 0;text-wrap:balance}
.bpo{margin:16px 0 0}.bpct{all:unset;box-sizing:border-box;width:100%;cursor:pointer;touch-action:manipulation;display:flex;justify-content:space-between;align-items:baseline;padding:0 0 8px;font-size:14px;font-weight:600;line-height:1}.bpct:active{opacity:.55}.bpct:focus-visible{outline:2px solid var(--fg)}.bman{position:absolute;bottom:0;z-index:2;transform:translateX(-50%);-webkit-tap-highlight-color:transparent}.bman:active+i{opacity:.7}.bpct b{margin-right:2px;font-size:36px;letter-spacing:-.04em}.bpic{--u:1;display:flex;height:calc(132px*var(--u));border-radius:16px;overflow:hidden}@media(max-width:374px){.bpic{--u:.9}}@media(max-width:359px){.bpic{--u:.8}}.bback{display:flex;flex-direction:column;box-sizing:border-box}.bback+.bback{border-left:3px solid var(--bg)}.brow{position:relative;flex:1;overflow:hidden}.brow+.brow{border-top:2px solid var(--bg)}.brow i{position:absolute;bottom:0;line-height:0;transform-origin:50% 100%;transform:translate(-50%,4%) scale(var(--u)) scaleX(var(--f))}.brow .gone{filter:grayscale(1)}
.bnm{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:10px 0 0}.bnm p{margin:0;font-size:16px;font-weight:600;line-height:1.4}.bnm p+p{text-align:right}.bn1{display:block;position:relative;padding:3px 0}.bn1 a{color:inherit;text-decoration:none;-webkit-tap-highlight-color:transparent}.bn1 a:before{content:"";position:absolute;inset:0}.bn1 a:active{opacity:.55}.bn1 .ij:before{inset:-3px -8px}.bnm .x{text-decoration:line-through;color:var(--mut);font-weight:400}.bnm small{font-size:14px;font-weight:400;color:var(--mut)}.bal{margin:8px 0 0;font-size:14px;color:var(--mut);line-height:1.4}.bal+.bal{margin-top:2px}
.bnm~.rr>span>b{letter-spacing:-.022em}.bnm~.rr>span>small{letter-spacing:-.012em}.gt .rr strong>.pl{display:table;box-sizing:border-box;min-width:46px;margin:0 0 3px auto;border-radius:7px;padding:5px 7px;font-size:16px;font-weight:700;line-height:1;text-align:center}`;
