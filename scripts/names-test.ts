/** Names: only confirmed people (or "unsure") can be saved, and known traps never go to the wrong person. Run: npm run test:names */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { dumpTable } from "../guard/src/dump";
import { resolveSubject } from "../src/answerpack";
import { linkedPlayerId } from "../src/kblinks";
import { queryPositions } from "../src/kbtools";
import { buildIndex, holdOut, matchNames, nameNorm, seasonsOn, type Match } from "../src/names";
import { checkNames, keyFor, namesTick, nameIndex, planList, planSpellings, saveMentions, linkVoices, syncNames, teamHistory, teamOfShow, wanted, type StatsPlayer } from "../src/namelist";
import { askWikidata, findPeople, labelsOf, pickWiki, pickWriters, refuse, writersIn, type Wiki } from "../src/namefind";
import { PEOPLE, SPELLINGS, TOPICS } from "../src/nameseed";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const throws = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
function d1(db: DatabaseSync): any {
  const num = (sql: string, a: unknown[]): any => (/\?\d/.test(sql) ? Object.fromEntries(a.map((v, i) => [String(i + 1), v])) : null);
  const go = (sql: string, a: unknown[]) => { const o = num(sql, a), s = db.prepare(sql); return (o ? s.all(o) : s.all(...(a as any[]))) as any[]; };
  const stmt = (sql: string, args: unknown[] = []): any => ({ bind: (...a: unknown[]) => stmt(sql, a), first: async () => go(sql, args)[0] ?? null, all: async () => ({ results: go(sql, args), meta: {} }), run: async () => { const r = go(sql, args); return { results: r, meta: {} }; } });
  return { prepare: (sql: string) => stmt(sql), batch: async (s: any[]) => { db.exec("BEGIN"); try { const r = []; for (const x of s) r.push(await x.all()); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; } } };
}

// ---------- the current league, as far as the traps need it ----------
const TEAMS = ["Atlanta Hawks", "Boston Celtics", "Brooklyn Nets", "Charlotte Hornets", "Chicago Bulls", "Cleveland Cavaliers", "Dallas Mavericks", "Denver Nuggets", "Detroit Pistons", "Golden State Warriors", "Houston Rockets", "Indiana Pacers", "LA Clippers", "Los Angeles Lakers", "Memphis Grizzlies", "Miami Heat", "Milwaukee Bucks", "Minnesota Timberwolves", "New Orleans Pelicans", "New York Knicks", "Oklahoma City Thunder", "Orlando Magic", "Philadelphia 76ers", "Phoenix Suns", "Portland Trail Blazers", "Sacramento Kings", "San Antonio Spurs", "Toronto Raptors", "Utah Jazz", "Washington Wizards"].map((name, i) => ({ team_id: i + 1, name, espn_id: String(100 + i) }));
const T = (s: string) => TEAMS.find((t) => t.name.endsWith(s))!.espn_id;
// invented team placements where it does not matter; the test needs names, not a roster
const NOW: [string, string][] = [["Trey Murphy III", "Pelicans"], ["Zion Williamson", "Pelicans"], ["Stephon Castle", "Spurs"], ["Dylan Harper", "Spurs"], ["Victor Wembanyama", "Spurs"], ["Tre Johnson", "Wizards"], ["Scotty Pippen Jr.", "Grizzlies"], ["Kris Dunn", "Clippers"], ["Jalen Williams", "Thunder"], ["Jaylin Williams", "Thunder"], ["Stephen Curry", "Warriors"], ["Ja'Kobi Gillespie", "Knicks"], ["Luka Dončić", "Lakers"], ["Gary Payton II", "Warriors"], ["Nikola Jokić", "Nuggets"], ["Nikola Jović", "Heat"], ["Jaren Jackson Jr.", "Grizzlies"], ["Robert Williams III", "Trail Blazers"]];
const GONE = ["Troy Murphy", "Trey Johnson", "Scottie Pippen", "Chris Duhon", "David Lee", "Gary Payton", "Jason Kidd", "Tiago Splitter", "Jim Jackson"];
const P = (name: string, i: number, team: string | null): StatsPlayer => ({ player_id: i, name, espn_id: String(9000 + i), nba_id: null, birth_date: team ? "2002-01-01" : null, team_espn_id: team && T(team), active: team ? 1 : 0 });
const players = [...NOW.map(([x, t], i) => P(x, i + 1, t)), ...GONE.map((x, i) => P(x, 500 + i, null))];

const list = planList(wanted(players, TEAMS), []), spell = planSpellings(list.add);
const nick = TEAMS.map((t) => ({ spelling: nameNorm(t.name).split(" ").pop()!, key: t.name.toLowerCase() })), ix = buildIndex(list.add, [...nick, ...spell.rows], TOPICS.split(";"));
const said = (r: Match) => ("who" in r ? r.who : "tag" in r ? `topic:${r.tag}` : "unsure");
const passage = (names: string[], showTeam: string | null = null) => matchNames(names.map((x) => ({ text: x.toLowerCase(), raw: x })), { item: new Set(), showTeam }, ix).map(said);

// ---------- traps: the right person or unsure, never somebody else ----------
// Heard on the Knicks and Wolves postgame shows, each read in its passage (Dec 2026)
{ const by = new Map(SPELLINGS.split("\n").flatMap((l) => { const [who, alts] = l.split("="); return alts.split(";").map((x) => [nameNorm(x), who] as [string, string]); }));
  for (const [heard, who] of [["Brian Caporn", "adam caporn"], ["Brian O'Keefe", "brian keefe"], ["Wally Zerbiak", "wally szczerbiak"], ["Deandre Eaton", "deandre ayton"], ["Io", "ayo dosunmu"], ["Yon-Berenje", "joan beringer"], ["Bucs", "milwaukee bucks"], ["Mo Diawara", "mohamed diawara"]]) ok(by.get(nameNorm(heard)) === who, `${heard} is ${who}`, by.get(nameNorm(heard)));
  ok(passage(["Brian Caporn"])[0] === "adam caporn", "the Wizards' interim coach is not Brian Keefe");
  ok(!by.has("mo diarra"), "Mo Diarra is also a college player's name: no spelling for everybody"); }
ok(passage(["Troy Murphy", "Zion Williamson"])[0] === "trey murphy iii", "Troy Murphy next to Zion is Trey Murphy III");
ok(passage(["Troy Murphy"])[0] === "unsure", "Troy Murphy with nothing around him is unsure, not the retired player");
ok(passage(["Troy Murphy", "Golden State Warriors"])[0] === "unsure", "Troy Murphy in Warriors talk may be the retired one: unsure");
ok(passage(["Jalen Williams", "Jaylin Williams"]).join() === "jalen williams,jaylin williams", "both Williamses, spelled right, stay apart");
ok(["unsure", "jaylin williams"].includes(passage(["Jaylen Williams", "Oklahoma City Thunder"])[0]), "a third spelling of the Thunder Williamses is not guessed", passage(["Jaylen Williams", "Oklahoma City Thunder"]));
ok(passage(["David Lee"])[0] === "unsure", "David Lee: the Hawks writer or the old Knick, unsure");
ok(passage(["Dillon Harper", "Stefan Castle", "Stefon Castle"]).join() === "dylan harper,stephon castle,stephon castle", "new Spurs episodes: Harper and Castle");
ok(passage(["Castle", "Victor Wembanyama"])[0] === "stephon castle" && passage(["Castle"])[0] === "unsure", "a last name alone needs a teammate in the passage");
ok(passage(["Tiago Splitter", "Jason Kidd", "Jim Jackson"]).join() === "tiago splitter,jason kidd,jim jackson", "former players who coach or broadcast stay linked");
ok(passage(["Scottie Pippen Jr.", "Memphis Grizzlies"])[0] !== "scottie pippen", "the son is never his father", passage(["Scottie Pippen Jr.", "Memphis Grizzlies"]));
ok(passage(["Steph Curry", "Luka Doncic", "Sixers", "Rob Williams"]).join() === "stephen curry,luka doncic,philadelphia 76ers,robert williams iii", "nicknames and accents", passage(["Steph Curry", "Luka Doncic", "Sixers", "Rob Williams"]));
ok(passage(["Bob Fakename", "Zion Williamson"])[0] === "unsure", "a name on nobody's list is unsure");
ok(matchNames([{ text: "pick and roll defense", raw: "pick and roll defense" }], { item: new Set() }, ix).map(said)[0].startsWith("topic:"), "an idea is a topic");
{ const block = ["Trey Murphy III", "Zion Williamson", "Stefan Castle", "Dylan Harper", "Kris Dunn"].map((x) => ({ text: x.toLowerCase(), raw: x })), h = holdOut([{ ms: block, item: new Set(), showTeam: null }], ix);
  ok(h.n === 5 && h.wrong === 0, "with the right person missing, nobody else gets the name", h); }
ok(teamOfShow("Locked On Spurs", ix) === "san antonio spurs" && teamOfShow("The Zach Lowe Show", ix) === null && teamOfShow("The Ringer NBA Show", ix) === null, "a team show places its team");

// ---------- teams on the day it was said ----------
{ const moved = list.add.map((r) => (r.key === "trey murphy iii" ? { ...r, team: "brooklyn nets" } : r)), dated = buildIndex(moved, [...nick, ...spell.rows], TOPICS.split(";"));
  const at = (names: string[], on: string) => said(matchNames(names.map((x) => ({ text: x.toLowerCase(), raw: x })), { item: new Set(), on }, dated)[0]);
  ok(at(["Troy Murphy", "New Orleans Pelicans"], "2026-10-26") === "unsure", "after the trade, today's team alone can not place him next to the Pelicans");
  dated.seasons.set("trey murphy iii", new Map([[2025, new Set(["new orleans pelicans"])], [2026, new Set(["new orleans pelicans", "brooklyn nets"])]])); dated.seasons.set("zion williamson", new Map([[2025, new Set(["new orleans pelicans"])], [2026, new Set(["new orleans pelicans"])]]));
  ok(at(["Troy Murphy", "New Orleans Pelicans"], "2026-10-26") === "trey murphy iii" && at(["Troy Murphy", "Zion Williamson"], "2026-06-16") === "trey murphy iii", "his team, or a teammate, on that day places him");
  ok(at(["Troy Murphy", "Brooklyn Nets"], "2026-12-20") === "trey murphy iii" && at(["Troy Murphy", "Brooklyn Nets"], "2026-03-20") === "unsure", "the new team counts after the trade, not before");
  ok(at(["Troy Murphy", "Indiana Pacers"], "2026-11-28") === "unsure", "a team he never played for places nobody");
  ok(seasonsOn("2026-12-26").join() === "2026" && seasonsOn("2026-07-01").join() === "2025,2026" && seasonsOn("2026-04-01").join() === "2025", "which season a day belongs to"); }

// ---------- people found without anyone typing them in ----------
{ const w = writersIn("As Baxter Holmes of ESPN wrote. According to Omari Sankofa II of the Detroit Free Press, and K.C. Johnson of Chicago Sports Network. Lucas Newton of Klutch Sports. Herro.\nChris Forsberg of NBC Sports Boston said. Jake Fischer of The Stein Line; Guard Trae Young of Atlanta.").map((x) => x.name).join();
  ok(w === "Baxter Holmes,Omari Sankofa II,Chris Forsberg,Jake Fischer", "writers are read with their outlet; agents and players are not", w);
  const text = "Shreya Laddha of The Salt Lake Tribune", arts = [{ id: 7, text: "Mike Vorkunov of The Athletic" }, { id: 9, text: "Mike Vorkunov of The Athletic" }, { id: 8, text }];
  ok(pickWriters(arts, new Set()).map((f) => `${f.name} ${f.proof}`).join() === "Mike Vorkunov item:7", "one article alone may be a typo"); ok(pickWriters(arts, new Set(["shreya laddha"])).length === 2, "one article and the library hearing the same name is enough");
  ok(refuse({ name: "Trae Johnson" }, ix)?.startsWith("could be a slip") && refuse({ name: "David Lee" }, ix) === "somebody on the list has this name" && refuse({ name: "Dylan Harpur" }, ix) && refuse({ name: "Mike Vorkunov" }, ix) === null, "a name close to a current player's, or already taken, is not added", refuse({ name: "Trae Johnson" }, ix));
  const W = (o: Partial<Wiki>): Wiki => ({ id: "Q1", name: "x", birth: 1960, died: null, about: "", nbaId: false, jobs: new Set(), basketball: false, ties: new Set(), ...o });
  ok(pickWiki([W({ id: "Q40444", nbaId: true, about: "American basketball player" }), W({ about: "American actor" })])?.w.id === "Q40444", "Kevin McHale: the player, not the actor");
  ok(!pickWiki([W({ nbaId: true }), W({ nbaId: true })]) && !pickWiki([W({ about: "Puerto Rican baseball player" })]) && !pickWiki([W({ basketball: true, about: "college basketball player (1961-1963)", birth: null })]), "two NBA players, a baseball player and a forgotten college player are nobody");
  const B = { basketball: true, jobs: new Set(["Q3665646"]) };
  ok(!pickWiki([W({ nbaId: true, birth: 1923, died: 1983, about: "American basketball player (1923-1983)" })]) && !pickWiki([W({ ...B, birth: 1988, about: "basketball player" })]) && !pickWiki([W({ ...B, birth: 1991, about: "American basketball player (born 1991)" })]), "Bob Fitzgerald the announcer, Lucas Newton the agent and Ty Harris of the WNBA do not become old namesakes");
  ok(!pickWiki([W({ ...B, birth: 1941, about: "American actor" })]) && pickWiki([W({ ...B, birth: 2006, about: "American basketball player (born 2006)" })], 2026)?.role === "Y" && pickWiki([W({ birth: 1969, basketball: true, about: "National Basketball Association executive" })])?.role === "E" && pickWiki([W({ birth: 1974, basketball: true, jobs: new Set(["Q5137571"]), about: "American basketball coach" })])?.role === "C", "a prospect, an executive and a college coach do; an actor does not");
  ok(!pickWiki(Array.from({ length: 12 }, (_, i) => W({ id: "Q" + i, nbaId: i === 0 }))), "a very common name settles nothing");
  ok(labelsOf("RC Buford").includes("R. C. Buford") && labelsOf("P.J. Carlesimo").includes("P. J. Carlesimo") && labelsOf("Mike Fratello").length === 1, "initials as Wikidata writes them"); }

// ---------- the list itself ----------
const bad = PEOPLE.split("\n").filter((l) => !/^(Q\d+|nba:\d+|item:\d+|https:\/\/\S+)$/.test(l.split("|")[2] ?? ""));
ok(!bad.length, "every person has proof", bad.slice(0, 3));
ok(!list.left.length, "nobody on the list was dropped", list.left);
{ const seen = new Map<string, string>(), twice: string[] = []; for (const l of SPELLINGS.split("\n")) { const [who, alts] = l.split("="); for (const s of alts.split(";")) { if (seen.has(s) && seen.get(s) !== who) twice.push(s); seen.set(s, who); } } ok(!twice.length, "no spelling means two people", twice); }
{ const have = list.add.map((r) => ({ ...r })), again = planList(wanted(players, TEAMS), have); ok(!again.add.length && !again.change.length, "a second run changes nothing", again.add.slice(0, 2));
  const moved = planList(wanted(players.map((p) => (p.player_id === 1 ? { ...p, team_espn_id: T("Heat") } : p)), TEAMS), have); ok(moved.change.length === 1 && moved.change[0].team === "miami heat" && moved.change[0].key === "trey murphy iii", "a trade updates the team, not the key");
  const twin = planList(wanted([...players, { ...P("Trey Murphy III", 900, null), birth_date: "1975-01-01" }], TEAMS), have); ok(twin.add.length === 1 && twin.add[0].key === "trey murphy iii (1975)", "a namesake gets his own key", twin.add); }

// ---------- the database refuses random text; fill, switch, new episodes ----------
const kb = new DatabaseSync(":memory:"), st = new DatabaseSync(":memory:");
for (const f of fs.readdirSync("stats/migrations").sort()) st.exec(fs.readFileSync("stats/migrations/" + f, "utf8"));
for (const t of TEAMS) st.prepare("INSERT OR REPLACE INTO teams(team_id,espn_id,abbr,name,updated_at) VALUES (?,?,?,?,'x')").run(t.team_id, t.espn_id, "T" + t.team_id, t.name);
for (const p of [...players, ...Array.from({ length: 320 }, (_, i) => P(`Filler Person${String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26))}`, 2000 + i, null))]) st.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,birth_date,team_espn_id,active,updated_at) VALUES (?,?,?,?,?,?,?,'x')").run(p.player_id, p.name, p.name.toLowerCase(), p.espn_id, p.birth_date, p.team_espn_id, p.active);
kb.exec(`CREATE TABLE sources(id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE items(id INTEGER PRIMARY KEY, source_id INT, title TEXT, url TEXT, ep_status TEXT DEFAULT 'live', legacy INT DEFAULT 0, published_at TEXT);
  CREATE TABLE segments(id INTEGER PRIMARY KEY, item_id INT, speaker TEXT, start_s REAL, text TEXT); CREATE TABLE position_quotes(position_id INT, segment_id INT, quote TEXT, role TEXT);
  CREATE TABLE positions(id INTEGER PRIMARY KEY, item_id INT, block_id INT, variant TEXT DEFAULT 'main', status TEXT DEFAULT 'ok', speaker TEXT, holder TEXT, holder_kind TEXT, attributed_source TEXT, facet TEXT, subfacet TEXT, kind TEXT, speech_act TEXT, polarity TEXT DEFAULT 'positive', polarity_basis TEXT DEFAULT 'firm', conviction TEXT, centrality TEXT, summary TEXT, said_at TEXT, attribution TEXT, flagged INT, judge_entailed TEXT, judge_reason TEXT, judge_version TEXT);
  CREATE TABLE position_entities (position_id INTEGER NOT NULL REFERENCES positions(id) ON DELETE CASCADE, entity TEXT NOT NULL CHECK (entity = lower(trim(entity)) AND length(entity) > 0), role TEXT NOT NULL, inferred INTEGER NOT NULL DEFAULT 0, raw_mention TEXT, PRIMARY KEY (position_id, entity));
  CREATE TABLE kb_report(key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE jobs_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE entity_links(entity TEXT, kind TEXT, stats_id INT, stats_name TEXT);
  INSERT INTO sources VALUES (1,'Locked On Spurs'),(2,'The Zach Lowe Show'); INSERT INTO items(id,source_id,title,published_at) VALUES (1,1,'a','2026-12-20'),(2,2,'b','2026-12-20'),(3,2,'c','2026-12-26');`);
const take = (id: number, item: number, block: number, ents: [string, string][]) => { kb.prepare("INSERT INTO positions(id,item_id,block_id,speaker,summary,said_at,centrality,facet) VALUES (?,?,?,'Host','A take about him','2026-12-20','headline','offense')").run(id, item, block); for (const [name, role] of ents) kb.prepare("INSERT INTO position_entities(position_id,entity,role,raw_mention) VALUES (?,?,?,?)").run(id, name.toLowerCase(), role, name); };
take(1, 1, 1, [["Castle", "primary"], ["Dillon Harper", "compared"]]); take(2, 2, 2, [["Troy Murphy", "primary"], ["Zion Williamson", "compared"]]); take(3, 2, 3, [["Steph Curry", "compared"], ["Stephen Curry", "primary"]]); take(4, 2, 4, [["Bob Fakename", "primary"]]); take(5, 2, 5, [["rim pressure", "primary"]]);
kb.exec(fs.readFileSync("migrations/0017_names.sql", "utf8"));
const env: any = { DB: d1(kb), STATS_DB: d1(st) }, set = (k: string, v: string) => kb.prepare("INSERT OR REPLACE INTO jobs_settings VALUES (?,?)").run(k, v), rows = (sql: string) => kb.prepare(sql).all() as any[], get = (k: string) => JSON.parse((rows(`SELECT value FROM kb_report WHERE key = '${k}'`)[0]?.value as string) ?? "null");

(async () => {
  const q = async (sql: string, a: unknown[] = []) => (await env.DB.prepare(sql).bind(...a).all()).results;
  await namesTick(env); ok(!rows("SELECT 1 FROM names").length, "nothing happens until the job is turned on");
  set("names_job", "fill"); await namesTick(env); ok(get("names:list").total > 3500 && !get("names:list").left.length, "the list is made", get("names:list"));
  ok((await syncNames(env)).added === 0, "making it again adds nobody");
  await namesTick(env); const rep = get("names:relink");
  ok(rows("SELECT value FROM jobs_settings WHERE key='names_job'")[0].value === "ready" && rep.missing === 0 && rep.lost_main_subject === 0, "every take is in the copy, each with its main subject", rep);
  ok((await keyFor(q, "Steph Curry")) === null && (await queryPositions(env, { entity: "steph curry" }, false)).returned === 1, "before the switch, everything reads as it did");

  kb.exec(fs.readFileSync("migrations/0018_names_switch.sql", "utf8"));
  const ents = (id: number) => rows(`SELECT entity || ':' || role e FROM position_entities WHERE position_id = ${id} ORDER BY role DESC`).map((r) => r.e).join(", ");
  ok(ents(1) === "stephon castle:primary, dylan harper:compared", "on a Spurs show, Castle is Stephon Castle", ents(1));
  ok(ents(2) === "trey murphy iii:primary, zion williamson:compared", "the misfiled Troy Murphy is corrected", ents(2));
  ok(ents(3) === "stephen curry:primary", "two spellings of one man are one mention, main role kept", ents(3));
  ok(ents(4) === "bob fakename (unsure):primary" && ents(5) === "rim pressure:primary", "unsure says so, a topic is a topic", [ents(4), ents(5)]);
  ok((await queryPositions(env, { entity: "Steph Curry" }, false)).returned === 1 && (await queryPositions(env, { entity: "Troy Murphy" }, false)).returned === 0, "asking by nickname finds him; the retired Murphy has no takes");
  ok((await linkedPlayerId(env, "steph curry"))?.id === 11 && (await linkedPlayerId(env, "zach lowe")) === null, "nickname to stats id", await linkedPlayerId(env, "steph curry"));
  const s = await resolveSubject(q, "Dillon Harper", "player"); ok(s?.entity === "dylan harper" && s.entities.includes("dillon harper") && s.entities.includes("harper"), "a subject is the confirmed person, with his other spellings to search by", s);

  const put = (cols: string, vals: string) => throws(() => kb.exec(`INSERT INTO position_entities (position_id, role, how, ${cols}) VALUES (4, 'context', 'x', ${vals})`));
  ok(put("who, heard", "'some random text', 'some random text'") && put("who, heard", "'Stephen Curry', 'x'") && put("entity, heard", "'random', 'random'"), "random text can not be saved as a name");
  ok(put("topic, heard", "1, 'stephen curry'") && put("topic, heard", "1, 'dillon harper'") && put("topic, who, heard", "1, 'stephen curry', 'x'"), "a person can not be saved as a topic");
  ok(throws(() => kb.exec("UPDATE position_entities SET who = 'random' WHERE position_id = 4")), "nor changed into random text later");
  ok(throws(() => kb.exec("INSERT INTO names (key,name,norm,bare,kind,proof) VALUES ('random guy','Random Guy','random guy','random guy','person','trust me')")), "a person without proof can not join the list");
  ok(throws(() => kb.exec("DELETE FROM names WHERE key = 'stephen curry'")), "a person with takes can not vanish from the list");

  kb.exec("INSERT INTO positions(id,item_id,block_id,speaker,summary,said_at) VALUES (9,3,9,'Host','New take','2026-12-26'),(10,3,9,'Host','New take 2','2026-12-26')");
  await env.DB.batch(await saveMentions(env, 3, [{ position_id: 9, heard: "nikola jokic", raw: "Nikola Jokic", role: "primary" }, { position_id: 10, heard: "jonny nobody", raw: "Jonny Nobody", role: "primary" }]));
  ok(ents(9) === "nikola jokic:primary" && ents(10) === "jonny nobody (unsure):primary", "a new episode is saved the same way", [ents(9), ents(10)]);
  // the list grows: the unsure one is linked on the next daily run
  st.exec("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (4000,'Jonny Nobody','jonny nobody','77','100',1,'x')");
  set("names_job", "on"); await namesTick(env, new Date("2026-12-27T09:00:00Z"));
  ok(ents(10) === "jonny nobody:primary" && get("names:list").again.linked === 1, "unsure names are tried again when the list grows", [ents(10), get("names:list")]);
  ok(get("names:check").problems.length === 0, "daily check is clean", get("names:check"));
  for (let i = 0; i < 12; i++) kb.exec(`INSERT INTO positions(id,item_id,block_id,said_at) VALUES (${100 + i},3,${100 + i},'2026-12-26'); INSERT INTO position_entities(position_id,who,heard,role,how) VALUES (${100 + i},'troy murphy','troy murphy','primary','exact')`);
  ok((await checkNames(env, new Date("2026-12-27T09:00:00Z"))).problems.some((p) => p.includes("troy murphy")), "a retired player who is suddenly everywhere raises an alert");
  ok((await nameIndex(env)).byKey.has("jonny nobody"), "the matcher sees the new person");

  // ---------- who said it, and who a take is credited to ----------
  kb.exec(fs.readFileSync("migrations/0019_voices.sql", "utf8"));
  let id = 200; const voice = (speaker: string, source: string | null) => kb.prepare("INSERT INTO positions(id,item_id,block_id,speaker,attributed_source,said_at) VALUES (?,3,99,?,?,'2026-12-26')").run(id++, speaker, source);
  voice("David Lee", "an executive"); voice("Cody", "Eric Spoelstra"); voice("Guest A", "David Lee"); voice("Jo Unheardof", "Knicks players"); kb.exec("INSERT INTO segments(id,item_id,speaker,text) VALUES (900,3,'Mo Dakhil Thursday','hi')");
  const vs = await linkVoices(env), who = (label: string, part: string) => { const r = rows(`SELECT who, how FROM voices WHERE label = '${label}' AND part = '${part}'`)[0]; return r ? r.who ?? r.how : "missing"; };
  ok(who("David Lee", "speaker") === "david lee (writer)" && who("David Lee", "source") === "shared name", "David Lee on a show is the writer; credited by name alone he is unsure", [who("David Lee", "speaker"), who("David Lee", "source")]);
  ok(who("Cody", "speaker") === "cody houdek" && who("Mo Dakhil Thursday", "speaker") === "mo dakhil" && who("Eric Spoelstra", "source") === "erik spoelstra", "show labels and misspellings reach the person", [who("Cody", "speaker"), who("Mo Dakhil Thursday", "speaker"), who("Eric Spoelstra", "source")]);
  ok(who("Guest A", "speaker") === "unnamed" && who("an executive", "source") === "unnamed" && who("Knicks players", "source") === "unnamed" && vs.unsure.some((x) => x.startsWith("Jo Unheardof")), "nobody named, and nobody we know, stay without a person", vs);
  ok(throws(() => kb.exec("UPDATE voices SET who = 'random text' WHERE label = 'Guest A'")), "random text can not be saved as the person behind a voice");
  const g = (await queryPositions(env, { speaker: "Jo Unheardof" }, false)).results[0] as any; ok(g?.speaker_unconfirmed === true && g.source_unconfirmed === true, "answers are told the voice is unconfirmed", g);

  // ---------- the weekly search, start to finish ----------
  kb.exec("ALTER TABLE sources ADD COLUMN kind TEXT; ALTER TABLE items ADD COLUMN body TEXT; INSERT INTO sources(id,name,kind) VALUES (9,'Hoops Rumors','hoopsrumors-rss'); INSERT INTO items(id,source_id,title,published_at,body) VALUES (90,9,'x','2026-12-20','Pat Beatwriter of The Oregonian says'),(91,9,'y','2026-12-21','per Pat Beatwriter of The Oregonian.')");
  kb.exec("INSERT INTO positions(id,item_id,block_id,said_at) VALUES (300,3,300,'2026-12-26'),(301,3,301,'2026-12-26')"); await env.DB.batch(await saveMentions(env, 3, [{ position_id: 300, heard: "kevin mchale", raw: "Kevin McHale", role: "primary" }, { position_id: 301, heard: "pat beatwriter", raw: "Pat Beatwriter", role: "primary" }]));
  st.exec("INSERT INTO coaches VALUES ('5','100','Newly Hiredcoach','2026-12-01','2026-12-26'); INSERT INTO player_teams VALUES (1,'2025-26',1,60,2000)");
  const u = (x: string) => ({ value: "http://www.wikidata.org/entity/" + x }), asked: string[] = [], wiki = async (_: string, i?: RequestInit) => { const b = decodeURIComponent(String(i!.body)); asked.push(b); const v = /rdfs:label/.test(b) ? (b.includes('"Kevin McHale"@en') ? [{ p: u("Q40444"), l: { value: "Kevin McHale" } }, { p: u("Q314427"), l: { value: "Kevin McHale" } }] : []) : /P3647/.test(b) ? [{ p: u("Q40444"), b: { value: "1957-12-19T00:00:00Z" }, n: { value: "1450" }, x: { value: "American basketball player" } }, { p: u("Q314427"), x: { value: "American actor" } }] : []; return new Response(JSON.stringify({ results: { bindings: v } })); };
  const names0 = rows("SELECT 1 FROM names").length, f = await findPeople(env, new Date("2026-12-28T09:00:00Z"), wiki); ok(f.add.map((x) => `${x.name}/${x.role}`).sort().join() === "Kevin McHale/P,Newly Hiredcoach/C,Pat Beatwriter/M" && rows("SELECT 1 FROM names").length === names0, "a coach, a writer and a former player are found; looking alone saves nothing", f);
  ok(!asked.join().includes("Troy Murphy") && !asked.join().includes("Pat Beatwriter"), "Wikidata is asked only about names nobody else settled");
  const real = globalThis.fetch; globalThis.fetch = wiki as any; set("names_find", "on"); set("names_dated", "on"); await namesTick(env, new Date("2026-12-28T09:00:00Z"));
  ok(ents(300) === "kevin mchale:primary" && ents(301) === "pat beatwriter:primary" && get("names:list").found === 3, "they join the list and their mentions are linked", [ents(300), ents(301), get("names:list")]);
  ok((await nameIndex(env)).seasons.get("trey murphy iii")?.get(2025)?.size === 1, "teams by season are read from the stats database"); ok((await teamHistory(env, 1)) === "2025-26 Atlanta Hawks" && (await teamHistory(env, 2)) === null, "a player's teams in words", await teamHistory(env, 1));
  globalThis.fetch = (async () => new Response("down", { status: 400 })) as any; const say = console.error; console.error = () => {}; set("names_find_day", "2026-12-01"); await namesTick(env, new Date("2026-12-29T09:00:00Z")); console.error = say; globalThis.fetch = real;
  ok(get("names:list").at.startsWith("2026-12-29") && rows("SELECT value v FROM jobs_settings WHERE key='names_find_day'")[0].v === "2026-12-01", "when Wikidata is down the daily job still finishes and the search is tried again tomorrow");
  set("names_dated", "try"); await namesTick(env, new Date("2026-12-29T09:01:00Z")); ok(get("names:dated").players >= 1 && rows("SELECT value v FROM jobs_settings WHERE key='names_dated'")[0].v === "tried", "the trial writes a report and stops", get("names:dated"));

  const d = await dumpTable(env.DB, "position_entities", async () => ""); ok(!d.cols.includes("entity") && d.cols.includes("who"), "the nightly copy keeps the link and leaves out the computed text", d.cols);
  console.log(fails ? `${fails} of ${n} failed` : `names: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
