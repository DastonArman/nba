/** Each team's season in chapters, on every game of 2026-27 through Dec 30 2026 (scripts/fixtures/chapters-dec30.json.gz): where they begin, that the words are true, and that the cron saves them. Add each chapter that reads wrong. Run: npm run test:chapters. `--html <dir>` also writes the pages. */
import * as fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { CHAPTERS_V, chaptersOf, chaptersTick, readLeague, readSeason, swingOf, type Input } from "../src/chapters";
import { chapterBlock, chaptersPage, leagueHtml, nextLine, renderSeason, seasonHtml, seasonPage } from "../src/chapterspage";
import { FONT_PATH, fontFile } from "../src/font";
import { REPORT_DDL } from "../src/gamereport";
import { worth } from "../src/teamrating";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const F = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/chapters-dec30.json.gz")).toString()), now = new Date("2026-12-31T06:23:00Z");
const abbr = new Map<string, string>(F.teams.map((t: any) => [t[1], t[2]])), rates = new Map<number, [number | null, number | null]>(F.men.map((m: any) => [m[0], [m[4], m[5]]]));
/** The Cup final, Dec 11: ESPN sends no record for it, and it is in no standings. */
const CUP = "401909456";
const input = (): Input => ({ games: F.games.map((g: any) => ({ id: g[0], night: g[1], home: g[2], away: g[3], hs: g[4], aws: g[5], d: g[6], luck: g[7] === null ? null : g[7] - g[8], ...(g[0] === CUP ? { off: true } : {}), men: g[9].split(";").map((x: string) => { const [e, s, m, p] = x.split(":"); return [e, s, +m, +p]; }) })), teams: F.teams.map((t: any) => ({ id: t[1], abbr: t[2], name: t[3] })), rating: new Map(F.rank.teams.map((t: any) => [t.abbr, t.rating])),
  men: new Map(F.men.map((m: any) => [m[1], { pid: m[0], name: m[2] }])), worth: (pid, mpg) => worth(...(rates.get(pid) ?? [null, null]), mpg), stars: new Map(Object.entries(F.stars).map(([id, l]) => [abbr.get(id)!, l as any])), swings: {}, luck: true, notes: new Map(F.hurt.map((h: any) => [h.espn, h])) });
const text = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b.map((x) => (typeof x === "boolean" ? +x : x))), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: db.prepare(q).run(...a).changes } }) }); return { prepare: (q: string) => st(q) }; };

(async () => {
  const r = chaptersOf(input()), T = r.teams, all = Object.values(T), said = (t: string) => T[t].ch.map((c) => `${c.title} ${c.w}-${c.l}`).join(" | "), last = (t: string) => T[t].ch[T[t].ch.length - 1];
  // where they begin
  ok(said("GS") === "Before Steph was out 8-4 | Nine games without Steph 3-6 | Since Steph came back 5-7", "Warriors", said("GS"));
  ok(said("DET") === "Before Cade was out 10-6 | Sixteen games without Cade 9-7 | Since Duren came back 1-0", "Pistons: Duren's one game on Dec 14 doesn't end his absence", said("DET"));
  ok(said("IND") === "Before Haliburton was out 2-2 | Sixteen games without Haliburton 4-12 | While Haliburton was back 5-1 | Without Haliburton again 4-3", "Pacers: his return is the swing, not a second one", said("IND"));
  ok(last("NO").a === "2026-12-13" && last("NO").title === "Since MPJ arrived" && last("NO").off.some((f) => /Murphy/.test(f.name)), "Pelicans: from the first game with a man from that deal, not from Jalen Green's in another one", last("NO"));
  ok(said("DEN") === "Before the trade with the Clippers 14-11 | Since Derrick Jones arrived 4-2" && last("DEN").heads.join() === "From the Clippers,To the Clippers", "Nuggets", said("DEN"));
  ok(last("CHA").kind === "swing" && last("CHA").a === "2026-12-12" && /Most of it was shooting luck/.test(last("CHA").text) && said("CHA").includes("Ten losses in eleven games 1-10"), "Hornets: a swing nothing explains, and what luck did", [said("CHA"), last("CHA").text]);
  ok(said("NY") === "12-6, then 4-10 16-16" && said("OKC") === "Without Chet and J-Dub 19-14" && said("BOS").endsWith("Twelve wins in a row 12-0"), "one long chapter for a quiet team, and a streak", [said("NY"), said("OKC"), said("BOS")]);
  // the Cup final is in no record: the Celtics' page said 25-8 and thirteen in a row on Dec 31 2026, when the standings, the rankings and home's news said 24-8 and twelve
  { const std = new Map<string, string>(F.rank.teams.map((t: any) => [t.abbr, t.record])); ok(`${T.BOS.w}-${T.BOS.l}` === std.get("BOS") && `${T.SA.w}-${T.SA.l}` === std.get("SA") && all.every((s) => !s.ch.some((c) => c.games.some((g) => g[0] === CUP))), "the Cup final is in no chapter, so a team's record is the standings'", [T.BOS.w, T.BOS.l, T.SA.w, T.SA.l]); }
  // from his recording of Dec 31 2026
  ok(said("HOU").includes("Losing more after seven wins in a row") && /lost more than they have won, though they have outscored teams by \d+ points? a game: they have won by \d+ on average and lost by \d+\. KD has averaged \d+ points a game\. Sengun has led them with \d+\./.test(last("HOU").text) && !/like a top/.test(last("HOU").text), "Rockets: what the chapter is, why 3-6 isn't the whole story, and the man on the picture first", last("HOU"));
  ok(last("SAC").title === "Still losing after eight losses in a row" && all.every((s) => !s.ch.some((c) => /streak$/.test(c.title))), "no title that only says what came before it", all.map((s) => last(s.abbr).title));
  ok(all.every((s) => s.ch.every((c) => c.kind !== "out" || !/ and /.test(c.text.split("played in")[0].split(". ").pop() ?? "") || / and /.test(c.title))), "two men who missed it alike are both in its title");
  ok(!all.some((t) => /\b(hot|hotter|cold|cool\w*|due|heat\w* up|on fire|streaky|slump\w*|momentum)\b/i.test(JSON.stringify([t.ch.map((c) => [c.title, c.text]), t.next?.title, r.league.map((l) => l.line)]))), "never hot, cold or due (CLAUDE.md, his hot hand rule)");
  // every team: whole, in order, true
  ok(all.length === 30 && all.every((s) => s.ch.length >= 1 && s.ch.length <= 6), "all thirty, one to six chapters", all.map((s) => s.ch.length));
  for (const s of all) {
    const G = F.games.filter((g: any) => g[0] !== CUP && (g[2] === s.abbr || g[3] === s.abbr)), L = s.ch.flatMap((c) => c.games);
    ok(L.map((g) => g[0]).join() === G.map((g: any) => g[0]).join() && s.ch.every((c) => c.w + c.l === c.games.length && c.w === c.games.filter((g) => g[4] > g[5]).length) && s.w === s.ch.reduce((a, c) => a + c.w, 0), `${s.nick}: every game once, records add up`);
    for (const c of s.ch) {
      ok(!/undefined|NaN|null|—|–|because|  /.test(c.title + c.text) && c.title && c.text && c.on.length && [...c.on, ...c.off].every((f) => f.name && f.pid), `${s.nick}: words and faces`, c);
      const by = /(outscored teams|were outscored|been outscored) by (\d+) point/.exec(c.text); if (by) ok(Math.abs(c.games.reduce((a, g) => a + g[4] - g[5], 0) / c.games.length - (by[1] === "outscored teams" ? 1 : -1) * +by[2]) <= 0.501, `${s.nick}: the points a game`, c.text);
      if (c.kind === "out") ok(c.off.length && c.games.filter((g) => g[6] === c.off[0].name).length <= c.games.length * 0.1, `${s.nick}: a man who is out isn't in it`, c);
      if (c !== s.ch[s.ch.length - 1]) ok(!/^Since|are doing|They are|have played/.test(c.title + c.text), `${s.nick}: a chapter that is over is told in the past`, c);
    }
  }
  ok(r.league.length === 30 && r.league.every((x, i, l) => !i || l[i - 1].w / (l[i - 1].w + l[i - 1].l) >= x.w / (x.w + x.l)) && r.league.every((x) => x.kind === last(x.abbr).kind && x.w === last(x.abbr).w && x.w + +(x.was ?? "0-0").split("-")[0] === T[x.abbr].w), "the list of thirty says what each season's page says, best record since then first");
  { const line = (t: string) => { const x = r.league.find((q) => q.abbr === t)!; return `${x.line} ${x.w}-${x.l} ${x.was}`; }, h = text(await leagueHtml(r.league).text()); ok(line("SA") === "Without Fox since Dec 13 9-1 20-5" && line("GS") === "Steph back since Dec 7 5-7 11-10" && line("NO") === "With MPJ since Dec 13 1-9 7-18" && line("OKC") === "Without Chet and J-Dub most of the season 19-14 null", "one line a team, the same shape in a group", ["SA", "GS", "NO", "OKC"].map(line));
    ok(["Missing a star", "A star is back", "After a trade", "On a streak", "After a streak", "No injury or trade"].every((x, i, l) => h.indexOf(x) > (i ? h.indexOf(l[i - 1]) : 0)) && (h.match(/ before| all season/g) ?? []).length === 30, "six groups, every team in one of them"); }
  // the same games, the same chapters; and a swing isn't found in noise that never holds
  ok(JSON.stringify(chaptersOf(input())) === JSON.stringify(r), "the same every time");
  ok(swingOf([...Array(12).fill(0).map((_, i) => 9 + (i % 5)), ...Array(12).fill(0).map((_, i) => -9 - (i % 5))]) === 12 && swingOf(Array(30).fill(0).map((_, i) => ((i * 7) % 11) - 5)) === null, "a clear break is found where it is, and none in ups and downs");
  { const x = input(); x.games = x.games.filter((g) => g.night < "2026-10-23"); ok(!Object.keys(chaptersOf(x).teams).length, "nothing after two games"); }
  // what comes next
  { const x = input(); x.moves = [{ espn: "6583", from: "WSH", to: "GS", at: "2026-12-29T18:35Z" }]; const a = chaptersOf(x).teams; ok(a.GS.next?.title === "Next: AD joins" && a.GS.next.under === "Trade with the Wizards reported Dec 29" && a.WSH.next?.title === "Next: AD leaves", "a reported trade", [a.GS.next, a.WSH.next]);
    x.moves = []; x.on = new Map([["6583", "GS"]]); const b = chaptersOf(x).teams; ok(b.GS.next?.title === "Next: AD joins" && b.GS.next.under === "Hasn’t played yet since leaving the Wizards" && !b.WSH.next, "and once ESPN has made it, until he plays", b.GS.next); }
  const with_ = (c: string) => nextLine({ ...T.IND, next: { pid: 197, title: "Next: Haliburton comes back", note: { c, lc: null, ra: "2026-12-29T18:00Z", status: "Out" } } }, now); ok(/Jan 12 or later/.test(with_("Haliburton (hamstring) will be re-evaluated in two weeks.")) && !with_("Haliburton (hamstring) is out for Thursday's game against the Bulls.") && !with_("Haliburton will miss the rest of the season."), "a return only with a day or a week behind it", [with_("Haliburton (hamstring) will be re-evaluated in two weeks.")]);
  // the pages
  for (const s of all) { const t = text(renderSeason(s, now)); ok(s.ch.every((c) => t.includes(`${c.w}-${c.l}`)) && !/undefined|NaN|null/.test(t), `${s.nick}: the page`); }
  const h = renderSeason(T.DET, now); ok(h.indexOf("Since Duren came back") < h.indexOf("Before Cade was out") && (h.match(/<details/g) ?? []).length === 3 && h.includes('href="/game/') && text(h).includes("Led them") && text(h).includes("All 16 games"), "newest on top, both faces named, the games under each");
  ok(chapterBlock(T.DET).includes('href="/team/det/season"') && chapterBlock(null) === "" && text(chapterBlock(T.OKC)).includes("Without Chet and J-Dub") && T.OKC.ch[0].text.includes("like a top 10 team") && !text(chapterBlock(T.OKC)).includes("like a"), "the newest one on the team's page");

  // the cron, on a copy of both databases
  const s = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const m of fs.readdirSync("stats/migrations").sort()) s.exec(fs.readFileSync("stats/migrations/" + m, "utf8")); k.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT)"); for (const q of REPORT_DDL) k.exec(q);
  s.exec("PRAGMA foreign_keys=OFF"); for (const [tid, id, a, name] of F.teams) s.prepare("INSERT INTO teams(team_id, espn_id, abbr, name, updated_at) VALUES (?,?,?,?,'x')").run(tid, id, a, name);
  const put = (src: string, set: string, pid: number, v: unknown) => s.prepare("INSERT INTO stat_latest VALUES (?,?,'2026-27','regular','player','player',?,?,'x',1)").run(src, set, pid, JSON.stringify(v));
  for (const [pid, espn, name, team, epm, dpm] of F.men) { s.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,updated_at) VALUES (?,?,?,?,?,1,'x')").run(pid, name, name.toLowerCase(), espn, team); if (epm !== null) put("dunksandthrees", "epm", pid, { tot: epm }); if (dpm !== null) put("darko", "dpm", pid, { dpm }); }
  for (const x of F.hurt) s.prepare("INSERT INTO injury_latest VALUES (?,?,?,?,?,'x','x','x')").run(x.pid, x.status, x.ra, x.c, x.lc);
  for (const g of F.games) k.prepare("INSERT INTO game_reports(event_id,status,night,season,phase,home,away,home_score,away_score,saved_at,facts) VALUES (?,'ok',?,'2026-27','regular',?,?,?,?,1,?)").run(g[0], g[1], g[2], g[3], g[4], g[5], JSON.stringify({ home: { record: g[0] === CUP ? "" : "1-0" }, decided: g[6] === null ? null : { full: g[6] }, luck: g[7] === null ? null : { home: g[7], away: g[8] }, players: g[9].split(";").map((x: string) => { const [id, sd, min, pts] = x.split(":"); return { id, side: sd === "h" ? "home" : "away", min: +min, pts: +pts }; }) }));
  const env = { DB: d1(k), STATS_DB: d1(s) } as any, save = (key: string, v: unknown) => k.prepare("INSERT OR REPLACE INTO kb_report VALUES (?,?)").run(key, JSON.stringify(v));
  save("rankings:latest", F.rank); ok(await chaptersTick(env, now) === "" && (await chaptersPage(env, now)).status === 404 && (await seasonPage(env, "det", now)).status === 404, "waits for today's stars, and the pages say so");
  save("stars:now", { at: now.toISOString(), report: now.toISOString(), teams: F.stars }); ok(await readLeague(env, now) === null && (await readLeague({ ...env, TEST_COPY: "1" }, now))?.rows.length === 30, "a test copy, which has no cron, works it out when it is opened"); k.exec("DELETE FROM kb_report WHERE key = 'chapters:latest'"); ok(await chaptersTick(env, new Date("2026-12-31T06:24:00Z")) === "" && await chaptersTick(env, now) === "built" && await chaptersTick(env, now) === "", "saved once, on its minute");
  const got = await readLeague(env, now), det = await readSeason(env, "DET", now); ok(JSON.stringify(got?.rows) === JSON.stringify(r.league), "the same from the database", got?.rows.filter((x, i) => JSON.stringify(x) !== JSON.stringify(r.league[i])).slice(0, 3)); ok(JSON.stringify(det?.ch) === JSON.stringify(T.DET.ch) && (await seasonPage(env, "det", now)).status === 200 && (await seasonPage(env, "xx", now)).status === 404, "one team's season");
  { const st = JSON.parse(JSON.stringify(F.stars)); st["9"] = st["9"].filter((x: any) => x.name !== "Stephen Curry"); save("stars:now", { at: now.toISOString(), report: now.toISOString(), teams: st }); ok(await chaptersTick(env, now) === "built" && (await readSeason(env, "GS", now))!.ch[1].title === "Nine games without Steph", "a star who drops off today's list keeps his chapters");
    save("stars:own:9", { pids: [F.stars["9"].find((x: any) => x.name !== "Stephen Curry").pid], roster: F.men.filter((m: any) => m[3] === "9").map((m: any) => m[0]) }); st["8"] = st["8"].slice(0, 1); save("stars:now", { at: now.toISOString(), report: now.toISOString(), teams: st }); ok(await chaptersTick(env, now) === "built" && !(await readSeason(env, "GS", now))!.ch.some((c) => /Steph/.test(c.title)), "but not one Daston left out of his own list"); }
  ok(await readLeague(env, new Date("2027-11-20T15:00:00Z")) === null, "last year's never show as this year's");

  const at = process.argv.indexOf("--html"); if (at > 0) {
    const dir = process.argv[at + 1], font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`; fs.mkdirSync(dir, { recursive: true });
    const x = input(); x.moves = [{ espn: "6583", from: "WSH", to: "GS", at: "2026-12-29T18:35Z" }]; const g = chaptersOf(x).teams;
    for (const [f, p] of [["season", seasonHtml(g.GS, now)], ["seasonout", seasonHtml(g.DET, now)], ["seasontrade", seasonHtml(g.DEN, now)], ["seasonone", seasonHtml(g.OKC, now)], ["seasonmany", seasonHtml(g.CHI, now)], ["chapters", leagueHtml(r.league, r.told)]] as const) fs.writeFileSync(`${dir}/${f}.html`, (await p.text()).replaceAll(FONT_PATH, font));
  }
  if (process.argv.includes("--two")) { const x = input(); x.games = x.games.filter((g) => g.night <= "2026-12-27"); const t = chaptersOf(x).teams; console.log(JSON.stringify({ v: CHAPTERS_V, sig: "x", season: "2026-27", through: "2026-12-27", swings: {}, stars: {}, league: [], teams: { DET: t.DET, DAL: t.DAL } })); return; } // scripts/fixtures/chapters-two.json, for the drawn team pages
  console.log(`chapters: ${n} checks ${bad ? `, ${bad} FAILED` : "passed"}`); if (bad) process.exit(1);
})();
