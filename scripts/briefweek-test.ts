/** Monday's look back at the week (src/briefweek.ts) on real weeks of 2026-27: who was for real, the words of every row, what the check refuses, and the cron. No model is called. Add each line that reads wrong. Run: npm run test:briefweek. `--html <dir>` also writes the page. */
import * as fs from "fs";
import { gunzipSync } from "zlib";
import { DatabaseSync } from "node:sqlite";
import { askedOf, callOf, clearWeek, headlineOf, isMonday, pairOf, pickWeek, promptOf, readSaid, resultOf, ruleRow, signed, weekFacts, weekPage, weekSaid, wrongLine, type Asked, type Said, type WeekGame } from "../src/briefweek";
import { briefPage, briefTick, lookBack, renderBrief, Spent } from "../src/brief";
import { REPORT_DDL } from "../src/gamereport";
import { teamNick } from "../src/rows";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more).slice(0, 900)); } };
const F = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/chapters-dec30.json.gz")).toString()), X = JSON.parse(fs.readFileSync("scripts/fixtures/briefweek-dec30.json", "utf8")), CUP = "401909456";
const threes = new Map(fs.readFileSync("scripts/fixtures/week-threes-dec.txt", "utf8").trim().split(";").map((x) => { const [i, a, b, c, d] = x.split(",").map(Number); return [String(401900000 + i), [c, d, a, b] as [number, number, number, number]]; }));
type G = [string, string, string, string, number, number, number | null, number | null, number | null, string];
const late: G[] = X.after.map((l: string) => { const [id, night, h, a, ...s] = l.split(","); const [hs, as, lh, la] = s.map(Number); return [id, night, h, a, hs, as, null, lh, la, ""]; }), rows: G[] = [...F.games, ...late.filter((l) => !F.games.some((g: G) => g[0] === l[0]))];
const games: WeekGame[] = rows.map((g) => ({ id: g[0], night: g[1], home: g[2], away: g[3], score: [g[4], g[5]], luck: g[7] === null ? null : [g[7]!, g[8]!], three: threes.get(g[0]) ?? null, ...(g[0] === CUP ? { off: true } : {}), men: g[9].split(";").map((x) => x.split(":")[0]).filter(Boolean) }));
F.stars["30"] = [{ pid: 64, espn: "4433287", name: "Brandon Miller", short: "Brandon Miller", power: 2, followed: false, playing: "playing", fill: true }]; // every team has had at least two since Dec 31
const names = new Map<string, string>(F.teams.map((t: any) => [t[2], t[3]])), abbr = new Map<string, string>(F.teams.map((t: any) => [t[1], t[2]])), nick = (a: string) => teamNick(names.get(a)!), rating = new Map<string, number>(F.rank.teams.map((t: any) => [t.abbr, t.rating])), stars = new Map(Object.entries(F.stars).map(([id, l]) => [abbr.get(id)!, l as any]));
const WEEKS = [["2026-10-26", "2026-11-01"], ["2026-11-02", "2026-11-08"], ["2026-11-09", "2026-11-15"], ["2026-11-16", "2026-11-22"], ["2026-11-23", "2026-11-29"], ["2026-11-30", "2026-12-06"], ["2026-12-07", "2026-12-13"], ["2026-12-14", "2026-12-20"], ["2026-12-21", "2026-12-27"], ["2026-12-24", "2026-12-30"]];
const text = (h: string) => h.replace(/<(script|style|template)[\s\S]*?<\/\1>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/’/g, "'");
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b.map((x) => (typeof x === "boolean" ? +x : x))), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: Number(db.prepare(q).run(...a).changes) } }) }); return { prepare: (q: string) => st(q), batch: async (l: any[]) => Promise.all(l.map((x) => x.run())) }; };
const SAID = { lines: [
  { id: "MIA", title: "Teams may have figured out the Heat", why: "Opponents build a wall in front of Giannis and keep Klay Thompson from getting open. The Heat have no good answer.", used: ["C1"] },
  { id: "BOS", title: "The Celtics protect the paint first", why: "Defenders leave their men to help there, then recover really well. Opponents lose the ball more, too.", used: ["C2"] },
  { id: "DEN", title: "A trade fixed the Nuggets’ defense", why: "Kris Dunn and Derrick Jones Jr. meet the ball earlier and force many more turnovers.", used: ["C3"] },
  { id: "PLAYER", title: "Cooper Flagg goes at every mismatch", why: "When the wrong man guards Flagg, he drives right away. Nobody shot more free throws a game in December.", used: ["C5"] }] };

(async () => {
  // every week of the season: enough to tell, in words that are true
  for (const [from, to] of WEEKS) {
    const l = pickWeek(clearWeek(games, from, to, rating, stars)), two = pairOf(l), all = l.map((t) => { const r = ruleRow(t, nick, 115); return `${r.title}. ${resultOf(t)} ${r.why}`; }), head = two ? `${headlineOf(two, nick)} ${callOf(two, nick)}` : "";
    ok(l.length >= 3 && l.length <= 5 && two && new Set(l.map((t) => t.abbr)).size === l.length, `${from}: three to five teams, each once`, l.map((t) => [t.abbr, t.kind]));
    ok(all.every((x) => !/undefined|NaN|[–—]|\b(hot|cold|due|will)\b/.test(x) && x.length < 190) && headlineOf(two!, nick).length < 76, `${from}: clean words`, [head, all]);
    ok(l.every((t) => (t.kind === "bad" ? t.luck < 0 && t.w * 2 < t.n : t.kind === "good" ? t.luck > 0 && t.w * 2 > t.n : t.kind === "unlucky" ? t.w * 2 < t.n && t.luck > t.real + 5 : t.w * 2 > t.n && t.luck < t.real - 5)), `${from}: each is what it is called`, l);
    if (process.argv.includes("--words")) console.log(`\n${from}\n${head}\n${all.map((x, i) => `${signed(l[i].luck)}  ${x}`).join("\n")}`);
  }
  const week = (i: number) => pickWeek(clearWeek(games, WEEKS[i][0], WEEKS[i][1], rating, stars)), of = (i: number, a: string) => week(i).find((t) => t.abbr === a)!;
  { const two = pairOf(week(9))!; ok(headlineOf(two, nick) === "The Heat have a real problem. The Rockets had bad luck." && callOf(two, nick) === "Both lost all three games. Take out shooting luck, and the Heat still lose by 16 a game. The Rockets come out even.", "the week he saw in the mock", [headlineOf(two, nick), callOf(two, nick)]); }
  ok(ruleRow(of(9, "CHA"), nick, 115).why === "Opponents made only 30 of 110 threes, where about 40 is usual." && ruleRow(of(9, "HOU"), nick, 115).title === "Opponents couldn’t miss against the Rockets", "a count with what is usual beside it", [ruleRow(of(9, "CHA"), nick, 115), ruleRow(of(9, "HOU"), nick, 115)]);
  ok(/without Markkanen/.test(headlineOf(pairOf(week(4))!, nick)) && ruleRow(of(7, "DET"), nick, 115).title === "The Pistons struggled without Cade", "a team missing its star has no mystery");
  ok(!/without/.test(headlineOf(pairOf(week(1))!, nick)), "a star who came by trade later isn't missed in November", headlineOf(pairOf(week(1))!, nick));
  ok(resultOf({ w: 3, n: 3, streak: 13 } as any) === "Won all three, 13 in a row." && resultOf({ w: 1, n: 3, streak: 1 } as any) === "Lost two of three." && signed(-0.3) === "Even" && signed(-16.2) === "−16", "results and signs");
  ok(isMonday("2027-01-04") && !isMonday("2027-01-03") && weekSaid({ from: "2026-12-28", to: "2027-01-03" }) === "Dec 28 to Jan 3" && weekSaid({ from: "2026-12-24", to: "2026-12-30" }) === "Dec 24 to 30", "Mondays and the week's dates");

  // both databases
  const s = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const m of fs.readdirSync("stats/migrations").sort()) s.exec(fs.readFileSync("stats/migrations/" + m, "utf8"));
  k.exec(`CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE sources(id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE items(id INTEGER PRIMARY KEY, source_id INT, published_at TEXT, ep_status TEXT DEFAULT 'live'); CREATE TABLE segments(id INTEGER PRIMARY KEY, item_id INT, text TEXT);
    CREATE TABLE positions(id INTEGER PRIMARY KEY, item_id INT, variant TEXT DEFAULT 'main', speaker TEXT, facet TEXT, centrality TEXT DEFAULT 'segment', conviction TEXT, stance TEXT, speech_act TEXT DEFAULT 'genuine', summary TEXT, said_at TEXT, recorded_at TEXT, status TEXT DEFAULT 'ok'); CREATE TABLE position_entities(position_id INT, entity TEXT, role TEXT); CREATE TABLE position_quotes(position_id INT, segment_id INT, quote TEXT, role TEXT);
    CREATE TABLE source_ratings(person TEXT, strength TEXT, rating TEXT); INSERT INTO source_ratings VALUES ('Nekias Duncan','iq','Gold'),('Ben Taylor','iq','Gold'),('Sam Vecenie','iq','Gold'),('Adam Mares','iq','Expert'),('Daniel Li','iq','Expert');
    CREATE TABLE stories(id INTEGER PRIMARY KEY, title TEXT, private INT DEFAULT 0, happened INT DEFAULT 1, kind TEXT, size INT, first_at TEXT); CREATE TABLE story_names(story_id INT, who TEXT, main INT DEFAULT 0); CREATE TABLE news_lines(story_id INTEGER PRIMARY KEY, sig TEXT, at INT, tries INT, head TEXT, why TEXT, same INT, note TEXT)`);
  for (const q of REPORT_DDL) k.exec(q); s.exec("PRAGMA foreign_keys=OFF");
  for (const [tid, id, a, name] of F.teams) s.prepare("INSERT INTO teams(team_id, espn_id, abbr, name, updated_at) VALUES (?,?,?,?,'x')").run(tid, id, a, name);
  for (const [pid, espn, name, team] of F.men) s.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (?,?,?,?,?,1,'x')").run(pid, name, name.toLowerCase(), espn, team);
  for (const g of rows) { const t = threes.get(g[0]), men = g[9].split(";").filter(Boolean).map((x) => { const [id, sd, min, pts] = x.split(":"), f = id === "5041939" ? X.flagg[g[0]] : null; return { id, full: F.men.find((m: any) => m[1] === id)?.[2] ?? id, side: sd === "h" ? "home" : "away", min: +min, pts: f?.[0] ?? +pts, reb: f?.[1] ?? 0, ast: f?.[2] ?? 0, oreb: 0, stl: 0, blk: 0, to: 0, pf: 0, fgm: 0, fga: 0, ftm: 0, fta: 0 }; });
    k.prepare("INSERT INTO game_reports(event_id,status,night,season,phase,home,away,home_score,away_score,saved_at,facts) VALUES (?,'ok',?,'2026-27','regular',?,?,?,?,1,?)").run(g[0], g[1], g[2], g[3], g[4], g[5], JSON.stringify({ home: { record: g[0] === CUP ? "" : "1-0" }, luck: g[7] === null ? null : { home: g[7], away: g[8] }, teams: t ? { home: { tpm: t[0], tpa: t[1] }, away: { tpm: t[2], tpa: t[3] } } : {}, players: men })); }
  X.clips.forEach((c: any, i: number) => { k.prepare("INSERT OR IGNORE INTO sources VALUES (?,?)").run(i + 1, c.show); k.prepare("INSERT INTO items(id,source_id,published_at) VALUES (?,?,?)").run(i + 1, i + 1, c.date); k.prepare("INSERT INTO segments VALUES (?,?,?)").run(c.seg, i + 1, c.text); k.prepare("INSERT INTO positions(id,item_id,speaker,facet,stance,summary,said_at,recorded_at) VALUES (?,?,?,?,?,?,?,?)").run(i + 1, i + 1, c.speaker, c.facet, c.stance, c.summary, c.date, c.date); k.prepare("INSERT INTO position_entities VALUES (?,?,'primary')").run(i + 1, c.who); k.prepare("INSERT INTO position_quotes VALUES (?,?,?,'thesis')").run(i + 1, c.seg, c.text.slice(0, 40)); });
  for (const x of X.news) { k.prepare("INSERT INTO stories(id,title,kind,size,first_at) VALUES (?,?,?,?,?)").run(x.id, x.title, x.kind, x.size, x.at); k.prepare("INSERT INTO news_lines(story_id,head,why) VALUES (?,?,?)").run(x.id, x.head, x.why); x.people.forEach((w: string) => k.prepare("INSERT INTO story_names VALUES (?,?,0)").run(x.id, w)); }
  const now = new Date("2026-12-31T11:40:00Z"), save = (key: string, v: unknown) => k.prepare("INSERT OR REPLACE INTO kb_report VALUES (?,?)").run(key, JSON.stringify(v)), at = now.toISOString(); save("rankings:latest", F.rank); save("stars:now", { at, report: at, teams: F.stars });
  let calls = 0, answer: unknown = SAID; const env = { DB: d1(k), STATS_DB: d1(s), AI: { run: async () => { calls++; return { choices: [{ message: { content: JSON.stringify(answer) }, finish_reason: "stop" }], usage: { prompt_tokens: 4000, completion_tokens: 300 } }; } } } as any;
  const f = (await weekFacts(env, "2026-12-31", now))!, asked = await askedOf(env, f);
  ok(f.man?.name === "Cooper Flagg" && Math.round(f.man.pts) === 40 && f.man.n === 2, "the player of the week", f.man);
  ok(asked.map((a) => a.id).join() === "MIA,BOS,DEN,PLAYER" && asked[0].clips[0].speaker === "Adam Mares" && asked[3].clips[0].speaker === "Sam Vecenie", "asks only about the real ones, and the one the experts explained, and a take that says how comes first", asked.map((a) => [a.id, a.clips.map((c) => `${c.c} ${c.speaker}`)]));
  ok(!/Vecenie|Mares/.test(promptOf(asked)), "the writer never learns who said it");

  // what the check refuses
  { const a: Asked = { id: "MIA", name: "Miami Heat", facts: "Lost all three.", clips: [{ c: "C1", text: "Teams wall off Giannis with three guys. They shoot 31% from three.", show: "x", date: "2026-12-28", speaker: "Adam Mares" }] }, t = (title: string, why: string, used = ["C1"]): string | null => wrongLine({ title, why, used } as Said, a);
    ok(t("Teams wall off Giannis", "Three men stand in front of him, so the Heat shoot 31% from three.") === null, "a good line passes", t("Teams wall off Giannis", "Three men stand in front of him, so the Heat shoot 31% from three."));
    for (const [title, why, used] of [["Teams wall off Giannis", "The Heat shoot 28% from three."], ["Teams wall off LeBron", "Three men stand in front of him."], ["The Heat are cold", "Three men wall off Giannis."], ["The Heat are fine", "The Heat will be better soon."], ["He can’t score", "Teams wall off Giannis."], ["Teams wall off Giannis", "Adam Mares says three men do it."], ["Teams wall off Giannis", "Three men do it — every time."], ["Teams wall off Giannis", "Three men do it.", []], ["", ""], ["The Heat went 0-3", "Teams wall off Giannis."]] as [string, string, string[]?][]) ok(t(title, why, used ?? ["C1"]), `refused: ${title}. ${why}`); }

  // what the real writer got wrong, or was wrongly refused for, in its first try (Jan 1 2027)
  { const heat: Asked = { id: "MIA", name: "Miami Heat", nick: "Heat", facts: "Lost three of four.", men: ["Giannis Antetokounmpo", "Klay Thompson"], ends: { offense: -2, defense: 19 }, clips: [{ c: "C1", text: "Walling off Giannis, three guys in front of him, and top-locking Klay Thompson.", show: "x", date: "2026-12-28", speaker: "Adam Mares" }] }, x: Said = { title: "Defenses may have figured out the Heat", why: "Defenders crowd Giannis Antetokounmpo and block Klay Thompson's usual routes.", used: ["C1"] };
    ok(wrongLine(x, heat) === null, "a full name passes when the clip has only the first name", wrongLine(x, heat));
    ok(/offense/.test(wrongLine({ ...x, end: "offense" }, heat) ?? "") && wrongLine({ ...x, end: "offense" }, { ...heat, ends: { offense: 10, defense: 6 } }) === null, "a reason about offense doesn't explain a week lost on defense");
    ok(asked[0].nick === "Heat" && /What made the week: (Mostly|Both) their/.test(asked[0].facts) && asked[3].ends === undefined, "the writer is told which end made the week", asked[0].facts);
    const line = (title: string, why: string) => { const r = weekPage(f, asked, readSaid({ lines: [{ id: "BOS", title, why, used: [asked[1].clips[0].c] }] }), "x")!; const row = r.brief.week!.rows.find((y) => y.abbr === "BOS")!; return `${row.title}. ${row.text} ${r.notes.join()}`; };
    ok(/^The Celtics' defense takes more chances\. /.test(line("Boston's defense takes more chances", "Defenders jump into passing lanes.")) && /The Celtics take more chances in Boston/.test(line("Boston takes more chances in Boston", "Defenders jump into passing lanes.")), "the nickname, never the city, unless it is a place", line("Boston's defense takes more chances", "Defenders jump into passing lanes.")); }

  // the page, with the written lines and without
  const spent = new Spent(), look = (await lookBack(env, "2026-12-31", now, "2026-12-31", spent))!, b = look.brief, h = renderBrief(b, "2026-12-31"), t = text(h);
  ok(calls === 1 && spent.usd > 0 && !look.notes.length, "one call, and every line passed", look.notes);
  ok(t.includes("Dec 24 to 30") && t.includes("Who was for real?") && t.includes("Teams may have figured out the Heat") && t.includes("Lost all three. Opponents build a wall") && t.includes("−16") && t.includes("Player of the week") && t.includes("Two games, two wins.") && t.includes("Warriors agree to trade for Anthony Davis") && !t.includes("seek a buyout") && !/undefined|NaN|null/.test(t), "what is on it", t);
  ok(t.includes("The ALL NBA Podcast") && !t.includes("Thinking Basketball"), "only the shows behind a line are in the sources", t.slice(-300));
  const plain = weekPage(f, [], new Map(), "2026-12-31")!, pt = text(renderBrief(plain.brief, "2026-12-31")); ok(pt.includes("The Heat couldn't score") && /The average team scores 11\d/.test(pt) && pt.includes("Cooper Flagg was the best player of the week"), "without the model it keeps the rules' words", pt);
  const bad = weekPage(f, asked, readSaid({ lines: [{ ...SAID.lines[0], why: "The Heat allow 140 a game." }] }), "x")!; ok(bad.notes.length === 1 && bad.brief.week!.rows[0].title === "The Heat couldn’t score", "a line that fails gives way alone", bad.notes);

  // the cron: Monday Dec 28, switched off, on, and the day after
  k.prepare("INSERT INTO jobs_settings VALUES ('brief','on')").run(); const mon = new Date("2026-12-28T13:35:00Z"); save("stars:now", { at: mon.toISOString(), report: mon.toISOString(), teams: F.stars }); answer = { leads: [], also: [] };
  const day = (d: string) => k.prepare("SELECT status, brief, plan, cutoff, error FROM briefs WHERE day = ?").get(d) as any;
  s.exec("INSERT INTO snapshots(snapshot_id,source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES (1,'pbpstats','team_totals','2026-27','regular','team','2026-12-28','2026-12-28T10:42:00Z','u',30,'ok')"); const tot = JSON.stringify({ GamesPlayed: 30, OffPoss: 3000, DefPoss: 3000, Points: 3300, OpponentPoints: 3300, FG2M: 700, FG2A: 1300, FG3M: 380, FG3A: 1100, FTA: 600, AtRimFGM: 400, AtRimFGA: 600 });
  for (const [tid] of F.teams) for (const split of ["team", "opponent"]) s.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats','team_totals','2026-27','regular',?,'team',?,?,'x',1)").run(split, tid, tot);
  await briefTick(env, mon); ok(day("2026-12-28")?.status === "empty", "switched off, Monday has the usual brief", day("2026-12-28"));
  k.exec("DELETE FROM briefs"); k.prepare("INSERT INTO jobs_settings VALUES ('brief_week','on')").run(); answer = { lines: [] };
  await briefTick(env, mon); const m = day("2026-12-28"), mb = m?.brief && JSON.parse(m.brief); ok(m?.status === "ok" && m.plan === null && m.cutoff === null && mb.week.from === "2026-12-21" && mb.headline === "The Heat have a real problem. The Suns had bad luck.", "switched on, it looks back, and leaves no window for Tuesday to miss", [m?.status, m?.error, mb?.headline]);
  ok((await (await briefPage(env, "2026-12-28", mon)).text()).includes("Who was for real?"), "its page");
  // a past week tried again in the evening: one call, kept away from the page, and never asked twice
  { const before = k.prepare("SELECT COUNT(*) n FROM briefs").get() as any, at = new Date("2026-12-30T03:40:00Z"); k.prepare("INSERT INTO jobs_settings VALUES ('brief_week_try','2026-12-28')").run(); answer = { lines: [] }; await briefTick(env, at); await briefTick(env, new Date("2026-12-30T03:45:00Z"));
    const r = k.prepare("SELECT value FROM kb_report WHERE key = 'week:try:2026-12-28'").get() as any, v = r && JSON.parse(r.value), left = (k.prepare("SELECT value FROM jobs_settings WHERE key = 'brief_week_try'").get() as any).value;
    ok(v?.got?.brief?.week?.from === "2026-12-21" && Array.isArray(v.asked) && left === "" && (k.prepare("SELECT COUNT(*) n FROM briefs").get() as any).n === before.n, "a try is saved on its own and leaves the list", [v && Object.keys(v), left]); }
  answer = { leads: [], also: [] }; await briefTick(env, new Date("2026-12-29T13:35:00Z")); ok(day("2026-12-29")?.status === "empty" && day("2026-12-29").plan, "Tuesday is a usual day");

  const i = process.argv.indexOf("--html"); if (i > 0) { const dir = process.argv[i + 1]; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${dir}/week.json`, JSON.stringify(b)); fs.writeFileSync(`${dir}/week.html`, await (await (async () => { k.prepare("UPDATE briefs SET brief = ? WHERE day = '2026-12-28'").run(JSON.stringify(b)); return briefPage(env, "2026-12-28", mon); })()).text()); }
  console.log(fails ? `${fails} of ${n} failed` : `briefweek: all ${n} passed`); process.exit(fails ? 1 : 0);
})();
