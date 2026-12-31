/** The table on top of a game's page and its three tabs (src/gamesheet.ts, src/gametabs.ts), on two real games: Jazz at Knicks Dec 23 (over) and Spurs at Knicks Dec 25 (live, 3:46 left). No network. Run: npm run test:gamesheet */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { buildReport } from "../src/gamereport";
import { gameNumbers, placeSheet, seasonPlaces } from "../src/gamesheet";
import { headSpace, noHead, TABS } from "../src/gametabs";
import { farFrom, lineup, type GameMen } from "../src/gamemen";
import { parseSummary, renderGame, type LiveGame } from "../src/live";
import { leanOf } from "../src/norms";
import { splitOf } from "../src/leadsplit";
import { topLines } from "../src/livewhy";
import { poster } from "../src/playerart";
import { teamNumbers } from "../stats/src/teamnums";

let n = 0, fails = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", m, got); } };
const zip = (f: string) => JSON.parse(gunzipSync(fs.readFileSync(`scripts/fixtures/${f}.json.gz`)).toString());
const done = buildReport(zip("game-401910178"), 0), live = parseSummary(zip("live-401909097").g, new Map());
const text = (h: string) => h.replace(/<template>.*?<\/template>/gs, "").replace(/<small>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const table = (h: string) => /<table class="s3">.*?<\/table>/s.exec(h)?.[0] ?? "", names = (h: string) => [...table(h).matchAll(/<th scope="row">(.*?)<\/th>/gs)].map((m) => text(m[1]));
const part = (h: string, k: string) => { const at = h.indexOf(`data-p="${k}"`), next = TABS.map(([x]) => h.indexOf(`data-p="${x}"`)).filter((i) => i > at)[0] ?? h.length; return h.slice(at, next); };

(async () => {
  for (const [what, g] of [["over", done], ["live", live], ["just started", { ...live, period: 1, luck: null, why: null, wp: [], moments: [], players: live.players.map((p) => ({ ...p, pts: 0, pf: 0 })) } as LiveGame]] as const) {
    const h = renderGame(g); ok(!table(h) && !/>Top scorers<|>Most fouls</.test(h.replace(part(h, "players"), "")), `${what}: once a game starts the stats table is off the Game tab`);
    ok(part(h, "game").includes('class="gc') && part(h, "teams").includes('class="gaps"') && part(h, "players").includes(">Box score<") && !part(h, "game").includes(">Box score<"), `${what}: each part is under its own tab`);
    ok((h.match(/class="gt"/g) ?? []).length === 3 && (h.match(/data-tab-to=/g) ?? []).length === 3 && h.indexOf('class="tb"') < h.indexOf('data-p="game"'), `${what}: three tabs, under the score`);
    ok(h.indexOf('class="hl"') > 0 && h.indexOf('class="hl"') < h.indexOf('class="gc'), `${what}: the space for the headline is there even with nothing to say`);
  }
  // the lead first, said once, with its space held before the first baskets
  { const h = renderGame(live), first = part(h, "game"); ok(first.indexOf('class="hl"') < first.indexOf('class="gc"') && first.indexOf('class="gc"') < first.indexOf('class="hr rr"'), "live: headline, lead, reasons");
    ok(/San Antonio leads by 5, down from 16, thanks to/.test(text(h)) && !h.includes(live.why!.title), "one headline tells the lead and how it got there", text(h).slice(0, 300)); ok(renderGame(done).includes(done.why!.title), "a finished game keeps the graph's title");
    ok(renderGame({ ...live, period: 1, why: null, wp: [] } as LiveGame).includes("gc soon") && !renderGame({ ...live, why: null, wp: [] } as LiveGame).includes("gc soon"), "the graphs' space is held only at the start");
    ok(h.includes("See it on ESPN") && h.split('class="pbx"').length === 3, "ESPN has a row of its own, and both teams a box score"); }
  { const g = (h: number, a: number) => ({ state: "in", home: { ...live.home, score: h }, away: { ...live.away, score: a } }), E = { home: [], away: ["Hot three-point shooting"] }, t = (m: any, h = 74, a = 79) => topLines(g(h, a), E, null, m).head;
  { // the lead in two parts: they add up, sit right under the leader's heading, and keep their place before there is an estimate
    const w = live.why!, L = live.home.score > live.away.score ? "home" : "away", h = renderGame({ ...live, luck: { home: live.home.score - 9, away: live.away.score + 4, breaks: [] } }), s = splitOf({ ...live, luck: { home: live.home.score - 9, away: live.away.score + 4, breaks: [] } })!;
    ok(s.luck === 13 && s.adjusted + s.luck === live.home.score - live.away.score, "the adjusted margin and the luck add up to the actual margin");
    ok(h.includes(`<div class="sec">${w.heads[L]}</div><button type="button" class="sp"`) && h.split('class="sp"').length === 2 && h.includes("by 13 pts"), "the two margins open Why X leads, once");
    const other = L === "home" ? "away" : "home", flipped = { ...live, luck: { home: 90, away: 90, breaks: [] }, why: { ...w, rows: w.rows.filter((r) => r.side === other && r.tag !== "Fouls") } }, f = renderGame(flipped as LiveGame);
    ok(f.includes(`<div class="sec">${w.heads[L]}</div><button type="button" class="sp"`) && f.includes("Even"), "also when every reason is the other team's");
    const soon = { ...live, period: 1, clock: "9:00", luck: null } as LiveGame; ok(renderGame(soon).split("Too soon").length >= 2 && !renderGame({ ...live, luck: null }).includes('class="sp"'), "too soon early, nothing when the estimate is off"); }
  { const g: any = { state: "in", home: { ...live.home, score: 80 }, away: { ...live.away, score: 70 } }, h = topLines(g, { home: ["Orlando going cold from three", "Better finishing at the rim"], away: [] }).head;
    ok(/thanks to better finishing at the rim and Orlando going cold from three$/.test(h), "a headline can't be read as the cold team finishing better at the rim: " + h);
    const why = fs.readFileSync("src/livewhy.ts", "utf8"); ok(!/shooting inside (the arc|and out)/.test(why), "a headline names the shots: at the rim, mid-range or threes"); }
    ok(t({ side: "away", mid: "", took: "retook" }) === "San Antonio just retook the lead and is up 5, thanks to hot three-point shooting", "a new lead", t({ side: "away", mid: "", took: "retook" }));
    ok(t({ side: "away", mid: "and has never trailed" }) === "San Antonio leads by 5 and has never trailed, thanks to hot three-point shooting", "never trailed"); ok(t({ side: "home", mid: "down from 12" }) === "San Antonio leads by 5 thanks to hot three-point shooting", "a story about the other team is left out");
    ok(t({ side: null, mid: "after 9 lead changes" }, 80, 80) === "Tied game after 9 lead changes", "tied"); }
  for (const s of ["away", "home"] as const) { const x = gameNumbers(live, s); ok(2 * (x.rim!.m + x.rest!.m) + 3 * x.three.m + x.ft.m === live[s].score, `the first four rows add up to the score (${s})`); }
  for (const g of [{ ...live, points: null }, { ...live, teams: null }] as LiveGame[]) ok(!/undefined|NaN/.test(renderGame(g)), "what ESPN doesn't send leaves no holes");
  ok(renderGame(live, "WHAT WE SAID").indexOf("WHAT WE SAID") > 0 && part(renderGame(live, "WHAT WE SAID"), "game").includes("What we said before tip") && !renderGame(live).includes("What we said before tip"), "the pregame read is one tap away, and has no row without a read");
  // nothing was dropped: every reason, with its second half in the card
  for (const r of live.why!.rows) ok(renderGame(live).includes(r.fact.replace(/&/g, "&amp;").replace(/'/g, "&#39;")), `reason kept: ${r.fact}`);
  // each reason opens with what happened, its own team's numbers under it; never the old label
  for (const r of live.why!.rows) ok(r.say && r.num && r.unit && r.under && !/\d/.test(r.say) && !/undefined|NaN/.test(r.say + r.num + r.under) && [r.under, r.led?.one, r.led?.two].some((u) => u && text(renderGame(live)).includes(`${r.say} ${u}`.replace(/'/g, "’"))), `opens with what happened: ${r.say}`);
  // one shape for every row: a picture, what happened, its number with what it counts (his words: "You have to say what a number is")
  { const faces = { "5037871": { pid: 467, avg: 19, gp: 27, w: 3 } }, HARPER = poster({ pid: 467, team: live.away.id }, 48, true, true), rows = [...part(renderGame(live, "", null, "", null, "", null, faces), "game").matchAll(/class="hr rr"[^]*?<\/button>/g)].map((m) => m[0]);
    ok(rows.length === live.why!.rows.length && rows.every((x) => /<img|<svg/.test(x) && /<strong>.+?<small>[a-z][^<]+<\/small><\/strong>/.test(x)), "every reason has its picture, its number and what it counts", rows.map((x) => x.replace(/<svg.*?<\/svg>/gs, "")));
    ok(rows.some((x) => x.includes(HARPER)) && rows.every((x) => !x.includes(HARPER) || /Harper/.test(x)), "a reason about a player shows his face"); }
  // a team's reason: one face for a third of it, two otherwise, never an empty jersey (his picks, Dec 30 2026)
  { const men = JSON.parse(fs.readFileSync("scripts/fixtures/gamemen-dec30.json", "utf8")) as GameMen, box = (g: LiveGame, id: string) => g.players.find((p) => p.id === id)!, rowsOf = (g: LiveGame) => [...part(renderGame(g, "", null, "", null, "", null, men), "game").matchAll(/class="hr rr"[^]*?<\/button>/g)].map((m) => m[0]);
    const of = rowsOf(live), team = live.why!.rows.flatMap((r, i) => (r.of ? [{ r, h: of[i] }] : [])); ok(team.length > 1 && team.every(({ r, h }) => r.led && (h.match(/\/f\/player/g) ?? []).length === (h.includes('class="pl2"') ? 2 : 1)), "every team's reason has one face or two", team.map((x) => x.r.led));
    ok(team.every(({ r }) => r.led!.ids.every((id) => box(live, id).side === r.of)), "they play for the team the row is about");
    for (const g of [live, done]) for (const r of g.why!.rows) if (r.led && r.norm?.k === "three") { const l = r.led.ids.map((id) => box(g, id)), m = l.reduce((n, p) => n + p.tpm, 0), a = l.reduce((n, p) => n + p.tpa, 0), two = r.led.two!; ok(two.startsWith(`${m} of ${a} from `) || two.endsWith(`${l[0].tpm} of ${l[0].tpa} each`), `their threes are the box score's: ${two}`); }
    for (const g of [live, done]) for (const r of g.why!.rows) if (r.led && (r.norm?.k === "to" || r.norm?.k === "orb")) { const k = r.norm.k === "to" ? "to" : "oreb", l = g.players.filter((p) => p.side === r.of).map((p) => p[k]).sort((a, b) => b - a), his = r.led.ids.map((id) => box(g, id)[k]); ok(his[0] === l[0] && (his[1] ?? l[1]) === l[1] && (!r.led.one || l[0] > l[1]), `the ones with the most of them: ${r.led.one ?? r.led.two}`); }
    const x = team.find(({ r }) => r.led?.two)!.r, twice = { ...live, why: { ...live.why!, rows: [1, 2].map(() => ({ ...x, led: { ...x.led!, one: "HE DID" } })) } } as LiveGame, [a, b] = rowsOf(twice); ok(a.includes("HE DID") && !a.includes("pl2") && b.includes("pl2") && !b.includes("HE DID"), "nobody stands alone twice on one page");
    ok(!/undefined|NaN/.test(renderGame({ ...live, why: { ...live.why!, rows: live.why!.rows.map((r) => ({ ...r, led: undefined })) } })), "a report saved before this still has its line"); }
  // the two kinds of twos away from the rim sit under their total, which is the Game tab's row
  { const h = part(renderGame(live), "teams"), t = text(h); ok(h.indexOf(">Non-rim 2s<") > 0 && h.indexOf(">Non-rim 2s<") < h.indexOf(">In the paint<") && h.split('class="tgap sub"').length === 3, "non-rim 2s with its two kinds under it"); const x = gameNumbers(live, "away").rest!; ok(new RegExp(`Non-rim 2s ${2 * x.m} pts \\d+ pts ${x.m} of ${x.a} made`).test(t), "its number is the report's", t.slice(0, 400)); }
  // longer headlines get smaller letters, never more room
  ok(noHead("<i>62%</i>", "") === '<div class="hl no"><i>62%</i></div>' && noHead("", "") === "" && /class="hl o".*Writing/.test(noHead("<i>62%</i>", "Writing")), "before tip with no headline: no hole under the chance to win, and a headline on its way says so in its own place");
  ok(headSpace("Short", "").includes('class="vd"') && headSpace("x".repeat(80), "").includes('"vd l1"') && headSpace("x".repeat(100), "").includes('"vd l1 l2"') && headSpace("<b>", "").includes("&lt;b&gt;"), "headline sizes, and words are escaped");
  // before tip
  const tt = zip("pages-dec27").tt, db = (l: any[]) => ({ STATS_DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: l.map((t) => ({ abbr: t.a, split: t.s, vals: JSON.stringify(t.v) })) }) }) }) } }) as any;
  const P = (await seasonPlaces(db(tt), "2026-27"))!, league = JSON.parse(fs.readFileSync("scripts/fixtures/teams-now-dec28.json", "utf8")), v = (a: string, s: string) => tt.find((t: any) => t.a === a && t.s === s).v;
  ok(P.size === 30, "all thirty teams"); { const N = [...P.keys()].map((a) => teamNumbers(v(a, "team"), v(a, "opponent"))), sa = teamNumbers(v("SA", "team"), v("SA", "opponent")); ok(P.get("SA")!.def === 1 + N.filter((x) => x.def < sa.def).length && P.get("SA")!.off === 1 + N.filter((x) => x.off > sa.off).length, "places are teamNumbers', and the lowest defense is 1st"); }
  ok((await seasonPlaces(db(tt.filter((t: any) => t.a !== "SA")), "2026-27")) === null, "29 teams: no places at all");
  const pre = { ...live, state: "pre", players: [], teams: null, why: null } as LiveGame, sheet = placeSheet(pre, P, league), h = renderGame(pre, { head: "San Antonio should win.", sheet, game: "QUESTIONS", teams: "SEASON", players: "OUTLIST" });
  ok(names(h).join() === "Offense,Defense,TS%,FT attempts,Turnovers,Off. rebounds,Out", "before tip: places in the same table", names(h)); ok(!/>TS%</.test(part(h, "teams")), "the places are on the Game tab only");
  ok(/Wemby questionable/.test(text(sheet)) && /Fox/.test(text(sheet)), "who is out, and who is only in doubt", text(sheet));
  ok(part(h, "game").includes("QUESTIONS") && part(h, "teams").includes("SEASON") && part(h, "players").includes("OUTLIST"), "before tip the same three tabs"); ok(part(renderGame(pre), "teams").includes("Nothing here yet"), "an empty tab says so");
  ok(placeSheet(pre, null, null) === "" && names(placeSheet(pre, P, null)).length === 6 && names(placeSheet(pre, null, league)).join() === "Out", "whatever is missing is left out");
  { const h = part(renderGame(live), "players"), at = h.indexOf('class="rot'), cls = (x: string) => new Set([...x.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(" "))), a = cls(h.slice(0, at)), b = cls(h.slice(at));
    ok(at > 0 && ![...a].some((c) => /^p?b[nxs]$/.test(c) && b.has(c)), "the box score's look never reaches the rows of Who played when (it hid a bench player's bars on Dec 29)"); }
  // the Teams tab: the same rows in the same order from the first minute, each with its bar, and a dot in a team's color only for a clear gap from halftime on
  { const rows = (g: LiveGame) => [...part(renderGame(g), "teams").matchAll(/class="tgap[^"]*"[^>]*><b>(.*?)<\/b>/g)].map((m) => m[1]), first = { ...live, period: 1, clock: "9:00" } as LiveGame, tm = (g: LiveGame) => part(renderGame(g), "teams");
    ok(rows(live).length === 18 && rows(live).join() === rows(first).join() && rows(live).join() === rows(done).join(), "teams: the same rows in the same places all game", rows(live)); ok(!/<i style="left/.test(tm(first)) && tm(first).split('class="tbar"').length === 19, "no dot in the first six minutes, but the bar is there");
    ok((tm({ ...live, period: 2, clock: "2:00" } as LiveGame).match(/<i style="left[^"]*background/g) ?? []).length === 0 && (tm(live).match(/<i style="left[^"]*background/g) ?? []).length === (tm(live).match(/class="n[^"]* up"/g) ?? []).length, "a color only from halftime on, and always with a bold number");
    const at = (k: "rim" | "to" | "orb", a: number, h: number, p = 4, c = "0:00") => leanOf({ state: "in", period: p, clock: c } as LiveGame, k, a, h)!;
    ok(at("rim", 30, 30).at === 0.5 && at("rim", 20, 50).at === 1 && at("rim", 50, 20).at === 0 && at("to", 20, 10).at > 0.9, "even in the middle, held at the ends, fewer turnovers leans to the team with fewer"); ok(at("rim", 40, 24).clear === "away" && at("rim", 40, 26).clear === null && at("rim", 30, 16, 2, "0.0").clear === "away" && at("rim", 30, 16, 2, "1:00").clear === null, "16 at the rim is clear, 14 is not, and by halftime 14 is");
    ok(/Points by quarter/.test(tm(live)) && !/>Points by quarter/.test(part(renderGame(live), "players")), "the quarters are here, once"); }
  // the Players tab: starters, then bench, by what a man usually adds, in an order the game never changes
  { const men = JSON.parse(fs.readFileSync("scripts/fixtures/gamemen-dec30.json", "utf8")) as GameMen, pg = (g: LiveGame, m = men) => part(renderGame(g, "", null, "", null, "", null, m), "players"), L = lineup(live, men, "away"), hot = { ...live, players: live.players.map((p, i) => ({ ...p, pts: i })) } as LiveGame;
    ok(L.start?.length === 5 && L.start[0].name === "Wembanyama" || L.start?.[0].name === "Wemby", "the most important starter is first", L.start?.map((p) => p.name)); ok(L.start!.length + L.rest.length === live.players.filter((p) => p.side === "away").length, "everyone is there once");
    ok(lineup(hot, men, "away").start!.map((p) => p.id).join() === L.start!.map((p) => p.id).join(), "points never change the order"); ok(lineup({ ...live, rot: null }, men, "home").start === null && !/>Starters</.test(pg({ ...live, rot: null })), "no starters named when the plays can't say who they were");
    const h = pg(live); ok((h.match(/aria-label="in the game"/g) ?? []).length === 10 && !/in the game/.test(pg(done)), "ten men are marked during a game, nobody after it", (h.match(/aria-label="in the game"/g) ?? []).length);
    ok([...h.matchAll(/<strong[^>]*>(.*?)<\/strong>/g)].every((m) => /^\d+ pts$/.test(m[1])), "every number of points says pts"); ok((h.match(/data-men-to=/g) ?? []).length === 3 && (h.match(/class="mv"/g) ?? []).length === 3, "three views behind the switch");
    const p = live.players[0], as = (pts: number, avg: number, period = 4) => farFrom({ ...live, period, why: null, clock: "3:00" } as LiveGame, { [p.id]: { pid: 1, avg, gp: 30, w: 1 } }, { ...p, pts }); ok(as(36, 23) === 1 && as(10, 28) === -1 && as(0, 8) === 0 && as(22, 24) === 0 && as(30, 23, 1) === 0, "far above, far below, a bench man without points is neither, and nothing before halftime", [as(36, 23), as(10, 28), as(0, 8), as(22, 24), as(30, 23, 1)]);
    ok(!/undefined|NaN/.test(pg(live, {}) + h) && /<svg/.test(pg(live, {})), "nothing known about anyone: jerseys and no holes"); }
  console.log(`${n - fails} of ${n} passed`); process.exit(fails ? 1 : 0);
})();
