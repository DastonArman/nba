/** What search understands (src/find.ts): every line of scripts/fixtures/find-searches.txt on the real names and news of Dec 31 2026. Run: npm run test:find. `SHOW=1` lists each miss with how it was read. */
import * as fs from "fs";
import { READER_JS } from "../src/find";
import { factsFrom } from "../src/search";
const F = JSON.parse(fs.readFileSync("scripts/fixtures/search-dec31.json", "utf8"));
const facts = JSON.parse(JSON.stringify(factsFrom({ ...F, played: new Set<string>(F.played), stars: new Map<number, number>(F.stars) }, new Date(F.at))));
let failed = 0; const fail = (m: string) => { failed++; console.log("FAIL", m); };
interface Hit { n: string; h: string } interface Found { tops: Hit[]; sure: boolean; want: string; rest: Hit[]; news: Hit[] }
const R = new Function("D", `${READER_JS}return reader(D)`)(facts) as { found: (q: string) => Found | null; read: (q: string) => unknown };
const flat = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'"), is = (x: Hit, w: string) => (w[0] === "/" ? x.h === w : flat(x.n) === w);
export interface Case { set: string; q: string; kind: string; names: string[]; want: string }
export const cases: Case[] = fs.readFileSync("scripts/fixtures/find-searches.txt", "utf8").split("\n").filter((l) => l && l[0] !== "#").map((l) => { const [set, q, a, want = ""] = l.split("|").map((x) => x.trim()); return { set, q, kind: a[0], names: a.slice(1).split(a[0] === "=" ? "+" : ",").filter(Boolean), want }; });
for (const c of cases) for (const n of c.names) if (![...facts.players, ...facts.teams, ...facts.coaches, ...facts.pages, ...facts.news].some((x: Hit) => is(x, n))) fail(`no such thing in the list: ${n}`);
/** What is wrong with the answer, or "". */
export function judged(c: Case, f: Found): string {
  const list = [...f.tops, ...f.rest, ...f.news].slice(0, 5), has = (n: string) => list.some((x) => is(x, n));
  if (c.kind === "=") return !f.sure ? "not sure" : f.tops.length !== c.names.length || !c.names.every((n, i) => is(f.tops[i], n)) ? "wrong card" : c.want && f.want !== c.want ? `want ${f.want || "none"}` : "";
  if (c.kind === "-") return f.sure ? "card on nothing" : "";
  if (c.kind === "!") return f.sure ? "card on a guess" : c.names.every(has) ? "" : "not listed";
  return f.sure && !c.names.some((n) => f.tops.some((x) => is(x, n))) ? "wrong card" : c.names.some(has) ? "" : "not listed";
}
/** How many may be wrong, and why: "williams" lists five better known men before Mark; "vucevich" fits Vukcevic too. A wrong answer on a card is never allowed. */
const LEFT: Record<string, number> = { dev: 1, hold: 1, new: 0, ways: 0 };
for (const set of ["dev", "hold", "new", "ways"]) {
  const l = cases.filter((c) => c.set === set), miss = l.map((c) => ({ c, f: R.found(c.q)! })).map((x) => ({ ...x, why: judged(x.c, x.f) })).filter((x) => x.why), cards = l.filter((c) => R.found(c.q)!.sure).length, wrong = miss.filter((x) => /card/.test(x.why)).length;
  console.log(`${set}: ${l.length - miss.length} of ${l.length} right, ${wrong} wrong cards of ${cards}`); if (wrong) fail(`${set}: a wrong answer on a card`); if (miss.length > LEFT[set]) fail(`${set}: more wrong than before, run it with SHOW=${set}`);
  if (process.env.SHOW === set || process.env.SHOW === "1") for (const { c, f, why } of miss) console.log(`  ${c.q} | ${why} | wanted ${c.kind}${c.names}${c.want ? ` ${c.want}` : ""} | got ${f.sure ? "CARD" : ""} ${[...f.tops, ...f.rest, ...f.news].slice(0, 5).map((x) => x.n)}`);
}
// every name as written, then with one slip of the finger: the man meant comes first
let seed = 7; const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
const slip = (s: string) => { const i = 1 + rnd(s.length - 1), c = "abcdefghijklmnopqrstuvwxyz"[rnd(26)]; return [s.slice(0, i) + s.slice(i + 1), s.slice(0, i) + c + s.slice(i), s.slice(0, i) + c + s.slice(i + 1), i + 1 < s.length ? s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2) : s.slice(0, i)][rnd(4)]; };
let first = 0, wrong = 0;
for (const p of facts.players) {
  const f = R.found(p.n)!; if (!f.sure || f.tops[0].h !== p.h) fail(`${p.n} as written doesn't open on him`);
  const g = R.found(slip(p.a[0]))!; if ([...g.tops, ...g.rest][0]?.h === p.h) first++; else if (g.sure) wrong++;
}
console.log(`one slip: ${first} of ${facts.players.length} first, ${wrong} wrong cards`);
if (first < facts.players.length * 0.98 || wrong > 1) fail("names with one slip are found worse than before");
if (R.found("steph and cade")!.rest.some((x) => x.n === "Dean Wade")) fail("Wade is listed for \"cade\"");
// a first name many share: every one of them before a name that only looks like it ("jalen" had Jaren Jackson Jr. in the middle and no Jalen Green)
const jalens = R.found("jalen")!.rest.map((x) => flat(x.n)), called = facts.players.filter((p: Hit) => /^Jalen /.test(p.n)).map((p: Hit) => flat(p.n));
if (jalens.slice(0, Math.min(12, called.length)).some((n) => !called.includes(n)) || jalens.some((n) => /^Jaren /.test(n))) fail(`"jalen" lists ${jalens}`);
if (R.found("serbian center")!.rest.some((x) => x.h[0] === "/" && x.h.startsWith("/stats"))) fail("a page is listed under the Serbian centers");
for (const q of ["", " ", "a", "'", "<b>", "é", "🏀", "a".repeat(400), "the the the"]) try { R.found(q); } catch (e) { fail(`"${q.slice(0, 10)}" breaks it: ${e}`); }
process.exit(failed ? 1 : 0);
