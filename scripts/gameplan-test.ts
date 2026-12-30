/** Tonight's questions and their answers (src/gameplan.ts), on real numbers from Grizzlies at Lakers, Dec 27 2026. Run: npm run test:gameplan */
import * as fs from "fs";
import * as zlib from "zlib";
import { planOf, questionOf, becauseOf, answerOf, planHtml, type Ask, type MenAsk, type PlanMan, type TeamAsk } from "../src/gameplan";
import { parseSummary, renderGame, type LiveGame } from "../src/live";
import { renderRead } from "../src/livepre";

let fails = 0, n = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { fails++; console.log("FAIL", m); } };
const man = (id: string, name: string, side: "away" | "home", ppg: number, gp: number, share: number, st: string, lately: string): PlanMan => ({ id, name, side, ppg, gp, share, here: !st, gone: st === "o", lately: lately.split(" ").map((x) => (x === "-" ? null : +x)) });
const MEN = [man("4903027", "Cedric Coward", "away", 17.8, 31, 0.97, "", "15 24 18 31 11 27 44 25 17 9"), man("4433083", "Cam Spencer", "away", 14, 32, 1, "", "20 21 14 11 25 20 12 25 15 24"), man("4065733", "Ty Jerome", "away", 21.9, 19, 0.59, "o", "- - - - - - - - - 15"), man("5112087", "Jaylen Wells", "away", 10.1, 32, 1, "", "4 14 7 6 0 11 6 8 7 9"),
  man("3945274", "Luka Doncic", "home", 36, 25, 0.81, "o", "- 24 39 - 42 42 - - 27"), man("4066457", "Austin Reaves", "home", 25.1, 25, 0.81, "", "25 18 16 27 35 35 31 34 26"), man("4277811", "Collin Sexton", "home", 10.2, 30, 0.97, "", "14 10 10 14 8 6 9 16 7")];
const g = (state: string, period: number, clock: string, pts: Record<string, number>, t: { to?: [number, number]; fta?: [number, number]; oreb?: [number, number]; tpa?: [number, number] } = {}) => ({ state, period, clock, home: { short: "Lakers" }, away: { short: "Grizzlies" }, players: Object.entries(pts).map(([id, p]) => ({ id, pts: p, min: 20 })),
  teams: Object.fromEntries((["away", "home"] as const).map((s, i) => [s, { to: t.to?.[i] ?? 0, fta: t.fta?.[i] ?? 0, oreb: t.oreb?.[i] ?? 0, tpa: t.tpa?.[i] ?? 0 }])) }) as unknown as LiveGame;

// ---- which questions ----
const plan = planOf(MEN, [{ k: "to-", side: "away", r: [24, 4], z: 2 }, { k: "or+", side: "away", r: [7, 28], z: 1 }, { k: "to+", side: "home", r: [1, 30], z: 0.5 }]), pre = g("pre", 0, "", {});
ok(plan.length === 3 && plan.map((a) => a.k).join() === "men,men,to-", `three, the scorers first: ${plan.map((a) => a.k)}`);
ok(questionOf(plan[0], pre) === "Can Reaves carry the scoring without Luka?" , questionOf(plan[0], pre));
ok(questionOf(plan[1], pre) === "Do Coward and Cam Spencer step up without Ty Jerome?", questionOf(plan[1], pre));
ok(becauseOf(plan[1], pre) === "Ty Jerome’s 22 points are missing. These two average 32 together, and 43 in the last 8 games without him.", becauseOf(plan[1], pre));
ok(becauseOf(plan[2], pre) === "The Grizzlies are 24th in the NBA at avoiding turnovers. The Lakers are 4th at forcing them.", becauseOf(plan[2], pre));
ok(!planOf([man("1", "Long Gone", "away", 25, 15, 0.5, "o", "- - - - - - - - - - -"), man("2", "Fill In", "away", 15, 30, 1, "", "15 15 15 15 15 15 15 15 15 15 15")], []).length, "a man out for weeks is not a question: the averages already hold it");
ok(!planOf(MEN.map((m) => ({ ...m, gone: false })), []).length, "a man in doubt is not a question");
ok(planOf([], [{ k: "ft+", side: "away", r: [3, 28], z: 1 }, { k: "to-", side: "home", r: [19, 12], z: 3, weak: true }, { k: "or+", side: "home", r: [12, 20], z: 2, weak: true }]).map((a) => a.k).join() === "ft+,to-", "a fairly clear matchup only fills up to two");
// ---- the answers, quarter by quarter ----
const [luka, jerome, to] = plan as [MenAsk, MenAsk, TeamAsk], at = (a: Ask, x: LiveGame) => { const r = answerOf(a, x); return `${r.word}: ${r.text}`; };
const R = "4066457", C = "4903027", S = "4433083";
ok(at(luka, g("in", 1, "0.0", { [R]: 9 })) === "Too soon: 9 points so far", at(luka, g("in", 1, "0.0", { [R]: 9 })));
ok(at(luka, g("in", 2, "0.0", { [R]: 15 })) === "Only a little: 15 points, usually 13 by now", at(luka, g("in", 2, "0.0", { [R]: 15 })));
ok(at(luka, g("in", 3, "0.0", { [R]: 32 })) === "Yes, so far: 32 points, usually 19 by now", "Reaves after three");
ok(at(luka, g("post", 4, "0.0", { [R]: 40 })) === "Yes: 40 points, averages 25", "Reaves final");
ok(at(jerome, g("in", 2, "0.0", { [C]: 13, [S]: 9 })) === "Yes, so far: 22 points, usually 16 by now", at(jerome, g("in", 2, "0.0", { [C]: 13, [S]: 9 })));
ok(at(jerome, g("in", 3, "0.0", { [C]: 16, [S]: 11 })) === "Only a little: 27 points, usually 24 by now", "the two after three");
ok(at(jerome, g("post", 4, "0.0", { [C]: 16, [S]: 15 })) === "No: 31 points, average 32", at(jerome, g("post", 4, "0.0", { [C]: 16, [S]: 15 })));
ok(at(luka, g("in", 2, "0.0", { [R]: 13 })).startsWith("Not yet: 13 points, usually 13 by now"), "the word agrees with the number");
ok(at(to, g("in", 1, "5:00", {}, { to: [1, 6] })) === "Too soon: 1 to 6 turnovers", at(to, g("in", 1, "5:00", {}, { to: [1, 6] })));
ok(at(to, g("in", 2, "0.0", {}, { to: [8, 9] })).startsWith("About the same: 8 to 9 turnovers"), "8 to 9 is about the same");
ok(at(to, g("post", 4, "0.0", {}, { to: [16, 14] })).startsWith("Only a little"), "16 to 14");
ok(at(to, g("post", 5, "0.0", {}, { to: [24, 15] })).startsWith("Yes:") && at(to, g("in", 4, "2:00", {}, { to: [9, 15] })).startsWith("No:") && at(to, g("in", 3, "2:00", {}, { to: [9, 15] })).startsWith("Not so far:"), "yes, no and not yet");
const less = (k: TeamAsk["k"], x: LiveGame) => answerOf({ k, side: "away", r: [1, 30] }, x).word;
ok(less("to+", g("post", 4, "0.0", {}, { to: [9, 15] })) === "Yes" && less("ft-", g("post", 4, "0.0", {}, { fta: [17, 33] })) === "Yes" && less("ft+", g("post", 4, "0.0", {}, { fta: [17, 33] })) === "No" && less("or-", g("post", 4, "0.0", {}, { oreb: [12, 8] })) === "No", "questions that ask for less are turned around");
ok(at({ k: "tp+", side: "home", r: [4, 24], usual: 44.2 }, g("post", 4, "0.0", {}, { tpa: [30, 51] })) === "Yes: 51 tried, average 44", "threes");
const sat = g("in", 3, "6:00", { [C]: 12 }); ok(at(jerome, sat) === "Not yet: Cam Spencer hasn’t played", at(jerome, sat));
ok(answerOf({ k: "ft-", side: "away", r: [1, 30] }, g("post", 4, "0.0", {}, { fta: [17, 33] })).text === "33 to 17 free throws", "the team the question opens with comes first");
{ const x = g("in", 3, "2:00", { [R]: 32 }, { to: [9, 15] }), h = planHtml(plan, x); ok(/^<button[^>]*class="hr fold"[^>]*>What we asked before tip<\/button><template>/.test(h) && (h.match(/class="qa"/g) ?? []).length === 3 && !/class="qa"/.test(planHtml(plan, pre)), "once a game starts each question has its answer beside it, behind one row; before tip it keeps its reason"); }
ok(answerOf(to, g("in", 1, "5:00", {}, { to: [0, 1] })).text === "0 to 1 turnovers", "two numbers side by side are always plural");
// ---- the news overtakes a question ----
const O = (name: string, avail = "out") => ({ name, avail });
ok(!/Reaves/.test(planHtml(plan, pre, [O("Luka Doncic"), O("Austin Reaves"), O("Ty Jerome")])) && !/Luka/.test(planHtml(plan, pre, [O("Luka Doncic", "probable"), O("Ty Jerome")])) && /Two questions tonight/.test(planHtml(plan, pre, [O("Ty Jerome")])), "a question goes when its man is out, or the missing man is back");
ok(planHtml(null, pre) === "" && planHtml([], pre) === "", "no questions, no part");
// ---- on a real page: once, below the reasons, and the points to watch leave the read ----
const J = JSON.parse(zlib.gunzipSync(fs.readFileSync("scripts/fixtures/live-401909097.json.gz")).toString()), real = parseSummary(J.g, new Map());
const asks: Ask[] = [{ k: "to-", side: "away", r: [24, 4] }], html = renderGame(real, "", null, "", null, planHtml(asks, real));
ok((html.match(/class="gp"/g) ?? []).length === 1 && html.indexOf('class="gp"') > html.indexOf('class="hr rr"') && html.indexOf('class="hr rr"') > 0 && html.indexOf('class="gp"') < html.indexOf('data-p="teams"'), "on the page once, below the reasons and above the team tables");
const read: any = { v: 3, verdict: "V", rec: {}, season: [], out: [], watch: [{ chip: "Turnovers", call: null, lead: "LEAD", text: "T" }], players: [], takes: [], regulars: [], at: "2026-12-25T12:00:00Z", model: "h" };
ok(/LEAD/.test(renderRead(read, real)) && !/LEAD/.test(renderRead(read, real, false, undefined, planHtml(asks, { ...real, state: "pre" }))), "the questions take the place of the points to watch");
console.log(`${n - fails}/${n} game plan checks passed`); if (fails) process.exit(1);
