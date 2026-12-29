/** Title chances from the betting line (src/titleodds.ts), on DraftKings' real prices of Dec 29 2026. Run: npm run test:titleodds */
import { DatabaseSync } from "node:sqlite";
import { fair, implied, readTitleOdds, titleTick } from "../src/titleodds";
let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const REAL = "24:+235 2:+640 10:+850 20:+1000 16:+1000 18:+1200 13:+1700 25:+1800 8:+2100 14:+2200 7:+2500 28:+3000 22:+3500 5:+4500 9:+5000 11:+6000 19:+6500 1:+8000 29:+10000 6:+17500 21:+45000 30:+100000 27:+150000 26:+150000 17:+200000 15:+200000 12:+200000 4:+200000 3:+200000 23:+250000".split(" ").map((x) => x.split(":"));
const reply = (list: string[][]) => { let asked = ""; return { url: () => asked, f: (async (u: string) => { asked = u; return Response.json({ items: [{ type: "winConference", futures: [] }, { type: "winLeague", futures: [{ provider: { name: "DraftKings" }, books: list.map(([id, value]) => ({ team: { $ref: `http://x/seasons/2027/teams/${id}?lang=en` }, value })) }] }] }); }) as unknown as typeof fetch }; };
function d1(db: DatabaseSync): any { const st = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => { db.prepare(sql).run(...a); return {}; } }); return { prepare: (s: string) => st(s) }; }
(async () => {
  ok(implied("+900") === 0.1 && implied("-150") === 0.6 && implied("EVEN") === 0.5 && implied("OFF") === null && implied("") === null && implied("+0") === null, "a price as a chance");
  const p = fair([0.6, 0.45, 0.15]); ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-9 && p[0] / 0.6 > p[2] / 0.15 && p[0] > p[1] && p[1] > p[2], "the cut comes off, more of it from the longshot, and the order stays", p);
  ok(Math.abs(fair([0.5, 0.5])[0] - 0.5) < 1e-9, "no cut, no change");
  const kb = new DatabaseSync(":memory:"), stats = new DatabaseSync(":memory:"); stats.exec("CREATE TABLE teams (espn_id TEXT, abbr TEXT)"); for (let i = 1; i <= 30; i++) stats.exec(`INSERT INTO teams VALUES ('${i}','${i === 24 ? "SA" : i === 23 ? "SAC" : "T" + i}')`);
  const env: any = { DB: d1(kb), STATS_DB: d1(stats) }, at = (iso: string) => new Date(iso);
  const all = reply(REAL), d = (await titleTick(env, at("2026-12-29T02:03:00Z"), all.f))!;
  ok(/seasons\/2027\/futures/.test(all.url()) && d.teams.length === 30 && d.day === "2026-12-28" && d.total === 1.202 && d.source === "DraftKings, from ESPN", "all 30, with day, source and the book's cut", d);
  ok(d.teams[0].team === "SA" && Math.abs(d.teams[0].chance - 0.2719) < 0.0005 && d.teams[29].team === "SAC" && Math.abs(d.teams.reduce((s, t) => s + t.chance, 0) - 1) < 1e-9, "Spurs first at 27%, Kings last, 100% in all", d.teams[0]);
  ok((await titleTick(env, at("2026-12-29T02:34:00Z"), all.f)) === null, "twice an hour");
  let threw = ""; try { await titleTick(env, at("2026-12-29T03:03:00Z"), reply(REAL.slice(0, 29)).f); } catch (e) { threw = String(e); } ok(/29 of 30/.test(threw) && (await readTitleOdds(env, at("2026-12-29T04:00:00Z")))?.at === d.at, "a list with a team missing is refused and the last good one stays", threw);
  await titleTick(env, at("2026-12-29T06:03:00Z"), all.f); ok((kb.prepare("SELECT count(*) n FROM title_odds").get() as any).n === 2, "one row a day");
  ok((await titleTick(env, at("2027-06-01T06:03:00Z"), reply([["24", "-200"], ["2", "+150"]]).f))?.teams.length === 2, "in the Finals two teams are enough");
  ok((await readTitleOdds(env, at("2027-06-20T00:00:00Z"))) === null, "odds older than three days are not shown");
  console.log(`${n - fails} of ${n} passed`); process.exit(fails ? 1 : 0);
})();
