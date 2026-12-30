/**
 * The Teams tab of a game that has started: every team number in one place, one bar a stat with one dot between the two teams.
 * His picks, Dec 29 2026: all team stats here and off the Game tab ("bring them all in one place... easy enough to get insights from as skimming through by good visual design cues and light touch"), no headings over the groups
 * ("I like the dot, I don't like headings"), then "2. One dot between the teams", after "I want it more clear what bar is for what metric, I want to bound the edges more so it's clear how "extreme" a value is".
 * So each stat stands between two lines with its name over its own closed bar, a team's number at each end of it, and the words for the ends stand over every group.
 * How far a dot leans, and when it takes a team's color, is `leanOf` in src/norms.ts and nowhere else. A NUMBER NEVER STANDS WITHOUT WHAT IT COUNTS: points say "pts", the rest are named by their row.
 * PLACES NEVER MOVE: the same rows in the same order from the first basket to the end. A tap on a row says what the stat means and what is usual.
 */
import { KINDS, MEANING, NAMES, techNote, type SeasonBreaks } from "./breaks";
import { boards, gameNumbers, usually } from "./gamesheet";
import type { LiveGame, TeamLine } from "./live";
import { leanOf, type NormKey, type Norms } from "./norms";
import { inksOf, nick } from "./rows";
import { TEAM, TS } from "./statnames";
import { esc, opens, teamDot } from "./ui";

type S = "away" | "home";
type Shots = { m: number; a: number };
interface Row { k: NormKey; name: string; means: string; /** what a number counts, when the name doesn't say it */ unit?: "pts" | "%"; v: Record<S, number>; made?: Record<S, Shots>; /** one of the two kinds of the row above it */ part?: boolean; under?: Record<S, string> }

const ORB = TEAM.oreb[0], both = <T>(f: (s: S) => T): Record<S, T> => ({ away: f("away"), home: f("home") });
/** The groups, in the order the page has them. A row ESPN sent nothing for is left out. */
export function teamRows(g: LiveGame, season: SeasonBreaks | null = null): Row[][] {
  if (!g.teams) return [];
  const T = g.teams, op = (s: S) => T[s === "home" ? "away" : "home"], N = both((s) => gameNumbers(g, s)), pts = both((s) => g.points?.[s] ?? null), of = (f: (t: TeamLine) => number) => both((s) => f(T[s]));
  const shot = (k: NormKey, name: string, worth: number, x: Record<S, Shots | null>, means: string, part = false): Row[] => (x.away && x.home ? [{ k, name, means, unit: "pts", v: both((s) => worth * x[s]!.m), made: x as Record<S, Shots>, part }] : []);
  const usual = g.state === "post" && season?.teams[g.away.abbr] && season.teams[g.home.abbr] ? both((s) => season.teams[g[s].abbr].usual) : null;
  const L: Row[][] = [
    [
      ...(g.points ? [
        ...shot("rim", "Rim", 2, both((s) => N[s].rim), "Points from layups, dunks and shots right by the basket."),
        ...shot("rest", "Non-rim 2s", 2, both((s) => N[s].rest), "Points from every other two-pointer, inside the painted lane and outside it."),
        ...shot("paint", "In the paint", 2, both((s) => pts[s]!.paint), "Points from two-pointers inside the painted lane, but not right at the basket.", true),
        ...shot("mid", "Outside the paint", 2, both((s) => pts[s]!.mid), "Points from two-pointers outside the painted lane, like mid-range jumpers.", true),
      ] : shot("twos", "Twos", 2, both((s) => N[s].twos), "Points from every shot inside the three-point line.")),
      ...shot("three", "Threes", 3, both((s) => N[s].three), "Points from shots behind the three-point line."),
      ...shot("ft", "Free throws", 1, both((s) => N[s].ft), "Points from the foul line, one for each make."),
    ],
    // what each team usually scores that way shows once the game is over: beside half a game's points it would mislead
    g.how ? KINDS.map((k): Row => ({ k, name: NAMES[k], means: MEANING[k], unit: "pts", v: both((s) => g.how![s][k].pts), ...(usual ? { under: both((s) => `usually ${Math.round(usual[s][k])} pts`) } : {}) })) : [],
    [
      { k: "to", name: "Turnovers", means: "Times a team lost the ball without getting a shot up. Fewer is better.", v: of((t) => t.to) },
      { k: "offTo", name: "From turnovers", means: "Points a team scored after the other team lost the ball.", unit: "pts", v: of((t) => t.offTo) },
      { k: "orb", name: ORB, means: "How often a team got its own miss back.", unit: "%", v: both((s) => boards(T[s], op(s))) },
      ...(g.second ? [{ k: "second", name: "Second chances", means: "Points scored after a team got its own miss back.", unit: "pts", v: g.second } satisfies Row] : []),
    ],
    [
      { k: "ts", name: TS, means: "True shooting. What a team makes of its shots, with threes and free throws counted.", unit: "%", v: of((t) => { const n = t.fga + 0.44 * t.fta; return n ? (50 * (2 * t.fgm + t.tpm + t.ftm)) / n : 0; }) },
      { k: "reb", name: "Rebounds", means: "Missed shots a team grabbed, at either end.", v: of((t) => t.oreb + t.dreb) },
      { k: "ast", name: "Assists", means: "Passes that led straight to a made basket.", v: of((t) => t.ast) },
      { k: "stk", name: "Steals + blocks", means: "Times a team took the ball away or swatted a shot.", v: of((t) => t.stl + t.blk) },
      { k: "pf", name: "Fouls", means: "Fouls called on a team. Fewer is better.", v: of((t) => t.pf) },
    ],
  ];
  return L.filter((l) => l.length);
}

/** Points in each quarter: a small table, because four numbers a team read faster than four bars. */
function quarters(g: LiveGame): string {
  const n = Math.max(g.lines.home.length, g.lines.away.length); if (!n) return "";
  const cols = `style="--q:${Math.max(4, n)}"`, all = Array.from({ length: Math.max(4, n) }, (_, i) => i), pt = (s: S, i: number) => g.lines[s][i], more = (s: S, i: number) => +pt(s, i) > +pt(s === "home" ? "away" : "home", i);
  return `<table class="tqs" ${cols}><tr><th scope="col">Points by quarter</th>${all.map((i) => `<th scope="col">${i < 4 ? ["1st", "2nd", "3rd", "4th"][i] : i === 4 ? "OT" : `${i - 3}OT`}</th>`).join("")}</tr>${(["away", "home"] as const).map((s) => `<tr><th scope="row">${esc(nick(g[s]))}</th>${all.map((i) => `<td${pt(s, i) !== undefined && more(s, i) ? ' class="up"' : ""}>${pt(s, i) === undefined ? "–" : esc(pt(s, i))}</td>`).join("")}</tr>`).join("")}</table>`;
}

export function teamsTab(g: LiveGame, norms: Norms | null = null, season: SeasonBreaks | null = null): string {
  const ink = inksOf(g), name = both((s) => esc(nick(g[s]))), ends = `<p class="ends"><span>${name.away} <u>far </u>better</span><span>Even</span><span>${name.home} <u>far </u>better</span></p>`;
  const row = (r: Row) => {
    const lean = leanOf(g, r.k, r.v.away, r.v.home), num = (s: S) => `${Math.round(r.v[s])}${r.unit === "%" ? "%" : r.unit ? ` <small>${r.unit}</small>` : ""}`, win = (s: S) => (lean?.clear === s ? " up" : "");
    const sub = r.made ? both((s) => `${r.made![s].m} of ${r.made![s].a} made`) : r.under, big = (s: S) => `<div><b>${num(s)}</b><span>${teamDot(ink[s])}${name[s]}</span></div>`;
    const dot = lean ? `<i style="left:${(lean.at * 100).toFixed(1)}%${lean.clear ? `;background:${ink[lean.clear]}` : ""}"></i>` : "";
    return opens(`tgap${r.part ? " sub" : ""}`, `<b>${r.name}</b><span class="n${win("away")}">${num("away")}</span><span class="tbar"><span>${dot}</span></span><span class="n r${win("home")}">${num("home")}</span>${sub ? `<small>${sub.away}</small><small class="r">${sub.home}</small>` : ""}`, r.name,
      `<div class="sv">${big("away")}${big("home")}</div><p>${esc(usually([r.name, r.means], norms, r.k, r.unit === "%" ? "%" : r.unit ? " points" : "")[1])}</p>`);
  };
  const groups = teamRows(g, season).map((l) => `<div class="gaps">${ends}${l.map(row).join("")}</div>`).join("");
  return groups + quarters(g) + (groups ? `<p class="src">An end of a bar is a gap about 1 game in 20 has. A dot takes a team’s color from halftime on, when the gap is one of the biggest fifth this season.${g.how ? esc(techNote(g)) : ""}</p>` : "");
}

export const TEAMS_CSS = `
.gaps{margin-top:32px}.gaps:first-child{margin-top:18px}.ends{display:grid;grid-template-columns:1fr auto 1fr;gap:6px;margin:0;padding-bottom:4px;font-size:14px;line-height:20px;color:var(--mut);white-space:nowrap}.ends span:last-child{text-align:right}.ends u{text-decoration:none}
.tgap{all:unset;box-sizing:border-box;display:grid;grid-template-columns:64px minmax(0,1fr) 64px;column-gap:8px;align-items:center;width:100%;border-top:1px solid var(--line);padding:12px 0 14px;cursor:pointer;touch-action:manipulation;font-variant-numeric:tabular-nums}.tgap:active{opacity:.55}.tgap:focus-visible{outline:2px solid var(--fg)}
.tgap>b{grid-column:1/-1;text-align:center;font-size:16px;font-weight:600;line-height:24px}.tgap.sub>b{font-weight:400}.tgap .n{font-size:16px;line-height:24px;color:var(--mut);white-space:nowrap}.tgap .n small,.tgap>small{font-size:14px;font-weight:400}.tgap .up{color:var(--fg);font-weight:700}.tgap .r{text-align:right}.tgap>small{grid-column:1/3;grid-row:3;line-height:20px;margin-top:3px;color:var(--mut)}.tgap>small.r{grid-column:2/4}
.tbar{display:block;height:16px;padding:0 8px;border-radius:8px;background:linear-gradient(#fff,#fff) center/2px 100% no-repeat #e9edf3}.tbar>span{display:block;position:relative;height:16px}.tbar i{position:absolute;top:2px;width:12px;height:12px;margin-left:-6px;border-radius:50%;background:#a3abb8;box-shadow:0 0 0 2px #fff}
.tqs{table-layout:fixed;width:100%;margin-top:32px;border-collapse:collapse;font-variant-numeric:tabular-nums}.tqs td,.tqs th{height:40px;padding:0;border:0;border-top:1px solid var(--line);text-align:right;font-size:16px;font-weight:400;color:var(--mut);width:calc(60%/var(--q))}.tqs th{font-size:14px}.tqs tr:first-child>*{border-top:0}.tqs th:first-child{width:auto;text-align:left;font-size:16px;color:var(--fg);white-space:nowrap}.tqs tr:first-child th:first-child{font-weight:600}.tqs td.up{color:var(--fg);font-weight:700}
@media(max-width:350px){.ends u{display:none}.tgap{grid-template-columns:56px minmax(0,1fr) 56px}.tqs td,.tqs th{width:calc(50%/var(--q))}}`;
