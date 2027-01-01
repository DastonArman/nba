/** Whose record misleads (src/records.ts): the parts add up, a lucky team is called lucky, luck is never counted twice. Run: npm run test:records. */
import { recordsOf, TELLS, type RecordGame } from "../src/records";
let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const S = new Map([["A", 0], ["B", 0]]), game = (final: number, fair: number | null = final, margin = final): RecordGame => ({ home: "A", away: "B", final, margin, fair });
const of = (g: RecordGame[], abbr = "A", s = S) => recordsOf(g, s).find((t) => t.abbr === abbr)!;
// 30 games, half at home, so the floor cancels out
const both = (g: RecordGame[]) => g.map((x, i) => (i % 2 ? { home: "B", away: "A", final: -x.final, margin: -x.margin, fair: x.fair === null ? null : -x.fair } : x));
const narrow = both([...Array(20).fill(0).map(() => game(2)), ...Array(10).fill(0).map(() => game(-4))]), a = of(narrow), b = of(narrow, "B");
ok(a.w === 20 && a.l === 10 && a.like === 15 && a.gap === 5, "20 wins by 2 and 10 losses by 4 are an even team", a);
ok(a.near.join() === "20,10" && a.close === 5 && a.luck === 0 && a.schedule === 0, "all of it is close games", a);
ok(b.gap === -5 && b.like + a.like === 30, "the other side is as unlucky", b);
const shots = of(both(Array(30).fill(0).map((_, i) => game(i % 3 ? 10 : -8, i % 3 ? 4 : -14))));
ok(shots.luckPoints === 6 && shots.luck > 0 && shots.gap >= TELLS, "shots that fell their way are luck", shots);
ok(Math.abs(shots.close + shots.schedule + shots.luck - shots.gap) <= 0.65, "the parts add up to the gap, but for rounding", shots);
ok(of(both(Array(30).fill(0).map(() => game(5, null)))).luckPoints === 0, "a game nobody judged has no luck");
const weak = new Map([["A", 0], ["B", -8]]), easy = of(both(Array(30).fill(0).map((_, i) => game(i % 3 ? 9 : -6))), "A", weak);
ok(easy.schedule > 0 && easy.luck === 0, "weak opponents are the schedule, not luck", easy);
const late = of(both(Array(30).fill(0).map(() => game(12, 12, 20))));
ok(late.points === 12 && late.like === 28, "minutes after a game was decided don't count, the real points are still the ones shown", late);
ok(recordsOf([], S).length === 0, "no games, no record");
console.log(fails ? `${fails} of ${n} failed` : `records: ${n} checks passed`); process.exit(fails ? 1 : 0);
