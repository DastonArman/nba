/** The table on top of a game's page and its three tabs (src/gamesheet.ts, src/gametabs.ts), on two real games: Jazz at Knicks Dec 23 (over) and Spurs at Knicks Dec 25 (live, 3:46 left). No network. Run: npm run test:gamesheet */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { buildReport } from "../src/gamereport";
import { gameNumbers, placeSheet, seasonPlaces } from "../src/gamesheet";
import { headSpace, TABS } from "../src/gametabs";
import { parseSummary, renderGame, type LiveGame } from "../src/live";
import { topLines } from "../src/livewhy";
import { teamNumbers } from "../stats/src/teamnums";

let n = 0, fails = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", m, got); } };
const zip = (f: string) => JSON.parse(gunzipSync(fs.readFileSync(`scripts/fixtures/${f}.json.gz`)).toString());
const done = buildReport(zip("game-401910178"), 0), live = parseSummary(zip("live-401909097").g, new Map());
const text = (h: string) => h.replace(/<template>.*?<\/template>/gs, "").replace(/<small>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const table = (h: string) => /<table class="s3">.*?<\/table>/s.exec(h)?.[0] ?? "", names = (h: string) => [...table(h).matchAll(/<th scope="row">(.*?)<\/th>/gs)].map((m) => text(m[1]));
const part = (h: string, k: string) => { const at = h.indexOf(`data-p="${k}"`), next = TABS.map(([x]) => h.indexOf(`data-p="${x}"`)).filter((i) => i > at)[0] ?? h.length; return h.slice(at, next); };

(async () => {
  const ROWS = ["Rim", "Non-rim 2s", "Threes", "Free Throws", "Turnovers", "Off. rebounds", "Top scorers", "Most fouls"];
  for (const [what, g] of [["over", done], ["live", live], ["just started", { ...live, luck: null, why: null, wp: [], moments: [], players: live.players.map((p) => ({ ...p, pts: 0, pf: 0 })) } as LiveGame]] as const) {
    const h = renderGame(g); ok(names(h).join() === ROWS.join(), `${what}: the same rows in the same order`, names(h));
    ok(part(h, "game").includes('class="s3"') && part(h, "teams").includes("Team comparison") && part(h, "players").includes(">Box score<") && !part(h, "game").includes(">Box score<"), `${what}: each part is under its own tab`);
    ok((h.match(/class="gt"/g) ?? []).length === 3 && (h.match(/data-tab-to=/g) ?? []).length === 3 && h.indexOf('class="tb"') < h.indexOf('data-p="game"'), `${what}: three tabs, under the score`);
    ok(h.indexOf('class="hl"') < h.indexOf('class="s3"'), `${what}: the space for the headline is there even with nothing to say`);
  }
  // the lead first, said once, with its space held before the first baskets
  { const h = renderGame(live), first = part(h, "game"); ok(first.indexOf('class="hl"') < first.indexOf('class="gc"') && first.indexOf('class="gc"') < first.indexOf('class="s3"'), "live: headline, lead, table");
    ok(/San Antonio leads by 5, down from 16, thanks to/.test(text(h)) && !h.includes(live.why!.title), "one headline tells the lead and how it got there", text(h).slice(0, 300)); ok(renderGame(done).includes(done.why!.title), "a finished game keeps the graph's title");
    ok(renderGame({ ...live, period: 1, why: null, wp: [] } as LiveGame).includes("gc soon") && !renderGame({ ...live, why: null, wp: [] } as LiveGame).includes("gc soon"), "the graphs' space is held only at the start");
    ok(h.includes("See it on ESPN") && h.split('class="pbx"').length === 3, "ESPN has a row of its own, and both teams a box score"); }
  { const g = (h: number, a: number) => ({ state: "in", home: { ...live.home, score: h }, away: { ...live.away, score: a } }), E = { home: [], away: ["Hot three-point shooting"] }, t = (m: any, h = 74, a = 79) => topLines(g(h, a), E, null, m).head;
    ok(t({ side: "away", mid: "", took: "retook" }) === "San Antonio just retook the lead and is up 5, thanks to hot three-point shooting", "a new lead", t({ side: "away", mid: "", took: "retook" }));
    ok(t({ side: "away", mid: "and has never trailed" }) === "San Antonio leads by 5 and has never trailed, thanks to hot three-point shooting", "never trailed"); ok(t({ side: "home", mid: "down from 12" }) === "San Antonio leads by 5 thanks to hot three-point shooting", "a story about the other team is left out");
    ok(t({ side: null, mid: "after 9 lead changes" }, 80, 80) === "Tied game after 9 lead changes", "tied"); }
  for (const s of ["away", "home"] as const) { const x = gameNumbers(live, s); ok(2 * (x.rim!.m + x.rest!.m) + 3 * x.three.m + x.ft.m === live[s].score, `the first four rows add up to the score (${s})`); }
  { const t = text(table(renderGame(live))); ok(/17 17 of 22 Free Throws 5 5 of 7/.test(t) && /13 Turnovers 14/.test(t) && /22% Off\. rebounds 25%/.test(t), "real numbers, visitor on the left and home on the right", t);
    ok(/<td class="up">13<\/td><th[^>]*>(?:(?!<\/th>).)*Turnovers.*?<td>14<\/td>/s.test(table(renderGame(live))), "fewer turnovers is the better number"); }
  ok(renderGame({ ...live, points: null }).includes(">Twos<") && names(renderGame({ ...live, teams: null })).join() === "Top scorers,Most fouls", "what ESPN doesn't send leaves its rows out, not wrong");
  { const h = renderGame({ ...live, players: live.players.map((p) => ({ ...p, pts: 0, pf: 0 })) }); ok(/<td>–<\/td><th scope="row">Top scorers<\/th><td>–<\/td>/.test(h), "nobody has scored: a dash holds the place"); }
  ok(renderGame(live, "WHAT WE SAID").indexOf("WHAT WE SAID") > 0 && part(renderGame(live, "WHAT WE SAID"), "game").includes("What we said before tip") && !renderGame(live).includes("What we said before tip"), "the pregame read is one tap away, and has no row without a read");
  { const long = renderGame({ ...live, players: live.players.map((p) => (p.name === "Brunson" ? { ...p, name: "Alexander-Walker" } : p)) }), two = long.split('<table class="s3 nmid">')[1] ?? ""; ok(/Top scorers.*Most fouls/s.test(two.split("</table>")[0]) && names(long).length === 6 && !renderGame(live).includes("s3 nmid"), "a very long name gets a wider spot, and only then"); }
  // nothing was dropped: every reason, with its second half in the card
  for (const r of live.why!.rows) ok(renderGame(live).includes(r.fact.replace(/&/g, "&amp;").replace(/'/g, "&#39;")), `reason kept: ${r.fact}`);
  // each reason opens with what happened, its own team's numbers under it; never the old label
  for (const r of live.why!.rows) ok(r.say && r.nums && !/\d/.test(r.say) && !/undefined|NaN/.test(r.say + r.nums) && text(renderGame(live)).includes(`${r.say.replace(/'/g, "’")} ${r.nums.replace(/'/g, "’")}`), `opens with what happened: ${r.say}`);
  // the two kinds of twos away from the rim sit under their total, which is the Game tab's row
  { const h = part(renderGame(live), "teams"), t = text(h); ok(h.indexOf(">Non-rim 2s<") > 0 && h.indexOf(">Non-rim 2s<") < h.indexOf(">Non-Rim Paint 2s<") && h.split('<tr class="pt">').length === 3, "non-rim 2s with its two kinds under it"); const x = gameNumbers(live, "away").rest!; ok(t.includes(`Non-rim 2s ${2 * x.m} ${x.m} of ${x.a}`), "the same number on both tabs", t.slice(0, 400)); }
  // longer headlines get smaller letters, never more room
  ok(headSpace("Short", "").includes('class="vd"') && headSpace("x".repeat(80), "").includes('"vd l1"') && headSpace("x".repeat(100), "").includes('"vd l1 l2"') && headSpace("<b>", "").includes("&lt;b&gt;"), "headline sizes, and words are escaped");
  // before tip
  const tt = zip("pages-dec27").tt, db = (l: any[]) => ({ STATS_DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: l.map((t) => ({ abbr: t.a, split: t.s, vals: JSON.stringify(t.v) })) }) }) }) } }) as any;
  const P = (await seasonPlaces(db(tt), "2026-27"))!, league = JSON.parse(fs.readFileSync("scripts/fixtures/teams-now-dec28.json", "utf8")), v = (a: string, s: string) => tt.find((t: any) => t.a === a && t.s === s).v;
  ok(P.size === 30, "all thirty teams"); { const N = [...P.keys()].map((a) => teamNumbers(v(a, "team"), v(a, "opponent"))), sa = teamNumbers(v("SA", "team"), v("SA", "opponent")); ok(P.get("SA")!.def === 1 + N.filter((x) => x.def < sa.def).length && P.get("SA")!.off === 1 + N.filter((x) => x.off > sa.off).length, "places are teamNumbers', and the lowest defense is 1st"); }
  ok((await seasonPlaces(db(tt.filter((t: any) => t.a !== "SA")), "2026-27")) === null, "29 teams: no places at all");
  const pre = { ...live, state: "pre", players: [], teams: null, why: null } as LiveGame, sheet = placeSheet(pre, P, league), h = renderGame(pre, { head: "San Antonio should win.", sheet, game: "QUESTIONS", teams: "SEASON", players: "OUTLIST" });
  ok(names(h).join() === "Offense,Defense,TS%,FT attempts,Turnovers,Off. rebounds,Out", "before tip: places in the same table", names(h)); ok(names(h).indexOf("Turnovers") === ROWS.indexOf("Turnovers") && names(h).indexOf("Off. rebounds") === ROWS.indexOf("Off. rebounds"), "turnovers and rebounds sit in the same two rows before and during a game");
  ok(/Wemby questionable/.test(text(sheet)) && /Fox/.test(text(sheet)), "who is out, and who is only in doubt", text(sheet));
  ok(part(h, "game").includes("QUESTIONS") && part(h, "teams").includes("SEASON") && part(h, "players").includes("OUTLIST"), "before tip the same three tabs"); ok(part(renderGame(pre), "teams").includes("Nothing here yet"), "an empty tab says so");
  ok(placeSheet(pre, null, null) === "" && names(placeSheet(pre, P, null)).length === 6 && names(placeSheet(pre, null, league)).join() === "Out", "whatever is missing is left out");
  { const h = part(renderGame(live), "players"), at = h.indexOf('class="rot'), cls = (x: string) => new Set([...x.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(" "))), a = cls(h.slice(0, at)), b = cls(h.slice(at));
    ok(at > 0 && ![...a].some((c) => /^p?b[nxs]$/.test(c) && b.has(c)), "the box score's look never reaches the rows of Who played when (it hid a bench player's bars on Dec 29)"); }
  console.log(`${n - fails} of ${n} passed`); process.exit(fails ? 1 : 0);
})();
