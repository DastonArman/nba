/**
 * What the team rankings come to: who is ahead, whose record misleads, whom injuries hide, who has climbed, who is good at one end only. On top of /stats/teams (Daston's pick "1. Poster and faces", Dec 31 2026).
 * Rules, never a model, and nothing is worked out here: places and points are the saved rankings' and `readNow`'s, so a story can't disagree with the lists under it. No team is in two stories, and a story with nobody in it is left out.
 * His experts look at the same things: Nate Duncan reads a team by net rating, both ends and what the shooting did to it; Kirk Goldsberry and Jason Timpf set the 76ers' record beside their numbers.
 * A rating is good to about 2 points either way, so a gap under half a point is a tie, and a climb needs 2 points.
 */
import type { LeagueRow } from "./chapters";
import { teamHref } from "./links";
import { ord, type RankedTeam, type Rankings } from "./rankings";
import type { Stars } from "./stars";
import type { TeamsNow } from "./teamsnow";
import type { TopStory } from "./topstories";
import { shortNames } from "./shortnames";

/** How far a record has to be from how a team has played, in places; how far it climbs once healthy; points in four weeks; places between its two ends. */
export const REACH = { record: 6, healthy: 5, moved: 2, ends: 15 } as const;
const signed = (n: number) => { const r = Math.round(n); return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : "0"; };

export function rankStories(d: Rankings, now: TeamsNow | null, stars: Stars["teams"], idOf: Map<string, string>, league: LeagueRow[] = [], /** the misleading records page's first team (src/recordspage.ts); left out, the record is compared by places */ misled: Pick<TopStory, "title" | "under"> & { abbr: string } | null = null): TopStory[] {
  const T = d.teams; if (T.length !== 30) return []; const out: TopStory[] = [], led = new Set<string>(), face = (t: RankedTeam) => stars[idOf.get(t.abbr) ?? ""]?.[0]?.pid ?? 0;
  const add = (lesson: string, t: RankedTeam, s: Pick<TopStory, "title" | "under"> & Partial<TopStory>) => { led.add(t.abbr); out.push({ lesson, href: teamHref(t.abbr), pid: face(t), team: idOf.get(t.abbr) ?? "", ...s }); };
  const first = (l: RankedTeam[], fits: (t: RankedTeam) => boolean, by: (t: RankedTeam) => number) => l.filter((t) => !led.has(t.abbr) && idOf.has(t.abbr) && fits(t)).sort((a, b) => by(b) - by(a))[0];

  // 1. who is ahead
  const [a, b, c] = T, both = T.filter((t) => t.off !== null && t.def !== null && t.off <= 5 && t.def <= 5), pair = a.rating - b.rating < 1.5 && b.rating - c.rating >= 1.5, off = a.off !== null && a.def !== null ? `${ord(a.off)} on offense, ${ord(a.def)} on defense.` : "";
  const nums = { cap: "Points better than an average team", rows: [[a.name, signed(a.rating), true], [b.name, signed(b.rating), pair || a.rating - b.rating < 0.5]] as [string, string, boolean][] };
  const only = pair && both.length === 2 && both.includes(a) && both.includes(b) ? "Only these two are top five on both offense and defense." : !pair && both.length === 1 && both[0] === a ? "The only team in the top five on both offense and defense." : off;
  const next = pair ? `Next best: the ${c.name} at ${signed(c.rating)}.` : "";
  if (pair) led.add(b.abbr);
  add("best", a, { title: pair ? `The ${a.name} and ${b.name} are a step ahead` : a.rating - b.rating >= 1.5 ? `The ${a.name} are a step ahead of everyone` : a.rating - b.rating < 0.5 ? `The ${a.name} and ${b.name} are neck and neck` : `The ${a.name} have been the best team`, under: [only, next].filter(Boolean).join(" "), nums });

  // 2. a record that misleads: the page about it says whose, so the two can't disagree; before it has numbers, whichever way is further off in places
  const gap = (t: RankedTeam) => t.place - t.byRecord, tied = (t: RankedTeam) => T.filter((u) => u.byRecord === t.byRecord).length > 1;
  const m = misled ? first(T, (t) => t.abbr === misled.abbr, () => 0) : first(T, (t) => Math.abs(gap(t)) >= REACH.record, (t) => Math.abs(gap(t)) - t.place / 100);
  if (m && misled) add("record", m, { title: misled.title, under: misled.under, href: "/stats/records" });
  else if (m) add("record", m, { title: `The ${m.name} are${gap(m) > 0 ? "n’t as good as" : " better than"} their record`, under: `${tied(m) ? "Tied for" : "They have"} the ${m.byRecord === 1 ? "" : `${ord(m.byRecord)} `}best record, but ${gap(m) > 0 ? "only " : ""}${ord(m.place)} in point margin once you count who they played.` });

  // 3. hidden by injuries: the best healthy team among those that would climb far
  if (now?.teams.length === 30) {
    const F = new Map(now.teams.map((t) => [t.abbr, t])), full = (t: RankedTeam) => F.get(t.abbr)?.full ?? -99, spot = (t: RankedTeam) => 1 + T.filter((u) => full(u) > full(t)).length, h = first(T, (t) => t.place - spot(t) >= REACH.healthy && spot(t) <= 10, full);
    if (h) { const men = (F.get(h.abbr)!.men ?? []).filter((x) => x.cost >= 0.5).slice(0, 2), short = shortNames(men.map((x) => x.name)), who = men.map((x) => short.get(x.name) ?? x.name); add("healthy", h, { title: `Injuries are hiding the ${h.name}`, under: `${ord(h.place)} in the league so far. With ${who.length ? `${who.join(", ")} and everyone else` : "everyone"} healthy they would be ${Math.abs(full(h) - full(a)) < 1 ? `about as good as the ${a.name}` : ord(spot(h))}.` }); }
  }

  // 4. the biggest climb in four weeks, and whether to believe it
  const was = (t: RankedTeam) => 1 + T.filter((u) => u.rating - (u.moved ?? 0) > t.rating - (t.moved ?? 0)).length, r = first(T, (t) => (t.moved ?? 0) >= REACH.moved && was(t) - t.place >= 3, (t) => t.moved!);
  if (r) { const luck = league.some((x) => x.abbr === r.abbr && x.luck && x.w > x.l && x.a >= (d.since ?? "")); add("climb", r, { title: `The ${r.name} have climbed the most${luck ? ", with a lot of luck" : ""}`, under: `From ${ord(was(r))} to ${ord(r.place)} in four weeks.${luck ? " Most of it was shooting luck." : ""}` }); }

  // 5. one end only
  const e = first(T, (t) => t.off !== null && t.def !== null && Math.abs(t.off - t.def) >= REACH.ends && Math.min(t.off, t.def) <= 10 && Math.max(t.off, t.def) >= 24, (t) => Math.abs(t.off! - t.def!));
  if (e) add("ends", e, { title: e.off! < e.def! ? `The ${e.name} score but can’t defend` : `The ${e.name} defend but can’t score`, under: e.off! < e.def! ? `${ord(e.off!)} on offense, ${ord(e.def!)} on defense.` : `${ord(e.def!)} on defense, ${ord(e.off!)} on offense.` });
  return out;
}
