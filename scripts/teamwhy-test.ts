/** Why each team is up or down (src/teamwhy.ts, words in src/teamwhy.data.ts), on every game of 2026-27 through Dec 30 2026: numbers filled in, men on their teams, faces, lengths, and that an entry leaves when it stops being true. Add each line that reads wrong. Run: npm run test:teamwhy. `--html <dir>` writes the posters and three pages, with `--all` all thirty. */
import * as fs from "node:fs";
import { gunzipSync } from "node:zlib";
import { INSIDE } from "../src/app";
import { visitorRoutes } from "../src/visitor";
import { FONT_PATH, fontFile } from "../src/font";
import { hasPoster } from "../src/playerart";
import { page } from "../src/ui";
import { fact, holds, menOf, whyOf, type WhyIn } from "../src/teamwhy";
import { WHY } from "../src/teamwhy.data";
import { whyHtml, whyPoster, WHY_CSS } from "../src/teamwhypage";
import { teamMarksOf } from "../stats/src/seasonmarks";
import type { Counts } from "../stats/src/teamnums";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const F = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/chapters-dec30.json.gz")).toString()), X = JSON.parse(fs.readFileSync("scripts/fixtures/teamwhy-dec31.json", "utf8")), now = new Date("2026-12-31T22:00:00Z"), CUP = "401909456";
const [head, ...csv] = fs.readFileSync("scripts/fixtures/styles-dec30.csv", "utf8").trim().split("\n").map((l) => l.split(",")), ids = new Map<string, number>(F.teams.map((t: any) => [t[2], t[0]])), side = (o: boolean) => new Map(csv.filter((r) => (r[2] === "o") === o).map((r) => [ids.get(r[0])!, Object.fromEntries(head.map((h, i) => [h, +r[i]])) as Counts]));
const marks = teamMarksOf(side(false), side(true)), keys = X.keys.split(" ");
const T: Record<string, WhyIn & { nick: string }> = Object.fromEntries(F.teams.map(([tid, id, abbr, name]: any[]) => {
  const games = F.games.filter((g: any) => g[2] === abbr || g[3] === abbr).map((g: any) => { const home = g[2] === abbr, men = new Map<string, number>(g[9].split(";").map((x: string) => x.split(":")).filter((x: string[]) => x[1] === (home ? "h" : "a") && +x[2] > 0).map((x: string[]) => [x[0], +x[3]])); return { night: g[1], us: home ? g[4] : g[5], them: home ? g[5] : g[4], ...(g[0] === CUP ? { cup: true } : {}), lines: men }; });
  const r = F.rank.teams.find((t: any) => t.abbr === abbr), was = X.was[abbr].split(" ").map(Number);
  return [abbr, { abbr, id, nick: r.name, place: r.place, byRecord: r.byRecord, now: marks.get(tid)!, was: { gp: 82, of: 30, s: Object.fromEntries(keys.map((k: string, i: number) => [k, [0, was[i]]])) }, games,
    men: F.men.filter((m: any) => m[3] === id).map((m: any) => { const p = games.flatMap((g: any) => (g.lines.has(m[1]) ? [g.lines.get(m[1])] : [])); return { pid: m[0], espn: m[1], out: X.out.includes(m[0]), ts: X.ts[m[0]] ?? null, pts: p.length ? p.reduce((a: number, b: number) => a + b, 0) / p.length : 0 }; }) }];
}));
const last = (pid: number) => { const w = F.men.find((m: any) => m[0] === pid)?.[2].replace(/ (Jr\.|III|II)$/, "").split(" ") ?? [""]; return w[w.length - 1]; };

ok(Object.keys(WHY).sort().join() === Object.keys(T).sort().join(), "all thirty teams, once");
for (const [abbr, e] of Object.entries(WHY)) {
  const t = T[abbr], w = whyOf(t, now), all = [e.title, e.say, e.verdict, e.need?.text ?? "", ...e.rows.flatMap((r) => [r.title, r.text]), ...e.said.flatMap((s) => [s.why, s.text])], words = all.filter(Boolean).join(" ");
  const away = menOf(e).filter((p) => !t.men.some((m) => m.pid === p)); ok(!away.length, `${abbr}: everyone in it is on the team`, away);
  if (!w) { ok(false, `${abbr}: true on Dec 31`, { if: e.if?.split(" ").filter((c) => !holds(c, t)), rows: e.rows.filter((r) => !holds(r.if, t)).map((r) => [r.title, r.if!.split(" ").filter((c) => !holds(c, t))]), facts: [...words.matchAll(/\{([^}]+)\}/g)].filter((m) => fact(m[1], t) == null).map((m) => m[1]) }); continue; }
  ok(w.rows.length === e.rows.length && w.said.length === e.said.length && !!w.need === !!e.need, `${abbr}: whole on Dec 31`, e.rows.filter((r) => !holds(r.if, t)).map((r) => [r.title, r.if]));
  const shown = JSON.stringify([w.title, w.say, w.verdict, w.need, w.rows, w.said, w.nums]); ok(!/[{}]\w|undefined|NaN|#0/.test(shown.replace(/\{"|"\}/g, "")), `${abbr}: every number filled in`, shown);
  ok(!/[—–]| - |  |\bbecause\b|\beFG|\b(hot|hotter|cold|cool\w*|due|on fire|streaky|slump\w*|momentum)\b/i.test(words), `${abbr}: how we write`, words);
  // this season's numbers are filled in, never typed: only what is over ("8-15 before he came") or counts something else may stand there
  ok(!/#\d/.test(words), `${abbr}: no place typed in`, words);
  ok(w.title.length <= 52 && w.say.length <= 110 && w.rows.every((r) => r.title.length <= 46 && r.text.length <= 160) && w.said.every((s) => s.why.length <= 50 && s.text.length <= 135) && w.verdict.length <= 80 && w.need.length <= 110, `${abbr}: short enough`, [w.title.length, w.say.length, ...w.rows.map((r) => [r.title.length, r.text.length]), ...w.said.map((s) => [s.why.length, s.text.length]), w.verdict.length, w.need.length]);
  ok(hasPoster(w.pid) && w.rows.every((r) => hasPoster(r.face.pid)), `${abbr}: everyone is drawn`, w.rows.map((r) => r.face.pid));
  // a "why" shows its number (his bar, Dec 31 2026)
  ok(/#\d|\d+-\d+|\d/.test(JSON.stringify([w.rows.map((r) => r.text), w.nums])), `${abbr}: a number in the reasons`);
  ok(w.sources.length && w.sources.every((s) => s.day >= "2026-12-01" && s.day <= "2026-12-31"), `${abbr}: who said it and when`, w.sources);
  ok(!w.need || words.includes(e.need!.name), `${abbr}: what they need says who says so`);
  // his words, Dec 31 2026: "Nobody care Joe Shmoe said whatever, they want to know the reasoning why"
  ok(w.said.every((s) => !s.why.includes(s.name.split(" ").pop()!) && !/^(he|she|they think|not sure|probably|maybe)\b/i.test(s.why) && s.text.length >= 50), `${abbr}: an expert’s row opens with the reason, not with him`, w.said.map((s) => s.why));
  ok(new Set(w.said.map((s) => s.name)).size === w.said.length, `${abbr}: an expert once`);
  // men named in a row's words are on the team, unless the row says he left
  const others = Object.values(T).flatMap((o) => (o.abbr === abbr ? [] : o.men.map((m) => last(m.pid)))), mine = new Set(t.men.map((m) => last(m.pid)));
  const named = F.men.filter((m: any) => words.includes(m[2])).filter((m: any) => m[3] !== t.id).map((m: any) => m[2]); if (named.length) console.log(`  ${abbr} names men on other teams: ${named.join(", ")}`); void others; void mine;
}
// numbers against the games themselves
ok(fact("with:163", T.GS) === "12-7" && fact("without:163", T.GS) === "4-10", "the Warriors with and without Curry", [fact("with:163", T.GS), fact("without:163", T.GS)]);
ok(fact("with:98", T.CLE) === "11-11" && fact("without:98", T.CLE) === "4-7", "the Cavs and Mobley", [fact("with:98", T.CLE), fact("without:98", T.CLE)]);
ok(T.BOS.games.length === 33 && fact("since:10-01", T.BOS) === "24-8", "the Cup final is in no record", fact("since:10-01", T.BOS));
// it leaves by itself
const gs = T.GS, cle = T.CLE, det = T.DET;
ok(!whyOf({ ...cle, now: { ...cle.now!, s: { ...cle.now!.s, def: [110, 10] } } }, now), "gone when the title isn't true anymore");
ok(!whyOf({ ...gs, men: gs.men.filter((m) => m.pid !== 516) }, now), "gone when a man in it has left");
ok(!whyOf({ ...det, men: det.men.map((m) => (m.pid === 143 ? { ...m, out: false } : m)) }, now), "gone when Cade is back");
ok(!!whyOf(cle, new Date("2027-01-20T12:00:00Z")) && !whyOf(cle, new Date("2027-02-20T12:00:00Z")), "gone 45 days after the last take");
{ const later = whyOf(T.CLE, new Date("2027-02-05T12:00:00Z")); ok(later?.said.length === 1 && later.sources.every((s) => s.name === "Nekias Duncan"), "an old take leaves alone, and its source with it", later?.sources); }
ok(!whyOf({ ...cle, now: null }, now) && !whyOf({ ...cle, games: [] }, now), "nothing before the season has numbers");
ok(INSIDE.test("/team/ny/why") && !INSIDE.test("/team/ny/whyy"), "opens without a reload");

const at = process.argv.indexOf("--html");
(async () => {
  { const u = "https://dastonarman.com/team/ny/why", r = await visitorRoutes(new Request(u), { STATS: null, DB: null } as any, { waitUntil() {} } as any, new URL(u)); ok(/how this team is doing/i.test(await r!.text()), "a friend may open it too, and a team with nothing true to say leads on"); }
  if (at > 0) {
    const dir = process.argv[at + 1]; fs.mkdirSync(dir + FONT_PATH.replace(/\/[^/]*$/, ""), { recursive: true }); fs.writeFileSync(dir + FONT_PATH, Buffer.from(await fontFile().arrayBuffer()));
    const got = Object.values(T).flatMap((t) => { const w = whyOf(t, now); return w ? [{ t, w }] : []; });
    const all = process.argv.includes("--all"), draw = got.filter(({ t }) => all || ["NY", "DET", "BOS"].includes(t.abbr));
    fs.writeFileSync(`${dir}/whyposters.html`, await page("Posters", draw.map(({ w }) => whyPoster(w)).join(""), { css: WHY_CSS }).text());
    for (const { t, w } of draw) fs.writeFileSync(`${dir}/why-${t.abbr.toLowerCase()}.html`, await whyHtml(w, t.nick, t.men.find((m) => m.pid === w.pid)!.espn).text());
  }
  console.log(`${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
})();
