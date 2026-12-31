/** How teams play (src/styles.ts) on the real season through Dec 30 2026, all 30 teams and every pair of them: which kind a team is, what is said about it, and what is said before a game. scripts/fixtures/styles-dec30.csv: PBPStats season counts, team and opponents (Fast = fast break points a game). No network. Run: npm run test:styles */
import { previewRow } from "../src/links";
import * as fs from "node:fs";
import { paceOf } from "../src/gamelog";
import { beforeTip, perGame, type Tonight } from "../src/gamebefore";
import { teamInsights } from "../src/insights";
import { rimTile, statsHtml, stylesTile } from "../src/statspage";
import { byKind, clashes, groupOf, kindOf, lineOf, playRows, stylesOf, weak } from "../src/styles";
import { NAMED, SAID, withWhy } from "../src/stylewhy";
import { howTheyPlay, stylesHtml, stylesPage } from "../src/stylespage";
import { FONT_PATH, fontFile } from "../src/font";
import { teamNumbers, type Counts } from "../stats/src/teamnums";
import { teamMarksOf } from "../stats/src/seasonmarks";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, JSON.stringify(x)); } };
const [H, ...R] = fs.readFileSync("scripts/fixtures/styles-dec30.csv", "utf8").trim().split("\n").map((l) => l.split(",")), own = new Map<string, Counts>(), opp = new Map<string, Counts>(), ID: Record<string, string> = {};
for (const [a, id, s, ...v] of R) { ID[a] = id; (s === "t" ? own : opp).set(a, Object.fromEntries(H.slice(3).map((k, i) => [k, +v[i]]))); }
const played = [...own].map(([abbr, c]) => ({ abbr, n: teamNumbers(c, opp.get(abbr)!), pace: paceOf(c)!, fast: c.Fast })), S = stylesOf(played, "2026-12-30")!, T = Object.keys(S.teams), text = (h: string) => h.replace(/<template>[\s\S]*?<\/template>|<(script|style)[\s\S]*?<\/\1>|<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const NICKS: Record<string, string> = Object.fromEntries(JSON.parse(fs.readFileSync("scripts/fixtures/before-dec30.json", "utf8")).teams.map((t: any) => [t.abbr, t.short]));
const nick = (a: string) => a, meet = (a: string, b: string, said: string[] = []) => clashes({ nick: a, h: S.teams[a] }, { nick: b, h: S.teams[b] }, said);

(async () => {
  ok(stylesOf(played.slice(1)) === null, "nothing until all 30 have numbers");
  const kinds = Object.fromEntries(byKind(S).map(([k, l]) => [k.key, l.join(" ")])); ok(byKind(S).flatMap(([, l]) => l).sort().join() === [...T].sort().join(), "each team once", kinds);
  ok(kinds.rim === "NO CHI MIN" && kinds.solo === "OKC LAL" && kinds.pass === "GS MIA DET" && kinds.break === "PHI SA ATL" && kinds.mixed === "CLE IND LAC", "the kinds on Dec 30, the most of it first", kinds);
  ok(lineOf(S.teams.NO) === "38% at the rim, often at the line" && lineOf(S.teams.OKC) === "Only 59% off a pass, few turnovers", "a team's line", [lineOf(S.teams.NO), lineOf(S.teams.OKC)]);
  for (const a of T) {
    const r = playRows(S.teams[a]), all = [...r.offense, ...r.defense]; ok(r.offense.length <= 3 && r.defense.length <= 2 && r.offense.length > 0, `three rows and two at most: ${a}`, all);
    ok(all.filter((x) => /^(rim|threes|mid)$/.test(x.k)).length < 3 && new Set(all.map((x) => x.title)).size === all.length, `where shots come from isn't said three times: ${a}`, all);
    ok(lineOf(S.teams[a]).length <= 34, `one line: ${a}`, lineOf(S.teams[a])); ok(kindOf(S.teams[a]).key === "mixed" || r.offense[0].k === kindOf(S.teams[a]).habit, `its kind comes first on its page: ${a}`);
    for (const x of all) ok(/^(Most|Fewest|\d+(st|nd|rd|th) (most|fewest)) /.test(x.under) && !/NaN|undefined|–|—| - /.test(x.title + x.under + x.num + x.unit) && +(/^\d+/.exec(x.under)?.[0] ?? 1) <= 10, `${a}: ${x.title}`, x);
  }
  ok(playRows(S.teams.OKC).defense.map((x) => `${x.title}: ${x.under}, ${x.num} ${x.unit}`).join("; ") === "They let teams shoot threes: 3rd most threes allowed, 47% of shots; They rarely foul: 2nd fewest allowed per 100 shots, 24 free throws", "the Thunder's defense", playRows(S.teams.OKC).defense);

  // what experts say: the players' teams are the stats database's on Dec 31 2026
  { const home = new Map(Object.entries(SAID).flatMap(([a, e]) => (e.men ?? []).map((m) => [m, a] as [string, string]))), at = new Date("2026-12-31T12:00:00Z"), W = withWhy(S, home, at), g = Object.fromEntries(byKind(W).map(([k, l]) => [k.key, l.join(" ")]));
    ok(g.solo === "OKC LAL CLE" && g.move === "MEM" && g.mixed === "IND LAC" && byKind(W).flatMap(([, l]) => l).length === 30, "two experts who agree move a team whose own numbers are weak, and nobody twice", g); ok(["MEM", "CLE", "WSH", "MIL", "TOR", "IND", "LAC"].every((a) => weak(S.teams[a])) && T.filter((a) => weak(S.teams[a])).length === 7, "whose numbers are weak", T.filter((a) => weak(S.teams[a])));
    for (const [a, e] of Object.entries(SAID)) { ok(T.includes(a) && e.say.split(/[.] /).length === 2 && e.say.length <= 150 && !/[-–—"]|\d/.test(e.say), `two short sentences, no dash and no number: ${a}`, e.say); ok(e.who.length && e.who.every((w) => /^\d{4}-\d\d-\d\d$/.test(w[2])), `who said it: ${a}`); ok(!e.move || (e.move.line.length <= 34 && new Set(e.who.map((w) => w[0])).size > 1), `a move takes two: ${a}`); ok((e.men ?? []).every((m) => `${e.say} ${e.move?.line ?? ""}`.includes(m.split(" ").pop()!)), `who is named: ${a}`); }
    const gone = withWhy(S, new Map([...home, ["Donovan Mitchell", "MIA"]]), at); ok(!gone.why!.CLE && groupOf(gone, "CLE").key === "mixed" && gone.why!.MEM && NAMED.includes("Donovan Mitchell"), "a player who left takes the sentences with him"); ok(Object.keys(withWhy(S, home, new Date("2027-03-01T12:00:00Z")).why!).length === 0 && !withWhy(S, home, new Date("2027-01-10T12:00:00Z")).why!.MIN, "old talk leaves by itself");
    const strong = { ...S, teams: { ...S.teams, CLE: S.teams.OKC } }; ok(!withWhy(strong, home, at).moved!.CLE, "a clear number wins over the experts");
    const b = howTheyPlay("CLE", W, nick); ok(/How they play James Harden and Donovan Mitchell go one on one[\s\S]*mostly gone\. i[\s\S]*On offense/.test(text(b)) && /<h3>Who says so<\/h3>[\s\S]*Tim Legler<\/b><br>The ALL NBA Podcast, Dec 16/.test(b), "on top of the numbers, with who said it on a tap", b.slice(0, 900)); ok(!howTheyPlay("SAC", W, nick).includes("class=\"why\""), "nothing where experts are silent");
    const p = await stylesHtml(W, Object.fromEntries(T.map((a) => [a, { nick: NICKS[a], id: ID[a], pid: null, off: 1 }]))).text(); ok(text(p).includes("They keep moving What experts see") && text(p).includes("Harden and Mitchell, experts say"), "the list says it too", text(p).slice(0, 600)); }

  // before a game
  const count = [0, 0, 0, 0]; for (const [i, a] of T.entries()) for (const b of T.slice(i + 1)) { const l = meet(a, b); count[l.length]++; ok(meet(b, a).map((x) => x.title).sort().join() === l.map((x) => x.title).sort().join(), `the same from both sides: ${a} ${b}`); for (const x of l) ok(!/should|edge|advantage|win|helps|NaN|undefined/.test(x.title + x.under), `never who it helps: ${a} ${b}`, x); }
  ok(count[0] + count[1] > 0.85 * 435 && count[0] > 0.45 * 435 && count[1] > 100, "most games get one row or none", count);
  ok(meet("MIA", "OKC").map((x) => x.title).join() === "Passing against one on one,MIA get to the line, OKC rarely foul" && meet("MIA", "OKC", ["ft-"]).length === 1, "Heat at Thunder, and no second row about free throws when a reason has it", meet("MIA", "OKC"));
  ok(meet("NY", "UTAH")[0]?.title === "UTAH speed it up, NY slow it down" && meet("NY", "UTAH")[0]?.under === "101 possessions a game against 95", "Knicks at Jazz", meet("NY", "UTAH"));

  // the pages
  const sides = Object.fromEntries(T.map((a, i) => [a, { nick: NICKS[a], id: ID[a], pid: null, off: i + 1 }])), page = await stylesHtml(withWhy(S, new Map(Object.entries(SAID).flatMap(([a, e]) => (e.men ?? []).map((m) => [m, a] as [string, string]))), new Date("2026-12-31T12:00:00Z")), sides).text(); ok((page.match(/class="yr"/g) ?? []).length === 30 && T.every((a) => page.includes(`href="/team/${a.toLowerCase()}"`)) && page.includes("Average team: 27% of shots") && !/NaN|undefined|null</.test(text(page)), "all 30 teams, each opening its page", text(page).slice(0, 400));
  const block = howTheyPlay("OKC", S, nick); ok(/On offense[\s\S]*On defense/.test(text(block)) && (block.match(/data-sheet/g) ?? []).length === 5 && /Average team: 68%\. Most: GS, 74%\. Fewest: OKC, 59%\./.test(block), "every row opens what it counts", block.slice(0, 500)); ok(howTheyPlay("OKC", null, nick) === "" && howTheyPlay("XXX", S, nick) === "", "no part without numbers");
  ok(!/On defense/.test(howTheyPlay("MIA", S, nick)), "no empty half: nothing stands out in the Heat's defense");
  // a habit is said once on a team's page: in its own part, not on top too
  const names = [...own.keys()], M = teamMarksOf(new Map(names.map((t, i) => [i, own.get(t)!])), new Map(names.map((t, i) => [i, opp.get(t)!]))); let moved = 0;
  names.forEach((a, i) => { const c = { now: M.get(i)!, was: null, rank: null, fast: { off: 1, def: 15 }, half: null }, on = teamInsights({ ...c, plays: true }), off = teamInsights(c); if (on.length < off.length) moved++; ok(!on.some((x) => /ball|line$|foul|second chances|one on one|fast break|turnovers|stops/.test(x.title)), `no habit on top: ${a}`, on.map((x) => x.title)); }); ok(moved > 10, "and without the part they stay on top", moved);
  // Celtics at Bulls, Dec 30: under the reasons
  { const F = JSON.parse(fs.readFileSync("scripts/fixtures/before-dec30.json", "utf8")), C = "team|pid|name|gp|min|oreb|dreb|stl|fta|tpa|ast|off|def".split("|"), men = perGame(fs.readFileSync("scripts/fixtures/team-men-dec30.txt", "utf8").trim().split("\n").map((l) => Object.fromEntries(l.split("|").map((v, i) => [C[i], i === 2 ? v : +v])))), side = (a: string) => ({ ...F.teams.find((t: any) => t.abbr === a), color: "#000", score: 0, record: "16-16" });
    const draw = (a: string, h: string, styles: Tonight["styles"] = S) => { const x = F.games.find((q: any) => q.away === a && q.home === h); return beforeTip({ away: side(a), home: side(h), state: "pre", period: 0, clock: "", players: [], teams: null } as any, { margin: x.margin, b2b: x.b2b, asks: x.asks, pids: F.pids, stars: F.stars, best: F.best, now: F.now, men, styles }, previewRow("1", "Full preview")); }, h = draw("BOS", "CHI"), t = text(h);
    ok(/best chance|Why the Celtics should win[\s\S]*How the styles match up Bulls go to the rim far more 34% of the Bulls’ shots are there, 22% of the Celtics’ Full preview/.test(t), "one row under the reasons", t.slice(-400)); ok(!draw("BOS", "CHI", null).includes("styles match") && !draw("HOU", "LAL").includes("styles match"), "no heading over nothing"); }
  const tab = await statsHtml(null, null, null, [], [...rimTile(null), ...stylesTile(S)]).text(), men = [[476, "SA", 24], [163, "GS", 9], [233, "LAL", 13], [143, "CLE", 5], [360, "OKC", 25], [270, "MIA", 14]].map(([pid, abbr, team]) => ({ pid, abbr, team: String(team) })) as any;
  ok(tab.includes('class="tl" href="/stats/styles"') && stylesTile(S, men)[0].picture.includes("player-360") && stylesTile(null).length === 0, "its tile: the best man after the first three, of a team with one clear style", stylesTile(S, men));
  const none = { prepare: () => ({ bind() { return this; }, all: async () => ({ results: [] }), first: async () => null }) }; const early = await stylesPage({ DB: none, STATS_DB: none } as any); ok(early.status === 404 && (await early.text()).includes("Starts after ten games each"), "before anyone has played enough");
  const w = process.argv.indexOf("--html"); if (w > 0) { fs.mkdirSync(process.argv[w + 1], { recursive: true }); fs.writeFileSync(`${process.argv[w + 1]}/styles.html`, page.replaceAll(FONT_PATH, `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`)); }
  console.log(`${n - bad}/${n} passed`); if (bad) process.exit(1);
})();
