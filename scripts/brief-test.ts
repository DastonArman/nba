/** Tests for the daily brief (src/brief*.ts) against real SQLite copies of both schemas. No model is called. Run: npm run test:brief */
import { coverOf, type Rosters } from "../src/dailylion";
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { leagueOf, playerLine, resolve, sortTakes, teamLine, type League, type TakeRow } from "../src/briefdata";
import type { ShotMap } from "../stats/src/shotmap";
import { checkBrief, hurtInLead, injuryNote, mainGraph, missed, sideText, tidy, type Draft, type LeadWho, type Ref } from "../src/briefcheck";
import { BRIEF_CAP_USD, briefNews, briefPage, briefTick, earlier, planOf, WORST_DAY } from "../src/brief";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string) => { n++; if (!c) { fails++; console.log("FAIL", msg); } };

/* ---------- picking ---------- */
const take = (o: Partial<TakeRow>): TakeRow => ({ id: 1, item_id: 1, speaker: "Someone", facet: "team_eval", centrality: "segment", conviction: "firm", summary: "Boston guards the rim well this season.", said_at: "2026-12-23", show: "Show A", ents: ["boston celtics"], iq: null, ...o });
{
  const s = sortTakes([take({ id: 1 }), take({ id: 2, conviction: "hedged" }), take({ id: 3, speaker: "Other", iq: "Gold", summary: "Boston allows 60% at the rim." })]);
  ok(s.main.length === 2 && s.main.filter((t) => t.speaker === "Someone").length === 1, "the same take pulled twice counts once");
  ok(s.main[0].id === 3, "a Gold voice with a number comes first");
  const f = sortTakes([take({ facet: "gm_performance" }), take({ id: 2, ents: ["nike"] }), take({ id: 3, facet: "trade_value", summary: "Denver should move a pick." }), take({ id: 4, facet: "award_race" })]);
  ok(f.main.length === 0 && f.trade.length === 1 && f.trade[0].id === 3, "league business is dropped and trades go to their own list");
  const two = sortTakes([take({ id: 1, ents: ["utah jazz"], summary: "Utah runs." }), take({ id: 2, summary: "Boston runs." }), take({ id: 3, show: "Show B", speaker: "Other", summary: "Boston waits." })]);
  ok(two.main[0].ents[0] === "boston celtics", "a subject two shows raise ranks above one show's");
}

/* ---------- databases ---------- */
function d1(db: DatabaseSync): any {
  const stmt = (sql: string, args: unknown[] = []): any => ({
    bind: (...a: unknown[]) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...(args as any[])) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...(args as any[])) }),
    run: async () => { const r = db.prepare(sql).run(...(args as any[])); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }; },
  });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => Promise.all(s.map((x) => x.run())) };
}
const NAMES = ["Atlanta Hawks", "Boston Celtics", "Brooklyn Nets", "Charlotte Hornets", "Chicago Bulls", "Cleveland Cavaliers", "Dallas Mavericks", "Denver Nuggets", "Detroit Pistons", "Golden State Warriors", "Houston Rockets", "Indiana Pacers", "LA Clippers", "Los Angeles Lakers", "Memphis Grizzlies", "Miami Heat", "Milwaukee Bucks", "Minnesota Timberwolves", "New Orleans Pelicans", "New York Knicks", "Oklahoma City Thunder", "Orlando Magic", "Philadelphia 76ers", "Phoenix Suns", "Portland Trail Blazers", "Sacramento Kings", "San Antonio Spurs", "Toronto Raptors", "Utah Jazz", "Washington Wizards"];
const totals = (i: number, o: object = {}) => ({ GamesPlayed: 30, OffPoss: 3000, DefPoss: 3000, Points: 3300 + i * 10, OpponentPoints: 3500 - i * 10, PlusMinus: 0, FG2M: 700, FG2A: 1300, FG3M: 380 + i, FG3A: 1100, FTA: 600, AtRimFGM: 400, AtRimFGA: 600, ShortMidRangeFGA: 500, ShortMidRangeFGM: 220, LongMidRangeFGA: 200, LongMidRangeFGM: 80, Turnovers: 450, OffRebounds: 400, DefRebounds: 1000, Rebounds: 1400, Assists: 700, ...o });
const P = (o: object) => ({ GamesPlayed: 27, Minutes: 950, PlusMinus: 60, OffPoss: 1900, DefPoss: 1900, Points: 850, FTA: 200, FG2M: 180, FG2A: 360, FG3M: 80, FG3A: 200, AtRimFGM: 60, AtRimFGA: 90, ShortMidRangeFGM: 70, ShortMidRangeFGA: 150, LongMidRangeFGM: 50, LongMidRangeFGA: 120, Assists: 200, Turnovers: 90, Rebounds: 210, ...o });
function dbs(asOf = "2026-12-24") {
  const stats = new DatabaseSync(":memory:"), kb = new DatabaseSync(":memory:");
  for (const f of fs.readdirSync("stats/migrations").sort()) stats.exec(fs.readFileSync("stats/migrations/" + f, "utf8"));
  stats.exec(`INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (1,'pbpstats','team_totals','2026-27','regular','team','${asOf}','${asOf}T10:42:00Z','u',30,'ok')`);
  const put = (dataset: string, season: string, split: string, kind: string, id: number, v: object) => stats.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats',?,?,'regular',?,?,?,?,'h',1)").run(dataset, season, split, kind, id, JSON.stringify(v));
  NAMES.forEach((name, i) => {
    stats.prepare("INSERT OR REPLACE INTO teams(team_id,espn_id,abbr,name,updated_at) VALUES (?,?,?,?,'x')").run(i + 1, String(i + 1), name.slice(0, 3).toUpperCase(), name);
    put("team_totals", "2026-27", "team", "team", i + 1, totals(i)); put("team_totals", "2026-27", "opponent", "team", i + 1, totals(29 - i));
  });
  const player = (id: number, name: string, team: string) => stats.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (?,?,?,?,?,1,'x')").run(id, name, name.toLowerCase(), String(id), team);
  player(1, "Luka Dončić", "14"); player(2, "Anthony Edwards", "18"); player(3, "Jaylin Williams", "21"); player(4, "Mikel Brown Jr.", "3");
  put("totals", "2026-27", "player", "player", 1, P({})); put("totals", "2025-26", "player", "player", 1, P({ GamesPlayed: 60, FG3A: 520, FG3M: 180, FG2A: 800 }));
  put("totals", "2026-27", "player", "player", 2, P({ GamesPlayed: 4, Minutes: 136, FG2A: 59, FG3A: 45, FG3M: 18 }));
  stats.exec(`INSERT INTO injury_latest VALUES (2,'Out','2026-12-20T20:00Z','Edwards (knee) has been ruled out for Monday''s game against the Suns.','x','h','2026-12-01T00:00Z','2026-12-24T10:00Z')`);
  kb.exec(`CREATE TABLE game_reports(event_id TEXT, night TEXT, status TEXT, facts TEXT); INSERT INTO game_reports VALUES ('1','2026-12-20','ok','{"home":{"id":"18","color":"#111111"},"away":{"id":"2","color":"#008348"}}'),('2','2026-12-23','ok','{"home":{"id":"2","color":"#008348"},"away":{"id":"18","color":"#266092"}}');
  CREATE TABLE kb_report(key TEXT PRIMARY KEY, value TEXT); CREATE TABLE jobs_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE sources(id INTEGER PRIMARY KEY, name TEXT);
  CREATE TABLE items(id INTEGER PRIMARY KEY, source_id INT, url TEXT, title TEXT, published_at TEXT, ep_status TEXT DEFAULT 'live'); CREATE TABLE segments(id INTEGER PRIMARY KEY, item_id INT, text TEXT);
  CREATE TABLE positions(id INTEGER PRIMARY KEY, item_id INT, variant TEXT DEFAULT 'main', speaker TEXT, facet TEXT, centrality TEXT, conviction TEXT, speech_act TEXT DEFAULT 'genuine', summary TEXT, said_at TEXT, recorded_at TEXT, status TEXT DEFAULT 'ok');
  CREATE TABLE position_entities(position_id INT, entity TEXT, role TEXT); CREATE TABLE position_quotes(position_id INT, segment_id INT, quote TEXT, role TEXT); CREATE TABLE source_ratings(person TEXT, strength TEXT, rating TEXT);
  INSERT INTO sources VALUES (1,'Thinking Basketball (audio)'); INSERT INTO source_ratings VALUES ('Ben Taylor','iq','Gold');
  INSERT INTO items(id,source_id,url,title,published_at) VALUES (1,1,'https://feed.example/private-token','Ep','2026-12-23T12:00:00Z')`);
  const say = (id: number, ent: string, summary: string, text: string, o: { facet?: string; at?: string; said?: string } = {}) => {
    kb.prepare("INSERT INTO positions(id,item_id,speaker,facet,centrality,conviction,summary,said_at,recorded_at) VALUES (?,1,'Ben Taylor',?,'headline','firm',?,?,?)").run(id, o.facet ?? "team_eval", summary, o.said ?? "2026-12-23", o.at ?? "2026-12-23 20:00:00");
    kb.prepare("INSERT INTO position_entities VALUES (?,?,'primary')").run(id, ent); kb.prepare("INSERT INTO segments VALUES (?,1,?)").run(id, text); kb.prepare("INSERT INTO position_quotes VALUES (?,?,?,'thesis')").run(id, id, text.slice(0, 20));
  };
  say(1, "minnesota timberwolves", "Minnesota may be better in the playoffs with Edwards.", "I think Minnesota is really good when Anthony Edwards comes back at full strength.");
  say(2, "boston celtics", "Boston protects the rim.", "Boston gives up the fewest looks at the rim, about 24% of shots.");
  say(3, "denver nuggets", "Denver should move a pick.", "Denver could move a first for shooting, but I doubt it.", { facet: "trade_value" });
  say(4, "utah jazz", "Utah runs a lot.", "Utah is running after every miss and it works.");
  const env: any = { DB: d1(kb), STATS_DB: d1(stats) };
  return { env, kb, stats, say };
}

(async () => {
  const { env, stats } = dbs();
  const L: League = await leagueOf(env);

  /* ---------- stats and names ---------- */
  ok(L.teams.length === 30 && L.asOf === "2026-12-24", "all 30 teams load with the date of the stats");
  {
    const x = dbs("2026-12-22"); x.stats.exec(`INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (2,'pbpstats','team_totals','2026-27','regular','team','2026-12-24','2026-12-24T10:42:00Z','u',30,'ok'), (3,'pbpstats','team_totals','2026-27','regular','team','2026-12-25','2026-12-25T10:42:00Z','u',0,'failed')`);
    ok((await leagueOf(x.env)).asOf === "2026-12-24", "a team that has not played keeps its old row; the date is the last good refresh");
  }
  const wash = L.teams.find((t) => t.name === "Washington Wizards")!, atl = L.teams.find((t) => t.name === "Atlanta Hawks")!;
  ok(wash.rank.off === 1 && atl.rank.off === 30 && wash.rank.def === 1 && atl.rank.def === 30, "rank 1 is the best on both ends");
  ok(/Points scored per 100 119\.7 \(1 of 30, average /.test(teamLine(L, wash)), "team line: value, rank, average");
  ok(resolve(L, "Luka Doncic is hurt").players[0]?.name === "Luka Dončić", "accents do not hide a player");
  ok(resolve(L, "mikel brown jr.").players[0]?.id === 4 && resolve(L, "Mikel Brown").players[0]?.id === 4, "Jr. is optional");
  ok(resolve(L, "los angeles clippers").teams[0]?.name === "LA Clippers" && resolve(L, "the Sixers").teams[0]?.name === "Philadelphia 76ers", "team nicknames and other names");
  ok(resolve(L, "Boston Celtics and the Utah Jazz").teams.length === 2, "two teams in one subject");
  const ed = L.players.find((p) => p.id === 2)!, luka = L.players.find((p) => p.id === 1)!;
  const el = playerLine(ed);
  ok(/Anthony Edwards, Minnesota Timberwolves\. This season: 4 games/.test(el) && !/Monday|Suns/.test(el), "player line never carries the injury report's old game");
  ok(/Last season: 60 games/.test(playerLine(luka)), "player line has last season");

  /* ---------- a player who just changed teams ---------- */
  { // Dec 27 2026: Dunn had played 4 of Denver's 29 games, and the brief showed Denver's whole-season defense as what was left behind his pressure
    const x = dbs(), team = (id: number, t: number, g: number) => x.stats.prepare("INSERT INTO player_teams(player_id,season,team_id,games,minutes) VALUES (?,?,?,?,1)").run(id, "2026-27", t, g);
    team(1, 13, 25); team(1, 14, 4); team(2, 18, 4); const L2 = await leagueOf(x.env), moved = L2.players.find((p) => p.id === 1)!, stayed = L2.players.find((p) => p.id === 2)!, lakers = L2.teams.find((t) => t.id === 14)!;
    ok(/Joined during the season: 4 of the Los Angeles Lakers' 30 games\./.test(playerLine(moved)), `a new arrival's stat line says how few games he has played there (${playerLine(moved).slice(-260)})`);
    ok(!/Joined during/.test(playerLine(stayed)), "few games because of injury is not a move");
    const g = (p: typeof moved, t: typeof lakers) => mainGraph(L2, { headline: "x", call: "", used: [], rows: [], graph: { id: `def:${t.id}`, title: "" }, also: [], trade: null } as any, { teams: [t], players: [p], main: "player" });
    ok(g(moved, lakers) === null && g(stayed, stayed.team!) !== null, "no graph of a season he mostly wasn't there for");
  }

  /* ---------- injury line written by code ---------- */
  const at = new Date("2026-12-24T12:00:00Z"), inj = (status: string, c: string, r = "2026-12-20T20:00Z") => injuryNote("Anthony Edwards", { status, comment: c, reported: r }, at);
  ok(inj("Out", "Edwards (knee) has been ruled out for Monday's game against the Suns.")?.bold === "Anthony Edwards is listed as out", "injury: status in plain words");
  ok(inj("Out", "Edwards (knee) has been ruled out for Monday's game against the Suns.")?.rest === "Knee, per ESPN's report from Dec 20.", "injury: body part and date, no old game");
  ok(/due to be checked again around Dec 28 to Jan 1/i.test(inj("Out", "Johnson will be re-evaluated in approximately 8-to-12 days due to a sprained left ankle.")?.rest ?? ""), "injury: a re-check window counts from the report");
  ok(inj("Day-To-Day", "Garland (rest) isn't listed on the injury report for Wednesday's game.") === null, "injury: cleared players get no line");
  ok(inj("Day-To-Day", "Hachimura (trade pending) is listed as questionable for Saturday's game.") === null, "injury: waiting on a trade is not an injury");
  ok(/is day to day/.test(inj("Day-To-Day", "No imaging is expected for Doncic after a quad contusion.")?.bold ?? ""), "injury: day to day");

  /* ---------- fact check ---------- */
  const min = L.teams.find((t) => t.name === "Minnesota Timberwolves")!;
  const refs: Record<string, Ref> = {
    C1: { text: "They are 27th in offensive rebounding and take 13.8 catch-and-shoot threes, down from 20.1." }, C2: { text: "He has shown—not consistently, but in real flashes—the ability to read plays early" },
    S1: { text: "Minnesota Timberwolves, 30 games. Points allowed per 100 108.9 (3 of 30, average 114.2); Points scored per 100 115.8 (11 of 30, average 114.3); Net 6.9 (4 of 30)", ranks: { off: 11, def: 3 } },
    C3: { text: "Jokic had 10 turnovers and they won by 6" }, S3: { text: "Atlanta Hawks. Turnover rate 15.6% (22 of 30); Turnover rate forced 17.2% (5 of 30); Offense (11 of 30)", ranks: { off: 11, def: 5, otov: 5, tov: 22 } },
    S2: { text: "shots by area: rim 9.7%, short midrange 26.8% (makes 47%), long midrange 10.6% (makes 40%), threes 52.9%" },
  };
  const D = (row: Partial<Draft["rows"][0]>, top: Partial<Draft> = {}): Draft => ({ headline: "Minnesota's defense carries it without Edwards.", call: "It should hold.", used: ["S1"], rows: [{ tag: "Defense", bold: "It ranks third", rest: "", flag: "", used: ["S1"], ...row }], graph: null, also: [], trade: null, ...top });
  const bad = (row: Partial<Draft["rows"][0]>) => checkBrief(D(row), refs, L).filter((p) => p.fact);
  ok(bad({ rest: "It allows 109 points per 100 possessions." }).length === 0, "a rounded stat passes");
  ok(bad({ rest: "It allows 112 points per 100 possessions." }).length === 1, "a wrong number fails");
  ok(bad({ bold: "It ranks sixth on defense" }).length === 1, "a wrong rank fails");
  ok(bad({ bold: "It has the third-best defense" }).length === 0 && bad({ bold: "The offense ranks 11th" }).length === 0, "a right rank passes, however it is written");
  ok(bad({ bold: "It ranks 27th offensively", used: ["C1", "S1"] }).length === 1, "a rebounding rank cannot read as an offense rank (Nuggets, Dec 20)");
  ok(bad({ bold: "It ranks 27th in offensive rebounding", used: ["C1"] }).length === 0, "the same rank is fine once it says rebounding");
  ok(bad({ bold: "The Hawks press", rest: "They rank sixth in turnovers forced per 100 possessions.", used: ["C3", "S3"] }).length === 1, "a rank that only matches some other number in a clip fails (Hawks, Dec 20)");
  ok(bad({ bold: "They rank fifth in turnovers forced", used: ["S3"] }).length === 0 && bad({ bold: "They rank 11th in turnovers forced", used: ["S3"] }).length === 1, "a rank is checked against the stat it names");
  ok(bad({ bold: "They rank 22nd in offensive turnovers", used: ["S3"] }).length === 0, "offensive turnovers is a turnover rank, not an offense rank (Lakers, Dec 23)");
  ok(bad({ bold: "Threes", rest: "They get 14 catch-and-shoot threes, down from 20.", used: ["C1"] }).length === 0, "numbers from a clip pass");
  ok(bad({ bold: "Midrange", rest: "He takes 37% of his shots from midrange.", used: ["S2"] }).length === 0, "short plus long midrange is a fair sum");
  ok(bad({ rest: "He was ruled out Monday." }).length === 1, "a past game's injury news fails");
  ok(bad({ rest: "They are 19-10 so far.", used: ["C1"] }).length > 0, "a spoken record fails");
  const flashy = (bold: string) => checkBrief(D({ bold, used: ["C2"] }), refs, L).filter((p) => p.where === "rows 1");
  ok(flashy("His passing looks real").length === 1 && flashy("His passing shows up in flashes").length === 0, "dropping \"in flashes\" is sent back (Acuff, Dec 21)");
  ok(bad({ used: ["C9"] }).length === 1 && bad({ used: [] }).length === 1, "a line must cite something real");
  ok(checkBrief(D({}, { headline: "Passing is the most encouraging sign." }), refs, L).some((p) => p.where === "headline"), "a headline must name a team or player");
  ok(checkBrief(D({}, { headline: "The second-best offense belongs to Minnesota." }), refs, L).some((p) => p.where === "headline" && p.fact), "headline numbers are checked too");

  /* ---------- the number beside a row ---------- */
  {
    const side = (num: string, unit: string, used = ["S1", "C1"]) => tidy(D({ num, unit, used }), refs, L)?.rows[0];
    ok(side("3rd", "in points allowed")?.num === "3rd" && side("27th", "in offensive rebounds")?.num === "27th" && side("13.8", "open threes a game")?.num === "13.8", "a number from its sources stands beside the row");
    ok(side("4th", "in points allowed")?.bold === "It ranks third" && side("4th", "in points allowed")?.num === undefined, "a wrong one goes and the row stays");
    ok(side("about 14 or so", "threes")?.num === undefined && side("13.8", "")?.num === undefined, "one that is too long, or doesn't say what it counts, goes too");
    const as = (num: string, unit: string) => Object.values(sideText(num, unit)).join("|");
    ok(as("32.6", "% allowed on opposing threes") === "32.6%|allowed on opposing threes" && as("2 of 30", "fewest opponent shots at rim") === "2nd|fewest opponent shots at rim", "a percent sign stays with its number and a rank reads as one (Dec 29)");
    ok(as("12 of 30", "threes in December") === "12 of 30|threes in December" && as("33.9%", "from three") === "33.9%|from three", "a count and a finished number are left alone");
    ok(missed(D({ num: "25%", unit: "of paint shots blocked" }), "25% of his paint shots are blocked.", undefined, { C1: { text: "He had been blocked on 25% of shots in the paint.", sec: 0 } }).length === 0, "the number beside a row counts as said");
  }

  /* ---------- tidy ---------- */
  const t = tidy(D({ bold: "It allows 200 points" }, { trade: { tag: "Trade idea", bold: "Denver gave up a first", rest: "", flag: "done", used: ["C1"] }, also: [{ tag: "Jazz", bold: "They run", rest: "", flag: "", used: ["C1"] }] }), refs, L);
  ok(t && t.rows.length === 0 && t.trade?.tag === "Trade" && t.trade.flag === "done", "failed rows go; a finished trade is not called an idea");
  ok(tidy(D({}, { trade: { tag: "x", bold: "Denver could add a shooter", rest: "", flag: "maybe", used: ["C1"] } }), refs, L)?.trade?.flag === "just talk", "an idea is always marked as talk");
  {
    const old = { ...refs, C9: { text: "He sets 17.5 screens per 100, still below 26.5 last season.", earlier: "2026-12-18", sec: 0 } }, stale = (rest: string, used = ["C9"]) => checkBrief(D({ bold: "He screens more", rest, used }), old, L).some((p) => /older clip/.test(p.why) && p.fact);
    ok(stale("He sets 17.5 per 100.") && !stale("He set 17.5 per 100 as of Dec 18.") && !stale("Still below 26.5 last season."), "a number from an older clip needs its date");
    ok(checkBrief(D({}, { headline: "Minnesota screens 17.5 times per 100.", used: ["C9"] }), old, L).every((p) => !/older clip/.test(p.why) || !p.fact), "in the headline that asks for a rewrite and never kills the brief");
  }
  {
    const r2 = { S1: { text: "57% at the rim, 69% last season", sec: 0 }, C1: { text: "He had been blocked on 25% of shots in the paint. That 58% on twos is now 48%.", sec: 0 }, C2: { text: "They took 16 threes.", sec: 1 } };
    const point = "His lift may be gone: 25% of his paint shots are blocked and he is down from 58% to 48% on twos.", rim = { bold: "He makes 57% at the rim", rest: "Down from 69%." };
    ok(missed(D(rim), point, undefined, r2).some((p) => p.where === "rows" && /25/.test(p.why) && !p.fact), "a lead that leaves out every number its point rests on goes back");
    ok(missed(D({ bold: "A quarter of his paint shots", rest: "25% get blocked." }), point, undefined, r2).length === 0, "one of them is enough");
    ok(missed(D(rim), "He took 16 threes and scored 40.", undefined, r2).length === 0, "a number the lead's own clips do not back is never asked for");
    const deal = (rest: string) => missed(D(rim, { trade: { tag: "Contract", bold: "The extension looks fair", rest, flag: "done", used: ["C1"] } }), "p", "Fair for both sides, though its structure remains unknown.", r2);
    ok(deal("He starts at $49 million next year, below the $61 million he could have received.").some((p) => p.where === "trade" && !p.fact) && deal("He could start as low as $49 million.").length === 0, "a contract whose terms are unknown is not stated as settled");
  }
  const money = (bold: string, rest: string, flag: string) => { const x = tidy(D({}, { trade: { tag: "Trade idea", bold, rest, flag, used: ["C1"] } }), refs, L)?.trade; return `${x?.tag}|${x?.flag}`; };
  ok(money("Towns' extension could give New York flexibility", "The deal could leave room below the second apron.", "done") === "Contract|done", "a signed extension is a contract, not a trade");
  ok(money("Minnesota should wait on his extension", "", "just talk") === "Contract|just talk", "a contract that is only talk says so");
  ok(money("Boston traded for a center on an expiring contract", "", "done") === "Trade|done" && money("Denver could swap his contract for shooting", "", "just talk") === "Trade idea|just talk", "a trade that mentions a contract is still a trade");
  ok(money("Denver could move his contract for a better option", "", "just talk") === "Trade idea|just talk", "moving a contract is a trade idea");
  ok(tidy(D({}, { headline: "Minnesota ranks 9th." }), refs, L) === null, "a brief whose headline is wrong does not run");

  /* ---------- graph ---------- */
  const lead = { teams: [min], players: [] as League["players"] };
  ok(mainGraph(L, D({}, { graph: { id: `def:${min.id}`, title: `Minnesota ranks ${min.rank.def}th on defense` } }), lead)?.title === `Minnesota ranks ${min.rank.def}th on defense`, "graph keeps a true title");
  ok(/^Minnesota: \d+(st|nd|rd|th) of 30$/.test(mainGraph(L, D({}, { graph: { id: `def:${min.id}`, title: "Minnesota ranks second on defense" } }), lead)?.title ?? ""), "a wrong title is replaced by a plain one");
  ok(/allowed/i.test(mainGraph(L, D({ bold: "The defense is strong" }), lead)?.sub ?? ""), "no graph chosen: code picks the one the reasons talk about");
  ok(mainGraph(L, D({ bold: "They play harder", rest: "They rank 19th in points allowed." }, { headline: "Minnesota plays harder now." }), lead) === null, "a stat mentioned in passing does not get a graph");
  ok(mainGraph(L, D({ bold: "They play harder" }, { headline: "Minnesota plays harder now." }), lead) === null, "no graph when none fits");
  const mg = mainGraph(L, D({}, { graph: { id: `def:${min.id}`, title: "" } }), lead)!;
  ok(mg.sub === "Points allowed per 100 possessions, this season through Dec\u00a023. Lower is better." && mg.strip?.me === "Wolves" && mg.strip.rows.length === 30, `the chart says which season, the last day counted and which way is better (${mg.sub})`);
  ok(!/better/.test(mainGraph(L, D({}, { graph: { id: `rimrate:${min.id}`, title: "" } }), lead)!.sub), "a matter of style is not called better or worse");
  const floor = { map: (JSON.parse(fs.readFileSync("scripts/fixtures/shot-maps-dec26.json", "utf8")) as { name: string; map: ShotMap }[]).find((p) => p.name === "Giannis")!.map, through: "2026-12-23" }, him = { ...luka, floor };
  const lg = mainGraph(L, D({ bold: "More threes" }, { graph: { id: "shots:1", title: "His rim share has fallen" } }), { teams: [], players: [him] });
  ok(/bigger share of his shots at the rim than 93% of players$/.test(lg?.title ?? "") && lg?.shots?.areas[0].share.p === 93 && !lg.svg && /through Dec\u00a023/.test(lg.sub), "a player's shots are saved as numbers, under a title the chart backs");
  ok(/points per shot/.test(mainGraph(L, D({ bold: "He is missing shots" }, { headline: "His shooting is off." }), { teams: [], players: [him], main: "player" } as LeadWho)?.title ?? ""), "no graph chosen: how well he shoots, when that is the point");
  ok(mainGraph(L, D({}, { graph: { id: "shots:2", title: "x" } }), { teams: [], players: [{ ...ed, floor: null }] }) === null, "no shot graph for a player with too few shots");

  /* ---------- plan ---------- */
  const pick = (strength: number) => ({ leads: [{ takes: [1], subject: "Boston Celtics", point: "p", strength }], also: [{ takes: [2], subject: "Luka Doncic", point: "p", strength: 7 }, { takes: [3], subject: "Los Angeles Lakers", point: "p", strength: 7 }, { takes: [4], subject: "Boston Celtics", point: "p", strength: 9 }, { takes: [2], subject: "Utah Jazz", point: "p", strength: 5 }], trade: { takes: [3], subject: "Denver Nuggets", point: "p" } });
  const ids = [0, 11, 12, 13, 14];
  const a = planOf(L, pick(8), ids, [], [], "2026-12-24");
  ok(a.lead?.subject === "Boston Celtics" && a.lead.ids[0] === 11 && !a.quiet, "a strong lead leads");
  ok(a.also.length === 1 && a.also[0].subject === "Luka Doncic", "one line per team, never the lead's, never a weak one");
  const spare = { subject: "Toronto Raptors", point: "old", strength: 8, ids: [9], day: "2026-12-21" };
  const q = planOf(L, pick(6), ids, [], [spare], "2026-12-24");
  ok(q.quiet && q.lead?.day === "2026-12-21" && q.also.length === 0 && !q.trade, "a quiet day brings back an older insight, alone");
  ok(planOf(L, pick(6), ids, ["Toronto Raptors"], [spare], "2026-12-24").lead === null, "an insight that already ran does not come back");
  ok(planOf(L, pick(8), ids, ["Boston Celtics"], [], "2026-12-24").lead === null, "a team that led this week does not lead again");

  /* ---------- what was said before ---------- */
  {
    const x = dbs(), lead = { subject: "Luka Dončić", point: "Los Angeles gets more from Doncic as a screener than on isolations.", strength: 8, ids: [50], day: "2026-12-24" };
    x.say(50, "luka doncic", "He screens more now.", "Luka is screening more and it opens lanes.");
    x.say(51, "luka doncic", "He screens less than last year.", "He sets 17 screens per 100 possessions, still below 26 last season.", { said: "2026-12-18" });
    x.say(52, "luka doncic", "He is a great passer.", "His passing out of traps is terrific.", { said: "2026-12-19" });
    x.say(53, "luka doncic", "Old screening take.", "He set 9 screens per 100 possessions in October.", { said: "2026-12-01" });
    x.say(54, "luka doncic", "Held screening take.", "He set 40 screens a night.", { said: "2026-12-20" }); x.kb.exec("UPDATE positions SET status='held' WHERE id=54");
    x.say(55, "utah jazz", "Utah screens.", "Utah screening is a problem.", { said: "2026-12-20" });
    const got = await earlier(x.env, lead, "2026-12-24");
    ok(got.map((r) => r.seg).join() === "51", `earlier takes on the same point from the past two weeks come along, nothing else (${got.map((r) => r.seg)})`);
    x.say(56, "boston celtics", "Boston owns a pick.", "The league helps Boston and 20 others with penalties.", { said: "2026-12-20" });
    ok((await earlier(x.env, { ...lead, subject: "Boston Celtics", point: "Keeping opponents outside the paint helps explain their excellent defense against drives, cutters, rollers and quick guards." }, "2026-12-24")).length === 0, "one shared word is not the same point");
    ok((await earlier(x.env, { ...lead, subject: "Anthony Edwards" }, "2026-12-24")).length === 0, "nothing earlier: nothing added");
  }

  /* ---------- the whole run ---------- */
  const PICK = { leads: [{ takes: [1], subject: "Minnesota Timberwolves", point: "p", strength: 8 }], also: [{ takes: [2], subject: "Boston Celtics", point: "p", strength: 7 }], trade: { takes: [4], subject: "Denver Nuggets", point: "p" } };
  const WRITE = (rest: string) => ({ headline: "Minnesota looks even better once Anthony Edwards returns.", call: "The upside looks real.", used: ["C1"], rows: [{ tag: "Upside", bold: "Full strength is the real test", rest, flag: "looks real", used: ["C1", "S1"] }, { tag: "Defense", bold: "The defense already travels", rest: "It gets stops without him.", flag: "", used: ["S1"] }], graph: null, also: [{ tag: "Celtics", bold: "Boston guards the rim", rest: "Only 24% of shots come there.", flag: "", used: ["C2"] }], trade: { tag: "Trade idea", bold: "Denver could move a first for shooting", rest: "It is doubtful.", flag: "just talk", used: ["C3"] } });
  const sent: any[] = [], reply = (o: unknown) => ({ choices: [{ message: { content: "```json\n" + JSON.stringify(o) + "\n```" }, finish_reason: "stop" }], usage: { prompt_tokens: 8000, completion_tokens: 1200 } });
  const wire = (e: any, answers: unknown[]) => { let i = 0; e.AI = { run: async (_m: string, input: unknown) => { sent.push(input); const x = answers[Math.min(i++, answers.length - 1)]; if (x instanceof Error) throw x; return reply(x); } }; };
  const early = new Date("2026-12-24T10:00:00Z"), morning = new Date("2026-12-24T11:45:00Z"), row = (k: DatabaseSync) => k.prepare("SELECT * FROM briefs WHERE day='2026-12-24'").get() as any;

  {
    const x = dbs(), P2 = { ...PICK, leads: [{ ...PICK.leads[0], point: "Minnesota gets better once Edwards is at full strength." }] };
    x.say(60, "minnesota timberwolves", "Edwards needs time.", "Edwards needs about 3 weeks to reach full strength.", { said: "2026-12-17", at: "2026-12-17 20:00:00" });
    x.kb.exec("INSERT INTO jobs_settings VALUES ('brief','on')"); wire(x.env, [P2, WRITE("It wins without him.")]); sent.length = 0;
    await briefTick(x.env, morning); const u = sent[1]?.messages[1].content ?? "";
    ok(/C2 \(EARLIER, Ben Taylor, Gold, 2026-12-17\): Edwards needs about 3 weeks/.test(u) && row(x.kb).status === "ok", "the writer reads what was said earlier about the lead, marked with its date");
  }
  {
    const x = dbs(), P3 = { ...PICK, leads: [{ ...PICK.leads[0], point: "Boston style 24% is not here, but 41 minutes is." }] }; x.kb.exec("UPDATE segments SET text = 'I think Minnesota is really good when Edwards plays 41 minutes.' WHERE id = 1; INSERT INTO jobs_settings VALUES ('brief','on')");
    x.say(70, "denver nuggets", "a", "Denver first clip about a pick.", { facet: "trade_value" }); x.say(71, "denver nuggets", "b", "Denver third clip: the terms are unknown.", { facet: "trade_value" });
    P3.trade = { ...PICK.trade, takes: [4, 5, 6] }; wire(x.env, [P3, WRITE("It wins without him."), WRITE("He plays 41 minutes.")]); sent.length = 0;
    await briefTick(x.env, morning);
    ok(sent.length === 3 && /41/.test(sent[2].messages[1].content.split("# FIX THESE")[1]) && /41 minutes/.test(row(x.kb).brief), "the missing evidence is asked for once and lands");
    ok(/third clip/.test(sent[1].messages[1].content), "the contract line sees three clips");
  }
  { // whose poster The Daily Lion opens with, on the real briefs of Dec 25 to 28 2026
    const R: Rosters = { teams: [["10", "Rockets"], ["7", "Nuggets"], ["18", "Knicks"], ["14", "Heat"], ["22", "Trail Blazers"]].map(([espn, nick]) => ({ espn, nick })), players: ([[183, "Kevin Durant", "10"], [186, "Alperen Sengun", "10"], [215, "Kris Dunn", "7"], [134, "Nikola Jokic", "7"], [270, "Giannis Antetokounmpo", "14"], [436, "Damian Lillard", "22"]] as const).map(([id, name, team]) => ({ id, name, team })) };
    const B = (headline: string, rest = "") => ({ headline, call: "", rows: [{ tag: "", bold: "", rest, flag: "", used: [] }] }), c = (subject: string, b: ReturnType<typeof B>, stars?: any) => { const x = coverOf(subject, b, R, stars); return `${x.pid} ${x.team}`; };
    ok(c("Houston Rockets", B("Houston's offense is cooling", "Oklahoma City trapped Durant out at half court. With more space around Sengun, they rebound.")) === "183 10", "a team's idea: the first man it names");
    ok(c("Houston Rockets", B("Sengun's passing", "Durant waits for Sengun.")) === "186 10", "or the one it names most");
    ok(c("Kris Dunn", B("Dunn pushes Denver out", "With Jokic near the screen")) === "215 7" && c("Giannis Antetokounmpo", B("x")) === "270 14", "a player's idea is his, and nobody stands in for him");
    ok(c("Portland Trail Blazers", B("Portland defends"), { 22: [{ pid: 999999 }, { pid: 436 }] }) === "436 22" && c("Portland Trail Blazers", B("Portland defends")) === "null 22" && c("The league", B("x")) === "null null", "nobody named: the team's best drawn star, otherwise the color alone");
  }
  { const x = dbs(); wire(x.env, [PICK, WRITE("")]); sent.length = 0; await briefTick(x.env, morning); ok(sent.length === 0, "off until switched on"); }
  {
    const x = dbs(); x.kb.exec("INSERT INTO jobs_settings VALUES ('brief','on')"); wire(x.env, [PICK, WRITE("It wins without him.")]); sent.length = 0;
    await briefTick(x.env, early); ok(sent.length === 0, "nothing runs before the stats are in");
    await briefTick(x.env, morning);
    const r = row(x.kb);
    ok(r?.status === "ok" && sent.length === 2, `runs once with two calls (${r?.status} ${r?.error})`);
    ok(r.usd > 0.02 && r.usd < 0.04, "books what it really cost");
    await briefTick(x.env, morning); ok(sent.length === 2, "never pays twice for a day");
    ok(!!JSON.parse(row(x.kb).brief).cover?.team, "its poster is chosen as soon as it is written", JSON.parse(row(x.kb).brief).cover);
    const html = await (await briefPage(x.env, undefined, morning)).text();
    ok(/Minnesota looks even better once Anthony Edwards returns/.test(html) && /Anthony Edwards is listed as out/.test(html) && !/Monday|Suns/.test(html.replace(/<svg.*?<\/svg>/gs, "")), "page: headline plus the injury line from code");
    ok(/Full strength is the real test\./.test(html), "page: bold points end with a period");
    ok(html.indexOf("Full strength") < html.indexOf('class="ls"') && html.indexOf('class="ls"') < html.indexOf("Boston guards the rim"), "page: reasons, then graph, then the smaller ones");
    ok(/class="f"[^>]*>Wolves /.test(html) && html.includes("#266092") && JSON.parse(row(x.kb).brief).graph.svg === undefined, "the chart is saved as numbers, and drawn in the color from the team's latest game");
    ok(/Thinking Basketball, Dec 23/.test(html) && !/private-token|\(audio\)/.test(html), "page: sources by name, never a feed address");
    const news = await briefNews(x.env, morning); ok(/<h1>[^<]*looks even better/.test(news.top) && /Full strength/.test(news.top) && /<b>The Daily Lion<\/b><span>Thu, Dec 24</.test(news.top) && !/Boston guards the rim/.test(news.top) && /Chart, [a-z ]+ smaller ideas? and earlier days/.test(news.top), "News opens with The Daily Lion and its reasons; the smaller ideas are on its own page", news.top);
    const next = await briefNews(x.env, new Date("2026-12-25T13:00:00Z")); ok(next.top === news.top && /<span>Thu, Dec 24</.test(next.top) && next.missed === "", "until today's is written, yesterday's stays on top with its own day on it", next);
    const owl = await briefNews(x.env, new Date("2026-12-25T06:30:00Z")), page1 = await (await briefPage(x.env, undefined, false, new Date("2026-12-25T06:30:00Z"))).text(); ok(JSON.stringify(owl) === JSON.stringify(await briefNews(x.env, new Date("2026-12-25T04:30:00Z"))) && owl.top !== "" && !/latest one/.test(page1), "News and the brief read the same at 1:30 AM as at 11:30 PM", owl);
    const later = await briefNews(x.env, new Date("2026-12-26T13:00:00Z")); ok(/^<a class="mb" hidden data-at="\d{13}" href="\/brief\/2026-12-24"><span>Thursday’s Daily Lion, which you missed<\/span>/.test(later.missed) && later.top === "" && news.missed === "" && (await briefNews(x.env, new Date("2026-12-27T13:00:00Z"))).missed === "", "after that it is a hidden line for whoever missed it, for two days", later);
    const eve = await briefNews(x.env, new Date("2026-12-24T22:30:00Z")), wee = await briefNews(x.env, new Date("2026-12-25T07:30:00Z")); ok(eve.top === news.top && wee.top === news.top, "the brief stays in full on top all evening and past midnight", eve);
    ok(/latest one/.test(await (await briefPage(x.env, undefined, new Date("2026-12-25T18:00:00Z"))).text()), "page: an old brief says so");
    ok(hurtInLead(L, D({}, { headline: "Edwards can shoot." }), [ed]).length === 1 && hurtInLead(L, D({}, { headline: "Minnesota defends." }), [ed]).length === 0, "the injury line follows a last name in the lead");
    ok(!/Daston|Deanna/i.test(JSON.stringify(sent)), "no reader is named to the model");
  }
  {
    const x = dbs(); x.kb.exec("INSERT INTO jobs_settings VALUES ('brief','on')"); wire(x.env, [PICK, WRITE("It wins 93% without him."), WRITE("It wins without him.")]); sent.length = 0;
    await briefTick(x.env, morning);
    ok(sent.length === 3 && /93/.test(JSON.stringify(sent[2])) && row(x.kb).status === "ok" && !/93%/.test(row(x.kb).brief), "a wrong number is sent back once and fixed");
  }
  {
    const x = dbs(); x.kb.exec("INSERT INTO jobs_settings VALUES ('brief','on')"); wire(x.env, [PICK, WRITE("It wins 93% without him.")]);
    await briefTick(x.env, morning);
    ok(row(x.kb).status === "ok" && !/93%/.test(row(x.kb).brief) && /already travels/.test(row(x.kb).brief), "still wrong: that line is dropped, the rest runs");
  }
  {
    const x = dbs(); x.kb.exec("INSERT INTO jobs_settings VALUES ('brief','on')"); wire(x.env, [PICK, new Error("down")]); sent.length = 0;
    await briefTick(x.env, morning); const spent = row(x.kb).usd;
    ok(row(x.kb).status === "failed" && spent > 0.03, "a failed call counts at its worst price");
    await briefTick(x.env, morning); ok(sent.length === 2, "waits before trying again");
    wire(x.env, [WRITE("It wins without him.")]); await briefTick(x.env, new Date("2026-12-24T12:05:00Z"));
    ok(row(x.kb).status === "ok" && sent.length === 3 && row(x.kb).usd > spent, "the retry reuses the stories already chosen");
  }
  {
    const x = dbs(); x.kb.exec("INSERT INTO jobs_settings VALUES ('brief','on')"); wire(x.env, [PICK, WRITE("")]); sent.length = 0;
    await briefTick(x.env, new Date("2026-12-02T12:00:00Z")); sent.length = 0; x.kb.exec("DELETE FROM briefs"); x.kb.prepare("INSERT INTO briefs(day,status,at,attempts,usd) VALUES ('2026-12-02','ok',?,1,?)").run(Date.parse("2026-12-02T12:00:00Z") / 1000, BRIEF_CAP_USD - WORST_DAY + 0.01);
    await briefTick(x.env, morning); ok(sent.length === 0, "stops at the monthly cap before spending");
  }
  {
    const x = dbs("2026-12-23"); x.kb.exec("INSERT INTO jobs_settings VALUES ('brief','on')"); wire(x.env, [PICK, WRITE("")]); sent.length = 0;
    await briefTick(x.env, morning); ok(sent.length === 0, "waits for today's stats");
    await briefTick(x.env, new Date("2026-12-24T14:00:00Z")); ok(row(x.kb).status === "ok" && /Stats as of Dec 23/.test(await (await briefPage(x.env, undefined, morning)).text()), "late stats: runs anyway and gives their date");
  }
  console.log(`${n - fails}/${n} passed`); process.exit(fails ? 1 : 0);
})();
