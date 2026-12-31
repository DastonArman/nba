/** Tests for the live game view parsers and renderers (src/live.ts). Run: npm run test:live
 *  Fixtures are ESPN-shaped (site.api.espn.com summary + scoreboard field names). Players/teams from the stored ESPN box of HOU vs MEM, Dec 18 2026. */
import { nick } from "../src/rows";
import { boardFragment, parseSummary, parseScoreboard, renderGame, renderBoard, nightOf, seasonOf, elapsedFrac, top3, trimQuote, espnJson, type Baseline, whyRow, pickMoments, LIVE_CSS } from "../src/live";
import { tvChips } from "../src/watch";
import { LIST_JS, lit } from "../src/gamelist";
import { lion } from "../src/lion";
import type { Today } from "../src/picks";
import { minutes, parsePlays, boxFrom, decompose, tail, who, threesSeen, topLines, LEAGUE_DEFAULT } from "../src/livewhy";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string) => { n++; if (!c) { fails++; console.log("FAIL", msg); } };

const LABELS = ["MIN", "PTS", "FG", "3PT", "FT", "REB", "AST", "TO", "STL", "BLK", "OREB", "DREB", "PF", "+/-"];
const P = (id: string, name: string, min: number, pts: number, fg: string, tp: string, reb: number, ast: number, to: number, pf: number, pm: string) =>
  ({ athlete: { id, displayName: name, shortName: name }, stats: [String(min), String(pts), fg, tp, "0-0", String(reb), String(ast), String(to), "0", "0", "0", String(reb), String(pf), pm] });
const hou = [P("1", "A. Sengun", 24, 15, "6-10", "1-1", 4, 5, 1, 2, "+12"), P("2", "M. Smart", 16, 12, "4-6", "4-5", 0, 2, 0, 1, "+4"), P("3", "K. Durant", 20, 10, "4-5", "0-1", 1, 2, 1, 1, "+14"),
  P("4", "A. Thompson", 22, 9, "4-7", "1-2", 3, 3, 1, 2, "+9"), P("5", "T. Eason", 18, 9, "3-5", "2-3", 5, 1, 0, 2, "+15"), P("6", "J. Smith Jr.", 20, 7, "3-8", "1-3", 4, 1, 0, 1, "+8"),
  P("7", "R. Sheppard", 14, 6, "2-6", "0-2", 1, 1, 1, 0, "+7"), P("8", "F. VanVleet", 19, 4, "2-8", "0-4", 2, 5, 0, 1, "+10"), P("9", "C. Capela", 9, 2, "1-2", "0-0", 4, 0, 0, 1, "+3")];
const mem = [P("21", "C. Spencer", 20, 16, "5-7", "2-3", 3, 2, 3, 1, "-6"), P("22", "T. Hendricks", 17, 9, "3-8", "2-4", 2, 1, 0, 2, "-10"), P("23", "J. Grant", 16, 8, "3-6", "0-2", 1, 1, 0, 1, "-8"),
  P("24", "S. Pippen Jr.", 14, 8, "3-5", "1-2", 1, 2, 1, 1, "-4"), P("25", "C. Coward", 18, 7, "3-9", "1-4", 4, 0, 3, 2, "-12"), P("26", "J. Small", 15, 6, "2-5", "2-3", 2, 3, 2, 1, "-11"),
  P("27", "Z. Edey <img>", 13, 5, "2-3", "1-1", 4, 0, 1, 4, "-9"), P("28", "J. Wells", 18, 0, "0-8", "0-6", 3, 0, 1, 1, "-11"), P("29", "I. Stewart", 12, 2, "1-3", "0-1", 3, 0, 1, 2, "-3")];
// Scoring plays: back and forth to 63-61 (Q3 9:40), then HOU 11-0
const plays: any[] = [];
let h = 0, a = 0, k = 0;
const add = (team: "10" | "29", v: number, period: number, clock: string) => { if (team === "10") h += v; else a += v; plays.push({ id: String(++k), scoringPlay: true, scoreValue: v, team: { id: team }, period: { number: period }, clock: { displayValue: clock }, homeScore: String(h), awayScore: String(a) }); };
for (let i = 0; i < 31; i++) { add(i % 2 ? "10" : "29", 2, 1 + Math.floor(i / 11), "5:00"); }
while (h < 63 || a < 59) { if (h < 63) add("10", 1, 3, "10:30"); if (a < 59) add("29", 1, 3, "10:00"); } add("29", 2, 3, "9:45");
plays.push({ id: "x", scoringPlay: false, text: "Edey foul", period: { number: 3 }, clock: { displayValue: "9:50" } });
add("10", 2, 3, "9:40"); add("10", 3, 3, "8:55"); add("10", 2, 3, "8:20"); add("10", 1, 3, "7:30"); add("10", 3, 3, "6:12");
const team = (id: string, abbr: string, name: string, short: string, color: string, home: boolean, score: number, rec: string) =>
  ({ homeAway: home ? "home" : "away", score: String(score), team: { id, abbreviation: abbr, displayName: name, shortDisplayName: short, color }, record: [{ type: "total", summary: rec }], linescores: [{ displayValue: "22" }, { displayValue: "30" }, { displayValue: "22" }] });
const summary = (state: string) => ({
  header: { id: "401910140", competitions: [{ date: "2026-12-19T00:00Z", status: { period: 3, displayClock: "6:12", type: { state, shortDetail: state === "post" ? "Final" : "6:12 - 3rd" } },
    competitors: [team("10", "HOU", "Houston Rockets", "Rockets", "ce1141", true, h, "18-8"), team("29", "MEM", "Memphis Grizzlies", "Grizzlies", "5d76a9", false, a, "11-16")], broadcasts: [{ names: ["NBA League Pass", "Space City Home Network"] }] }] },
  boxscore: { players: [{ team: { id: "10" }, statistics: [{ labels: LABELS, athletes: hou }] }, { team: { id: "29" }, statistics: [{ labels: LABELS, athletes: [...mem, { athlete: { id: "30", shortName: "DNP Guy" }, didNotPlay: true, stats: [] }] }] }] },
  plays, winprobability: [0.5, 0.45, 0.6, 0.55, 0.7, 0.86].map((x) => ({ homeWinPercentage: x })),
  injuries: [{ team: { id: "29" }, injuries: [{ athlete: { shortName: "J. Morant" }, status: "Out" }, { athlete: { shortName: "Probable Guy" }, status: "Day-To-Day" }] }],
});

ok(h === 74 && a === 61, `fixture score ${h}-${a}`);
const base = new Map<string, Baseline>([["2", { ppg: 6.7, fg: 34, tp: 28, tpa: 86, gp: 21 }], ["1", { ppg: 21, fg: 55, tp: 30, tpa: 40, gp: 25 }]]);
const g = parseSummary(summary("in"), base, 1000);
ok(g.state === "in" && g.home.abbr === "HOU" && g.home.score === 74 && g.away.score === 61, "score + sides");
ok(g.home.record === "18-8" && g.home.color === "#ce1141", "record + color");
ok(g.players.length === 18, `DNP skipped (${g.players.length})`);
ok(top3(g.players, "home").map((p) => p.name).join() === "Sengun,Smart,K. Durant", "top 3 HOU");
ok(top3(g.players, "away")[0].name === "C. Spencer", "top MEM");
const kinds = g.moments.map((m) => m.kind);
console.log("moments:", g.moments.map((m) => m.html.replace(/<[^>]+>/g, "")));
ok(g.moments.length === 3, "3 moments");
ok(g.moments[0].kind === "run" && /11-0 run/.test(g.moments[0].html) && /Q3 9:40/.test(g.moments[0].html), "11-0 run since Q3 9:40");
ok(g.moments.some((m) => /Smart.*(4-5 from 3.*season 28%|on pace for 19 \(season 7\))/.test(m.html)), "Smart vs season");
ok(g.moments.filter((m) => /Smart/.test(m.html)).length === 1, "one moment per player");
void kinds;
ok(g.moments.some((m) => m.kind === "fouls" && /Edey &lt;img&gt; <b>4 fouls<\/b> in Q3/.test(m.html)) || g.moments.some((m) => m.kind === "cold"), "fouls or cold present");
const html = renderGame(g);
ok(!html.includes("<img>") && html.includes("&lt;img&gt;"), "names escaped");
ok(html.includes("HOU 86%"), "win % label");
ok(html.includes('data-state="in"') && html.includes(">Box score<") && html.includes("PBPStats") === false, "live render, no PBPStats cite without as-of");
g.baseAsOf = "2026-12-19";
ok(renderGame(g).includes("Season numbers through Dec 19."), "baseline cite");

// final: no runs or foul trouble, blown-lead wording
const f = parseSummary(summary("post"), base);
ok(f.state === "post" && !f.moments.some((m) => m.kind === "run" || m.kind === "fouls"), "final has no run/foul moments");
ok(renderGame(f).includes('data-state="post"') && renderGame(f).includes("What mattered"), "final render");

// pregame: no score
const pre = parseSummary(summary("pre"), base);
const ph = renderGame(pre, `<details class="more pre" open><summary>Pregame read</summary>x</details>`);
ok(pre.players.length === 0 && !("injuries" in pre), "before tip: no players, and ESPN's bare Out label is not passed on (it can mean last night's game)");
ok(ph.includes("Pregame read") && !ph.includes("Injury report"), "before tip the page is the pregame read, with no second injury list under it");
{ const r = renderGame(g, "PRE"); ok(r.indexOf('class="gc"') > 0 && r.indexOf('class="gc"') < r.indexOf('class="why"') && !r.includes("PRE") && r.indexOf("/preview") > r.indexOf('class="why"') && r.indexOf("/preview") < r.indexOf('data-p="teams"') && r.indexOf(">Box score<") > r.indexOf('data-p="players"'), "order: the lead, why, the way to the pregame read; the box score under Players"); }
{ const sd = (id: string, abbr: string) => ({ id, abbr, name: abbr, short: abbr, score: 50, record: "", color: "#000" });
  const pl = [{ id: "p", name: "A. B", side: "home" as const, min: 20, pts: 15, reb: 0, ast: 0, to: 0, pf: 0, fgm: 5, fga: 8, tpm: 5, tpa: 6, pm: 0 },
    { id: "q", name: "C. D", side: "away" as const, min: 20, pts: 4, reb: 0, ast: 0, to: 0, pf: 0, fgm: 2, fga: 10, tpm: 0, tpa: 3, pm: 0 }];
  const bs = new Map<string, Baseline>([["p", { ppg: 20, fg: 45, tp: 35, tpa: 100, gp: 20 }], ["q", { ppg: 12, fg: 47, tp: 34, tpa: 80, gp: 20 }]]);
  const lv = pickMoments({ state: "in", period: 3, clock: "5:00", home: sd("1", "H"), away: sd("2", "A") }, [], pl, bs);
  ok(lv.some((m) => m.kind === "hot") && !/likely|\bhot from|due/.test(JSON.stringify(lv).replace(/class=[^>]*/g, "")), "shooting is told as it happened, never as a forecast");
  const ps = pickMoments({ state: "post", period: 4, clock: "0.0", home: sd("1", "H"), away: sd("2", "A") }, [], pl, bs);
  ok(ps.length > 0 && !ps.some((m) => m.call), "final: same facts, no calls"); }
ok(!f.moments.some((m) => m.call), "no calls after the final");
ok(whyRow({ side: "home", kind: "hot", pri: 1, html: "X <b>5-6</b>" }).includes('<td class="k">Shooting</td>'), "why row: its tag");
ok(!whyRow({ side: "home", kind: "run", pri: 1, html: "HOU run" }).includes("<em>"), "why row: no call, no red");
ok(/clip-path="url\(#w[^)]*u\)"/.test(renderGame(g)) && /class="an sd"[^>]*>Rockets</.test(renderGame(g)), "no play-by-play: falls back to the win line, shaded by team side");
ok(ph.includes("League Pass") && !ph.includes("Space City"), "TV: local-only game shows League Pass");

// scoreboard
const sb = { events: [
  { id: "1", date: "2026-12-20T00:00Z", competitions: [{ status: { type: { state: "post", shortDetail: "Final" } }, competitors: [team("1", "ATL", "Atlanta Hawks", "Hawks", "c8102e", true, 100, ""), team("2", "BOS", "Boston Celtics", "Celtics", "007a33", false, 90, "")] }] },
  { id: "2", date: "2026-12-20T03:00Z", competitions: [{ status: { type: { state: "pre", shortDetail: "10:00 PM" } }, competitors: [team("9", "GS", "Golden State Warriors", "Warriors", "1d428a", true, 0, ""), team("13", "LAL", "Los Angeles Lakers", "Lakers", "552583", false, 0, "")] }] },
  { id: "3", date: "2026-12-20T01:00Z", competitions: [{ status: { type: { state: "in", shortDetail: "Q2 4:00" } }, competitors: [team("10", "HOU", "Houston Rockets", "Rockets", "ce1141", true, 50, ""), team("29", "MEM", "Memphis Grizzlies", "Grizzlies", "5d76a9", false, 48, "")] }] },
  { id: "4", date: "2026-12-20T00:30Z", competitions: [{ status: { type: { state: "pre" } }, competitors: [team("5", "CLE", "Cleveland Cavaliers", "Cavaliers", "860038", true, 0, ""), team("6", "DET", "Detroit Pistons", "Pistons", "c8102e", false, 0, "")] }] }] };
const rows = parseScoreboard(sb);
// what the list reads: picks, stars and taps (src/picks.ts, src/stars.ts, src/taps.ts)
const parts = { good: 0, close: 0, stars: 0, follow: 0, tv: 0 }, star = (short: string, playing: "playing" | "maybe" | "doubtful" | "out", power: number) => ({ pid: power, name: short, short, power, followed: false, playing });
const today: Today = { picks: new Map([["2", { score: 80, pick: true, reason: "Steph and Luka", news: "Should be <close>", parts }], ["4", { score: 90, pick: false, reason: "Not shown", news: "Not shown", parts }]]), report: "2026-12-19T17:30:00Z", taps: new Map([["2", { deanna: -1 as const, daston: 1 as const }]]),
  margins: new Map([["1", 1], ["3", 4]]), stars: { "24": [star("Wemby", "doubtful", 12), star("Harper", "playing", 5)], "13": [star("Luka", "out", 12), star("Reaves", "maybe", 6)], "9": [star("Steph", "playing", 11)] } };
const bh = renderBoard(rows, "20261219", Date.parse("2026-12-19T20:00:00Z"), today, new Map(), "daston");
// the home team is the second name in every stacked list and on a game's page, and the small print agrees (Daston, Dec 28 2026: "Shouldn't home team be on bottom?")
{ const all = rows.map((r) => ({ ...r, state: "pre" as const }));
  const early = renderBoard(all, "20261219", 0, today, new Map(), "daston"), two = early.split('<div class="ongame').slice(1).map((m) => { const r = rows.find((x) => x.id === m.match(/data-g="(\d+)"/)![1])!, t = [...m.split('class="tap"')[0].matchAll(/<b>([^<]+)<\/b>/g)].map((x) => x[1]); return t.length === 2 && t[1] === nick(r.home) && t[0] === nick(r.away); });
  ok(two.length === rows.length && two.every(Boolean), `the home team is on the bottom (${two})`); }
ok(/<h1>Lion’s NBA<\/h1><span>Sat, Dec 19/.test(bh) && !/Must watch|Skip|Best tonight/.test(bh), "no ranked groups");
{ const at = (id: string) => bh.indexOf(`href="/game/${id}"`), h = (t: string) => bh.search(new RegExp(`<h2 class="gh"[^>]*>${t}</h2>`)); ok(h("[^<]*to watch[^<]*") >= 0 && h("[^<]*to watch[^<]*") < at("2") && at("2") < h("Also on now") && h("Also on now") < at("3") && at("3") < h("Also later") && h("Also later") < at("4") && at("4") < h("Finished") && h("Finished") < at("1"), "once a game is on: what to watch, what else is on, what else is later, what is finished"); }
ok(bh.replace(/<svg class="pl"[^]*?<\/svg>/g, "").includes('<s class="fc"><u>Luka out</u></s> <i class="fc"><u>Reaves in doubt</u></i>') && bh.replace(/<svg class="pl"[^]*?<\/svg>/g, "").includes('<span class="fc"><u>Steph</u></span>'), "stars: out is gray and crossed, unsure has a question mark, in the order given");
ok(bh.includes("<em>Should be &lt;close&gt;</em>") && !bh.includes("Our pick") && !bh.includes("Steph and Luka") && !bh.includes("Not shown"), "a reason only on our pick, never a second label for it, never repeating the names in the row, and it can't hold code");
{ // a tap stays on its game before, during and after it, with the name of who tapped (Daston, Dec 28 2026); a visitor never sees any of it
  const T = (o: Record<string, Record<string, number>>, who: string | null) => renderBoard(rows, "20261219", 0, { ...today, taps: new Map(Object.entries(o)) as Today["taps"] }, new Map(), who), all = { "1": { daston: -1 }, "2": { deanna: 1 }, "3": { deanna: -1, daston: 1 }, "4": { daston: 1 } };
  const h = T(all, "daston"); for (const [id, v, x, by] of [["1", -1, 0, ""], ["2", 0, 1, "Deanna"], ["3", 1, -1, "Deanna"], ["4", 1, 0, ""]] as const) ok(h.includes(`data-g="${id}" data-p="${id === "2" ? 1 : 0}" data-v="${v}" data-me="Daston" data-x="${x}" data-by="${by}"`), `game ${id} (${rows.find((r) => r.id === id)!.state}) carries its marks`);
  ok(!/daston|deanna|data-(?:g|p|v|x|tap|by|me)\b|Tap to change/i.test(T(all, null)) && (T(all, null).match(/class="mb"/g) ?? []).length === 1 && T(all, null) === T({}, null), "a visitor sees our pick's ball, no names, nothing to mark, and nothing of what was tapped"); ok((T(all, null).match(/data-sheet/g) ?? []).length >= 1 && /<template><h3>Worth watching<\/h3>.*?<a href="\/login">sign in/.test(T(all, null)) && !T(all, "daston").includes('href="/login"'), "a visitor's tap on the ball says it takes a sign-in (Dec 29 2026: Deanna's phone wasn't signed in and nothing happened)"); ok(!/marks mean|Orange ball:|Crossed out|New York time|updated just now/.test(h + T(all, null)) && !/thumb/i.test(h), "no list of what the marks mean, and no small print in its place (Daston, Dec 29 2026: \"This is horrid slop\")");
  ok(lit(true, {}, "daston") && !lit(false, {}, "daston") && !lit(true, { deanna: -1 }, "daston") && ["daston", "deanna"].every((w) => !lit(true, { daston: 1, deanna: -1 }, w) && lit(false, { deanna: -1, daston: 1 }, w)) && lit(false, { deanna: 1, daston: 0 }, "daston") && lit(true, { daston: -1 }, null), "the ball: the last tap, the same for both of them, then our pick; a visitor's is our pick alone");
  { const x = (w: string) => /data-g="3"[^>]*/.exec(T({ "3": { daston: 1, deanna: -1 } }, w))![0]; ok(/data-v="0" data-me="Daston" data-x="-1" data-by="Deanna"/.test(x("daston")) && /data-v="-1" data-me="Deanna" data-x="1" data-by="Daston"/.test(x("deanna")), "when they disagree the last tap shows on both phones, and taking it back brings the other one's back"); } ok(!/yellow| our"/.test(h), "no yellow edge");
}
{ // before the first tip Lion says how much of a night it is
  const pre = rows.map((r) => ({ ...r, state: "pre" as const })), P = (score: number, pick: boolean) => ({ score, pick, reason: "", news: "", parts }), H = (p: Record<string, ReturnType<typeof P>>, taps: Record<string, Record<string, number>> = {}, who: string | null = "daston", games = pre) => { const m = /<div class="lh zh"[^>]*><h2 class="gh"[^>]*>([^<]+)<\/h2>(<svg.*?<\/svg>)/.exec(renderBoard(games, "20261219", 0, { ...today, picks: new Map(Object.entries(p)), taps: new Map(Object.entries(taps)) as Today["taps"] }, new Map(), who).split("<template data-heads>")[0]); return m ? `${m[1]}:${m[2] === lion("watch", 48) ? "up" : m[2] === lion("nap", 48) ? "asleep" : "?"}` : "none"; };
  const is = (got: string, want: string, why: string) => ok(got === want, `${why} (${got})`), p = { "1": P(80, true), "2": P(40, true), "3": P(60, false), "4": P(20, false) };
  const n = (p: Record<string, ReturnType<typeof P>>, taps: Record<string, Record<string, number>> = {}, who: string | null = "daston") => (renderBoard(pre, "20261219", 0, { ...today, picks: new Map(Object.entries(p)), taps: new Map(Object.entries(taps)) as Today["taps"] }, new Map(), who).match(/class="ongame pre wa/g) ?? []).length;
  is(`${H(p)} ${n(p)}`, "One worth watching today:up 1", "a pick that is only the best of a thin night doesn't count"); is(`${H(p, { "4": { deanna: 1 } })} ${n(p, { "4": { deanna: 1 } })}`, "Two worth watching today:up 2", "a game either said yes to counts"); is(H(p, { "1": { deanna: -1 } }), "No must-watch games today:asleep", "a pick they turned down doesn't");
  is(`${H(p, { "4": { deanna: 1 } }, null)} ${n(p, { "4": { deanna: 1 } }, null)}`, "One worth watching today:up 1", "a visitor's list never shows where they tapped"); is(H({ "1": P(80, false) }, {}, "daston", [pre[0]]), "One worth watching today:up", "a night with one game, which is never marked a pick"); is(H({}), "none", "nothing to judge by, no Lion");
  ok(H({ ...p, "2": P(80, true) }, {}, "daston", rows).includes("to watch"), "once a game is on, the groups take over"); }
{ const T0 = Date.parse("2026-12-19T20:00:00Z"), at = (h: number) => renderBoard(rows, "20261219", T0, { ...today, report: new Date(T0 - h * 3600_000).toISOString() }, new Map(), "daston");
  ok(renderBoard(rows, "20261219", 0).includes("No injury news yet, so no stars shown.") && !/njury news/.test(at(1)) && at(4).includes("Injury news is from 11:00 AM."), "injuries: the page speaks up only when the news is missing or hours old"); }
ok(/data-g="2" data-p="1" data-v="1"/.test(bh) && /data-g="2" data-p="1" data-v="0" data-me="Deanna" data-x="1" data-by="Daston"/.test(renderBoard(rows, "20261219", 0, today, new Map(), "deanna")), "both see the last tap");
ok((bh.match(/data-tap/g) ?? []).length === rows.length, "one ball to tap on every game, started or not");
{ const same = renderBoard([rows[1], { ...rows[3], start: rows[1].start }], "20261219", 0, today); ok((same.match(/<time[^>]*>10:00<\/time>/g) ?? []).length === 2, "every game says when it starts"); }
ok(/data-night="20261219" data-begun/.test(renderBoard(rows, "20261219", 0)) && !/data-begun/.test(renderBoard([rows[1]].map((g) => ({ ...g, state: "pre" }) as GameRow), "20261219", 0)), "once a game is on, last night leaves home");
ok((() => { try { new Function(LIST_JS); return true; } catch { return false; } })(), "the list's script parses");
// TV: national beats local; Knicks/Nets with only MSG/YES = can't watch
const nyk = (tv: string[]) => ({ tv, home: { id: "18" } as any, away: { id: "2" } as any });
ok(JSON.stringify(tvChips(nyk(["MSG", "NBC Sports Boston"]))) === JSON.stringify({ chips: ["MSG"], cantWatch: true, national: false }), "MSG-only Knicks game flagged");
ok(JSON.stringify(tvChips({ tv: ["NBA League Pass", "MNMT", "DAZN (YES)"], home: { id: "17" } as any, away: { id: "27" } as any })) === JSON.stringify({ chips: ["YES"], cantWatch: true, national: false }), "real ESPN Nets payload: DAZN (YES) only = can't watch");
ok(JSON.stringify(tvChips({ tv: ["NBCSN"], home: { id: "5" } as any, away: { id: "18" } as any })) === JSON.stringify({ chips: ["Peacock"], cantWatch: false, national: true }), "real Dec 21 NY@CLE: NBCSN = Peacock, watchable");
ok(parseSummary({ header: { id: "1", competitions: [{ status: { type: { state: "pre" } }, competitors: [{ homeAway: "home", team: { id: "13" } }, { homeAway: "away", team: { id: "11" } }], broadcasts: [{ market: { type: "National" }, media: { shortName: "NBA TV" } }] }] } }, new Map()).tv.includes("NBA TV"), "summary broadcasts (media.shortName) are read, like the scoreboard");
ok(tvChips(nyk(["ESPN", "MSG"])).cantWatch === false && tvChips(nyk(["ESPN", "MSG"])).chips.join() === "ESPN", "national Knicks game watchable");
ok(tvChips({ tv: ["Prime Video", "FanDuel SN"], home: { id: "1" } as any, away: { id: "2" } as any }).chips.join() === "Prime", "Prime normalized");
ok(tvChips({ tv: ["Space City Home Network"], home: { id: "10" } as any, away: { id: "29" } as any }).chips.join() === "League Pass", "local-only = League Pass");
const nb = renderBoard([{ ...rows[3], home: { ...rows[3].home, id: "18", abbr: "NYK" }, tv: ["MSG"] }], "20261219", 0);
ok(nb.includes("Can’t watch in New York"), "the list says a game is blacked out");
const fin = renderBoard([rows[0]], "20261219", 0);
ok(!fin.includes(" vt\"") && !fin.includes("Crossed out"), "nothing to pick on finals");

// time helpers
ok(nightOf(new Date("2026-12-20T04:50:00Z")) === "20261219", "11:50 PM ET is Dec 19 night");
ok(nightOf(new Date("2026-12-20T12:00:00Z")) === "20261220", "7 AM ET is Dec 20");
ok(seasonOf(new Date("2026-12-20T12:00:00Z")) === "2026-27" && seasonOf(new Date("2027-04-01T12:00:00Z")) === "2026-27", "season");
ok(Math.abs(elapsedFrac(3, "6:12") - (1440 + 348) / 2880) < 1e-9 && elapsedFrac(5, "2:00") === 1, "elapsed");
ok(trimQuote("One. ".repeat(100)).endsWith("…") && trimQuote("short") === "short", "trimQuote");

// why engine: a small made-up game with known answers. Base rates: every shooter 36% from three, so 6 of 7 is loud.
const ZERO = { fgm: 1, fga: 2, tpm: 0, tpa: 1, ftm: 0, fta: 1, oreb: 1, dreb: 1, ast: 1, to: 1, stl: 0, blk: 0, paint: 2, fast: 0, offTo: 0, pf: 1, big: 0 };
{ const mk = (rows: [string, string, number, string, boolean, number, string?][]) => { let H = 0, A = 0; return { header: { id: "9", competitions: [{ status: { period: rows[rows.length - 1][2], displayClock: rows[rows.length - 1][3], type: { state: "in" } }, competitors: [] as any[] }] }, boxscore: { players: [{ team: { id: "10" }, statistics: [{ labels: LABELS, athletes: hou }] }, { team: { id: "29" }, statistics: [{ labels: LABELS, athletes: mem }] }] },
    plays: rows.map(([type, team, period, clock, made, pts, who], i) => { if (made) { if (team === "10") H += pts; else A += pts; } return { id: String(i), type: { text: type }, text: `${type} 25-foot`.replace("Layup Shot 25-foot", "Layup Shot 1-foot"), team: { id: team }, period: { number: period }, clock: { displayValue: clock }, scoringPlay: made, scoreValue: made ? pts : 0, shootingPlay: /Shot|Free/.test(type), pointsAttempted: /Shot|Free/.test(type) ? pts : 0, participants: who ? [{ athlete: { id: who } }] : [], homeScore: H, awayScore: A }; }), H: () => H, A: () => A }; };
  const seq: [string, string, number, string, boolean, number, string?][] = [];
  // Q1 to Q2: Smart (id 2) hits 6 of 7 threes, both teams trade layups, MEM grabs 3 extra boards
  const clocks = ["11:30", "10:40", "9:50", "9:00", "8:10", "7:20", "6:30", "5:40", "4:50", "4:00", "3:10", "2:20"];
  for (const q of [1, 2]) clocks.forEach((c, i) => { seq.push(["Layup Shot", "29", q, c, i % 3 !== 0, 2, "21"]); if (i % 4 === 0) seq.push(["Offensive Rebound", "29", q, c, false, 0, "27"], ["Layup Shot", "29", q, c, false, 2, "27"]); if (i % 4 === 3 && seq.filter((x) => x[6] === "2").length < 7) seq.push(["Jump Shot", "10", q, c, !(q === 1 && i === 3), 3, "2"]); else seq.push(["Layup Shot", "10", q, c, i % 3 !== 1, 2, "1"]); });
  for (let i = 0; i < 3; i++) seq.push(["Jump Shot", "10", 3, `11:${50 - i * 10}`, true, 3, "2"]);
  seq.push(["Layup Shot", "29", 3, "11:00", false, 2, "21"], ["Heave Jump Shot", "29", 3, "10:59", false, 3, "21"], ["Traveling", "29", 3, "10:50", false, 0, "21"]);
  const J: any = mk(seq);
  J.header.competitions[0].competitors = [team("10", "HOU", "Houston Rockets", "Rockets", "ce1141", true, J.H(), "18-8"), team("29", "MEM", "Memphis Grizzlies", "Grizzlies", "5d76a9", false, J.A(), "11-16")];
  J.winprobability = J.plays.map((p: any, i: number) => ({ playId: p.id, homeWinPercentage: 0.5 + Math.min(0.3, i * 0.004) }));
  const evs = parsePlays(J, "10"), bx = boxFrom(evs);
  ok(!evs.some((e) => e.k === "three" && e.side === "away"), "missed heave is not an attempt");
  ok(bx.teams.away.to === 1 && bx.teams.away.oreb === 6, `turnover + boards counted (${bx.teams.away.to}, ${bx.teams.away.oreb})`);
  const gj = parseSummary(J, new Map(), 1), w = gj.why!;
  const full = decompose(bx, { players: new Map(), teams: new Map(), league: LEAGUE_DEFAULT });
  ok(Math.abs(Object.values(full).reduce((a, b) => a + b, 0) - (J.H() - J.A())) < 1e-9, "parts add up to the margin exactly");
  ok(full.threes > 0 && full.oreb < 0, "threes favor HOU, the glass favors MEM");
  { const t3 = w.rows.filter((r) => r.f === "threes" || /from three/.test(r.fact));
    ok(t3.length === 1 && t3[0].key === "threes" && /^usually \d+ of \d+$/.test(t3[0].call ?? "") && new RegExp(`${gj.players.find((p) => p.id === "2")!.name.split(" ").pop()} \\d of \\d`).test(t3[0].sub), `one row about threes, with the hot shooter inside it (${t3.map((r) => `${r.key}: ${r.sub} ${r.call}`)})`); }
  { const s = gj.second!, h = renderGame({ ...gj, teams: { home: { ...ZERO }, away: { ...ZERO } } });
    ok(s.home === bx.second.home && s.away === bx.second.away && h.indexOf(">From turnovers<") > 0 && h.indexOf(">From turnovers<") < h.indexOf(">Second chances<") && !renderGame({ ...gj, second: null, teams: { home: { ...ZERO }, away: { ...ZERO } } }).includes("Second chances<"), `second-chance points sit with the other ways to score (${s.away}, ${s.home})`); }
  { // Heat at Mavs, Dec 29 2026: 13 of 24 against 11 of 24 was called a reason for an 18-point lead, and Flagg's 31 wasn't
    const S = (m: number, a: number) => ({ m, a }), t = (hm: number, ha: number, am: number, aa: number, v: number, margin: number, x: number, y: number) => threesSeen(v, margin, (s) => (s === "home" ? S(hm, ha) : S(am, aa)), (s) => (s === "home" ? x : y));
    ok(t(13, 24, 11, 24, 8, 18, 14, 6).pts === 0 && Math.round(t(13, 24, 11, 24, 8, 6, 14, 6).pts) === 6 && t(13, 24, 11, 24, 8, 6, 14, 6).alike, "both teams hot from three: no reason for a big lead, but it can be one for a small lead");
    ok(t(13, 24, 6, 24, 20, 18, 14, -6).pts === 20 && !t(13, 24, 6, 24, 20, 18, 14, -6).alike, "one team hot and the other cold is a reason"); ok(t(9, 30, 10, 30, 6, 8, -1, -7).pts === 0, "never a reason for the team that shot worse"); ok(t(16, 30, 17, 37, 9, 16, 5, 4).pts === 0, "nor for a team that made no more of them, when both were hot");
    const K: any = mk([...seq, ["Jump Shot", "10", 3, "10:40", true, 3, "2"]]); K.header.competitions[0].competitors = [team("10", "HOU", "Houston Rockets", "Rockets", "ce1141", true, K.H(), "18-8"), team("29", "MEM", "Memphis Grizzlies", "Grizzlies", "5d76a9", false, K.A(), "11-16")];
    const usual = (ppg: number) => parseSummary(K, new Map(), 1, { players: new Map([["2", { gp: 30, ppg, mpg: 34, three: S(200, 400), rim: S(50, 80), mid: S(50, 100), ft: S(50, 60) }]]), teams: new Map(), league: LEAGUE_DEFAULT } as any), him = gj.players.find((p) => p.id === "2")!.name.split(" ").pop(), top = (x: typeof gj) => topLines(x, x.why!.edges, null, x.why!.moved).head;
    for (const ppg of [33, 12]) { const x = usual(ppg), r = x.why!.rows[0]; ok(new RegExp(`thanks to ${him}'s \\d\\d points`).test(top(x)) && r.key.endsWith(":2") && r.side === "home", `a player carrying his team opens the reasons, ${ppg} a game (${top(x)} / ${r.say} ${r.num} ${r.unit})`); }
  }
  ok(w.cites.every((c) => w.rows.some((r) => r.f === c.f && r.side === c.side && !r.key.includes(":"))), "every reason in the verdict has its own row about both teams");
  { const s = w.rows.filter((r) => r.tag !== "Fouls").map((r) => r.side); ok(s.join() === [...s].sort((a, b) => +(a !== "home") - +(b !== "home")).join() && w.heads.home === "Why the Rockets lead", `rows: the leader's reasons first (${s})`); }
  { const st = (o: Record<string, string>) => Object.entries({ "fieldGoalsMade-fieldGoalsAttempted": "26-76", "threePointFieldGoalsMade-threePointFieldGoalsAttempted": "10-36", "freeThrowsMade-freeThrowsAttempted": "17-22", offensiveRebounds: "10", defensiveRebounds: "30", totalTurnovers: "13", turnoverPoints: "15", ...o }).map(([name, displayValue]) => ({ name, displayValue }));
    const t = parseSummary({ ...J, boxscore: { ...J.boxscore, teams: [{ team: { id: "29" }, statistics: st({}) }, { team: { id: "10" }, statistics: st({ "fieldGoalsMade-fieldGoalsAttempted": "32-78", "threePointFieldGoalsMade-threePointFieldGoalsAttempted": "5-27", "freeThrowsMade-freeThrowsAttempted": "5-7", defensiveRebounds: "35", totalTurnovers: "14", turnoverPoints: "19" }) }] } }, new Map(), 1), h = renderGame(t);
    const T = h.slice(h.indexOf('data-p="teams"')), row = (n: string) => T.match(new RegExp(`<b>${n.replace("+", "\\+")}</b>.*?</button>`))?.[0].match(/<span class="n[^"]*">[\d%]+/g)?.map((x) => x.replace(/<span class="n([^"]*)">/, (_, c) => (/up/.test(c) ? "*" : ""))).join(" ");
const P = t.points!, sum = (q: typeof P.home) => 2 * (q.rim.m + q.paint.m + q.mid.m) + 3 * q.three.m + q.ft.m;
    ok(sum(P.home) === J.H() && sum(P.away) === J.A() && /^\*?30 15$/.test(row("Threes")!) && row("Free throws") === "*17 5" && ["Rim", "In the paint", "Outside the paint"].every((x) => row(x)), `points by source add up to the score (${sum(P.away)}, ${sum(P.home)})`);
    const spot = (x: number, y: number) => parsePlays({ plays: [{ type: { text: "Jump Shot" }, text: "", team: { id: "10" }, period: { number: 1 }, clock: { displayValue: "5:00" }, shootingPlay: true, pointsAttempted: 2, coordinate: { x, y } }] }, "10")[0], kind = (x: number, y: number) => { const e = spot(x, y); return e.paint ? "paint" : e.k; };
    ok(kind(25, 3) === "rim" && kind(33, 5) === "paint" && kind(25, 13) === "paint" && kind(34, 5) === "mid" && kind(25, 14) === "mid", "twos split into rim, rest of the paint, outside the paint");
    ok(row("TS%") === "46% 46%" && row("Off. rebounds") === "22% 25%" && row("Turnovers") === "13 14", `team stats, and nobody is in bold when it is close (${row("TS%")}, ${row("Off. rebounds")}, ${row("Turnovers")})`);
    ok(T.split('class="tgap').length === 19 && T.split('class="tbar"').length === 19 && [...T.matchAll(/<span class="tbar"><span>(.*?)<\/span>/g)].every((m) => (m[1].match(/<i /g) ?? []).length === 1), "every stat has one bar with one dot on it", [T.split('class="tgap').length, T.split('class="tbar"').length]);
    ok(/<b>Threes<\/b>.*?>30 <small>pts<\/small>.*?>15 <small>pts<\/small>.*?10 of 36 made.*?5 of 27 made/.test(T) && /<b>Free throws<\/b>.*?17 of 22 made.*?5 of 7 made/.test(T) && !/<b>Assists<\/b>.*?<\/button>/.exec(T)![0].includes("<small>"), "every number says what it is: points, and shots made under the shooting rows only");
    ok(/^\*?19 15$/.test(row("From turnovers")!), "points off turnovers are credited to the team that scored them");
    ok(h.indexOf('class="vd') < h.indexOf('class="gc"') && h.indexOf('class="gc"') < h.indexOf('class="hr rr"') && h.indexOf('class="hr rr"') < h.indexOf('data-p="teams"') && h.indexOf('data-p="teams"') < h.indexOf('class="gaps"') && !renderGame(gj).includes('class="gaps"'), "the full comparison is on the Teams tab, and is absent when ESPN sends no team stats"); }
  ok(!/\b(hot|cold|cool\w*|warm\w*|due|likely)\b/i.test(JSON.stringify([w.rows, w.verdict, w.edges])), "no reason calls anyone hot, cold or due");
  ok(w.verdict.startsWith("The Rockets") && !/undefined|NaN/.test(JSON.stringify(w)), w.verdict);
  const html = renderGame(gj);
  ok(html.includes('class="vd') && /<small>Usually (?:<span class="nb">)?\d+ of \d+(?:<\/span>)?(?:\. |<\/small>)/.test(html) && html.includes('class="ct"') && html.indexOf('class="vd') < html.indexOf('class="hr rr"'), "page: verdict, tagged rows, titled win line");
  { // replay every scoring play: the verdict may reuse an older read's reasons, but never an older lead or leader
    const wrong: string[] = [], st = J.header.competitions[0].status, was = { ...st }, cs = J.header.competitions[0].competitors, end = [J.H(), J.A()];
    for (const p of J.plays.filter((p: any) => p.scoringPlay)) {
      const i = J.plays.indexOf(p); st.period = p.period.number; st.displayClock = p.clock.displayValue; cs[0].score = String(p.homeScore); cs[1].score = String(p.awayScore); // the score box moves with the plays
      const x = parseSummary({ ...J, plays: J.plays.slice(0, i + 1) }, new Map(), 1).why; if (!x) continue;
      const m = p.homeScore - p.awayScore, by = x.verdict.match(/\bby (\d+)/), lead = m > 0 ? "Rockets" : "Grizzlies";
      if (/^Too early/.test(x.verdict)) continue;
      if (m === 0 ? !/^Tied/.test(x.verdict) : !by || +by[1] !== Math.abs(m) || !x.verdict.slice(0, x.verdict.indexOf(by[0])).includes(lead)) wrong.push(`${p.homeScore}-${p.awayScore}: ${x.verdict}`);
    }
    { // the play list a basket behind, with the plays tied: the page once said "Tied" beside 105-102
      const j: any = JSON.parse(JSON.stringify(J)), c = j.header.competitions[0].competitors, tie = j.plays.findLastIndex((p: any) => p.scoringPlay && p.homeScore === p.awayScore && p.homeScore > 8); j.plays = j.plays.slice(0, tie + 1); const p = j.plays[tie], h = c.find((x: any) => x.homeAway === "home"), a = c.find((x: any) => x.homeAway === "away"); h.score = String(p.homeScore); a.score = String(p.awayScore + 3); j.header.competitions[0].status = { ...j.header.competitions[0].status, period: p.period.number, displayClock: p.clock.displayValue, type: { ...j.header.competitions[0].status.type, name: "STATUS_IN_PROGRESS", state: "in", completed: false } };
      const g = parseSummary(j, new Map(), 1), top = /<p class="vd[^"]*"><span>([^<]*)/.exec(renderGame(g))![1]; ok(tie > 0 && /leads? by 3/.test(top) && !/Tied/.test(top + g.why!.verdict + JSON.stringify(g.why!.heads)), `plays tied, score box ahead by 3: ${top}`); }
    cs[0].score = String(end[0] + 2); const ahead = parseSummary(J, new Map(), 1).why!.verdict; ok(ahead.includes(`by ${end[0] + 2 - end[1]}`), `plays a basket behind the score box: the headline follows the box (${ahead})`); cs[0].score = String(end[0]);
    Object.assign(st, was); ok(wrong.length === 0, `verdict lead matches the score on every basket ${wrong[0] ?? ""}`); }
  ok(w.diff[w.diff.length - 1].y === J.H() - J.A() && w.diff.every((q, i) => !i || q.x >= w.diff[i - 1].x), "margin line: in game order, ending at the current margin");
  ok(!html.includes("data-view") && (html.match(/class="cv"/g) ?? []).length === 2 && html.indexOf("Score margin over time") < html.indexOf('aria-label="Win chance') && /% chance to win|coin flip/.test(html) && html.split('class="qt4"').length === 2, "a game's page: the lead, then win chance under it, no switch, quarters printed once");
  { const cut = (t: number) => ({ ...gj, state: "in" as const, why: { ...w, diff: w.diff.filter((q) => q.x <= t), line: w.line.filter((q) => q.x <= t), labels: [{ x: t - 60, text: "OKC 24-6 run", side: "away" as const }] } }), bad: string[] = []; let shown = 0; // Knicks at the half, Dec 27 2026: a run was named over the 3rd quarter, not played yet
    for (let t = 600; t <= w.diff[w.diff.length - 1].x; t += 60) { const g = cut(t), m = /class="an" style="left:([\d.]+)%/.exec(renderGame(g)); if (!m) continue; shown++; if (+m[1] + 16 > Math.max(35, (95.5 * g.why.diff[g.why.diff.length - 1].x) / 2880) + 0.1) bad.push(`${t}: ${m[1]}`); }
    ok(shown > 5 && !bad.length, `a run is never named over the part still to be played ${bad[0] ?? ""}`); }
  { const late = parseSummary({ ...J, winprobability: [...J.winprobability, { playId: J.plays[2].id, homeWinPercentage: 0.03 }] }, new Map(), 1), pct = (h: string) => h.match(/class="ct">([^<]*\d+%[^<]*)/)?.[1];
    ok(pct(renderGame(late)) === pct(html) && late.why!.verdict === w.verdict, "a late ESPN correction for an old play doesn't become the current win chance"); }
  ok(!renderGame({ ...gj, wp: [] }).split('data-p="teams"')[0].includes('class="sg"') && (renderGame({ ...gj, wp: [] }).match(/class="cv"/g) ?? []).length === 1 && renderGame({ ...gj, wp: [] }).includes(">Rockets</span>"), "no win chance from ESPN: margin alone");
  { const spots = [...html.matchAll(/<rect width="300" height="([\d.]+)"\/>|class="an sd" style="left:[\d.]+%;top:([\d.]+)px;color:[^"]*">(\w+)/g)], bad: string[] = []; let mid = 0, n = 0;
    let H = 0; for (const m of spots) { if (m[1]) { mid = +m[1]; H = H ? 104 : 170; continue; } n++; if (m[3] !== "Rockets" ? +m[2] + 16 > mid : +m[2] < mid || +m[2] + 16 > H) bad.push(m[0]); }
    ok(n === 4 && !bad.length, `team names sit in their own half of both charts ${bad[0] ?? ""}`); }
  { // the read at the half, free throws that argue against themselves, and one player's big game
    const st = J.header.competitions[0].status, was = structuredClone(st), shot = { m: 72, a: 200 }, pb = (ppg: number) => ({ three: shot, rim: shot, mid: shot, ft: { m: 80, a: 100 }, ppg, mpg: 34, gp: 25 });
    const cut = { ...J, plays: J.plays.filter((p: any) => p.period.number <= 2) }, last = cut.plays[cut.plays.length - 1]; st.period = 2; st.displayClock = "0.1"; st.type.name = "STATUS_HALFTIME";
    const sc = J.header.competitions[0].competitors.map((c: any) => c.score); J.header.competitions[0].competitors[0].score = String(last.homeScore); J.header.competitions[0].competitors[1].score = String(last.awayScore);
    const at = (ppg: number, fta = 5) => parseSummary(cut, new Map(), 1, { players: new Map([["2", pb(ppg)]]), teams: new Map([["10", { gp: 25, to: 14, fta }], ["29", { gp: 25, to: 14, fta }]]), league: LEAGUE_DEFAULT } as any);
    const half = at(10), pts = boxFrom(parsePlays(cut, "10")).players.get("2")!.pts, row = (g: any) => g.why!.rows.find((r: any) => r.big);
    ok(half.clock === "0.0" && !half.why!.asOf && renderGame(half).includes("<b>Half</b>"), `halftime with 0.1 on the clock reads as the half (${half.clock}, ${half.why!.asOf})`);
    ok(row(half)?.key.endsWith(":2") && half.why!.rows.filter((r) => r.big).length === 1, `big game gets exactly one row (${pts} pts by the half, 10 a game)`);
    ok(!row(at(2 * pts - 8)), `a scorer near his usual pace gets no big-game row (${pts} pts by the half, ${2 * pts - 8} a game)`);
    const ftp = (team: string, made: boolean, i: number) => ({ id: `f${i}`, type: { text: "Free Throw - 1 of 2" }, text: "", team: { id: team }, period: { number: 2 }, clock: { displayValue: "0:30" }, scoringPlay: made, scoreValue: made ? 1 : 0, participants: [{ athlete: { id: team === "10" ? "1" : "21" } }], homeScore: last.homeScore, awayScore: last.awayScore });
    const base0 = cut.plays, ft = (n: string) => at(10, +n).why!.rows.find((r) => r.key === "ft");
    cut.plays = [...base0.filter((p: any) => !/Jump|Rebound/.test(p.type.text)), ...Array.from({ length: 9 }, (_, i) => ftp("10", i > 0, i)), ...Array.from({ length: 5 }, (_, i) => ftp("29", i > 2, 20 + i))];
    ok(!!ft("10") && !ft("26"), "fewer free throws than a team usually gets isn't a reason it's ahead"); cut.plays = base0;
    const pl = (q: number, clock: string, who: string, sub?: string): any => ({ id: "", type: { text: sub ? "Substitution" : "Jump Shot" }, shootingPlay: !sub, pointsAttempted: 2, text: "", team: { id: "10" }, period: { number: q }, clock: { displayValue: clock }, participants: [who, ...(sub ? [sub] : [])].map((id) => ({ athlete: { id } })) });
    const mi = minutes(parsePlays({ plays: [pl(1, "11:00", "a"), pl(1, "6:00", "b", "a"), pl(1, "3:00", "a", "b"), pl(2, "8:00", "b"), pl(2, "4:00", "c", "b")] }, "10"), 1440);
    ok(mi.get("a") === 9 && mi.get("b") === 11 && mi.get("c") === 4, `minutes from substitutions, with lineup changes between quarters (${[...mi].join(" ")})`);
    st.period = was.period; st.displayClock = was.displayClock; st.type = was.type; J.header.competitions[0].competitors.forEach((c: any, i: number) => { c.score = sc[i]; }); }
  J.header.competitions[0].status.type.state = "post";
  ok(!parseSummary(J, new Map(), 1).why!.rows.some((r) => /^likely/.test(r.call ?? "")), "no predictions after the final");
  ok(who({ short: "Lakers" }).n === "the Lakers" && who({ short: "Trail Blazers" }).n === "the Blazers", "team names in sentences");
  ok(Math.abs(tail(5, 8, 0.35) - 0.106) < 0.002, `binomial tail ${tail(5, 8, 0.35)}`);
  J.plays = J.plays.slice(0, 5); J.header.competitions[0].status.type.state = "in";
  const thin = parseSummary(J, new Map(), 1); ok(thin.why === null && renderGame(thin).includes("What matters right now"), "too few plays: falls back to the old moments"); }

// cache: second call inside 15s does not refetch; error status throws
(async () => {
  let calls = 0;
  const fake = (async () => { calls++; return new Response(JSON.stringify({ x: 1 }), { status: 200 }); }) as unknown as typeof fetch;
  await espnJson("u1", fake, 0); await espnJson("u1", fake, 10_000); await espnJson("u1", fake, 16_000);
  ok(calls === 2, `cache 15s (${calls} calls)`);
  const finals = { events: [sb.events[0]] }, next = { events: [sb.events[1]] };
  const roll = (async (u: string) => new Response(JSON.stringify(String(u).includes("20261220") ? next : finals))) as unknown as typeof fetch;
  const rb = await boardFragment({} as any, null, roll, new Date("2026-12-20T05:45:00Z"));
  ok(rb.includes('href="/game/1"') && rb.includes(`<h1>Lion’s NBA</h1><span>Sat, Dec 19<`) && !rb.includes('href="/game/2"'), "after midnight with every game over, home is still tonight");
  const at = async (t: string) => /data-night="(\d+)"/.exec(await boardFragment({} as any, null, roll, new Date(t)))![1];
  ok((await at("2026-12-20T03:30:00Z")) === "20261219" && (await at("2026-12-20T10:59:00Z")) === "20261219" && (await at("2026-12-20T11:01:00Z")) === "20261220", "the day turns at 6 AM in New York, not at midnight and not at the last buzzer");
  const bad = (async () => new Response("no", { status: 503 })) as unknown as typeof fetch;
  let threw = false; try { await espnJson("u2", bad, 0); } catch { threw = true; }
  ok(threw, "ESPN error throws (page shows banner, never guesses)");
  console.log(`${n - fails}/${n} passed`);
  if (fails) process.exit(1);
})();
