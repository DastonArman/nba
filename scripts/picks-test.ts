/** Which games are picks, whose stars play, and how slowly taps move the order. The slate is Dec 27 2026 as saved that day at noon. */
import { DatabaseSync } from "node:sqlite";
import { outlookFromRecords, pickGames, rateGame, type Outlook } from "../src/picks";
import { findStars, isStar, playingOf, starPower, fillTo, ownStars, todaysStars, topStars, type Star } from "../src/stars";
import { gettingBetter, isLate, learn, learnedNow, NOTHING_LEARNED, pairsOf, saveTap, tapsFrom, tapsOn, type Parts, type Seen, type TapRow } from "../src/taps";
import { starsRoute } from "../src/mystars";
import { tapRoute } from "../src/live";
let bad = 0; const ok = (c: unknown, m: string) => { if (!c) { bad++; console.error("FAIL", m); } };

/* ---- the picks ---- */
const NAMES: Record<string, [string, string]> = { GS: ["9", "Warriors"], MIN: ["16", "Timberwolves"], LAL: ["13", "Lakers"], MEM: ["29", "Grizzlies"], SA: ["24", "Spurs"], ATL: ["1", "Hawks"], HOU: ["10", "Rockets"], OKC: ["25", "Thunder"], LAC: ["12", "Clippers"], PHI: ["20", "76ers"], DET: ["8", "Pistons"], POR: ["22", "Trail Blazers"], DEN: ["7", "Nuggets"], IND: ["11", "Pacers"], NY: ["18", "Knicks"], BKN: ["17", "Nets"], SAC: ["23", "Kings"], UTAH: ["26", "Jazz"], ORL: ["19", "Magic"], MIL: ["15", "Bucks"] };
const side = (a: string, record = "") => ({ id: NAMES[a][0], abbr: a, name: a, short: NAMES[a][1], score: 0, record, color: "" });
const game = (a: string, h: string, tv = "NBA League Pass", start = "2026-12-28T00:00Z") => ({ id: `${a}${h}`, state: "pre" as const, detail: "", start, tv: [tv], away: side(a), home: side(h) }) as any;
const star = (short: string, power: number, playing: Star["playing"] = "playing", followed = false): Star => ({ pid: 0, name: short, short, power, playing, followed });
const S = (o: Record<string, Star[]>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [NAMES[k][0], v]));
const stars = S({ HOU: [star("KD", 5.7), star("Sengun", 4.2), star("VanVleet", 3.2)], OKC: [star("SGA", 8.4, "out"), star("Chet", 4.3, "out"), star("Jalen Williams", 2.9, "out")], NY: [star("KAT", 6.1), star("Brunson", 5.2), star("OG", 3.3)], BKN: [star("Randle", 2.5)], ORL: [star("Franz", 4.8, "out"), star("Bane", 2.9)], DET: [star("Cade", 5.7, "out"), star("Ausar", 3.3), star("Duren", 3.3, "out")], POR: [star("Deni", 4.1), star("Dame", 3.8, "out"), star("Clingan", 2.7)], SA: [star("Wemby", 8.9, "doubtful"), star("Fox", 3.6, "out"), star("Castle", 2.9), star("Harper", 2.8)], ATL: [star("Daniels", 3.1), star("Alexander-Walker", 2.7), star("Jalen Johnson", 2, "out")], DEN: [star("Jokic", 8.3), star("Jamal Murray", 5.7)], IND: [star("Haliburton", 4.9, "out"), star("Siakam", 3.1)], GS: [star("Steph", 6.3, "playing", true), star("Butler", 3.1, "out")], MIN: [star("Ant", 6.2, "out", true), star("LaMelo", 3.8, "playing", true)], PHI: [star("Maxey", 3.9), star("Embiid", 3.8, "out"), star("LeBron", 3.3, "playing", true), star("JB", 3.3)], LAL: [star("Luka", 8.6, "doubtful"), star("Reaves", 4.3), star("Kessler", 3.1)], MEM: [star("Ty Jerome", 3.1, "out"), star("Coward", 2.7), star("Edey", 1.9)], UTAH: [star("Markkanen", 2.5), star("JJJ", 1.2)] });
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
ok(picks.get("OKCHOU")!.reason === "Rockets should win easily, no SGA", picks.get("OKCHOU")!.reason);
{ // a pick that should be a blowout says why it is one (Celtics at Cavs, Dec 28 2026, read "Celtics should win easily" under "worth watching")
  const o = (af: number, hf: number): Outlook => ({ margin: hf - af, away: { full: af, tonight: af }, home: { full: hf, tonight: hf } }), g = game("MIN", "GS"), lots = S({ GS: [star("Steph", 6.3)], MIN: [star("Ant", 5), star("LaMelo", 4)] }), news = (x: Outlook, st = {}) => rateGame(g, x, st).news;
  ok(news(o(-1, 11), lots) === "Lots of stars, likely Warriors blowout", news(o(-1, 11), lots)); ok(news(o(1, 13)) === "Two good teams, likely Warriors blowout", news(o(1, 13))); ok(news(o(-8, 4)) === "Warriors should win easily", "nothing to add for a plain mismatch"); ok(news(o(2, 4), lots) === "Should be close", "a close game needs no other reason"); }
ok([...picks.values()].every((p) => Number.isFinite(p.score)), "seven stars in one game still add up");
ok([...picks.values()].every((p) => p.reason.length <= 46), "every reason fits a line");
const out = pickGames(games, { ...stars, ...S({ GS: [star("Steph", 6.3, "out", true)] }) }, look);
ok(out.get("MINGS")!.score < picks.get("MINGS")!.score - 10 && !/Steph and/.test(out.get("MINGS")!.reason), "Steph ruled out: the game drops and stops being sold on him");
const rec = outlookFromRecords({ home: side("DET", "18-13"), away: side("SAC", "4-25") }); ok(rec.margin > 8 && outlookFromRecords({ home: side("DET", ""), away: side("SAC", "0-0") }).margin === 2, "no saved margin: records stand in, and an empty record is average");
{ // Rockets at Warriors, Dec 30 2026, as saved at 8 PM: KD, VanVleet, Steph, AD and Butler out. "Should be close" between two teams taken apart kept it a pick, second of six
  const g = { ...game("HOU", "GS", undefined, "2026-12-31T03:00Z") }, gone = S({ HOU: [star("KD", 5.5, "out"), star("Sengun", 4.3, "maybe"), star("VanVleet", 3, "out")], GS: [star("Steph", 6.4, "out", true), star("AD", 3.8, "out"), star("Butler", 3.1, "out")] }), all = S({ HOU: [star("KD", 5.5), star("Sengun", 4.3), star("VanVleet", 3)], GS: [star("Steph", 6.4, "playing", true), star("AD", 3.8), star("Butler", 3.1)] });
  const as = (lostA: number, lostH: number, margin: number, st: Record<string, Star[]>) => rateGame(g, { margin, away: { full: 4.9, tonight: 4.9 - lostA }, home: { full: 4, tonight: 4 - lostH } }, st).score;
  ok(as(9.8, 12.5, -0.6, gone) < 40, `both teams without their stars: not worth watching, however close (${as(9.8, 12.5, -0.6, gone)})`); ok(as(0, 0, 1, all) > 80, "the same game with everyone in is"); ok(as(4, 0, 4, all) > as(0, 0, 1, all) - 15, "one man missing costs a good team little"); }
ok(pickGames([games[0]], stars, look).get("OKCHOU")!.pick === false, "one game needs no pick");

/* ---- who is a star ---- */
const facts = (name_norm: string, r: number, ppg: number, mpg = 32, games = 30, prev: [number, number, number] = [0, 0, 0]) => ({ name_norm, epm: r, dpm: r, games, ppg, mpg, prevGames: prev[0], prevPpg: prev[1], prevMpg: prev[2], share: games / 31 });
ok(isStar(facts("lamelo ball", 0, 10)), "someone they follow always counts");
ok(starPower(facts("nikola jokic", 6.9, 23, 36)).power > 1.8 * starPower(facts("deni avdija", 3.2, 23, 34)).power, "a superstar weighs far more");
ok(playingOf(null) === "playing" && playingOf("probable") === "playing" && playingOf("unclear") === "maybe" && playingOf("questionable") === "maybe" && playingOf("doubtful") === "doubtful" && playingOf("out") === "out", "status in four words");
/* Daston, Dec 27 2026: "the top 3-4 players ranked on every team in terms of ability to impact winning if they did play (+ combo of them being available to play)", "like how david thorpe might" */
const top = (...xs: ReturnType<typeof facts>[]) => topStars(xs.filter(isStar).map((f) => ({ n: f.name_norm.split(" ").pop(), rank: starPower(f).rank, followed: f.name_norm === "lebron james" }))).map((s) => s.n).join();
const is4 = (got: string, want: string, why: string) => ok(got === want, `${why} (${got})`);
is4(top(facts("dylan harper", 2.2, 19, 31, 26), facts("victor wembanyama", 9.2, 32), facts("de aaron fox", 3.6, 13, 30, 22), facts("stephon castle", 2.1, 17), facts("devin vassell", 1.2, 12)), "wembanyama,fox,castle,harper", "Wemby leads the Spurs, whatever his status");
is4(top(facts("scottie barnes", 3.8, 28, 35, 20), facts("kawhi leonard", 6.2, 20, 26, 2, [65, 28, 32]), facts("rj barrett", 0.4, 19, 33, 21)), "barnes,leonard", "Barnes ahead of Kawhi, who has played twice but still counts: last season's minutes and scoring stand in");
is4(top(facts("pascal siakam", 1.6, 22, 31), facts("tyrese haliburton", 5.3, 20, 27, 8)), "haliburton,siakam", "a clear best player still leads after missing most of the season");
is4(top(facts("lebron james", 1.1, 18, 33, 24), facts("jaylen brown", 1, 20, 32, 20), facts("tyrese maxey", 1.9, 24, 35), facts("joel embiid", 2.9, 20, 32, 21), facts("vj edgecombe", 0.7, 13, 34)), "maxey,embiid,james,brown", "four Sixers");
is4(top(facts("ausar thompson", 3.4, 11, 30), facts("cade cunningham", 4, 24, 35, 15), facts("jaden ivey", 0, 18)), "cunningham,thompson", "a defender who drives winning counts, a scorer who doesn't does not");
is4(["ty jerome", "cedric coward", "zach edey"].map((n) => isStar(facts(n, 0, 10))).join() + top(facts("ty jerome", 2.6, 22, 29, 19), facts("cedric coward", 2.3, 18, 30), facts("zach edey", 2.4, 9, 20.5, 26), facts("cameron boozer", 0.4, 16, 30, 18)), "true,true,truecoward,jerome,edey", "his Grizzlies, and Coward, who plays every night, ahead of Jerome");
is4(top(facts("jaren jackson", 0.1, 14, 22, 9), facts("lauri markkanen", 1.5, 18, 31, 15), facts("keyonte george", -0.4, 20, 34)), "markkanen,jackson", "his Jazz");
is4(top(facts("norman powell", 0.3, 21, 29, 20), facts("matas buzelis", -1.3, 16, 31), facts("caleb wilson", -0.4, 19, 31, 10)), "powell,wilson", "the Bulls have their All-Star, then the rookie they build around");
is4(top(facts("tyler herro", 0.5, 21), facts("ryan rollins", -0.4, 13, 26), facts("domantas sabonis", -0.1, 14, 31), facts("zach lavine", -1.1, 20), facts("darius acuff", -2, 25, 37), facts("darius garland", 1.1, 19, 31), facts("brandon ingram", -0.4, 16, 30), facts("brandon miller", 0.9, 20), facts("kon knueppel", 1.4, 3, 6, 1, [81, 18, 31]), facts("bronny james", -5, 2, 5)), "", "nobody on the Bucks, Kings, Clippers or Hornets, his words");
{ /* "Each team needs at least 1-2 ppl lol" (Daston, Dec 31 2026): that day's teams with fewer than two stars. Each man: name, EPM and DARKO averaged, games, points, minutes, last season's three */
  const men = (l: string, most: number) => l.split(";").map((x) => { const [n, r, g, ppg, mpg, ...prev] = x.trim().split(/ (?=[-\d])/), f = { ...facts(n, +r, +ppg, +mpg, +g, prev.length ? (prev.map(Number) as [number, number, number]) : undefined), share: +g / most }; return { n: n.split(" ").pop()!, rank: starPower(f).rank, ppg: (f.games >= 5 || !f.prevGames ? f.ppg : f.prevPpg) * (0.6 + 0.4 * f.share), star: isStar(f) }; });
  const two = (l: string, most: number) => { const all = men(l, most), stars = all.filter((m) => m.star); return [...stars, ...fillTo(stars, all.filter((m) => !m.star))].map((m) => m.n).join(); };
  is4(two("julius randle 0.6 33 22.6 34; trey murphy 0.75 24 16.7 32.8; day'ron sharpe 2.75 32 8.8 26; mikel brown -1.45 28 14.9 27; egor demin -1.65 26 11.1 21.9", 33), "randle,murphy", "Nets");
  is4(two("zion williamson 1.3 30 22.3 33.7; saddiq bey -0.35 34 14.3 28.4; jeremiah fears -2.9 34 15.1 31.1; jalen green -1.25 31 14 28.1; herbert jones -0.15 32 5.5 23.5", 34), "williamson,bey", "Pelicans");
  is4(two("devin booker 2.85 32 26.8 35.3; miles bridges 0.1 32 15.3 30.1; dillon brooks -0.3 27 17.3 29.1; collin gillespie 1.3 27 10.6 25.4; jordan goodwin 1.2 28 7.8 21.6", 32), "booker,bridges", "Suns");
  is4(two("brandon miller 1.15 30 19.9 31.8; coby white 1.25 21 18.1 25.5; naz reid -0.5 31 17.8 33.2; moussa diabate 1.45 26 9.9 29.7; kon knueppel 1.35 1 3 6 81 18.5 31.5", 32), "miller,white", "Hornets");
  is4(two("darius acuff -1.75 31 24.6 36.5; domantas sabonis 0.05 30 14.2 30.9; zach lavine -1.25 24 19.2 31.5; de andre hunter -1.85 29 14.1 33.8", 33), "acuff,sabonis", "Kings");
  is4(two("darius garland 1 28 18.9 31.4; aaron gordon 1 28 10.9 28.1; brandon ingram -0.65 15 16.2 30; brook lopez -0.1 32 13.2 24.2", 32), "garland,gordon", "Clippers");
  is4(two("trae young 1.55 33 17.4 34.1; aj dybantsa -2.15 29 17.2 34.4; kyshawn george -0.35 31 17.6 33.7; alex sarr -0.8 32 10.7 26.8", 33), "young,george", "Wizards");
  is4(two("tyler herro 0.25 28 20.6 31.7; brayden burries -0.5 34 12.8 25.4; ryan rollins -0.5 31 12.7 26.2; jaime jaquez -0.95 24 14.8 27.7; kyle kuzma -3.3 26 13.1 27.7", 34), "herro,burries", "Bucks"); }
{ const g = game("SA", "BKN"), bkn = [star("Randle", 2.6), star("Murphy", 1.9)], l = { away: { full: 5, tonight: 5 }, home: { full: -6, tonight: -6 }, margin: -9 };
  ok(rateGame(g, l, S({ BKN: bkn.map((m) => ({ ...m, fill: true as const })) })).score === rateGame(g, l, {}).score, "filling up a team's row makes none of its games worth watching"); }

{ /* his own list: "I'm def gonna work on the list of "stars" for each team and their exact order" (Dec 31 2026) */
  const m = (pid: number, rank: number, fill?: true) => ({ pid, rank, ppg: 10, ...(fill ? { fill } : {}) }), team = [m(1, 8), m(2, 5), m(3, 4), m(4, 2, true), m(5, 1, true)], ids = (l: { pid: number }[] | null) => l?.map((x) => x.pid).join() ?? "rules", roster = [1, 2, 3, 4, 5];
  is4(ids(ownStars({ pids: [4, 1], roster }, team)), "4,1", "his order, and stars he left out stay out"); ok(!ownStars({ pids: [4], roster }, team)![0].fill, "a man he chose is a star");
  is4(ids(ownStars({ pids: [2], roster }, team)), "2", "one man, when he picked one"); is4(ids(ownStars({ pids: [9, 2], roster: [...roster, 9] }, team)), "2,1", "a man who left is made up for"); is4(ids(ownStars({ pids: [9], roster: [9] }, team)), "rules", "all of his men gone: the rules again");
  is4(ids(ownStars({ pids: [3, 5], roster: [2, 3, 4, 5] }, team)), "1,3,5", "a star who joined since goes in by his size"); is4(ids(ownStars({ pids: [2, 3, 4, 5], roster: [2, 3, 4, 5] }, team)), "1,2,3,4", "still four at most"); }

/* the same query the site runs, on a small database */
const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE players (player_id INTEGER, name TEXT, name_norm TEXT, team_espn_id TEXT, active INTEGER, espn_id TEXT); CREATE TABLE injury_latest (player_id INTEGER, status TEXT, short_comment TEXT, long_comment TEXT, reported_at TEXT, last_seen TEXT);
CREATE TABLE stat_latest (source TEXT, dataset TEXT, season TEXT, phase TEXT, split TEXT, entity_kind TEXT, entity_id INTEGER, vals TEXT); CREATE TABLE snapshots (snapshot_id INTEGER, source TEXT, dataset TEXT, status TEXT, split TEXT, source_as_of TEXT); CREATE TABLE stat_rows (snapshot_id INTEGER, entity_kind TEXT, entity_id INTEGER, vals TEXT);`);
const add = (id: number, name: string, norm: string, team: string, r: number, ppg: number, inj?: [string, string, string]) => { db.prepare("INSERT INTO players VALUES (?,?,?,?,1,?)").run(id, name, norm, team, String(9000 + id));
  db.prepare("INSERT INTO stat_latest VALUES ('pbpstats','totals','2026-27','regular','player','player',?,?)").run(id, JSON.stringify({ GamesPlayed: 25, Points: 25 * ppg, Minutes: 25 * 33 }));
  db.prepare("INSERT INTO stat_latest VALUES ('dunksandthrees','epm','2026-27','','','player',?,?)").run(id, JSON.stringify({ tot: r })); if (inj) db.prepare("INSERT INTO injury_latest(player_id, status, short_comment, reported_at, last_seen) VALUES (?,?,?,?,?)").run(id, ...inj, "2026-12-27T17:30Z"); };
add(1, "Stephen Curry", "stephen curry", "9", 6.1, 29, ["Day-To-Day", "Curry is probable for Sunday's game against the Timberwolves due to right elbow injury management.", "2026-12-27T00:52Z"]);
add(2, "Anthony Edwards", "anthony edwards", "16", 4.2, 33, ["Out", "Edwards (knee) is aiming for a mid-to-late January return.", "2026-12-24T19:06Z"]);
add(3, "Luka Doncic", "luka doncic", "13", 7.4, 36, ["Day-To-Day", "Doncic (quadriceps) is listed as doubtful for Sunday's game against Memphis.", "2026-12-27T01:11Z"]);
add(4, "Anthony Davis", "anthony davis", "27", 2.8, 24, ["Day-To-Day", "Davis (back) has been ruled out for Saturday's game against the Trail Blazers.", "2026-12-26T23:08Z"]);
add(5, "Bench Player", "bench player", "9", -1, 6);
const noon = new Date("2026-12-27T17:35:00Z"), qs = async (sql: string, b: unknown[] = []) => db.prepare(sql).all(...(b as any[])) as any[];
const main = async () => {
  const f = await findStars(qs, noon), is = (t: string) => f.teams[t]?.map((s) => `${s.short} ${s.playing}`).join();
  ok(Object.values(f.teams).flat().every((s) => s.espn === String(9000 + s.pid)), "each star has the id of his page");
  ok(is("9") === "Steph playing,Player playing" && !f.teams["9"][0].fill && f.teams["9"][1].fill === true && is("16") === "Ant out" && is("13") === "Luka doubtful", `Dec 27 as ESPN had it: ${JSON.stringify(f.teams)}`);
  ok(is("27") === "AD maybe", "a note about yesterday's game says nothing about today");
  { // practice run for taking EPM out (docs/sources.json): with DARKO alone the same men are stars
    db.exec("CREATE TEMP TABLE kept AS SELECT * FROM stat_latest WHERE source = 'dunksandthrees'; UPDATE stat_latest SET source = 'darko', dataset = 'dpm', vals = json_object('dpm', json_extract(vals,'$.tot')) WHERE source = 'dunksandthrees'");
    const who = (x: typeof f) => JSON.stringify(Object.entries(x.teams).map(([t, l]) => [t, l.map((s) => s.short)])); ok(who(await findStars(qs, noon)) === who(f), "without EPM, DARKO alone still finds the stars");
    db.exec("DELETE FROM stat_latest WHERE source = 'darko'; INSERT INTO stat_latest SELECT * FROM kept; DROP TABLE kept"); }
  const kv = (value: string) => ({ DB: { prepare: () => ({ bind: () => ({ first: async () => ({ value }) }) }) } }) as any;
  ok((await todaysStars(kv(JSON.stringify(f)), new Date(+noon + 3600_000)))?.teams["9"].length === 2 && (await todaysStars(kv(JSON.stringify(f)), new Date(+noon + 5 * 3600_000))) === null, "an hours-old list is not shown: a hurt player could read as playing");

  { /* saving his list, on the page's own route */
    const k = new DatabaseSync(":memory:"); k.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)"); const d1 = (x: DatabaseSync) => { const p = (sql: string, b: any[] = []): any => ({ bind: (...a: any[]) => p(sql, a), first: async () => x.prepare(sql).get(...b) ?? null, all: async () => ({ results: x.prepare(sql).all(...b) }), run: async () => x.prepare(sql).run(...b) }); return { prepare: (s: string) => p(s), batch: async (l: any[]) => { for (const y of l) await y.run(); } }; };
    k.prepare("INSERT INTO kb_report VALUES ('stars:men', ?)").run(JSON.stringify(f.men)); db.exec("CREATE TABLE IF NOT EXISTS teams (espn_id TEXT, name TEXT); INSERT INTO teams VALUES ('9','Golden State Warriors')");
    const env = { DB: d1(k), STATS_DB: d1(db) } as any, send = (b: unknown) => starsRoute(new Request("https://x/account/stars", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }), env, "daston"), own = () => JSON.parse(String((k.prepare("SELECT value FROM kb_report WHERE key='stars:own:9'").get() as any)?.value ?? "null"));
    const err = console.error; console.error = () => {}; // four teams only, so working the list out again gives up, and his pick must be safe all the same
    ok((await send({ team: "9", pids: [5, 1] })).status === 200 && own().pids.join() === "5,1" && own().roster.length === 2 && own().by === "daston", "his list is saved with who was on the team"); 
    ok((await send({ team: "9", pids: [2] })).status === 400 && (await send({ team: "99", pids: [1] })).status === 400 && (await send({ team: "9", pids: "x" })).status === 400 && (await send({ team: "toString", pids: [] })).status === 400 && own().pids.join() === "5,1", "nobody from another team, and no team that isn't there");
    ok((await send({ team: "9", pids: [] })).status === 200 && own() === null, "everyone out: back to the rules"); console.error = err;
    const mine = await findStars(qs, noon, { "9": { pids: [5, 1], roster: [1, 5] } }); ok(mine.teams["9"].map((s) => s.pid).join() === "5,1" && mine.teams["16"].length === 1, "the list on home is his, the other teams' as before"); }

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
  ok(JSON.stringify((await tapsOn(env, ["a"], "home")).get("a")) === '{"daston":1,"deanna":-1}', "each person's tap is kept");
  { const first = async () => Object.keys((await tapsOn(env, ["a"], "home")).get("a")!).join(); await saveTap(env, "daston", "a", 1, s1, new Date(+noon + 1000)); const later = await first(); ok(later === "deanna,daston" && Object.keys((await tapsFrom(env, "0", "home")).get("a")!).join() === later, "taps come oldest first, and tapping again moves you last", later); await saveTap(env, "deanna", "a", -1, s1, new Date(+noon + 2000)); ok((await first()) === "daston,deanna", "whoever tapped last is last"); }
  await saveTap(env, "daston", "a", 0, s1, noon); ok(!("daston" in (await tapsOn(env, ["a"], "home")).get("a")!), "undone means gone");
  ok(!(await saveTap(env, "daston", "zzz", 1, s1, noon)), "a game that isn't on the list is refused");
  await saveTap(env, "daston", "c", 1, { ...s1, tips: new Map([["c", "2026-12-28T00:00Z"]]) }, noon);
  ok((await learnedNow(env, ["a", "b", "c"])).from === 0 && (await learnedNow(env)).from > 0, "a tap on a game on tonight's list teaches the next night, so it never re-marks another game tonight");
  // a third person's taps: kept, theirs alone, and nothing on the site moves
  { const before = JSON.stringify([await learnedNow(env), [...(await tapsOn(env, ["a", "b", "c"], "home"))], [...(await tapsFrom(env, "0", "home"))]]), nights = JSON.stringify(kb.prepare("SELECT * FROM tap_nights").all()), s2 = { ...s1, night: "20261226", tips: new Map(["a", "b", "c"].map((g) => [g, "2026-12-28T00:00Z"])) };
    for (const [g, t] of [["a", 1], ["b", 1], ["c", -1]] as const) await saveTap(env, "v:f:sam", g, t, s2, noon);
    ok(JSON.stringify([await learnedNow(env), [...(await tapsOn(env, ["a", "b", "c"], "home"))], [...(await tapsFrom(env, "0", "home"))]]) === before, "a friend's taps change no mark and no pick for the two at home");
    ok(JSON.stringify(kb.prepare("SELECT * FROM tap_nights").all()) === nights, "nor the night the picks learn from");
    ok(JSON.stringify([...(await tapsOn(env, ["a", "b", "c"], "v:f:sam"))]) === '[["a",{"v:f:sam":1}],["b",{"v:f:sam":1}],["c",{"v:f:sam":-1}]]' && (await tapsFrom(env, "0", "v:f:sam")).size === 3 && (await tapsOn(env, ["a"], "v:f:alex")).size === 0, "a friend gets back their own taps, and nobody else's"); }
  const post = (b: unknown) => tapRoute(new Request("https://x/api/taps", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }), env, "daston", (async () => { throw new Error("no fetch for a bad request"); }) as any, noon);
  ok((await post({ id: "1 OR 1", tap: 1 })).status === 400 && (await post({ id: "401910201", tap: 5 })).status === 400, "only a game id and 1, -1 or 0");
  console.log(bad ? `${bad} failed` : "picks: ok"); process.exit(bad ? 1 : 0);
};
main();
