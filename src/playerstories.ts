/**
 * What the list of the best players comes to: the best one, then up to three more, each with its own lesson, on top of Best players (/stats/players, src/statspage.ts).
 * Daston, Dec 30 2026: "I just wanna generally on most stats screens to do more interpreting and generating insights and doing the work for the viewer instead of making them read a ton of numbers". His pick the same day: "2. Four stories, then list", over six,
 * so search and the list come sooner. Same shape as With and without, Most changed and Rim defense.
 * Rules, never a model, and nothing is worked out here: EPM and the places are the list's own (`buildPeople`), so a story can't disagree with the row under it; points a game are the saved season's (`season_marks`). Nobody is in two stories, and one with nobody in it is left out.
 * They are saved with the list once an hour. Changing a rule or its words: raise `TOLD_V`.
 */
import { playerHref } from "./links";
import { heroColors, poster, standing } from "./playerart";
import { ord, typo } from "./posterpage";
import { shortNames } from "./shortnames";
import type { Best } from "./statspage";

export const TOLD_V = 1;
/** One of the list, with what the stories need beside EPM. */
export interface Known extends Best { age: number | null; /** points a game, and their percentile by rate */ pts: number | null; pct: number | null; /** no season before this one */ rookie: boolean }
export type BestLesson = "best" | "quiet" | "young" | "points";
export interface BestStory { lesson: BestLesson; pid: number; espn: string; team: string; title: string; /** what the title rests on, whole */ under: string; /** the first one only: his number, and who is next with his */ nums?: [his: string, next: string, who: string] }

const r0 = Math.round, own = (s: string) => (s.endsWith("s") ? `${s}’` : `${s}’s`), plus = (v: number) => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(1)}`;
export function playerStories(men: Known[], of: number): BestStory[] {
  const out: BestStory[] = [], led = new Set<string>(), short = shortNames(men.map((m) => m.name)), nm = (m: Known) => short.get(m.name) ?? m.name;
  const tell = (lesson: BestLesson, fits: (m: Known) => boolean, by: (m: Known) => number, title: (m: Known) => string, under: (m: Known) => string) => {
    const m = men.filter((x) => !led.has(x.espn) && fits(x)).sort((a, b) => by(a) - by(b))[0]; if (!m) return;
    led.add(m.espn); out.push({ lesson, pid: m.pid, espn: m.espn, team: m.team, title: title(m), under: under(m) });
  };
  tell("best", (m) => m.place[0] === 1, (m) => m.place[0], (m) => `${nm(m)} is the best player so far`, (m) => `#${m.place[2]} on defense and #${m.place[1]} on offense`);
  const next = men.filter((m) => !led.has(m.espn)).sort((a, b) => b.epm[0] - a.epm[0])[0], top = men.find((m) => led.has(m.espn)); if (top && next) out[0]!.nums = [plus(top.epm[0]), plus(next.epm[0]), nm(next)];
  // few points, and still one of the 25 best: his defense does it
  tell("quiet", (m) => m.pts !== null && r0(m.pts) <= 13 && (m.pct ?? 100) < 50 && m.place[0] <= 25 && m.place[2] <= 10, (m) => m.place[0], (m) => `${nm(m)} is a star without scoring much`, (m) => {
    const up = men.filter((x) => x.place[2] < m.place[2]); return `${r0(m.pts!)} points a game, but ${ord(m.place[0])} overall. ${m.place[2] === 1 ? "Nobody is better on defense" : m.place[2] === 2 && up.length === 1 ? `Only ${nm(up[0]!)} is better on defense` : `He’s ${ord(m.place[2])} on defense`}`; });
  const kid = (m: Known) => m.age !== null && m.age <= 21;
  tell("young", (m) => kid(m) && m.place[0] <= 25, (m) => m.place[0], (m) => `${nm(m)} is already top ${m.place[0] <= 10 ? "ten" : "25"} at ${m.age}`, (m) => {
    const n = men.filter((x) => x !== m && kid(x) && x.place[0] >= m.place[0]).sort((a, b) => a.place[0] - b.place[0])[0]; return `${ord(m.place[0])} overall${n ? `. The next best player 21 or younger is ${nm(n)}, ${ord(n.place[0])}` : ""}`; });
  tell("points", (m) => (m.pts ?? 0) >= 20 && m.place[0] > of * 0.75, (m) => -m.place[0], (m) => `${own(nm(m))} ${r0(m.pts!)} points a game don’t tell the whole story`, (m) => `He’s ${ord(m.place[0])} of ${of} overall, and ${ord(m.place[2])} on defense${m.rookie ? ". He’s a rookie, so it’s early" : ""}`);
  return out;
}

const lead = (s: BestStory): string => {
  const c = heroColors(s.team), him = standing(s.pid, c.jersey, 190), [his, next, who] = s.nums ?? ["", "", ""];
  return `<a class="ld${him ? "" : " no"}" href="${playerHref(s.espn)}" style="background:${c.back};color:${c.ink}"><b class="lh">${typo(s.title)}</b><span class="lt">${his ? `<span class="ln"><span><b class="bg">${his}</b><small>points he adds over a whole game</small></span><span><b>${next}</b><small>${typo(who)}, who is next</small></span></span>` : ""}<small>${s.under}.</small></span>${him ? `<span class="lp">${him}</span>` : ""}</a>`;
};
const row = (s: BestStory): string => `<a class="sr" href="${playerHref(s.espn)}"><span class="fc">${poster({ pid: s.pid, team: s.team }, 56, true, true)}</span><span><b>${typo(s.title)}</b><small>${typo(s.under)}</small></span></a>`;
export const bestStories = (l: BestStory[]): string => l.map((s) => (s.lesson === "best" ? lead(s) : row(s))).join("");
