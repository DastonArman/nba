/**
 * The few main things to know about a player or a team, in words, for the top of his or its page. Deanna's ask through Daston, Dec 30 2026: "do more interpretation and insights straight up... so the top has the
 * insights to tell Deanna (or any viewer) the few main things to know about a player or team based on all our data", "doing the work for the viewer instead of making them read a ton of numbers".
 *
 * Rules, never a model. A title says what he does in a fan's words, and the line under it holds the one or two numbers it rests on. The first says what he is, the rest what sets him apart, at most one of them bad.
 * Two of one `family` never stand together, so the three don't say the same thing three ways.
 *
 * WHAT MAY BE SAID (measured Dec 30 2026 on the 197 regulars of both 2025-26 and 2026-27): someone in the league's top tenth last season is still in its top 30% this season 9 times in 10 or more for points, assists,
 * rebounds, threes taken, free throws, load, shots he makes himself, steals and blocks. For 3P% it is 1 in 2, for FG% at the rim and other twos about 6 in 10: so shooting well or badly is said only when BOTH seasons say it.
 * A change since last season needs `REAL` in src/changed.ts, a change without a teammate `isReal` in src/pairs.ts. Never a hot or cold stretch: a verdict on ten games failed its test (Dec 29 2026).
 */
import { REAL } from "./changed";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { isReal, matesOf, readPairs, seasonBefore, shotsAround, type Beside, type Help } from "./pairs";
import { readRim, type RimMan } from "./rim";
import { teamNick } from "./rows";
import { shortNames } from "./shortnames";
import { esc } from "./ui";
import { MARKS_V, rateOf, type MarkKey, type SeasonMarks, type TeamKey, type TeamMarks } from "../stats/src/seasonmarks";

export interface Insight { /** which rule */ key: string; family: string; good: boolean; /** how much it matters, to choose by */ w: number; title: string; under: string }
export interface Him { pid: number; pos: string; age: number | null; now: SeasonMarks; was: SeasonMarks | null; /** last season's team when he has moved since */ from: string; /** shares of his own shots, 0 to 100 */ mix: { rim: number; three: number } | null; mates: Beside[]; help: Help | null; rim: { man: RimMan } | null; short: (name: string) => string }

const r0 = Math.round, WORDS = ["Nobody", "Only one player", "Only two players", "Only three players", "Only four players", "Only five players"];
/** The league this season, to count who does as much. */
export interface League { men: { pid: number; pos: string; m: SeasonMarks }[] }
/** The line over his three places: what he is, from those very places, so the two can't disagree. */
/** A big scorer who ranks low: both sides, or 25 points a game stands over #244 with nothing between them (his pick "1. Say both sides", Dec 31 2026). It explains this season's place, so this season's shooting is enough here. */
export function bothSides(m: Pick<SeasonMarks, "epm" | "regular"> & { s?: SeasonMarks["s"] }): string {
  const E = m.epm, p = m.s?.pts, t = m.s?.ts?.[1]; if (!E || !p || p[1] == null || E.tot.place <= E.of / 2 || p[1] < 75 || p[0] < 14.5) return "";
  const bad = [...(t != null && t <= 33 ? ["misses a lot"] : []), ...(E.def.place > (E.of * 2) / 3 ? ["struggles on defense"] : [])]; return bad.length ? `Scores a lot, but ${bad.join(" and ")}` : "";
}
export function headline(m: Pick<SeasonMarks, "epm" | "regular"> & { s?: SeasonMarks["s"] }, age: number | null): { title: string; good: boolean } | null {
  const E = m.epm; if (!m.regular || !E) return null;
  const both = bothSides(m); if (both) return { title: both, good: false };
  const n = E.tot.place, o = E.off.place, d = E.def.place, of = E.of, now = age != null && age <= 21 ? ` at ${age}` : age != null && age >= 36 ? `, still, at ${age}` : "", good = (title: string) => ({ title, good: true });
  const among = (x: string) => good(`One of the ${x} best players in the league${now}`);
  if (n === 1) return good(`The best player in the league${now}`); if (n <= 25) return among(n <= 5 ? "five" : n <= 10 ? "ten" : "25");
  if (o <= 50 && d > (of * 2) / 3) return good("Helps on offense, gives some back on defense"); if (d <= 40 && o > of / 2) return good("He’s on the floor for his defense"); if (o <= 60 && d <= 60) return good("Good at both ends");
  if (n <= 75) return among(n <= 50 ? "50" : "75"); if (n > of - 40) return { title: age != null && age <= 21 ? `Still learning at ${age}` : "A rough season so far", good: false };
  // the bottom third is never "about average": Jalen Green stood under those words at #216 and #212 (Dec 31 2026)
  if (n > (of * 2) / 3 && Math.abs(d - o) < 60) return { title: `Below average ${o > (of * 2) / 3 && d <= of * 0.65 ? "on offense" : d > (of * 2) / 3 && o <= of * 0.65 ? "on defense" : "at both ends"}`, good: false };
  return good(d - o >= 60 ? "Helps more on offense than on defense" : o - d >= 60 ? "Helps more on defense than on offense" : "About average at both ends");
}
export function playerInsights(h: Him, L: League): Insight[] {
  const m = h.now; if (!m.regular || !m.epm) return [];
  const p = (k: MarkKey) => m.s[k]?.[1] ?? null, hi = (k: MarkKey, x: number) => (p(k) ?? -1) >= x, lo = (k: MarkKey, x: number) => (p(k) ?? 101) <= x, was = (k: MarkKey) => h.was?.regular ? h.was.s[k]?.[1] ?? null : null, v = (k: MarkKey) => m.s[k]![0], rate = (k: MarkKey) => rateOf(k, m.s[k]!)!;
  const place = (k: MarkKey, among = L.men) => 1 + among.filter((x) => x.pid !== h.pid && x.m.s[k]?.[1] != null && (rateOf(k, x.m.s[k]!) ?? -1) > rate(k)).length;
  /** How many regulars are at least as good at all of these. */
  const asGood = (...ks: MarkKey[]) => L.men.filter((x) => x.pid !== h.pid && ks.every((k) => x.m.s[k]?.[1] != null && (k === "tov" ? (rateOf(k, x.m.s[k]!) ?? 999) <= rate(k) : (rateOf(k, x.m.s[k]!) ?? -1) >= rate(k)))).length;
  const few = (n: number, does: string, do_: string) => `${WORDS[n]} ${n === 1 ? does : n ? do_ : does}`;
  const big = h.pos === "C" || (hi("blk", 85) && hi("dreb", 85)), guard = h.pos === "G", out: Insight[] = [], say = (key: string, family: string, good: boolean, w: number, title: string, under: string) => out.push({ key, family, good, w, title, under });

  const top = headline(m, h.age); if (top) say("level", "level", top.good, 200, top.title, "");
  // 2. his job on offense
  if (hi("load", 95)) say("engine", "role", true, 100 + p("load")! - 95, "The offense runs through him", `Part of ${r0(v("load"))}% of his team’s plays when he’s on the floor, #${place("load")} in the league`);
  else if (lo("load", 12) && !big) say("offball", "role", true, 55, "He rarely has the ball", `Part of ${r0(v("load"))}% of his team’s plays when he’s on the floor. A star is near 55%`);
  const mx = h.mix;
  if (mx && mx.three >= 65) say("allthree", "shots", true, 62 + (mx.three - 65) / 2, "Almost everything he shoots is a three", `${r0(mx.three)}% of his shots`);
  else if (mx && mx.rim >= 60 && !hi("pts", 85)) say("allrim", "shots", true, 58 + (mx.rim - 60) / 3, "He scores right at the basket", `${r0(mx.rim)}% of his shots are at the rim`);
  if (hi("self", 90) && hi("pts", 60)) say("self", "shots", true, 72 + p("self")! - 90, "He makes his own shots", `${r0(v("self"))}% of his baskets’ points come without a pass, #${place("self")} in the league`);
  else if (lo("self", 12) && hi("pts", 60)) say("fed", "shots", true, 60, "He scores off other people’s passes", `Only ${r0(v("self"))}% of his baskets’ points are ones he made himself`);

  // 3. what sets him apart: two things few do together
  const pair = (key: string, family: string, w: number, ks: [MarkKey, MarkKey], min: [number, number], title: string, does: string, do_: string) => { if (!hi(ks[0], min[0]) || !hi(ks[1], min[1])) return; const n = asGood(...ks); if (n <= 5) say(key, family, true, w + 3 * (5 - n), title, few(n, does, do_)); };
  if ((was("ts") ?? 0) >= 60) pair("scoreeff", "score", 90, ["pts", "ts"], [80, 70], "Scores a lot without wasting shots", "scores this much on better shooting", "score this much on better shooting");
  pair("safe", "ball", 84, ["load", "tov"], [75, 75], "Runs the offense and rarely loses the ball", "does this much with fewer turnovers", "do this much with fewer turnovers");
  if (big && hi("ast", 75)) { const C = L.men.filter((x) => x.pos === "C"), n = place("ast", C); if (n <= 6) say("bigpass", "pass", true, 92 - n, "He passes like a guard", `${v("ast").toFixed(0)} assists a game, ${n === 1 ? "the best rate of any center" : `the #${n} rate among centers`}`); }
  if (guard && hi("reb", 60)) { const G = L.men.filter((x) => x.pos === "G"), n = place("reb", G); if (n <= 6) say("guardreb", "reb", true, 84 - n, "He rebounds like a big man", `${v("reb").toFixed(0)} a game, ${n === 1 ? "the best rate of any guard" : `the #${n} rate among guards`}`); }
  if (hi("stl", 80) && hi("blk", 80)) { const n = asGood("stl", "blk"); if (n <= 8) say("stocks", "def", true, 80 - n, "Steals it and blocks it", `${v("stl").toFixed(1)} steals and ${v("blk").toFixed(1)} blocks a game${n <= 5 ? `. ${few(n, "does more of both", "do more of both")}` : ""}`); }

  // 4. one thing he is among the very best at
  const best = (key: string, family: string, k: MarkKey, w: number, title: string, under: (n: number) => string, last = 8) => { if (!hi(k, 90)) return; const n = place(k); if (n <= last) say(key, family, true, w + (last - n), title, under(n)); };
  best("scorer", "score", "pts", 82, "One of the league’s top scorers", (n) => `${r0(v("pts"))} points a game, the #${n} rate in the league`);
  if (!big) best("passer", "pass", "ast", 80, "One of the league’s best at setting up teammates", (n) => `${v("ast").toFixed(0)} assists a game, the #${n} rate in the league`);
  best("line", "line", "fta", 74, "Lives at the free throw line", (n) => `${r0(v("fta"))} free throws a game, the #${n} rate in the league`);
  best("steals", "def", "stl", 73, "Takes the ball away", (n) => `${v("stl").toFixed(1)} steals a game, the #${n} rate in the league`);
  best("board", "reb", "oreb", 70, "Gets his team extra shots", (n) => `${v("oreb").toFixed(1)} offensive rebounds a game, the #${n} rate in the league`);
  best("reb", "reb", "reb", 68, "One of the league’s best rebounders", (n) => `${r0(v("reb"))} a game, the #${n} rate in the league`);
  if (!h.rim) best("blocks", "def", "blk", 72, "Blocks a lot of shots", (n) => `${v("blk").toFixed(1)} a game, the #${n} rate in the league`);
  best("volume", "shots", "tpa", 66, "Shoots threes all night", (n) => `${r0(v("tpa"))} tries a game, the #${n} rate in the league`, 12);

  // what he is good at, for a man with nothing rarer to say: the league's top fifth, only in things that last from one season to the next
  const good = (key: string, family: string, k: MarkKey, title: string, unit: string, dec = 0) => { if (hi(k, 80)) say(key, family, true, 30 + p(k)! / 5, title, `${v(k).toFixed(dec)} ${unit} a game, a better rate than ${p(k)}% of the league`); };
  good("g-pts", "score", "pts", "A good scorer for his minutes", "points"); good("g-ast", "pass", "ast", "A good passer", "assists"); good("g-stl", "def", "stl", "Takes the ball away", "steals", 1); if (!h.rim) good("g-blk", "def", "blk", "Blocks shots", "blocks", 1);
  good("g-oreb", "reb", "oreb", "Gets his team extra shots", "offensive rebounds", 1); good("g-reb", "reb", "reb", "A strong rebounder", "rebounds"); good("g-fta", "line", "fta", "Gets to the free throw line", "free throws", 1); good("g-tpa", "shots", "tpa", "Shoots a lot of threes", "three-point tries", 1);
  if (hi("tov", 80) && hi("load", 35)) say("g-tov", "ball", true, 45, "Rarely loses the ball", `${rate("tov").toFixed(0)}% of the plays he runs end in a turnover, fewer than ${p("tov")}% of the league`);

  // 5. shooting, only when two seasons agree
  if (hi("tp", 75) && (was("tp") ?? 0) >= 75) say("shooter", "three", true, 76 + (hi("tpa", 60) ? 8 : 0), "You can’t leave him open", `${r0(v("tp"))}% on threes, ${r0(h.was!.s.tp![0])}% last season. Average is about 36%`);
  if (lo("tp", 25) && (was("tp") ?? 100) <= 25) say("cold", "three", false, 74 + (hi("tpa", 50) ? 8 : 0), "His three isn’t falling, again", `${r0(v("tp"))}% this season, ${r0(h.was!.s.tp![0])}% last season. Average is about 36%`);
  if (hi("pts", 65) && lo("ts", 25) && (was("ts") ?? 100) <= 30) say("waste", "score", false, 78, "Needs a lot of shots to score", `${v("ts").toFixed(0)}% true shooting, ${h.was!.s.ts![0].toFixed(0)}% last season. Average is about 58%`);
  if (lo("ft", 10) && hi("fta", 50) && (was("ft") ?? 100) <= 25) say("ft", "line", false, 70, "Misses his free throws", `${r0(v("ft"))}%, ${r0(h.was!.s.ft![0])}% last season`);
  if (hi("load", 60) && lo("tov", 12)) say("loose", "ball", false, 72, "Loses the ball too often", `${rate("tov").toFixed(0)}% of the plays he runs end in a turnover, more than ${100 - p("tov")!}% of the league`);
  const low = (key: string, family: string, k: MarkKey, title: string, unit: string) => { if (lo(k, 10)) say(key, family, false, 34, title, `${v(k).toFixed(1)} ${unit} a game, a lower rate than ${100 - p(k)!}% of the league`); };
  if (guard) low("l-ast", "pass", "ast", "Doesn’t pass much for a guard", "assists"); low("l-fta", "line", "fta", "Rarely gets to the free throw line", "free throws"); if (!guard) low("l-reb", "reb", "reb", "Doesn’t rebound much for his size", "rebounds");
  if (big && lo("reb", 30)) say("softreb", "reb", false, 60, "Doesn’t rebound much for a center", `${r0(v("reb"))} a game`);

  // 6. new this season
  const y = h.was; if (y?.regular && m.gp >= 15) {
    const by = (k: "pts" | "load" | "made") => (k === "load" ? v(k) - y.s[k]![0] : (rateOf(k, m.s[k]!) ?? NaN) - (rateOf(k, y.s[k]!) ?? NaN)), then = h.from ? `last season with the ${h.from}` : "last season", R = REAL;
    // the change is judged on his rate, the line shows his average a game: when the two don't move together his minutes are said too, or "much more" stands over 13 points a game, 14 last season (Tre Jones, Dec 29 2026: 22 per 75 possessions for 18)
    const mins = m.s.min && y.s.min ? [r0(m.s.min[0]), r0(y.s.min[0])] : null, said = (now: number, was: number, d: number) => (mins && (now - was) * d < 2 * Math.abs(d) ? `${now} points in ${mins[0]} minutes a game, ${was} in ${mins[1]} ${then}` : `${now} points a game, ${was} ${then}`);
    if (Math.abs(by("pts")) >= R.pts) say(by("pts") > 0 ? "up" : "down", "new", by("pts") > 0, 86 + Math.abs(by("pts")) - R.pts, by("pts") > 0 ? "Scoring much more than last season" : "Scoring much less than last season", said(r0(v("pts")), r0(y.s.pts![0]), by("pts")));
    else if (Math.abs(by("load")) >= R.load * 1.25) say(by("load") > 0 ? "bigger" : "smaller", "new", true, 82 + Math.abs(by("load")) - R.load, by("load") > 0 ? "Has a much bigger role this season" : "Has a smaller role this season", `Part of ${r0(v("load"))}% of his team’s plays, ${r0(y.s.load![0])}% ${then}`);
  }
  // 7. with and without
  for (const b of h.mates) for (const [k, noun] of [["pts", "points"], ["ast", "assists"]] as const) if (isReal(b.me, k)) { const c = b.me.off[k] - b.me.on[k], s = h.short(b.mate.name); say(`mate-${k}-${c > 0 ? "up" : "down"}`, "mate", c > 0, 80 + Math.abs(c) * (k === "ast" ? 2 : 1), k === "pts" ? (c > 0 ? `Takes over when ${s} sits` : `Scores less without ${s}`) : c > 0 ? `Becomes the passer without ${s}` : `Passes less without ${s}`, `A rate of ${r0(b.me.off[k])} ${noun} a game without ${s} on the floor, ${r0(b.me.on[k])} with him`); }
  const f = h.help; if (f && Math.abs(f.on[2] - f.off[2]) >= 5) say(f.on[2] > f.off[2] ? "help" : "crowd", "mate", f.on[2] > f.off[2], 78 + Math.abs(f.on[2] - f.off[2]) / 2, f.on[2] > f.off[2] ? "Gets his teammates more threes" : "His teammates get fewer threes with him", `${r0(f.on[2])}% of their shots with him on the floor, ${r0(f.off[2])}% without him`);
  // 8. a center at the rim
  if (h.rim) { const R = h.rim.man, c = R.on.pts - R.off.pts, u = `Opponents score ${r0(R.on.pts)} points at the rim per 100 possessions with him, ${r0(R.off.pts)} without him`; if (c <= -4) say("rim", "def", true, 90 - R.place.pts, "Shuts down the rim", u); else if (c >= 2.5) say("norim", "def", false, 76 + c, "Teams score at the rim on him", u); }
  return choose(out);
}
/** What he is first, then the biggest, one of a family and one bad thing at most. */
export function choose(all: Insight[], most = 4): Insight[] {
  const s = [...all].sort((a, b) => b.w - a.w), got: Insight[] = [], first = s.find((x) => x.family === "level"); if (first) got.push(first);
  for (const x of s) { if (got.length >= most) break; if (got.some((g) => g.family === x.family) || (!x.good && got.some((g) => !g.good))) continue; got.push(x); }
  return got;
}

export interface Club { /** the page has "How they play" (src/styles.ts), so habits aren't said here too */ plays?: boolean; now: TeamMarks; was: TeamMarks | null; rank: { place: number; byRecord: number; moved: number | null; off?: number | null; def?: number | null } | null; fast: { off: number; def: number } | null; half: { off: number; def: number } | null }
const nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
/** Both ends by name, the better one first; one phrase when they are alike. */
const endsSaid = (o: number, d: number) => { const w = (p: number) => (p <= 12 ? "good" : p <= 18 ? "average" : "below average"), up = (x: string) => x[0]!.toUpperCase() + x.slice(1), O = w(o), D = w(d); return O === D ? `${up(O)} at both ends` : o < d ? `${up(O)} offense, ${D} defense` : `${up(D)} defense, ${O} offense`; };
/** Places in a league of 30. Top or bottom third at least before anything is said; a year's change needs 10 places, because half of all teams move 5. */
export function teamInsights(c: Club): Insight[] {
  const m = c.now, out: Insight[] = [], /** the places printed on the page, where it prints them */ at = (k: TeamKey) => (k === "off" || k === "def" ? c.rank?.[k] : null) ?? m.s[k]?.[1] ?? 15, n = (k: TeamKey) => m.s[k]?.[0] ?? NaN, say = (key: string, family: string, good: boolean, w: number, title: string, under: string) => out.push({ key, family, good, w, title, under });
  const o = at("off"), d = at("def"), r = c.rank, low = (k: TeamKey) => at(k) >= 24, high = (k: TeamKey) => at(k) <= 6;
  // what kind of team it is
  if (o <= 8 && d <= 8) say("both", "level", true, 200, "Great at both ends", "");
  else if (o >= 22 && d >= 22) say("neither", "level", false, 200, "Struggling at both ends", "");
  else if (o <= 12 && d <= 12) say("good", "level", true, 200, "Good at both ends", "");
  // #13 to #18 is average and is called that (his pick, Dec 31 2026: "Yes, name both ends"): "Good at both ends" stood over the Pistons’ #14 offense
  else if (o <= 15 && d <= 15 && Math.min(o, d) <= 12) say("one", "level", true, 200, endsSaid(o, d), "");
  else if (o - d >= 8) say("def", "level", true, 200, d <= 10 && (r?.byRecord ?? 30) <= 15 ? "They win with defense" : "The defense is ahead of the offense", "");
  else if (d - o >= 8) say("off", "level", true, 200, o <= 10 && (r?.byRecord ?? 30) <= 15 ? "They win with offense" : "The offense is ahead of the defense", "");
  else say("even", "level", true, 200, endsSaid(o, d), "");
  // is the record telling the truth
  if (r && Math.abs(r.place - r.byRecord) >= 5) { const worse = r.place > r.byRecord; say("record", "record", !worse, 120 + Math.abs(r.place - r.byRecord), worse ? "Not as good as their record" : "Better than their record", `${nth(r.byRecord)} by wins and losses, ${nth(r.place)} by how they’ve played`); }
  if (r?.moved != null && Math.abs(r.moved) >= 3) say("moved", "moved", r.moved > 0, 95 + 4 * Math.abs(r.moved), r.moved > 0 ? "Getting better" : "Slipping", `${r0(Math.abs(r.moved))} points a game ${r.moved > 0 ? "better" : "worse"} than four weeks ago`);
  // since last season
  if (c.was) { const x = (["off", "def"] as const).map((k) => [k, (c.was!.s[k]?.[1] ?? 15) - at(k)] as const).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]!; if (Math.abs(x[1]) >= 12) say("year", "year", x[1] > 0, 80 + Math.abs(x[1]), `The ${x[0] === "off" ? "offense" : "defense"} is much ${x[1] > 0 ? "better" : "worse"} than last season`, `${nth(at(x[0]))}, ${nth(c.was!.s[x[0]]![1])} last season`); }
  // why: shots they get against shots they make
  const why = (k: string, w: number, good: boolean, title: string, under: string, fam = k) => say(k, fam, good, w, title, under);
  if (high("shots100") && low("ts")) why("volume", 118, true, "They get by on extra shots, not good shooting", `${nth(at("shots100"))} in shots per 100 possessions, ${nth(at("ts"))} in true shooting`, "shoot");
  else if (high("ts") && low("shots100")) why("accuracy", 112, true, "They shoot well but give away shots", `${nth(at("ts"))} in true shooting, ${nth(at("shots100"))} in shots per 100 possessions`, "shoot");
  else if (at("ts") <= 3) why("make", 100, true, "One of the best shooting teams", `${n("ts").toFixed(0)}% true shooting, ${nth(at("ts"))} in the league`, "shoot"); else if (at("ts") >= 28) why("miss", 100, false, "They can’t shoot", `${n("ts").toFixed(0)}% true shooting, ${nth(at("ts"))} in the league`, "shoot");
  const ends: [TeamKey, string, string, string, string, string][] = [
    ["tov", "ball", "They take care of the ball", "They give the ball away", "{n}% of their plays end in a turnover, {p}", "ball"], ["oreb", "oreb", "They get second chances", "They rarely get second chances", "{n}% of their own misses rebounded, {p}", "reb"],
    ["dreb", "dreb", "They finish defensive stops", "They give up second chances", "{n}% of opponents’ misses rebounded, {p}", "reb"], ["otov", "steal", "They force turnovers", "They don’t force turnovers", "{n}% of opponents’ plays end in a turnover, {p}", "ball2"],
    ["ots", "contest", "Opponents shoot badly against them", "Opponents shoot well against them", "{n}% true shooting allowed, {p}", "shootd"], ["oftr", "foul", "They defend without fouling", "They foul too much", "{n} opponent free throws per 100 shots, {p}", "foul"],
    ["ftr", "line", "They get to the line", "They rarely get to the line", "{n} free throws per 100 shots, {p}", "line"], ["ast", "pass", "The ball moves", "Lots of one on one", "{n}% of their baskets’ points come off a pass, {p}", "pass"]];
  for (const [k, key, good, bad, u, fam] of ends) { if (c.plays && k !== "ots") continue; const p = at(k), t = (x: string) => x.replace("{n}", String(r0(n(k)))).replace("{p}", `${nth(p)} in the league`); if (p <= 4) say(key, fam, true, 92 - 3 * p, good, t(u)); else if (p >= 27) say(`${key}-no`, fam, false, 92 - 3 * (31 - p), bad, t(u)); }
  if (c.fast) { if (c.fast.off <= 3 && !c.plays) say("fast", "fast", true, 84 - c.fast.off, "Dangerous on the fast break", `${nth(c.fast.off)} in fast break points`); if (c.fast.def >= 28) say("slowback", "fast", false, 78, "They don’t get back on defense", `${nth(c.fast.def)} at stopping fast breaks`); }
  if (c.half && o <= 15 && c.half.off >= 22) say("halfbad", "half", false, 90, "The offense stalls in the half court", `${nth(c.half.off)} there, ${nth(o)} overall`);
  // best first within good and bad: what he should know is one real strength and one real problem beside what kind of team it is
  const s = out.sort((a, b) => b.w - a.w), got = s.filter((x) => x.family === "level").slice(0, 1);
  const add = (f: (x: Insight) => boolean) => { const x = s.find((x) => !got.includes(x) && !got.some((g) => g.family === x.family) && f(x)); if (x && got.length < 4) got.push(x); };
  add((x) => ["record", "moved", "year"].includes(x.family)); add((x) => x.good); add((x) => !x.good); if (got.length < 4) add(() => true); return got;
}

const KEY = "insights:latest";
/** Raise when a player's rule or its words change. */
export const INSIGHTS_V = 4;
export type Know = [title: string, under: string];
/** Whole years, today. */
export const yearsOld = (born: string | null | undefined, now: Date): number | null => { const t = Date.parse(born ?? ""); return Number.isFinite(t) ? Math.floor((now.getTime() - t) / 31557600_000) : null; };
/** Cron: twice an hour, after the pairs and the rim, and only when a number behind the lines has changed or somebody has changed teams. The line over his places isn't saved: the page works it out from the places it prints. */
export async function insightsTick(env: Env, now = new Date()): Promise<"" | "built"> {
  const db = env.STATS_DB; if (!db || now.getUTCMinutes() % 30 !== 19) return ""; const season = seasonOf(now), before = seasonBefore(season);
  const [from, had, P, pairs, rim] = await Promise.all([db.prepare("SELECT season, made_from f FROM season_marks WHERE season IN (?,?) AND player_id = 0 AND made_from LIKE ? ORDER BY season DESC").bind(season, before, `${MARKS_V}/%`).all<{ season: string; f: string }>(),
    env.DB.prepare("SELECT json_extract(value,'$.sig') s FROM kb_report WHERE key = ?").bind(KEY).first<{ s: string }>(),
    db.prepare("SELECT p.player_id pid, p.espn_id espn, p.name, p.position pos, p.birth_date born, p.team_espn_id team FROM players p WHERE p.active = 1 AND p.espn_id IS NOT NULL AND p.team_espn_id IS NOT NULL ORDER BY p.player_id").all<{ pid: number; espn: string; name: string; pos: string | null; born: string | null; team: string }>(), readPairs(env, now), readRim(env, now)]);
  if (from.results[0]?.season !== season) return "";
  const sig = `${INSIGHTS_V}:${from.results.map((r) => r.f).join(":")}:${pairs?.sig ?? ""}:${rim?.sig ?? ""}:${P.results.reduce((h, p) => (Math.imul(h, 31) + p.pid * 101 + +p.team) | 0, 7)}`; if (had?.s === sig) return "";
  const [M, T, S] = await Promise.all([db.prepare("SELECT player_id pid, season, data FROM season_marks WHERE season IN (?,?) AND player_id > 0 AND json_extract(data,'$.regular') = 1").bind(season, before).all<{ pid: number; season: string; data: string }>(),
    db.prepare("SELECT p.player_id pid, t.espn_id team, t.name club FROM player_teams p JOIN teams t ON t.team_id = p.team_id WHERE p.season = ? ORDER BY p.minutes").bind(before).all<{ pid: number; team: string; club: string }>(),
    db.prepare("SELECT entity_id pid, COALESCE(json_extract(vals,'$.AtRimFGA'),0) rim, COALESCE(json_extract(vals,'$.FG3A'),0) three, COALESCE(json_extract(vals,'$.FG2A'),0) two FROM stat_latest WHERE source='pbpstats' AND dataset='totals' AND split='player' AND phase='regular' AND entity_kind='player' AND season = ?").bind(season).all<{ pid: number; rim: number; three: number; two: number }>()]);
  const here = new Map<number, SeasonMarks>(), then = new Map<number, SeasonMarks>(); for (const r of M.results) (r.season === season ? here : then).set(r.pid, JSON.parse(r.data));
  const old = new Map(T.results.map((r) => [r.pid, r])), shots = new Map(S.results.map((r) => [r.pid, r])), men = P.results.filter((p) => here.has(p.pid)), called = shortNames(P.results.map((p) => p.name)), L: League = { men: men.map((p) => ({ pid: p.pid, pos: p.pos ?? "", m: here.get(p.pid)! })) };
  if (!men.length) return "";
  const lines = Object.fromEntries(men.map((p) => { const o = old.get(p.pid), x = shots.get(p.pid), n = x ? x.two + x.three : 0, r = rim?.men.find((y) => y.espn === String(p.espn)), team = String(p.team), espn = String(p.espn);
    const got = playerInsights({ pid: p.pid, pos: p.pos ?? "", age: yearsOld(p.born, now), now: here.get(p.pid)!, was: then.get(p.pid) ?? null, from: o && String(o.team) !== team ? teamNick(o.club) : "", mix: x && n ? { rim: (100 * x.rim) / n, three: (100 * x.three) / n } : null, mates: pairs ? matesOf(pairs, espn, team) : [], help: pairs ? shotsAround(pairs, espn, team) : null, rim: r ? { man: r } : null, short: (name) => called.get(name) ?? name }, L);
    return [espn, { team, l: got.filter((i) => i.family !== "level").map((i): Know => [i.title, i.under]) }]; }));
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify({ v: INSIGHTS_V, sig, season, men: lines })).run(); return "built";
}
/** One man's lines; none while he has just changed teams, until the next run. */
export async function readLines(env: Env, espn: string, team: string | null, now = new Date()): Promise<Know[]> {
  const r = await env.DB.prepare("SELECT json_extract(value,'$.v') v, json_extract(value,'$.season') season, json_extract(value, '$.men.\"' || ?2 || '\"') m FROM kb_report WHERE key = ?1").bind(KEY, espn).first<{ v: number; season: string; m: string | null }>(), m = r?.m && r.v === INSIGHTS_V && r.season === seasonOf(now) ? (JSON.parse(r.m) as { team: string; l: Know[] }) : null;
  return m && m.team === team ? m.l : [];
}

/** His pick "1. Headline over the ranks", Dec 30 2026: the line stands over the three places, the others come under them. */
export const overPlaces = (title: string): string => (title ? `<h2 class="ih">${esc(title)}</h2>` : "");
export const linesHtml = (l: Know[]): string => (l.length ? `<ul class="in">${l.map(([t, u]) => `<li><b>${esc(t)}</b><span>${esc(u)}</span></li>`).join("")}</ul>` : "");
export const LINES_CSS = `.ih{font-size:22px;font-weight:800;line-height:1.2;letter-spacing:-.02em;margin:22px 0 14px;text-wrap:balance}.in{list-style:none;margin:22px 0;padding:0}.in li{border-top:1px solid var(--line);padding:12px 0}.in li:last-child{border-bottom:1px solid var(--line)}.in b{display:block;font-size:18px;line-height:1.25;font-weight:700}.in span{display:block;font-size:14px;line-height:1.4;color:var(--mut);margin-top:3px}`;
