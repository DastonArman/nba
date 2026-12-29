/** Which numbers in a game get a color (src/norms.ts), against 464 real games through Dec 28 2026, on two real games: Jazz at Knicks Dec 23 (over) and Spurs at Knicks Dec 25 (live, 3:46 left). No network. Run: npm run test:norms */
import * as fs from "fs";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { buildReport, REPORT_DDL } from "../src/gamereport";
import { parseSummary, renderGame, type LiveGame } from "../src/live";
import { countUp, NORM_KEYS, normsTick, played, readNorms, standing, usual, type Norms } from "../src/norms";

let n = 0, fails = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", m, got); } };
const zip = (f: string) => JSON.parse(gunzipSync(fs.readFileSync(`scripts/fixtures/${f}.json.gz`)).toString()), N = JSON.parse(fs.readFileSync("scripts/fixtures/norms-dec28.json", "utf8")) as Norms;
const done = buildReport(zip("game-401910178"), 0), live = parseSummary(zip("live-401909097").g, new Map()), over = { state: "post", period: 4, clock: "0.0" } as LiveGame, on = (period: number, clock: string) => ({ state: "in", period, clock }) as LiveGame;
const plain = (h: string) => h.replace(/<template>.*?<\/template>/gs, ""), colored = (h: string) => (plain(h).match(/class="cx"/g) ?? []).length;

(async () => {
  ok(NORM_KEYS.every((k) => N.s[k]), "every stat has its games");
  for (const k of NORM_KEYS) { // a fifth at each end, as well as whole numbers allow
    let lo = 0, hi = 0, all = 0; for (const [v, t] of N.s[k]!) { const p = standing(N, over, k, v)!; all += t; if (p < 20) lo += t; else if (p >= 80) hi += t; }
    ok(lo / all > 0.12 && lo / all < 0.27 && hi / all > 0.12 && hi / all < 0.27, `${k}: about a fifth of games at each end`, [lo / all, hi / all]);
  }
  ok(usual(N, "rim") === 36 && usual(N, "to") === 15 && usual(N, "orb") === 27 && usual(null, "rim") === null, "a usual game", [usual(N, "rim"), usual(N, "to"), usual(N, "orb")]);
  ok(standing(N, over, "to", 22)! < 20 && standing(N, over, "to", 9)! > 80 && standing(N, over, "pf", 30)! < 20 && standing(N, over, "ast", 34)! > 80 && Math.abs(standing(N, over, "three", 39)! - 50) < 10, "fewer turnovers and fouls is better, 13 threes is normal");
  // while a game is on
  ok(played(on(2, "0.0")) === 0.5 && played(on(1, "12:00")) === 0 && played(on(4, "0:00")) === 1 && played(on(5, "0:00")) > 1 && played({ ...over, period: 5 }) > 1 && played(over) === 1 && played({ ...over, period: 0 }) === 1, "how much has been played");
  ok(standing(N, on(2, "0:01"), "rim", 30) === null && standing(N, on(2, "0.0"), "rim", 30)! > 80 && standing(N, on(2, "0.0"), "rim", 18)! > 40 && standing(N, on(2, "0.0"), "rim", 18)! < 60, "nothing before halftime, then against the pace: 18 at the rim by halftime is normal, 30 is a lot");
  ok(standing(N, on(4, "0:00"), "rim", 36) === standing(N, over, "rim", 36) && standing(N, { ...over, period: 5 }, "rim", 44)! < standing(N, over, "rim", 44)!, "the same at the buzzer as after it, and overtime isn't held in a team's favor");
  // on the page
  const h = renderGame(live, "", null, "", null, "", N), early = renderGame({ ...live, period: 2, clock: "3:00" }, "", null, "", null, "", N), none = renderGame(live);
  ok(colored(h) > 4 && !colored(early) && !colored(none), "colors from halftime on, and none when the season isn't known", [colored(h), colored(early), colored(none)]);
  ok(/>unusually <\/u>good/.test(h) && !/unusually/.test(early) && early.includes("Points from each kind of shot") && !/unusually/.test(none), "the line that says what the colors mean is there only with them");
  const rows = (x: string) => [...plain(x).matchAll(/<th scope="row">(.*?)<\/th>/gs)].map((m) => m[1].replace(/<[^>]+>/g, "")).join(), bold = (x: string) => (x.match(/<td class="up">/g) ?? []).length; ok(rows(h) === rows(none) && bold(h) === bold(none), "rows keep their places and the better team stays bold");
  ok(/In a usual NBA game this season: 36\./.test(h) && /In a usual NBA game this season: 27%\./.test(h) && !/usual NBA game/.test(none), "a tap on a stat says what is usual"); ok(!/NaN|undefined|null/.test(h + renderGame(done, "", null, "", null, "", N)), "no holes");
  ok(!/undefined|NaN/.test(renderGame({ ...live, points: null, second: null, how: null }, "", null, "", null, "", N)), "a game without spots still has a page");
  // counting and saving
  const c = countUp(Array.from({ length: 100 }, () => done)); ok(c.games === 100 && c.s.to!.reduce((a, [, t]) => a + t, 0) === 200 && !Object.keys(countUp([done]).s).length, "both teams of every game, and nothing from a handful");
  const db = new DatabaseSync(":memory:"); for (const q of REPORT_DDL) db.exec(q); db.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)");
  const stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => db.prepare(sql).run(...a) }), env = { DB: { prepare: (q: string) => stmt(q) } } as any;
  const put = db.prepare("INSERT INTO game_reports (event_id,status,v,night,season,phase,home,away,facts,saved_at) VALUES (?,'ok',1,'2026-12-27','2026-27','regular','NY','UTAH',?,1)"), facts = JSON.stringify(done), ot = JSON.stringify({ ...done, period: 5 }); for (let i = 0; i < 100; i++) put.run(String(i), i ? facts : ot);
  const at = new Date("2026-12-28T10:04:00Z"); ok(!(await normsTick(env, "2026-27", at)), "99 games without overtime: not yet"); put.run("x", facts);
  ok((await normsTick(env, "2026-27", at)) && !(await normsTick(env, "2026-27", at)) && !(await normsTick(env, "2026-27", new Date("2026-12-28T10:05:00Z"))), "counted once, and not again until a game is saved");
  const got = await readNorms(env, "2026-27"); ok(got?.games === 100 && got.through === "2026-12-27" && (await readNorms(env, "2027-28")) === null, "read back for its own season only", got?.games);
  console.log(`${n - fails} of ${n} passed`); process.exit(fails ? 1 : 0);
})();
