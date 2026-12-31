/**
 * /stats/with, "With and without". The page's job: which players in the league really change when a key teammate sits, and what that says about them; then every change, to look through yourself.
 * Daston's picks, Dec 29 2026: a lead story and the rest ("that's the list of insights"), and the table under them on the same page, one stat at a time. He likes the titles, "like interpretable, like, this is what this player does";
 * the line under one must say what its number is, "more clear that we're talking about the rate of scoring with and without the player", so that Deanna gets it cold. Everything comes from `readStories`.
 * A tap on With, Without or Change sorts, a second tap turns it around. It opens on the biggest change either way, "so even if someone has a big drop, they also might show up there".
 */
import { shortNames } from "./shortnames";
import { PAIR } from "./statnames";
import type { Env } from "./ingest";
import { changeTable, CHANGE_JS, STORY_PAGE_CSS, TINTED, type ChangeTable } from "./changetable";
import { pairHref, playerHref } from "./links";
import { readStories, TABLED, type Stories, type Story, type Tabled, type Told } from "./pairstories";
import { heroColors, poster, standing } from "./playerart";
import { day, typo } from "./posterpage";
import { back, emptyPage, goRows, nav, page, tapNote } from "./ui";

/** The stats this list has: one saved before Off. load came has no line for it. */
const tabsOf = (d: Stories): Tabled[] => TABLED.filter((k) => d.all[k]?.length);
const RATE: Record<Told, (n: number) => string> = { pts: (n) => `Scores at a rate of ${n} points a game`, ast: (n) => `Passes at a rate of ${n} assists a game`, fga: (n) => `Shoots at a rate of ${n} shots a game`, fta: (n) => `Gets to the line at a rate of ${n} free throws a game` };
const NOUN: Record<Told, string> = { pts: "points a game", ast: "assists a game", fga: "shots a game", fta: "free throws a game" };
/** What the number under a title means, whole. */
export const under = (s: Story): string => (s.stat === "threes" ? `Threes are ${s.with}% of their shots with him on the floor, ${s.without}% without him` : `${RATE[s.stat](s.without)} without ${s.b!.short} on the floor, ${s.with} with him`);
const hrefOf = (s: Story) => (s.b ? pairHref(s.a.espn, s.b.espn) : `${playerHref(s.a.espn)}#shots`), face = (pid: number, team: string, size: number) => `<span class="fc">${poster({ pid, team }, size, true, true)}</span>`;

function lead(s: Story): string {
  const c = heroColors(s.team), him = standing(s.a.pid, c.jersey, 190), k = s.stat, b = s.b?.short;
  const rank = s.place && s.place <= 10 && (k === "pts" || k === "ast") ? `His ${k === "pts" ? "scoring" : "passing"} rate for 36 minutes a night. ${s.place === 1 ? "Nobody" : `Only ${s.place - 1} player${s.place > 2 ? "s" : ""}`} in the league ${s.place === 2 ? (k === "pts" ? "scores" : "passes") : k === "pts" ? (s.place === 1 ? "scores" : "score") : s.place === 1 ? "passes" : "pass"} at a higher one.` : "";
  const nums = k === "threes" ? "" : `<span class="ln"><span><b>${s.with}</b><small>${NOUN[k]}<br>with ${typo(b!)} on the floor</small></span><span><b class="bg">${s.without}</b><small>${NOUN[k]}<br>without him</small></span></span>`;
  return `<a class="ld${him ? "" : " no"}" href="${hrefOf(s)}" style="background:${c.back};color:${c.ink}"><b class="lh">${typo(s.title)}</b><span class="lt">${nums}${k === "threes" ? `<small>${typo(under(s))}.</small>` : rank ? `<small>${rank.trim()}</small>` : ""}</span>${him ? `<span class="lp">${him}</span>` : ""}</a>`;
}
const row = (s: Story) => `<a class="sr" href="${hrefOf(s)}">${face(s.a.pid, s.team, 56)}<span><b>${typo(s.title)}</b><small>${typo(under(s))}</small></span></a>`;
const ORDERS = [["Highest with the teammate first", "Lowest with the teammate first"], ["Highest without the teammate first", "Lowest without the teammate first"], ["Biggest change first, up or down", "Biggest rise first", "Biggest drop first"]];
/** The teammate under a name is his short name ("without Luka"): two full names fold to three lines at phone width. */
const shorts = (names: string[]) => { const short = shortNames(names); return names.map((n) => `without ${short.get(n) ?? n}`); };
const tableOf = (d: Stories): ChangeTable => ({ tabs: tabsOf(d).map((k) => ({ name: PAIR[k][0], unit: k === "load" ? "%" : "", means: PAIR[k][1], lines: d.all[k] })), heads: ["With", "Without"], orders: ORDERS, men: d.men.map(([espn, pid, name, team]) => ({ href: playerHref(espn), name, face: face(pid, team, 36) })), subs: shorts(d.men.map((m) => m[2])), join: d.men.map((m) => m[0]) });
export function renderWith(d: Stories): string {
  const [first, ...rest] = d.stories, tabs = tabsOf(d);
  return `<h1>With and without</h1><p class="sub">Who changes most when a key teammate sits. Last season and this one, through ${day(d.through)}.</p>${first ? lead(first) + rest.map(row).join("") : ""}
${tabs.length ? `<h2 class="t2">Every change</h2>${tapNote("Each team’s four top scorers", "Every change", `${d.all.pts[0]?.length > 5 ? `${TINTED} ` : ""}Gray changes could be luck.`)}${changeTable(tableOf(d))}` : ""}`;
}
export const withHtml = (d: Stories): Response => page("With and without", `${nav("stats")}${back("/stats", "Stats")}${renderWith(d)}`, { css: STORY_PAGE_CSS, script: CHANGE_JS, about: "Who changes most when a key teammate sits" });
export async function withPage(env: Env, now = new Date()): Promise<Response> {
  const d = await readStories(env, now); return d && (d.stories.length || d.all.pts.length) ? withHtml(d) : emptyPage("With and without", `${nav("stats")}<h1>With and without</h1><p class="sub">Not enough games yet to say who changes without a teammate.</p>${goRows(["/stats", "Stats"])}`);
}
