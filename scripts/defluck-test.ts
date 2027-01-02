/**
 * Defense without opponents' shooting luck (src/defluck.ts): made-up leagues, and the real 30 on Jan 1 2027, games through Dec 31. Run: npm run test:defluck.
 * scripts/fixtures/defluck-jan1.csv: points allowed per 100 and place as the rankings had them, and `their`, points a game opponents scored above what their shots were worth, added up from `shot_luck`; possessions a game through Dec 30.
 */
import fs from "fs";
import { defenseOf, luckRow, luckTitle, luckWhy, type DefIn } from "../src/defluck";
import { recordsOf, type RecordGame } from "../src/records";
let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const league = (f: (i: number) => Partial<DefIn>): DefIn[] => Array.from({ length: 30 }, (_, i) => ({ abbr: `T${i}`, d: 100 + i, pace: 100, their: 0, ...f(i) }));
// the points: a team whose opponents made 3 a game more than they should is 2.9 better than its number (the league's own average goes out first)
const a = defenseOf(league((i) => (i === 19 ? { their: 3 } : {}))).get("T19")!; ok(a.place === 20 && Math.abs(a.pts - 2.9) < 1e-9 && a.fair === 17 && !a.tells, "3 points a game is three places here, too few to say", a);
ok([...defenseOf(league((i) => ({ their: 2 }))).values()].every((x) => x.fair === x.place && Math.abs(x.pts) < 1e-9), "luck every team had is no team's luck");
ok(!defenseOf(league(() => ({})).slice(1)).size && !defenseOf(league((i) => (i ? {} : { their: NaN }))).size && !defenseOf(league((i) => (i ? {} : { pace: 0 }))).size, "a team missing, or a number missing: no places at all");
// both halves of a game's luck are the same luck Misleading records counts
const g = (home: string, away: string, hs: number, as: number, fh: number, fa: number): RecordGame => ({ home, away, final: hs - as, margin: hs - as, fair: fh - fa, above: { home: hs - fh, away: as - fa } });
const games = [g("A", "B", 110, 104, 105, 107), g("B", "A", 99, 120, 105, 116), { home: "A", away: "B", final: 4, margin: 4, fair: null, above: null }], R = recordsOf(games, new Map([["A", 0], ["B", 0]])), of = (t: string) => R.find((x) => x.abbr === t)!;
ok(of("A").their === (-3 - 6) / 3 && of("B").their === (5 + 4) / 3 && of("A").luckPoints === 6 && of("A").their! - of("B").their! === -of("A").luckPoints, "what opponents made, at home and away, and a game nobody judged counts as no luck", R);
// the real league
const L = fs.readFileSync("scripts/fixtures/defluck-jan1.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(",")), D = defenseOf(L.map((r) => ({ abbr: r[0], d: +r[2], pace: +r[9], their: +r[4] })));
ok(L.every((r) => D.get(r[0])!.place === +r[3]), "as played, every team stands where the rankings have it");
const told = [...D].filter(([, x]) => x.tells).map(([t, x]) => `${t} ${x.place}>${x.fair} ${luckTitle(x)}`).sort(); console.log("  " + told.join("\n  "));
ok(told.join("|") === ["CHA 19>12 Their defense is better than it looks", "CLE 28>21 Their defense isn’t as bad as it looks", "MIA 21>15 Their defense is better than it looks", "NY 9>20 Their defense isn’t as good as it looks", "TOR 17>8 Their defense is better than it looks"].join("|"), "who has it on Jan 1 2027, and what it says", told);
ok(luckWhy(D.get("TOR")!) === "Opponents have shot better than they usually do, worth about 2\u00a0points a\u00a0game." && /worse than/.test(luckWhy(D.get("NY")!)), "the reason", luckWhy(D.get("TOR")!));
for (const [t, x] of D) { const h = luckRow(x, "Team", "Dec 31"), card = /<template>([\s\S]*)<\/template>/.exec(h)![1].replace(/<h3>.*?<\/h3>/, "").replace(/<[^>]+>/g, " "), words = h.replace(/<[^>]+>/g, " ");
  ok(/our estimate/.test(h) && card.includes(`#${x.fair} of 30, not #${x.place}`) && card.trim().split(/\s+/).length <= 60 && !/NaN|undefined|null|–|—|\bwill\b|\bdue\b|\bhot\b|\bcold\b/i.test(words), `${t}: an estimate, short, and no forecast`, words); }
console.log(fails ? `${fails} of ${n} failed` : `defluck: ${n} checks passed`); process.exit(fails ? 1 : 0);
