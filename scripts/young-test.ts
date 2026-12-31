/** Next stars: who rises, the order of the top 25, what its words may say, and that the cron saves it once a morning. scripts/fixtures/young-dec31.json: real players, box scores and experts' takes through Dec 30 2026; the answer was written by Claude in place of the model, from the same prompt. Add each line it words wrong. */
import * as fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { FONT_PATH, fontFile } from "../src/font";
import type { Window } from "../src/gamelog";
import { statsHtml, youngTile } from "../src/statspage";
import { ageOn, did, leadOf, movedOf, nextOrder, orderOf, readWords, readYoung, risersOf, takesOn, wrongWords, youngMen, youngTick, YOUNG_V, type Man, type Order, type Take, type Young } from "../src/young";
import { besides, renderYoung, youngHtml, youngPage } from "../src/youngpage";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const F = JSON.parse(fs.readFileSync("scripts/fixtures/young-dec31.json", "utf8")) as { men: Man[]; takes: Take[]; answer: any; windows: number[][] }, men = F.men, pid = (s: string) => men.find((m) => m.name === s)!.pid, name = (p: number) => men.find((m) => m.pid === p)!.name;
const windows = new Map<string, Window>(); for (const [id, late, gp, min, pts, fga, ast] of F.windows) windows.set(String(id), { ...(windows.get(String(id)) ?? {}), [late ? "now" : "was"]: { gp, min, pts, fga, ast } } as Window);
const text = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>|<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: db.prepare(q).run(...a).changes } }) }); return { prepare: (q: string) => st(q) }; };

(async () => {
  // who rises, on real games
  const r = risersOf(men, windows), say = (l: typeof r.up) => l.map((m) => `${name(m.pid)} ${did(m)} ${m.now}/${m.was}`);
  ok(say(r.up).join("|") === "Cooper Flagg scores a lot more 35/25|Jared McCain scores a lot more 21/14|Will Riley plays a lot more 24/8|Kingston Flemings plays more 32/23|Cedric Coward takes more shots 16/12|Mikel Brown Jr. plays more 31/24|Collin Murray-Boyles scores a lot more 15/10|Aday Mara plays more 28/22|Carter Bryant plays a lot more 23/13", "nine rise, biggest first", say(r.up));
  ok(say(r.down).join("|") === "Tyrese Proctor plays a lot less 12/20|Meleek Thomas scores a lot less 7/13", "two do less", say(r.down));
  ok(r.up[0].ast?.join() === "11,7", "Flagg's assists come along", r.up[0]);
  ok(!risersOf(men, new Map([...windows].map(([k, w]) => [k, { ...w, now: { ...w.now, gp: 5 } }]))).up.length && !risersOf(men.map((m) => ({ ...m, regular: false })), windows).up.length, "five games, or no regular minutes, is no rise");
  { const led: number[] = []; for (let i = 0; i < 10; i++) led.push(leadOf(r.up, led)!); ok(led.slice(0, 9).every((p, i) => p === r.up[i].pid) && led[9] === led[0] && leadOf([], led) === null, "someone new each morning, biggest first, then round again", led); }

  // the order and the words
  const w = readWords(F.answer, men, F.takes), list = orderOf(men, w.ceiling), top = list.map(name);
  ok(w.notes.length === 1 && /Derik Queen: no words/.test(w.notes[0]), "real words pass the check", w.notes);
  ok(list.length === 25 && top.slice(0, 3).join("|") === "Victor Wembanyama|Cooper Flagg|Dylan Harper", "Wemby, Flagg, Harper", top);
  { const c = new Map([[1, 70], [2, 70], [3, 70]]), man = (pid: number, epm: number | null, age = 21): Man => ({ pid, espn: "", name: "", team: "", nick: "", age, rookie: false, gp: 0, regular: true, epm }); ok(orderOf([man(1, 1), man(2, 4), man(3, null)], c).join() === "2,3,1", "sitting out neither helps nor hurts"); ok(orderOf([man(1, 1, 23), man(2, 1, 19)], c)[0] === 2, "the younger of two equals first"); }
  const src = "He could be an All-Star, says Leroux, and shoots 38% from three.", W = (s: string, o: string[] = []) => wrongWords(s, src, 34, new Set(o));
  ok(!W("He could be an All-Star one day.") && !W("He shoots 38% from three."), "good words pass"); ok(W("He shoots 41% from three.") && W("A scorer – and a passer.") && W("Experts love him.") && W("He is better than Dybantsa.") && W("Harper is better.", ["harper"]), "a new number, a dash, the experts and another man don't");
  ok(!readWords({ players: [{ id: men[0].pid, ceiling: 99, text: "He is great.", short: "Great", used: [1] }] }, men, []).ceiling.size, "nobody is ranked on no takes");

  // moves
  const order = nextOrder(null, { day: "2026-12-31", season: "2026-27", list, words: w.words }), swapped = [...list.slice(3, 8), ...list.slice(0, 3), ...list.slice(8)], later: Order = [1, 2, 3, 4].reduce((o, k) => nextOrder(o, { day: new Date(Date.parse("2026-12-31") + k * 7 * 86400_000).toISOString().slice(0, 10), season: "2026-27", list: k === 4 ? swapped : list, words: new Map() }), order);
  ok(order.month === "December" && !Object.keys(movedOf(order, order.day)).length && later.words[list[0]]?.text === order.words[list[0]].text, "the first list has no moves, and old words stay when new ones fail");
  ok(movedOf(later, later.day)[list[3]] === 4 && movedOf(later, later.day)[list[0]] === 1 && !movedOf(later, later.day)[list[10]] && later.past.length <= 6, "moves are against a month ago", movedOf(later, later.day));

  // the page
  const day: Young = { v: YOUNG_V, sig: "", day: "2026-12-31", season: "2026-27", men, up: r.up, down: r.down, led: [r.up[0].pid], list, words: order.words, month: order.month, moved: {} }, hurt = new Set([pid("Kon Knueppel"), pid("Jalen Duren")]), h = renderYoung(day, hurt), t = text(h);
  ok(t.includes("Cooper Flagg scores a lot more 35 points a game 25 before Assists went from 7 to 11 a game.") && t.includes("The top 25") && t.includes("21, Hornets. Hurt, 1 game so far") && t.includes("19, Wizards, rookie") && !/undefined|NaN|null|[–—]/.test(t), "the page", t.slice(0, 1500));
  ok((h.match(/class="yf"/g) ?? []).length === 10 && (h.match(/class="sr"/g) ?? []).length === 15 && (h.match(/href="\/player\//g) ?? []).length === 36, "ten in full, fifteen short, and every man opens his page");
  ok(besides({ ...day, moved: { [pid("Cedric Coward")]: 14 } }, men.find((m) => m.name === "Cedric Coward")!, new Set(), 35) === "23, Grizzlies. Was 14th a month ago", "a move, in words");
  { const second = text(renderYoung({ ...day, led: [r.up[2].pid] }, hurt)); ok(second.includes("Will Riley plays a lot more 24 minutes a game 8 before Points went from 3 to 9 a game."), "another morning, another man", second.slice(0, 300)); const none = text(renderYoung({ ...day, up: [], down: [] }, hurt)); ok(!none.includes("Rising") && !none.includes("Last four weeks") && none.includes("The top 25"), "a page with nobody rising"); ok(!text(renderYoung({ ...day, list: [] }, hurt)).includes("The top"), "and one before the first order"); }
  ok(youngTile(day)[0].picture.includes(`player-${day.led[day.led.length - 1]}-`) && youngTile({ ...day, led: [] })[0].picture.includes(`player-${day.up[0].pid}-`) && !youngTile(null).length && (await statsHtml(null, null, null, [], youngTile(day)).text()).includes('href="/stats/next"'), "its tile");
  ok(ageOn("2006-12-21", "2026-12-31") === 20 && ageOn("2004-01-04", "2026-12-31") === 22, "ages");

  // the cron, on a copy of both databases
  const s = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const m of fs.readdirSync("stats/migrations").sort()) s.exec(fs.readFileSync("stats/migrations/" + m, "utf8"));
  s.exec("PRAGMA foreign_keys=OFF"); s.prepare("INSERT INTO teams(team_id, espn_id, abbr, name, updated_at) VALUES (6,'6','DAL','Dallas Mavericks','x'),(9,'9','GS','Golden State Warriors','x')").run();
  const put = (id: number, espn: string, who: string, born: string, team: string, old: boolean) => { s.prepare("INSERT INTO players(player_id, name, name_norm, espn_id, birth_date, team_espn_id, active, updated_at) VALUES (?,?,?,?,?,?,1,'x')").run(id, who, who.toLowerCase(), espn, born, team); for (const y of old ? ["2025-26", "2026-27"] : ["2026-27"]) s.prepare("INSERT INTO season_marks(season, player_id, made_from, data) VALUES (?,?,'x',?)").run(y, id, JSON.stringify({ gp: 30, regular: true, epm: { tot: { v: 2 } } })); };
  put(113, "5041939", "Cooper Flagg", "2006-12-21", "6", true); put(167, "5175737", "Yaxel Lendeborg", "2002-09-30", "9", false); put(5, "500", "Old Hand", "1995-01-01", "9", true); put(6, "600", "Just Over", "2003-02-01", "9", true); put(7, "700", "Just Under", "2003-02-02", "9", true);
  k.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE game_reports (event_id TEXT, status TEXT, phase TEXT, season TEXT, night TEXT, facts TEXT); CREATE TABLE names (key TEXT, kind TEXT, name TEXT, stats_id INTEGER); CREATE TABLE positions (id INTEGER, speaker TEXT, said_at TEXT, summary TEXT, variant TEXT, status TEXT, speech_act TEXT, holder_kind TEXT, attribution TEXT, kind TEXT, centrality TEXT); CREATE TABLE position_entities (position_id INTEGER, who TEXT, role TEXT); CREATE TABLE source_ratings (person TEXT, strength TEXT, rating TEXT)");
  for (let i = 0; i < 20; i++) k.prepare("INSERT INTO game_reports VALUES (?,'ok','regular','2026-27',?,?)").run(String(i), new Date(Date.parse("2026-11-12") + i * 2.4 * 86400_000).toISOString().slice(0, 10), JSON.stringify({ players: [{ id: "5041939", min: 35, pts: i > 9 ? 35 : 25, fga: 20, ast: 7 }, { id: "500", min: 35, pts: i > 9 ? 35 : 5, fga: 20, ast: 7 }, { id: "700", min: 0, pts: 0, fga: 0, ast: 0 }] }));
  k.exec("INSERT INTO names VALUES ('cooper flagg','person','Cooper Flagg',113); INSERT INTO source_ratings VALUES ('Nate Duncan','iq','Gold')");
  const take = (id: number, who: string, on: string, words: string, status = "ok") => { k.prepare("INSERT INTO positions VALUES (?,?,?,?,'main',?,'genuine','speaker','verified','evaluation','main')").run(id, who, on, words, status); k.prepare("INSERT INTO position_entities VALUES (?,'cooper flagg','primary')").run(id); };
  for (let i = 1; i <= 6; i++) take(i, "Nate Duncan", `2026-12-${10 + i}`, i === 1 ? "Duncan ranks Flagg second." : "Duncan liked his game."); take(8, "Some Fan", "2026-12-20", "Flagg is a future star."); take(9, "Nate Duncan", "2026-10-20", "Old."); take(10, "Nate Duncan", "2026-12-20", "Held.", "held");
  const env = { DB: d1(k), STATS_DB: d1(s) } as any, at = new Date("2026-12-31T12:06:00Z"), now = await youngMen(env, at);
  ok(now.map((m) => m.name).join("|") === "Just Under|Cooper Flagg|Yaxel Lendeborg" && now[2].rookie && now[1].nick === "Mavs", "23 or under on Feb 1, and a rookie of 24", now);
  { const got = await takesOn(env, now, at); ok(got.length === 4 && got[0].id === 1 && got.every((x) => x.speaker === "Nate Duncan" && x.pid === 113), "rated experts only, his rank first, four from one man", got); }
  ok(await youngTick(env, new Date("2026-12-31T12:05:00Z")) === "" && await youngTick(env, at) === "built" && await youngTick(env, at) === "", "saved once, on its minute");
  { const y = (await readYoung(env, at))!; ok(y.up.length === 1 && y.up[0].pid === 113 && y.up[0].now === 34 && y.led.join() === "113" && !y.list.length, "Flagg rises; no order without a model", y); s.prepare("UPDATE players SET team_espn_id = '9' WHERE player_id = 113").run(); ok(await youngTick(env, at) === "built" && (await readYoung(env, at))!.men[0].nick === "Warriors" && (await readYoung(env, at))!.led.length === 1, "a trade shows at once and the big spot stays his that day"); }
  k.exec("DELETE FROM kb_report"); ok((await youngPage(env, at)).status === 404, "says so before there is anything");
  { // the weekly order, with a model that answers and one that breaks
    let asked = 0; const calls: any[] = [], many = Array.from({ length: 26 }, (_, i) => 1000 + i); for (const p of many) { put(p, String(p), `Man Number${String.fromCharCode(97 + p % 26)}`, "2006-01-01", "6", true); k.prepare("INSERT INTO names VALUES (?,'person','x',?)").run(`m${p}`, p); for (const j of [0, 1]) { k.prepare("INSERT INTO positions VALUES (?,'Nate Duncan','2026-12-20','He could be an All-Star one day.','main','ok','genuine','speaker','verified','evaluation','main')").run(p * 10 + j); k.prepare("INSERT INTO position_entities VALUES (?,?,'primary')").run(p * 10 + j, `m${p}`); } }
    const model = (good: boolean) => ({ ...env, AI: { run: async (_: string, b: any) => { asked++; calls.push(b); const u = b.messages[1].content as string; return { choices: [{ finish_reason: "stop", message: { content: good ? JSON.stringify({ players: [...u.matchAll(/^## (\d+):[^\n]*\n\[(\d+)\]/gm)].map((m) => ({ id: +m[1], ceiling: +m[1] % 60, text: "He could be an All-Star one day.", short: "A future All-Star", used: [+m[2]] })) }) : "no" } }], usage: { prompt_tokens: 100, completion_tokens: 100 } }; } } });
    const wasWarn = console.warn; console.warn = () => undefined;
    ok(await youngTick(model(false), at) === "built" && !(await readYoung(env, at))!.list.length, "a broken answer leaves the page without an order"); const first = asked; k.exec("DELETE FROM kb_report WHERE key = 'young:latest'"); await youngTick(model(false), at); k.exec("DELETE FROM kb_report WHERE key = 'young:latest'"); await youngTick(model(false), at); ok(first > 0 && asked === 2 * first, "two tries a week, never more", [first, asked]);
    k.exec("DELETE FROM kb_report"); asked = 0; ok(await youngTick(model(true), at) === "built" && (await readYoung(env, at))!.list.length === 25 && asked === 2, "a good one makes the top 25, in two halves", [asked, (await readYoung(env, at))?.list.length]);
    await youngTick(model(true), new Date("2027-01-03T12:06:00Z")); ok(asked === 2, "and isn't asked again that week"); await youngTick(model(true), new Date("2027-01-07T12:06:00Z")); ok(asked === 4, "but is the next"); console.warn = wasWarn;
    k.exec("DELETE FROM kb_report; INSERT INTO jobs_settings VALUES ('young_words','off')"); await youngTick(model(true), at); ok(asked === 4, "never when it is off");
  }

  const f = process.argv.indexOf("--html"); if (f > 0) { fs.mkdirSync(process.argv[f + 1], { recursive: true }); fs.writeFileSync(`${process.argv[f + 1]}/next.html`, (await youngHtml(day, hurt).text()).replaceAll(FONT_PATH, `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`)); }
  const g = process.argv.indexOf("--seed"); if (g > 0) fs.writeFileSync(process.argv[g + 1], JSON.stringify({ day: { ...day, men: men.filter((m) => list.includes(m.pid) || [...r.up, ...r.down].some((x) => x.pid === m.pid)) }, order }));
  console.log(`young: ${n} checks ${bad ? `, ${bad} FAILED` : "passed"}`); if (bad) process.exit(1);
})();
