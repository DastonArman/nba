/** Best at each skill: who is on each list on Dec 31 2026's real season totals, the words on the posters and pages, experts' lines that leave when they are old or a man is traded, and that the cron saves it once. scripts/fixtures/bestat-dec31.txt: the league's totals for three seasons, then 28 real players (id, ESPN id, name, team, birthday, height, position, three seasons in the order of `F`). */
import * as fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { bestOf, skillsTick, guardsNow, passers, readBestAt, BEST_V, type BestAt, type Man, type Sums } from "../src/bestat";
import { bestHtml, bestPage, bestTile, postersOf, renderSkill, skillHtml } from "../src/bestpage";
import { ADDED, NOTES, type Skill } from "../src/bestsaid";
import { FONT_PATH, fontFile } from "../src/font";
import { starOf } from "../src/statspage";
import type { Rim } from "../src/rim";
import { MARKS_V } from "../stats/src/seasonmarks";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const F = "GamesPlayed OffPoss Points FG2M FG2A FG3M FG3A FTA AtRimFGM AtRimFGA ShortMidRangeFGM ShortMidRangeFGA LongMidRangeFGM LongMidRangeFGA Assists AtRimAssists Corner3Assists Arc3Assists AssistPoints PtsUnassisted2s PtsUnassisted3s Turnovers BadPassTurnovers".split(" ");
const TEAM: Record<string, string> = { 1: "ATL", 4: "CHI", 5: "CLE", 6: "DAL", 7: "DEN", 8: "DET", 9: "GS", 10: "HOU", 13: "LAL", 14: "MIA", 16: "MIN", 19: "ORL", 22: "POR", 23: "SAC", 24: "SA", 25: "OKC", 26: "UTAH", 29: "MEM" };
const sums = (x: string) => (x ? (Object.fromEntries(x.split(" ").map((v, i) => [F[i], +v])) as Sums) : undefined), [L, ...rows] = fs.readFileSync("scripts/fixtures/bestat-dec31.txt", "utf8").trim().split("\n");
const league = L.slice(1).split("|").map((x) => sums(x)!), men: Man[] = rows.map((l) => { const [pid, espn, name, team, born, h, pos, ...s] = l.split("|"), [a, b] = h.split("-").map(Number); return { pid: +pid, espn, name, team, abbr: TEAM[team], born, inches: a * 12 + b, center: pos === "C", s: s.map(sums) }; });
const text = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ ([.,])/g, "$1");
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: db.prepare(q).run(...a).changes } }) }); return { prepare: (q: string) => st(q) }; };
const at = new Date("2026-12-31T20:26:00Z"), man = (pid: number, name: string, team: string, x: number[]) => ({ espn: String(pid), pid, name, team, on: { att: x[0], fg: x[1], pts: 0 }, off: { att: x[2], fg: x[3], pts: 0 }, blk: 0, foul: 0, place: {} as any });
const rim = { men: [man(476, "Victor Wembanyama", "24", [28, 56, 35, 62]), man(29, "Neemias Queta", "2", [30, 60, 33, 66]), man(430, "Donovan Clingan", "22", [31, 58, 33, 63])] } as unknown as Rim; // his three are the real ones of Dec 31, Queta's and Clingan's numbers aren't used

(async () => {
  const s = new DatabaseSync(":memory:"), k = new DatabaseSync(":memory:"); for (const m of fs.readdirSync("stats/migrations").sort()) s.exec(fs.readFileSync("stats/migrations/" + m, "utf8")); k.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT)"); s.exec("PRAGMA foreign_keys=OFF");
  const env = { DB: d1(k), STATS_DB: d1(s) } as any; ok((await bestPage(env, "", at)).status === 404 && (await bestPage(env, "shooting", at)).status === 404 && await skillsTick(env, at) === "", "says so while there is nothing");
  for (const [id, abbr] of Object.entries(TEAM)) s.prepare("INSERT INTO teams(team_id, espn_id, abbr, name, updated_at) VALUES (?,?,?,?,'x')").run(+id, id, abbr, abbr);
  const cols = (s.prepare("PRAGMA table_info(players)").all() as any[]).map((c) => c.name); for (const c of ["height", "position", "birth_date"]) if (!cols.includes(c)) s.exec(`ALTER TABLE players ADD COLUMN ${c} TEXT`);
  const stat = (season: string, id: number, v: Sums) => s.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES ('pbpstats','totals',?,'regular','player','player',?,?,'x',1)").run(season, id, JSON.stringify(v)), S = ["2026-27", "2025-26", "2024-25"];
  for (const m of men) { s.prepare("INSERT INTO players(player_id,name,name_norm,espn_id,team_espn_id,active,birth_date,height,position,updated_at) VALUES (?,?,?,?,?,1,?,?,?,'x')").run(m.pid, m.name, m.name.toLowerCase(), m.espn, m.team, m.born, `${Math.floor(m.inches! / 12)}' ${m.inches! % 12}"`, m.center ? "C" : "G"); m.s.forEach((v, i) => v && stat(S[i], m.pid, v)); s.prepare("INSERT INTO season_marks(season,player_id,made_from,data) VALUES ('2026-27',?,'x','{\"regular\":true}')").run(m.pid); }
  S.forEach((y, i) => stat(y, 99999, Object.fromEntries(F.map((f) => [f, (league[i] as any)[f] - men.reduce((t, m) => t + ((m.s[i] as any)?.[f] ?? 0), 0)])) as Sums)); // everyone else, as one
  s.prepare("INSERT INTO season_marks(season,player_id,made_from,data) VALUES ('2026-27',0,?,'{}')").run(`${MARKS_V}/1`);
  ok(await skillsTick(env, new Date("2026-12-31T20:27:00Z")) === "" && await skillsTick(env, at) === "built" && await skillsTick(env, at) === "", "saved once, on its minute");
  const d = (await readBestAt(env, at))!; ok(d.avg.astC > 0, "a center’s average is worked out"); d.avg.astC = 2.35; // the 28 are the league's best, so their centers pass more: this is all 36 of Dec 31
  const names = (l: { name: string }[]) => l.map((m) => m.name.split(" ").pop()).join();
  ok(JSON.stringify(bestOf(men, league, at).lists) === JSON.stringify(d.lists), "the same from the database");

  ok(names(d.lists.shooting) === "Curry,Murray,Bane,Robinson,LaVine,Joe,Spencer,Hachimura", "shooters", names(d.lists.shooting));
  ok(names(d.lists.finishing).startsWith("Antetokounmpo,Wembanyama,Allen,Hayes,Davis,Thompson"), "at the rim", names(d.lists.finishing));
  ok(names(d.lists.own).startsWith("Doncic,Gilgeous-Alexander,Jerome,Jr.,Cunningham") && d.lists.own[0].n.own === 18.3 && d.lists.own[1].n.own === 17.7, "his own shot", d.lists.own.slice(0, 2).map((m) => m.n.own));
  ok(names([...d.lists.passing].sort((a, b) => a.pid - b.pid)) === "Giddey,Jokic,Cunningham,Sengun,Doncic,Flagg".split(",").sort((a, b) => men.find((m) => m.name.endsWith(a))!.pid - men.find((m) => m.name.endsWith(b))!.pid).join(), "the same six passers", names(d.lists.passing));
  ok(names(d.lists.mid).startsWith("Jokic,Gilgeous-Alexander") && d.lists.mid[0].n.pmLong === 56 && d.avg.p3 === 35 && d.avg.pr === 66 && d.avg.pm === 43, "mid-range and the averages", [names(d.lists.mid), d.avg]);
  ok(passers([{ name: "a" }, { name: "b" }, { name: "c" }], ["c", "x"]).map((m) => m.name).join() === "c,a,b", "experts first, then the numbers");
  ok(names(guardsNow(d, at)) === "Camara,Dunn,Daniels,McDaniels,Thompson", "most named first", names(guardsNow(d, at)));

  const P = postersOf(d, rim, at), said = P.map((p) => `${p.label}: ${p.title} ${p.say} Then ${p.men.slice(1).map((m) => m.name).join(", ")}`);
  ok(P.map((p) => p.href).join() === "/stats/best/shooting,/stats/rim,/stats/best/passing,/stats/best/guarding,/stats/best/own-shot,/stats/best/finishing", "six posters, the rim opens its own page");
  ok(said[0] === "Shooting: Steph, still, at 38 46% from three. The average is 35%. Then Jamal Murray, Desmond Bane" && said[1].startsWith("Protecting the rim: Wemby scares shots away Teams try a fifth fewer shots at the rim."), "as on the picture he picked", said);
  ok(P[2].title === "Jokic, from center" && P[2].say === "9 assists a game." && P[2].men[1].name === "Luka Doncic" && P[2].men[2].name === "Josh Giddey" && P[4].say === "18 points a game without one." && P[5].title === "Giannis makes 72% there", "the other posters", said);
  ok(postersOf(d, null, at).length === 5, "no poster for the rim without its page");
  const K: Skill[] = ["shooting", "passing", "guarding", "own", "finishing"], T = Object.fromEntries(K.map((x) => [x, text(renderSkill(d, x, at))])) as Record<Skill, string>;
  for (const x of K) ok(!/undefined|NaN|null|\{|\}|—|–/.test(T[x]) && (renderSkill(d, x, at).match(/class="(?:ld|sr)/g) ?? []).length >= 5, `${x}: five men, no holes, no dashes`, T[x]);
  ok(T.shooting.includes("At 38, Steph") && T.shooting.includes("37% of his makes come without a pass. The average is 15%.") && T.shooting.includes("He is 7th by our numbers.") && T.shooting.includes("Jokic, then SGA"), "the shooters' page", T.shooting);
  ok(T.passing.includes("8 assists a game, 5 last season") && T.passing.includes("Josh Giddey’s passes lead to the most points 22 points a game"), "the passers' page", T.passing);
  for (const x of K) for (const q of NOTES[x]) ok(q.who.length && q.who.every(([, day]) => /^2026-1[0-2]-\d\d$/.test(day)) && !/["“”—–]/.test(q.title + q.say) && q.say.length <= 130, "a note has a name and a day, no quote", q.man);

  for (const m of ["Nikola Jokic", "Luka Doncic", "Toumani Camara", "Kris Dunn"]) for (const q of [...NOTES.passing, ...NOTES.guarding].filter((x) => x.man === m)) ok(![q.say, q.short ?? ""].some((l) => q.who.some(([p]) => l.startsWith(p))), "the argument comes before the expert’s name", q.say);

  const later = new Date("2027-02-20T20:26:00Z"), moved: BestAt = { ...d, lists: { ...d.lists, shooting: d.lists.shooting.map((m) => ({ ...m, abbr: "BOS" })) } }; // an old line leaves, and so does one about his last team
  ok(text(renderSkill(d, "shooting", later)).includes("Stephen Curry makes 46% of his threes") && !text(renderSkill(d, "shooting", later)).includes(ADDED.shooting!.person) && text(renderSkill(moved, "shooting", at)).includes("Duncan Robinson makes 40% of his threes"), "the rule's own words when a line is too old or he was traded");
  { const l = d.lists.finishing, t = text(renderSkill({ ...d, lists: { ...d.lists, finishing: [l[1], l[0], ...l.slice(2)] } }, "finishing", at)); ok(t.includes("Giannis Antetokounmpo makes 72%") && !t.includes("nobody adds more"), "words that only fit the man on top leave when he isn’t", t); }
  const old = new Date("2027-06-01T12:00:00Z"); ok(renderSkill(d, "guarding", old) === "" && skillHtml(d, "guarding", old) === null && postersOf(d, rim, old).length === 5 && !postersOf(d, rim, old).some((p) => p.label === "Guarding the ball"), "nobody is named for guarding on old takes");
  ok((await bestPage(env, "own-shot", at)).status === 200 && (await bestPage(env, "dunking", at)).status === 404 && (await bestPage(env, "", at)).status === 200 && await readBestAt(env, new Date("2027-11-20T15:00:00Z")) === null, "the addresses, and never last season's list");
  ok(bestTile(d, starOf)[0].picture.includes("player-163") && !bestTile(null, starOf).length && d.v === BEST_V, "its tile is the best shooter");

  const w = process.argv.indexOf("--html"); if (w > 0) { fs.mkdirSync(process.argv[w + 1], { recursive: true }); const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`;
    for (const [f, r] of [["best", bestHtml(d, rim, at)], ...K.map((x) => [`best-${x}`, skillHtml(d, x, at)!] as const)] as const) fs.writeFileSync(`${process.argv[w + 1]}/${f}.html`, (await r.text()).replaceAll(FONT_PATH, font)); }
  console.log(`bestat: ${n} checks ${bad ? `, ${bad} FAILED` : "passed"}`); if (bad) process.exit(1);
})();
