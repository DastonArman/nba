/** What missing players cost, on a game's page and a team's page (src/injurycost.ts), on the real league of Dec 28 2026. Run: npm run test:injurycost. */
import * as fs from "fs";
import { costBox, costRows, eitherWay, SMALL } from "../src/injurycost";
import { whatHurts } from "../src/hurt";
import { placesNow, type TeamsNow } from "../src/teamsnow";
import type { OutRow } from "../src/livepack";
import { renderRead, type PreRead } from "../src/livepre";
import { listsOf } from "../src/ranklists";
let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const raw = JSON.parse(fs.readFileSync("scripts/fixtures/teams-now-dec28.json", "utf8"));
const D: TeamsNow = { v: 2, at: raw.at, season: "2026-27", teams: raw.teams.map((t: any) => ({ ...t, men: t.men.map(({ c, ...m }: any) => ({ ...m, what: whatHurts(c) })) })) };
const plain = (h: string) => h.replace(/<s [\s\S]*?<\/s>/g, " to ").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim(), T = (a: string) => D.teams.find((t) => t.abbr === a)!;
const g = (a: string, h: string) => ({ away: { id: "9", abbr: a, name: a }, home: { id: "21", abbr: h, name: h } }), rows = (a: string, h: string, out: OutRow[] = []) => costRows(D, g(a, h), out, "tonight")!;

// places
ok(D.teams.every((t) => { const p = placesNow(D, t.abbr)!; return p.full >= 1 && p.now <= 30; }) && placesNow(D, "GS")!.full === 10 && placesNow(D, "GS")!.now === 27, "the Warriors: tenth healthy, 27th that night", placesNow(D, "GS"));
ok(placesNow({ ...D, teams: D.teams.slice(1) }, "GS") === null && costRows({ ...D, teams: D.teams.slice(1) }, g("GS", "PHX"), [], "tonight") === null && costRows(null, g("GS", "PHX"), [], "tonight") === null, "without the whole league there is no place, and the page keeps its words");
// a game's page
const gs = rows("GS", "PHX"), s = plain(gs); console.log("  GS at PHX:", s);
ok(/^GS Stephen Curry Knee[^#]* Jimmy Butler III Knee Also out: Moses Moody, De'Anthony Melton, Al Horford and Draymond Green NBA rank with everyone #10 NBA rank tonight #27 PHX/.test(s), "who is out first, then the ranks, each with its words", s);
ok(/PHX Dillon Brooks [^#]*Mark Williams [^#]*NBA rank with everyone #21 NBA rank tonight #17 Up because other teams are hurt more/.test(s), "small absences still show who, and a team that moves up says why", s);
ok(!/→|\bpoints?\b|%|\b11\b/.test(s) && !/class="c[kr]"/.test(gs), "no points per player, no bars, no arrow (his words, Dec 29)", s);
ok((gs.match(/<svg/g) ?? []).length === 4 && gs.includes("/f/player-163-"), "a picture for each man with his own row", (gs.match(/<svg/g) ?? []).length); ok(s.includes("our estimate, out of 30"), "it says it is an estimate");
const old = costRows({ ...D, teams: D.teams.map((t) => ({ ...t, men: t.men.map(({ pid, ...m }) => m) })) }, g("GS", "PHX"), [], "tonight")!; ok((old.match(/<svg/g) ?? []).length === 4 && !old.includes("/f/player-") && !/undefined/.test(old), "a list saved without ids shows team jerseys");
const sa = plain(rows("SA", "BOS")), e = eitherWay(D, T("SA"), T("SA").men[0]); console.log("  SA at BOS:", sa);
ok(e.plays < e.sits && sa.includes(`NBA rank if Victor Wembanyama plays #${e.plays} If he sits #${e.sits}`) && /Victor Wembanyama Questionable/.test(sa), "a star in doubt: the rank with him and without him", { e, sa });
ok(/BOS Nobody out NBA rank #\d+/.test(sa), "nobody out says so"); const la = plain(rows("LAL", "BOS")); ok(la.startsWith("LAL Luka Doncic Questionable") && !/with everyone/.test(la.split("BOS")[0]), "the only one in doubt: two ranks, not three", la);
ok(plain(rows("BOS", "DEN", [{ side: "away", name: "John Smith", avail: "out", what: "back", regular: true, reported: null, since: "new" }])).startsWith("BOS Out: John Smith"), "a regular on the read's list who costs nothing is still named");
ok(!plain(rows("CHA", "BOS")).includes("Diabate"), "a man expected to play isn't listed");
for (const t of D.teams) { const p = plain(rows(t.abbr, t.abbr === "BOS" ? "DEN" : "BOS")).split(/ (?:BOS|DEN) /)[0], said = /(?:Also out|Out): (.*?)(?= Also in doubt| In doubt| NBA rank)/.exec(p)?.[1] ?? ""; ok(t.men.filter((m) => m.avail !== "out").every((m) => !said.includes(m.name)), `${t.abbr}: a man in doubt is never on the "out" line`, p); ok(t.men.filter((m) => m.cost > 0).every((m) => p.split(m.name).length >= 2), `${t.abbr}: everyone missing is named`, p); }
// every team, on both pages
for (const t of D.teams) {
  const h = rows(t.abbr, t.abbr === "BOS" ? "DEN" : "BOS"), b = costBox(D, t.abbr, "9"), men = t.men.filter((m) => m.cost >= SMALL);
  ok(!/NaN|undefined|null|Infinity/.test(h + b), `${t.abbr}: nothing broken`); ok(!!b === men.length > 0, `${t.abbr}: a box only when somebody who matters is missing`);
  if (b && men.some((m) => m.avail !== "out")) ok(/in doubt|questionable|doubtful/.test(plain(b)), `${t.abbr}: a man in doubt is never called out`, plain(b));
}
const box = (a: string) => plain(costBox(D, a, "9").split("<template>")[0]); for (const a of ["OKC", "SA", "LAL", "SAC", "PHX", "MIN"]) console.log(`  ${a}:`, box(a));
ok(box("OKC").startsWith("5 players out, led by Chet and") || box("OKC").startsWith("5 players out, led by Holmgren and"), "how many and who", box("OKC"));
ok(box("LAL").includes("Luka is questionable"), "one man in doubt", box("LAL")); ok(box("SAC").startsWith("Keegan Murray is out NBA rank with everyone #30"), "one man out", box("SAC"));
const S9: TeamsNow = { ...D, teams: D.teams.map((t) => (t.abbr === "MIL" ? { ...t, full: -9.5 } : t)) }; ok(plain(costBox(S9, "MIL", "9").split("<template>")[0]).includes("NBA rank with everyone #30 NBA rank right now #30 No change, because others are hurt too"), "no change in place says why", plain(costBox(S9, "MIL", "9")));
// the same places as the Stats tab
const ranks: any = { v: 1, season: "2026-27", through: "2026-12-28", since: null, teams: D.teams.map((t, i) => ({ abbr: t.abbr, name: t.abbr, record: "1-1", place: i + 1, byRecord: 1, off: 1, def: 1, rating: 0, moved: 0, color: "#111111" })) };
for (const key of ["now", "full"] as const) { const at = listsOf(ranks, D, null).find((l) => l.key === key)!.at; ok(D.teams.every((t) => at.get(t.abbr)!.place === placesNow(D, t.abbr)![key]), `the same places as on the Stats tab (${key})`); }
// the read uses it before tip and keeps the words afterwards
const side = (abbr: string) => ({ id: "1", abbr, name: abbr, short: abbr, color: "#111111", score: 0, record: "" }) as any, G = { away: side("GS"), home: side("PHX") };
const read = { v: 3, verdict: "", rec: { home: "", away: "" }, season: [], out: [{ side: "away", name: "Stephen Curry", avail: "out", what: "knee", regular: true, reported: "Dec 28", since: "new" }], watch: [], players: [], takes: [], regulars: [], dropped: 0, tries: 1, stats_as_of: null, players_as_of: null, model: "terra", usd: 0, at: "2026-12-28T20:00:00Z" } as unknown as PreRead;
ok(renderRead(read, G, false, (o) => costRows(D, g("GS", "PHX"), o, "tonight")).includes("NBA rank tonight") && !renderRead(read, G).includes("NBA rank"), "only when the page asks for it, which is before tip");
console.log(`${n - fails} of ${n} passed`); process.exit(fails ? 1 : 0);
