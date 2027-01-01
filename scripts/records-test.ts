/** Whose record misleads (src/records.ts): the parts add up, a lucky team is called lucky, luck is never counted twice. Run: npm run test:records. */
import fs from "fs";
import { FONT_PATH, fontFile } from "../src/font";
import { recordsHtml, recordsPage, recordsTile, reasonOf, saidOf, type RecordsData } from "../src/recordspage";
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
// the real season through Dec 31 2026: the 504 games that count (the Cup final doesn't), the rankings, injuries and stars as the site had them
const X = JSON.parse(fs.readFileSync("scripts/fixtures/records-dec31.json", "utf8")), G = fs.readFileSync("scripts/fixtures/records-dec31.csv", "utf8").trim().split("\n").map((l): RecordGame => { const [home, away, final, margin, fair] = l.split(","); return { home, away, final: +final, margin: +margin, fair: fair === "" ? null : +fair }; });
const teams = recordsOf(G, new Map(X.rank.teams.map((t: any) => [t.abbr, t.rating]))), D: RecordsData = { r: { v: 1, sig: "", at: "", season: "2026-27", through: "2026-12-31", teams }, ranks: X.rank, now: X.now, stars: X.stars, ids: new Map(Object.entries(X.ids)) }, s = saidOf(D);
if (process.env.SHOW) console.log(JSON.stringify(s, null, 1), teams.map((t) => `${t.abbr} ${t.w}-${t.l} ${t.like} ${t.close} ${t.schedule} ${t.luck} ${t.points} ${t.luckPoints} ${t.near}`).join("\n"));
ok(teams.length === 30 && teams.every((t) => `${t.w}-${t.l}` === X.rank.teams.find((r: any) => r.abbr === t.abbr).record), "every record is the standings' own", teams.filter((t) => `${t.w}-${t.l}` !== X.rank.teams.find((r: any) => r.abbr === t.abbr).record));
ok(teams.every((t) => Math.abs(t.close + t.schedule + t.luck - t.gap) <= 0.7), "every team's parts add up");
ok(s.lead?.title === "The 76ers are a paper tiger" && s.lead.say === "The 5th best record, but they’ve played like an average team. They are 7-0 in games decided by 5 points or less." && s.other?.title === "Watch out for the Raptors", "the two on top", [s.lead, s.other]);
ok(s.worse.map((x) => x.abbr).join() === "LAL,DAL,MEM,PHX" && s.better.map((x) => x.abbr).join() === "TOR,CLE" && s.healthy.map((x) => `${x.abbr}${x.n}`).join() === "MIN#2,OKC#3,GS#8", "who is in which list", s);
const everyone = [s.lead!.abbr, ...[...s.worse, ...s.better, ...s.healthy].map((x) => x.abbr)]; ok(new Set(everyone).size === everyone.length, "nobody is in two lists: luck and injuries are never added up", everyone);
for (const x of [...s.worse, ...s.better, ...s.healthy]) ok(x.why.length <= 110 && !/[–—]|because|\bdue\b|\bhot\b|\bcold\b|undefined|NaN|null|\bwill\b/i.test(`${x.what} ${x.why}`), "words", x);
ok(/outscored them/.test(s.worse[3].why) && /On top of that, Kawhi Leonard and Scottie Barnes are out/.test(s.better[0].why), "the reason that fits each", [s.worse[3].why, s.better[0].why]);
ok(s.also === "The Pelicans, Clippers and Bucks have been unlucky too, but they’ve still played like losing teams.", "the unlucky ones nobody has to watch out for", s.also);
{ const q = saidOf({ ...D, now: null }); ok(!q.healthy.length && !/On top of that/.test(JSON.stringify(q)) && q.lead?.abbr === "PHI", "no injury list, no word on injuries"); }
{ const gone = { ...X.now, teams: X.now.teams.map((t: any) => (t.abbr === "MIN" ? { ...t, men: t.men.map((m: any) => ({ ...m, gone: true })) } : t)) }; ok(!saidOf({ ...D, now: gone }).healthy.some((x) => x.abbr === "MIN"), "a team whose men are done for the season doesn't get better once healthy"); }
{ const fair = saidOf({ ...D, r: { ...D.r, teams: teams.map((t) => ({ ...t, gap: 0, like: t.w })) } }); ok(!fair.lead && !fair.worse.length && !fair.better.length && !fair.also, "a season without luck has no stories"); }
ok(reasonOf({ ...teams.find((t) => t.abbr === "LAL")! }) === "They win by 5 points a game. 26-8 teams usually win by 10.", "what a record usually takes", reasonOf(teams.find((t) => t.abbr === "LAL")!));
(async () => {
{ const h = await recordsHtml(D).text(), b = h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ""); ok((b.match(/<tr>/g) ?? []).length === 31 && !/undefined|NaN/.test(b) && b.includes("teams usually win by 10.") && recordsTile(D)[0].href === "/stats/records" && !recordsTile(null).length, "the page and its tile");
  const none: any = { prepare: () => ({ bind() { return this; }, all: async () => ({ results: [] }), first: async () => null }) }, early = await recordsPage({ DB: none, STATS_DB: none } as any); ok(early.status === 404 && (await early.text()).includes("Starts once every team has played ten games"), "before there are numbers"); }
const f = process.argv.indexOf("--html");
if (f > 0) { const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`; fs.writeFileSync(`${process.argv[f + 1]}/records.html`, (await recordsHtml(D).text()).replaceAll(FONT_PATH, font)); if (process.env.LOOKS) for (const l of ["two", "one", "short"] as const) fs.writeFileSync(`${process.argv[f + 1]}/look-${l}.html`, (await recordsHtml(D, l).text()).replaceAll(FONT_PATH, font)); }
console.log(fails ? `${fails} of ${n} failed` : `records: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
