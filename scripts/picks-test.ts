/** Which games are picks, whose stars play, and how slowly taps move the order. The slate is Dec 27 2026 as saved that day at noon. */
import { DatabaseSync } from "node:sqlite";
import { outlookFromRecords, pickGames, type Outlook } from "../src/picks";
import { findStars, isStar, playingOf, starPower, todaysStars, topStars, type Star } from "../src/stars";
import { gettingBetter, isLate, learn, learnedNow, NOTHING_LEARNED, pairsOf, saveTap, tapsOn, type Parts, type Seen, type TapRow } from "../src/taps";
import { tapRoute } from "../src/live";
let bad = 0; const ok = (c: unknown, m: string) => { if (!c) { bad++; console.error("FAIL", m); } };

/* ---- the picks ---- */
const NAMES: Record<string, [string, string]> = { GS: ["9", "Warriors"], MIN: ["16", "Timberwolves"], LAL: ["13", "Lakers"], MEM: ["29", "Grizzlies"], SA: ["24", "Spurs"], ATL: ["1", "Hawks"], HOU: ["10", "Rockets"], OKC: ["25", "Thunder"], LAC: ["12", "Clippers"], PHI: ["20", "76ers"], DET: ["8", "Pistons"], POR: ["22", "Trail Blazers"], DEN: ["7", "Nuggets"], IND: ["11", "Pacers"], NY: ["18", "Knicks"], BKN: ["17", "Nets"], SAC: ["23", "Kings"], UTAH: ["26", "Jazz"], ORL: ["19", "Magic"], MIL: ["15", "Bucks"] };
const side = (a: string, record = "") => ({ id: NAMES[a][0], abbr: a, name: a, short: NAMES[a][1], score: 0, record, color: "" });
const game = (a: string, h: string, tv = "NBA League Pass", start = "2026-12-28T00:00Z") => ({ id: `${a}${h}`, state: "pre" as const, detail: "", start, tv: [tv], away: side(a), home: side(h) }) as any;
const star = (short: string, power: number, playing: Star["playing"] = "playing", followed = false): Star => ({ pid: 0, name: short, short, power, playing, followed });
const S = (o: Record<string, Star[]>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [NAMES[k][0], v]));
const stars = S({ HOU: [star("Durant", 16.6), star("Sengun", 7.3)], OKC: [star("Shai", 21.7, "out")], NY: [star("Brunson", 15.6), star("Towns", 14.6)], DET: [star("Cade", 14, "out")], POR: [star("Avdija", 7.3)], SA: [star("Wemby", 22.8, "doubtful")], DEN: [star("Jokic", 19.5), star("Murray", 9.7)], IND: [star("Siakam", 4.7)], GS: [star("Steph", 20.7, "playing", true)], MIN: [star("Ant", 16.7, "out", true), star("LaMelo", 9, "playing", true)], PHI: [star("Maxey", 9.4), star("Brown", 10.6)], LAL: [star("Luka", 20.9, "doubtful"), star("Reaves", 7.4)] });
const night: [string, string, number, number, number, number, number][] = [["OKC", "HOU", 20.7, 1.8, -12.8, 6.5, 6.5], ["BKN", "NY", 5.9, -3.6, -3.6, 1.5, -0.7], ["MIL", "ORL", 2.9, -7.5, -9.2, -0.2, -6.2], ["UTAH", "SAC", -1.9, -3.2, -5, -9.2, -9.9], ["POR", "DET", 1.4, 1.9, -1.2, 3.5, -1.1], ["ATL", "SA", 0.5, 1.6, -1.9, 7.1, -4.2], ["IND", "DEN", 7.6, 0.8, -4.1, 0.6, 0.6], ["MIN", "GS", -0.6, 4.4, 0.8, -0.1, -1.3], ["PHI", "LAC", -5.2, 0.5, -2.7, -6.6, -7.8], ["MEM", "LAL", -4.2, 5.5, 2.7, 2.6, -4.4]];
const games = night.map(([a, h]) => game(a, h, h === "NY" ? "YES" : undefined)), look = new Map(night.map(([a, h, margin, af, at, hf, ht]) => [`${a}${h}`, { margin, away: { full: af, tonight: at }, home: { full: hf, tonight: ht } } as Outlook]));
const picks = pickGames(games, stars, look), order = [...picks].map(([id]) => id), chosen = [...picks].filter(([, p]) => p.pick).map(([id]) => id);
ok(chosen.includes("PORDET"), `Blazers at Pistons is a pick: "generally we like when good teams play" (${chosen})`);
ok(!chosen.includes("OKCHOU"), "a 21-point favorite against a team without its stars is not");
ok(!chosen.includes("BKNNY") && picks.get("BKNNY")!.reason === "Blacked out in New York", "a game they can't get is never a pick and says why");
ok(order.indexOf("UTAHSAC") > 6 && order.indexOf("MILORL") > 6, `bad teams playing close stay low (${order})`);
ok(chosen.length >= 3 && chosen.length <= 5, `3 to 5 picks on a full night (${chosen.length})`);
ok(picks.get("PORDET")!.reason === "Two good teams, should be close, no Cade", picks.get("PORDET")!.reason);
ok(picks.get("MEMLAL")!.reason === "Reaves, should be close, but Luka is doubtful", picks.get("MEMLAL")!.reason);
ok(picks.get("OKCHOU")!.reason === "Rockets should win easily, no Shai", picks.get("OKCHOU")!.reason);
ok([...picks.values()].every((p) => p.reason.length <= 46), "every reason fits a line");
const out = pickGames(games, { ...stars, ...S({ GS: [star("Steph", 20.7, "out", true)] }) }, look);
ok(out.get("MINGS")!.score < picks.get("MINGS")!.score - 10 && !/Steph and/.test(out.get("MINGS")!.reason), "Steph ruled out: the game drops and stops being sold on him");
const rec = outlookFromRecords({ home: side("DET", "18-13"), away: side("SAC", "4-25") }); ok(rec.margin > 8 && outlookFromRecords({ home: side("DET", ""), away: side("SAC", "0-0") }).margin === 2, "no saved margin: records stand in, and an empty record is average");
ok(pickGames([games[0]], stars, look).get("OKCHOU")!.pick === false, "one game needs no pick");

/* ---- who is a star ---- */
const facts = (name_norm: string, r: number, ppg: number, games = 25) => ({ name_norm, epm: r, dpm: r, games, ppg, prevGames: 0, prevPpg: 0 });
ok(isStar(facts("cooper flagg", 4.3, 27)) && !isStar(facts("derrick white", 3.9, 14)) && !isStar(facts("brandon ingram", -0.4, 16)), "playing like an All-Star counts; a good role player and a faded All-Star don't");
ok(isStar(facts("lamelo ball", 0, 10)), "someone they follow always counts");
ok(starPower(facts("nikola jokic", 6.9, 23)).power > starPower(facts("deni avdija", 3.2, 23)).power + 8, "a superstar weighs far more");
ok(playingOf(null) === "playing" && playingOf("probable") === "playing" && playingOf("unclear") === "maybe" && playingOf("questionable") === "maybe" && playingOf("doubtful") === "doubtful" && playingOf("out") === "out", "status in four words");
/* Daston, Dec 27 2026, on a list that read "Harper, Wemby doubtful, Fox out": rank the stars better */
const top = (...xs: [string, number, number, Star["playing"]?][]) => topStars(xs.map(([n, r, ppg, playing = "playing"]) => star(n, starPower(facts(n, r, ppg)).power, playing))).map((s) => s.short.split(" ").pop()).join();
ok(top(["dylan harper", 2.2, 19], ["victor wembanyama", 9.2, 32, "doubtful"], ["de aaron fox", 3.6, 13, "out"], ["stephon castle", 2.1, 17]).startsWith("wembanyama,"), "Wemby leads the Spurs even when he is doubtful");
ok(top(["tyrese maxey", 1.9, 24], ["jaylen brown", 1, 20], ["joel embiid", 2.9, 20, "out"], ["lebron james", 1.1, 18]) === "james,brown,maxey,embiid", `LeBron first, and Embiid is a fourth worth naming (${top(["tyrese maxey", 1.9, 24], ["jaylen brown", 1, 20], ["joel embiid", 2.9, 20, "out"], ["lebron james", 1.1, 18])})`);
ok(top(["shai gilgeous alexander", 7.1, 31, "out"], ["chet holmgren", 4.2, 12, "out"], ["ajay mitchell", 1.9, 17]).startsWith("alexander,holmgren"), "Shai leads the Thunder");
ok(!isStar(facts("bronny james", -5, 2)) && !isStar(facts("klay thompson", -0.8, 14)) && !isStar(facts("dyson daniels", 2.6, 9)) && isStar(facts("franz wagner", 4, 25)) && isStar(facts("jalen johnson", -0.2, 20)), "fame alone or defense alone is not enough; Franz Wagner and Jalen Johnson count");
/* the same query the site runs, on a small database */
const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE players (player_id INTEGER, name TEXT, name_norm TEXT, team_espn_id TEXT, active INTEGER); CREATE TABLE injury_latest (player_id INTEGER, status TEXT, short_comment TEXT, reported_at TEXT, last_seen TEXT);
CREATE TABLE stat_latest (source TEXT, dataset TEXT, season TEXT, phase TEXT, split TEXT, entity_kind TEXT, entity_id INTEGER, vals TEXT); CREATE TABLE snapshots (snapshot_id INTEGER, source TEXT, dataset TEXT, status TEXT, split TEXT, source_as_of TEXT); CREATE TABLE stat_rows (snapshot_id INTEGER, entity_kind TEXT, entity_id INTEGER, vals TEXT);`);
const add = (id: number, name: string, norm: string, team: string, r: number, ppg: number, inj?: [string, string, string]) => { db.prepare("INSERT INTO players VALUES (?,?,?,?,1)").run(id, name, norm, team);
  db.prepare("INSERT INTO stat_latest VALUES ('pbpstats','totals','2026-27','regular','player','player',?,?)").run(id, JSON.stringify({ GamesPlayed: 25, Points: 25 * ppg }));
  db.prepare("INSERT INTO stat_latest VALUES ('dunksandthrees','epm','2026-27','','','player',?,?)").run(id, JSON.stringify({ tot: r })); if (inj) db.prepare("INSERT INTO injury_latest VALUES (?,?,?,?,?)").run(id, ...inj, "2026-12-27T17:30Z"); };
add(1, "Stephen Curry", "stephen curry", "9", 6.1, 29, ["Day-To-Day", "Curry is probable for Sunday's game against the Timberwolves due to right elbow injury management.", "2026-12-27T00:52Z"]);
add(2, "Anthony Edwards", "anthony edwards", "16", 4.2, 33, ["Out", "Edwards (knee) is aiming for a mid-to-late January return.", "2026-12-24T19:06Z"]);
add(3, "Luka Doncic", "luka doncic", "13", 7.4, 36, ["Day-To-Day", "Doncic (quadriceps) is listed as doubtful for Sunday's game against Memphis.", "2026-12-27T01:11Z"]);
add(4, "Anthony Davis", "anthony davis", "27", 2.8, 24, ["Day-To-Day", "Davis (back) has been ruled out for Saturday's game against the Trail Blazers.", "2026-12-26T23:08Z"]);
add(5, "Bench Player", "bench player", "9", -1, 6);
const noon = new Date("2026-12-27T17:35:00Z"), qs = async (sql: string, b: unknown[] = []) => db.prepare(sql).all(...(b as any[])) as any[];
const main = async () => {
  const f = await findStars(qs, noon), is = (t: string) => f.teams[t]?.map((s) => `${s.short} ${s.playing}`).join();
  ok(is("9") === "Steph playing" && is("16") === "Ant out" && is("13") === "Luka doubtful", `Dec 27 as ESPN had it: ${JSON.stringify(f.teams)}`);
  ok(is("27") === "AD maybe", "a note about yesterday's game says nothing about today");
  const kv = (value: string) => ({ DB: { prepare: () => ({ bind: () => ({ first: async () => ({ value }) }) }) } }) as any;
  ok((await todaysStars(kv(JSON.stringify(f)), new Date(+noon + 3600_000)))?.teams["9"].length === 1 && (await todaysStars(kv(JSON.stringify(f)), new Date(+noon + 5 * 3600_000))) === null, "an hours-old list is not shown: a hurt player could read as playing");

  /* ---- taps ---- */
  const P = (good: number, close: number, starPts: number, follow = 0): Parts => ({ good, close, stars: starPts, follow, tv: 0 });
  const slate = (): Seen[] => [{ id: "a", parts: P(35, 20, 5), late: false, pick: true }, { id: "b", parts: P(10, 20, 28), late: false, pick: true }, { id: "c", parts: P(12, 5, 5), late: true, pick: false }];
  const tap = (n: string, id: string, t: 1 | -1, who = "daston", late = 0): TapRow => ({ night: n, event_id: id, who, tap: t, late_tap: late });
  const many = (k: number) => { const n = new Map<string, Seen[]>(), t: TapRow[] = []; for (let i = 0; i < k; i++) { const d = `2027-01-${String(i + 1).padStart(2, "0")}`; n.set(d, slate()); t.push(tap(d, "b", 1), tap(d, "a", -1)); } return [n, t] as const; };
  ok(learn(...many(0)) === NOTHING_LEARNED, "no taps: the hand-set weights, untouched");
  const few = learn(...many(3)), month = learn(...many(30));
  ok(few.stars > 1 && few.stars < 1.25 && few.good > 0.75, `a few taps only nudge (${JSON.stringify(few)})`);
  ok(month.stars > few.stars + 0.15 && month.good < few.good - 0.15 && month.good >= 0, `a month of the same taps clearly moves it (${JSON.stringify(month)})`);
  const one = (t: TapRow[]) => pairsOf(new Map([["n", slate()]]), t);
  ok(!one([]).length && !one([tap("n", "b", 1)]).length, "an untapped game is never a no, and agreeing with a pick teaches nothing");
  ok(!one([tap("n", "b", 1), tap("n", "a", -1, "daston", 1)]).length, "a tap after tip-off teaches nothing");
  ok(!one([tap("n", "b", 1), tap("n", "b", -1, "deanna"), tap("n", "c", -1)]).some((p) => p.clear), "when the two disagree on a game, it is left out");
  ok(one([tap("n", "c", 1)]).length === 2 && one([tap("n", "c", 1)]).every((p) => p.w === 0.2), "wanting a game we didn't pick counts a little against the picks");
  const g = gettingBetter(...many(20)); ok(g.pairs === 20 && g.learned >= g.byHand, `checked only on nights it hadn't seen (${JSON.stringify(g)})`);
  ok(isLate("2026-12-28T03:30Z") && !isLate("2026-12-28T00:00Z") && !isLate("2026-12-27T17:00Z"), "10:30 PM Eastern is late, 7 PM and noon are not");

  const kb = new DatabaseSync(":memory:"), st = (sql: string, b: any[] = []): any => ({ bind: (...x: any[]) => st(sql, x), run: async () => kb.prepare(sql).run(...b), all: async () => ({ results: kb.prepare(sql).all(...b) }), first: async () => kb.prepare(sql).get(...b) ?? null });
  const env = { DB: { prepare: (s: string) => st(s), batch: async (xs: any[]) => { for (const x of xs) await x.run(); } } } as any;
  const s1 = { night: "20261227", tips: new Map([["a", "2026-12-28T00:00Z"]]), seen: slate() };
  await saveTap(env, "daston", "a", 1, s1, noon); await saveTap(env, "deanna", "a", -1, s1, noon);
  ok(JSON.stringify((await tapsOn(env, ["a"])).get("a")) === '{"daston":1,"deanna":-1}', "each person's tap is kept");
  await saveTap(env, "daston", "a", 0, s1, noon); ok(!("daston" in (await tapsOn(env, ["a"])).get("a")!), "undone means gone");
  ok(!(await saveTap(env, "daston", "zzz", 1, s1, noon)), "a game that isn't on the list is refused");
  await saveTap(env, "daston", "c", 1, { ...s1, tips: new Map([["c", "2026-12-28T00:00Z"]]) }, noon);
  ok((await learnedNow(env, ["a", "b", "c"])).from === 0 && (await learnedNow(env)).from > 0, "a tap on a game on tonight's list teaches the next night, so it never re-marks another game tonight");
  const post = (b: unknown) => tapRoute(new Request("https://x/api/taps", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }), env, "daston", (async () => { throw new Error("no fetch for a bad request"); }) as any, noon);
  ok((await post({ id: "1 OR 1", tap: 1 })).status === 400 && (await post({ id: "401910201", tap: 5 })).status === 400, "only a game id and 1, -1 or 0");
  console.log(bad ? `${bad} failed` : "picks: ok"); process.exit(bad ? 1 : 0);
};
main();
