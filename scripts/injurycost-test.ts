/** What missing players cost, on a game's page and a team's page (src/injurycost.ts), on the real league of Dec 28 2026. Run: npm run test:injurycost. */
import * as fs from "fs";
import { costBox, costRows, eitherWay, shortHurt, SMALL } from "../src/injurycost";
import { whatHurts } from "../src/hurt";
import { placesNow, type TeamsNow } from "../src/teamsnow";
import type { OutRow } from "../src/livepack";
import { renderRead, type PreRead } from "../src/livepre";
import { listsOf } from "../src/ranklists";
let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const raw = JSON.parse(fs.readFileSync("scripts/fixtures/teams-now-dec28.json", "utf8"));
const D: TeamsNow = { v: 2, at: raw.at, season: "2026-27", teams: raw.teams.map((t: any) => ({ ...t, men: t.men.map(({ c, ...m }: any) => ({ ...m, what: whatHurts(c) })) })) };
const plain = (h: string) => h.replace(/<s [\s\S]*?<\/s>/g, " to ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(), T = (a: string) => D.teams.find((t) => t.abbr === a)!;
const g = (a: string, h: string) => ({ away: { abbr: a, name: a, color: "#1d428a" }, home: { abbr: h, name: h, color: "#29127a" } }), rows = (a: string, h: string, out: OutRow[] = []) => costRows(D, g(a, h), out, "tonight")!;

// places
ok(D.teams.every((t) => { const p = placesNow(D, t.abbr)!; return p.full >= 1 && p.now <= 30; }) && placesNow(D, "GS")!.full === 10 && placesNow(D, "GS")!.now === 27, "the Warriors: tenth healthy, 27th that night", placesNow(D, "GS"));
ok(placesNow({ ...D, teams: D.teams.slice(1) }, "GS") === null && costRows({ ...D, teams: D.teams.slice(1) }, g("GS", "PHX"), [], "tonight") === null && costRows(null, g("GS", "PHX"), [], "tonight") === null, "without the whole league there is no place, and the page keeps its words");
// a game's page
const gs = rows("GS", "PHX"), s = plain(gs); console.log("  GS at PHX:", s);
ok(/GS #10 healthy to #27 tonight/.test(s) && /PHX #21 healthy to #17 tonight Up only because others are hurt more\./.test(s), "a team that loses men and still moves up says why");
ok(s.includes("Curry 5 knee") && s.includes("Under 1 point: Horford, Draymond Green") || s.includes("Under 1 point: Horford, Draymond") || s.includes("Under 1 point: Horford, Green"), "small ones share a line", s);
ok(!/\b11\b|points worse|%/.test(s), "the total is never printed alone (his question, Dec 29)", s);
ok(s.includes("can be off by about 3"), "it says it is an estimate");
const sa = plain(rows("SA", "BOS")), e = eitherWay(D, T("SA"), T("SA").men[0]); console.log("  SA at BOS:", sa);
ok(e.plays < e.sits && sa.includes(`#${e.sits} if Wemby sits, #${e.plays} if he plays.`) && sa.includes("Wemby 7 questionable") && rows("SA", "BOS").includes('class="ck"'), "a star in doubt: full size, dashed, and the place either way", { e, sa });
ok(/BOS Nobody out/.test(sa), "nobody out says so");
ok(plain(rows("BOS", "DEN", [{ side: "away", name: "John Smith", avail: "out", what: "back", regular: true, reported: null, since: "new" }])).includes("BOS No big absences Under 1 point: John Smith"), "a regular on the read's list who costs nothing is still named", plain(rows("BOS", "DEN", [{ side: "away", name: "John Smith", avail: "out", what: "back", regular: true, reported: null, since: "new" }])));
ok(!plain(rows("CHA", "BOS")).includes("Diabate"), "a man expected to play isn't listed");
// every team, on both pages
for (const t of D.teams) {
  const h = rows(t.abbr, t.abbr === "BOS" ? "DEN" : "BOS"), b = costBox(D, t.abbr, "#1d428a"), men = t.men.filter((m) => m.cost >= SMALL);
  ok(!/NaN|undefined|null|Infinity/.test(h + b), `${t.abbr}: nothing broken`); ok(!!b === men.length > 0, `${t.abbr}: a box only when somebody who matters is missing`);
  ok(men.every((m) => +/--w:([\d.]+)/.exec(h)![1] <= 1), `${t.abbr}: no bar past its space`);
  if (b && men.some((m) => m.avail !== "out")) ok(/in doubt|questionable|doubtful/.test(plain(b)), `${t.abbr}: a man in doubt is never called out`, plain(b));
}
const box = (a: string) => plain(costBox(D, a, "#1d428a").split("<template>")[0]); for (const a of ["OKC", "SA", "LAL", "SAC", "PHX", "MIN"]) console.log(`  ${a}:`, box(a));
ok(box("OKC").startsWith("5 players out, led by Chet and") || box("OKC").startsWith("5 players out, led by Holmgren and"), "how many and who", box("OKC"));
ok(box("LAL").includes("Luka is questionable"), "one man in doubt", box("LAL")); ok(box("SAC").startsWith("Keegan Murray is out #30 healthy"), "one man out", box("SAC"));
const S9: TeamsNow = { ...D, teams: D.teams.map((t) => (t.abbr === "MIL" ? { ...t, full: -9.5 } : t)) }; ok(plain(costBox(S9, "MIL", "#1d428a").split("<template>")[0]).includes("#30 healthy to #30 right now No change, because others are hurt too."), "no change in place says why", plain(costBox(S9, "MIL", "#1d428a")));
// the same places as the Stats tab
const ranks: any = { v: 1, season: "2026-27", through: "2026-12-28", since: null, teams: D.teams.map((t, i) => ({ abbr: t.abbr, name: t.abbr, record: "1-1", place: i + 1, byRecord: 1, off: 1, def: 1, rating: 0, moved: 0, color: "#111111" })) };
for (const key of ["now", "full"] as const) { const at = listsOf(ranks, D, null).find((l) => l.key === key)!.at; ok(D.teams.every((t) => at.get(t.abbr)!.place === placesNow(D, t.abbr)![key]), `the same places as on the Stats tab (${key})`); }
ok(shortHurt("right shoulder AC joint sprain") === "shoulder" && shortHurt("illness") === "illness" && shortHurt("left knee injury management") === "knee", "an injury fits beside its bar");
// the read uses it before tip and keeps the words afterwards
const side = (abbr: string) => ({ id: "1", abbr, name: abbr, short: abbr, color: "#111111", score: 0, record: "" }) as any, G = { away: side("GS"), home: side("PHX") };
const read = { v: 3, verdict: "", rec: { home: "", away: "" }, season: [], out: [{ side: "away", name: "Stephen Curry", avail: "out", what: "knee", regular: true, reported: "Dec 28", since: "new" }], watch: [], players: [], takes: [], regulars: [], dropped: 0, tries: 1, stats_as_of: null, players_as_of: null, model: "terra", usd: 0, at: "2026-12-28T20:00:00Z" } as unknown as PreRead;
ok(renderRead(read, G, true, false, (o) => costRows(D, g("GS", "PHX"), o, "tonight")).includes("the points it costs") && !renderRead(read, G, false).includes("the points it costs"), "only when the page asks for it, which is before tip");
console.log(`${n - fails} of ${n} passed`); process.exit(fails ? 1 : 0);
