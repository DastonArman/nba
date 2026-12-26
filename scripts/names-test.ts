/** Names: only confirmed people (or "unsure") can be saved, and known traps never go to the wrong person. Run: npm run test:names */
import { DatabaseSync } from "node:sqlite";
import * as fs from "fs";
import { dumpTable } from "../guard/src/dump";
import { resolveSubject } from "../src/answerpack";
import { linkedPlayerId } from "../src/kblinks";
import { queryPositions } from "../src/kbtools";
import { buildIndex, holdOut, matchNames, nameNorm, type Match } from "../src/names";
import { checkNames, keyFor, namesTick, nameIndex, planList, planSpellings, saveMentions, linkVoices, syncNames, teamOfShow, wanted, type StatsPlayer } from "../src/namelist";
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

  const d = await dumpTable(env.DB, "position_entities", async () => ""); ok(!d.cols.includes("entity") && d.cols.includes("who"), "the nightly copy keeps the link and leaves out the computed text", d.cols);
  console.log(fails ? `${fails} of ${n} failed` : `names: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
