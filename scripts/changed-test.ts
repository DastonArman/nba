/** Who changed most since last season: which stories come out of real players' two seasons, what the page says, and that the cron saves it once. scripts/fixtures/changed-dec29.csv: 28 real players, Dec 29 2026 (id, ESPN id, name, team, last season's team, games then and now, then points, load and shots created, each as last season's number and percentile, then this one's; last points a game, TS% and its percentile for each season). */
import * as fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { changedOf, changedTick, CHANGED_V, isShift, readChanged, type Changed, type TwoYears } from "../src/changed";
import { stepOf } from "../src/charts";
import { changedHtml, changedPage, renderChanged, under } from "../src/changedpage";
import { FONT_PATH, fontFile } from "../src/font";
import { teamNick } from "../src/rows";
import { MARKS_V } from "../stats/src/seasonmarks";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const TEAMS = "1:Atlanta Hawks|2:Boston Celtics|3:New Orleans Pelicans|4:Chicago Bulls|5:Cleveland Cavaliers|6:Dallas Mavericks|7:Denver Nuggets|8:Detroit Pistons|9:Golden State Warriors|10:Houston Rockets|12:LA Clippers|14:Miami Heat|15:Milwaukee Bucks|16:Minnesota Timberwolves|17:Brooklyn Nets|20:Philadelphia 76ers|22:Portland Trail Blazers|24:San Antonio Spurs|25:Oklahoma City Thunder|27:Washington Wizards|28:Toronto Raptors|29:Memphis Grizzlies|30:Charlotte Hornets".split("|").map((x) => x.split(":")), club = new Map(TEAMS as [string, string][]);
const F = fs.readFileSync("scripts/fixtures/changed-dec29.csv", "utf8").trim().split("\n").map((l) => { const [pid, espn, name, team, from, g0, g1, ...x] = l.split(","), v = x.map(Number), y = (i: number) => ({ pts: [v[i], v[i + 1]], ts: i ? [v[16], v[17]] : [v[13], v[14]], load: [v[i + 4], v[i + 5]], made: [v[i + 8], v[i + 9]] }) as TwoYears["was"]; return { pid: +pid, espn, name, team, from, g: [+g0, +g1], ppg: [v[12], v[15]], tries: [(50 * v[12] * +g0) / v[13], (50 * v[15] * +g1) / v[16]] as [number, number], was: y(0), now: y(2) }; });
const men: TwoYears[] = F.map((m) => ({ ...m, nick: teamNick(club.get(m.team)!), from: m.from === m.team ? "" : teamNick(club.get(m.from)!) })), rates = [...men.map((m) => ({ pid: m.pid, pts: m.now.pts[0] })), { pid: 233, pts: 36.2 }];
const text = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>|<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: db.prepare(q).run(...a).changes } }) }); return { prepare: (q: string) => st(q) }; };

const t0 = (h: string) => /id="ws"[\s\S]*?<\/div>/.exec(h)![0].match(/<button/g)!.length;

(async () => {
  const r = changedOf(men, rates), titles = r.stories.map((s) => s.title);
  ok(titles.join("|") === "Scottie Barnes scores like a star now|Cooper Flagg runs a lot more of the offense|Jaylen Brown has a smaller role|Bones Hyland scores a lot more|Alperen Sengun sets up more teammates|Joel Embiid scores a lot less", "six stories, six men", titles);
  ok(r.stories[0].was === 20 && r.stories[0].now === 30 && r.stories[0].place === 6, "Barnes: 20 to 30, sixth in the league", r.stories[0]);
  ok(under(r.stories[2]) === "Part of 38% of his team’s plays when he’s on the floor, 55% last season with the Celtics" && under(r.stories[3]) === "26 points per 75 possessions, 18 last season", "the line under a title says what the number is, and an old team", [under(r.stories[2]), under(r.stories[3])]);
  ok(r.all.pts.length === men.length && r.all.pts.every(([i, a, b, s]) => (s === 1) === isShift(men[i], "pts") && a === Math.round(men[i].was.pts[0]) && b === Math.round(men[i].now.pts[0])), "the table has everyone, gray below the luck line");
  ok(r.all.load.every(([, a, b], j, l) => !j || Math.abs(b - a) <= Math.abs(l[j - 1][2] - l[j - 1][1])), "biggest change first, up or down");
  { // TS%: a star's line is lower than a man's who hardly shoots, and it never makes a story
    const flagg = men.find((m) => m.name === "Cooper Flagg")!, i = men.indexOf(flagg), at = r.all.ts!.find((x) => x[0] === i)!; ok(at[1] === 55 && at[2] === 61 && at[3] === 1, "Flagg: 55% to 61%, more than luck", at);
    ok(!isShift({ ...flagg, tries: [500, 150] }, "ts") && !isShift({ ...flagg, tries: [0, 0] }, "ts") && isShift({ ...flagg, tries: [500, 150] }, "pts"), "the same change on few shots could be luck");
    ok(r.stories.every((x) => (x.stat as string) !== "ts") && t0(renderChanged({ v: 1, sig: "", season: "2026-27", through: "", ...r, all: { ...r.all, ts: undefined } })) === 3 && t0(renderChanged({ v: 2, sig: "", season: "2026-27", through: "", ...r })) === 4, "no story from it, and a list saved before it was here still shows its three");
  }
  { // a title fits where he started: Hyland was already a scorer (62nd of 100 last season), Flagg already ran a lot (85th)
    const alone = (name: string, k: "pts" | "load", p: number) => changedOf(men.filter((m) => m.name === name).map((m) => ({ ...m, now: { ...m.was, [k]: m.now[k] }, was: { ...m.was, [k]: [m.was[k][0], p] } })), []).stories[0]?.title;
    ok(alone("Cooper Flagg", "load", 60) === "Cooper Flagg runs the offense now" && alone("Cooper Flagg", "load", 85) === "Cooper Flagg runs a lot more of the offense", "he runs the offense now only from an ordinary share");
    ok(alone("Scottie Barnes", "pts", 72) === "Scottie Barnes scores like a star now" && alone("Scottie Barnes", "pts", 85) === "Scottie Barnes scores a lot more" && [20, 62, 90].every((p) => alone("Bones Hyland", "pts", p) === "Bones Hyland scores a lot more"), "nobody turns into what he already was");
  }
  ok(!changedOf(men.map((m) => ({ ...m, now: m.was })), []).stories.length && !changedOf([], []).stories.length, "nobody changed: no stories");

  const d: Changed = { v: CHANGED_V, sig: "", season: "2026-27", through: "2026-12-28", ...r }, h = renderChanged(d), t = text(h);
  ok(t.includes("Only 5 players in the league score at a higher rate.") && t.includes("through Dec 28") && t.includes("76ers, was Celtics") && !/undefined|NaN|null/.test(t) && !h.includes("De'"), "the page", t.slice(0, 900));
  ok(h.includes('href="/player/4433134"') && (h.match(/class="tr"/g) ?? []).length === 25 && h.includes('"u":["","%","%",""]'), "names open their pages; the rest of the list comes while scrolling");

  // his pick "1. Color both numbers", Dec 30 2026
  const from = (i: number) => men.find((m) => m.espn === r.men[i][0])!, row = r.all.pts[0], first = /<a class="tr".*?<\/a>/s.exec(h)?.[0] ?? "";
  ok((["pts", "ts", "load", "made"] as const).every((s) => r.all[s]!.every(([i, , , , a, b]) => a === stepOf(from(i).was[s][1]) && b === stepOf(from(i).now[s][1]))) && first.includes(`<u class="tn${row[4]}">${row[1]}</u>`) && first.includes(`<u class="tn${row[5]}">${row[2]}</u>`) && t.includes("Gray changes could be luck") && t.includes("Orange is high for the league, blue is low."), "both numbers sit on the color of their own season", first);
  { const old = renderChanged({ ...d, v: 3, all: Object.fromEntries(Object.entries(r.all).map(([s, l]) => [s, l!.map((x) => x.slice(0, 4))])) as any }); ok(!/class="tn\d/.test(old) && !text(old).includes("Orange is high") && text(old).includes("Gray changes could be luck."), "a list saved before the colors still shows, plain"); }

  // the cron, on a copy of both databases
  const s = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const m of fs.readdirSync("stats/migrations").sort()) s.exec(fs.readFileSync("stats/migrations/" + m, "utf8")); k.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)");
  s.exec("PRAGMA foreign_keys=OFF"); for (const [id, name] of TEAMS) s.prepare("INSERT INTO teams(team_id, espn_id, abbr, name, updated_at) VALUES (?,?,?,?,'x')").run(+id, id, "T" + id, name);
  const mark = (y: TwoYears["was"], gp: number, ppg: number) => JSON.stringify({ gp, regular: true, pace: 2, s: { pts: [ppg, y.pts[1], y.pts[0]], ts: y.ts, load: y.load, made: [1, y.made[1], y.made[0]] } }), put = (season: string, id: number, from: string, data: string) => s.prepare("INSERT OR REPLACE INTO season_marks(season, player_id, made_from, data) VALUES (?,?,?,?)").run(season, id, from, data);
  for (const m of F) { s.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (?,?,?,?,?,1,'x')").run(m.pid, m.name, m.name.toLowerCase(), m.espn, m.team); s.prepare("INSERT INTO player_teams VALUES (?,'2025-26',?,60,2000)").run(m.pid, +m.from); put("2025-26", m.pid, "x", mark(m.was, m.g[0], m.ppg[0])); put("2026-27", m.pid, "x", mark(m.now, m.g[1], m.ppg[1])); }
  s.prepare("INSERT INTO player_teams VALUES (394,'2025-26',30,3,40)").run(); // three games somewhere else first
  const env = { DB: d1(k), STATS_DB: d1(s) } as any, at = new Date("2026-12-29T15:14:00Z"); put("2026-27", 0, `${MARKS_V}/9/500/1`, "{}"); put("2025-26", 0, `${MARKS_V - 1}/8/500/0`, "{}");
  ok(await changedTick(env, at) === "" && (await changedPage(env, at)).status === 404, "waits until both seasons are counted the same way, and the page says so");
  put("2025-26", 0, `${MARKS_V}/8/500/0`, "{}"); ok(await changedTick(env, new Date("2026-12-29T15:15:00Z")) === "" && await changedTick(env, at) === "built" && await changedTick(env, at) === "", "saved once, on its minute");
  const got = await readChanged(env, at); ok(got && got.stories.map((x) => x.title).join() === titles.join() && got.men.find((m) => m[1] === 394)![5] === "Celtics" && got.men.find((m) => m[1] === 478)![5] === "", "the same from the database, and the team he played most for", got?.stories);
  s.prepare("UPDATE players SET team_espn_id = '9' WHERE player_id = 394").run(); ok(await changedTick(env, at) === "built" && (await readChanged(env, at))!.men.find((m) => m[1] === 394)![4] === "Warriors", "a trade changes it");
  ok(JSON.stringify((await readChanged(env, at))!.all.ts!.map((x) => x.slice(1).join()).sort()) === JSON.stringify(r.all.ts!.map((x) => x.slice(1).join()).sort()), "TS% and what could be luck, the same from the database");
  ok(await readChanged(env, new Date("2027-11-20T15:00:00Z")) === null, "last year's list is never shown as this year's");

  const w = process.argv.indexOf("--html"); if (w > 0) { fs.mkdirSync(process.argv[w + 1], { recursive: true }); fs.writeFileSync(`${process.argv[w + 1]}/changed.html`, (await changedHtml(d).text()).replaceAll(FONT_PATH, `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`)); }
  console.log(`changed: ${n} checks ${bad ? `, ${bad} FAILED` : "passed"}`); if (bad) process.exit(1);
})();
