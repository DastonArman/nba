/** What is said about each star on his real numbers of Dec 31 2026: every number filled in, true, short, the expert's reason first, and that an entry leaves by itself. `--html DIR` draws the pages. */
import * as fs from "node:fs";
import { INSIDE } from "../src/app";
import { visitorRoutes } from "../src/visitor";
import { FONT_PATH, fontFile } from "../src/font";
import { hasPoster } from "../src/playerart";
import { matesOf } from "../src/pairs";
import { page } from "../src/ui";
import { numberOf, starHolds, starOf, type StarIn } from "../src/starwhy";
import { STARS } from "../src/starwhy.data";
import { starHtml, starPoster, STAR_CSS } from "../src/starwhypage";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const F = JSON.parse(fs.readFileSync("scripts/fixtures/starwhy-dec31.json", "utf8")), now = new Date("2026-12-31T23:00:00Z");
const T: Record<number, StarIn> = Object.fromEntries(F.men.map((m: any) => [m.pid, { ...m, mates: matesOf(F as any, m.espn, m.team), here: [...F.men.filter((x: any) => x.team === m.team).map((x: any) => x.pid), 310, 504, 517], typical: (k: string) => F.typical[k] ?? null }]));

for (const [pid, e] of Object.entries(STARS)) {
  const t = T[+pid], who = t?.name ?? pid; if (!t) { ok(false, `${pid}: has real numbers`); continue; }
  const w = starOf(t, now), all = [e.title, e.say, e.verdict, e.ask, ...e.rows.flatMap((r) => [r.title, r.text]), ...e.said.flatMap((s) => [s.why, s.text])], words = all.join(" "), fails = (c?: string) => c?.split(" ").filter((x) => !starHolds(x, t)).map((x) => `${x} is ${numberOf(x.split(/[<>]=/)[0], t)}`);
  if (!w || w.rows.length !== e.rows.length) { ok(false, `${who}: true on Dec 31`, { team: [e.team, t.team], if: fails(e.if), rows: e.rows.map((r) => fails(r.if)) }); continue; }
  const shown = [w.title, w.say, w.verdict, ...w.rows.flatMap((r) => [r.title, r.text]), JSON.stringify(w.nums?.rows ?? "")].join(" ");
  ok(!/[{}]|undefined|NaN|null/.test(shown.replace(/\{"|"\}/g, "")), `${who}: every number filled in`, shown);
  ok(!/[—–]| - |  |\bbecause\b|\beFG|\b(hot|hotter|cold|cool\w*|due|on fire|streaky|slump\w*|momentum)\b/i.test(words), `${who}: how we write`, words);
  ok(!/#\d|\d%/.test([e.title, e.say, e.verdict, ...e.rows.flatMap((r) => [r.title, r.text])].join(" ")), `${who}: no number of ours typed in`);
  ok(w.title.length <= 56 && w.say.length <= 115 && w.verdict.length <= 85 && w.ask.length <= 38 && w.rows.every((r) => r.title.length <= 48 && r.text.length <= 125), `${who}: short enough`, [w.title.length, w.say.length, w.verdict.length, w.ask.length, w.rows.map((r) => [r.title.length, r.text.length])]);
  // his words, Dec 31 2026: "Nobody care Joe Shmoe said whatever, they want to know the reasoning why"
  ok(w.said.length >= 2 && new Set(w.said.map((s) => s.name)).size === w.said.length && w.said.every((s) => !s.why.includes(s.name.split(" ").pop()!) && s.why.length <= 50 && s.text.length >= 50 && s.text.length <= 135), `${who}: two experts, the reason first`, w.said.map((s) => [s.name, s.why.length, s.text.length]));
  ok(/\d/.test(w.rows.map((r) => r.text).join("")), `${who}: a number in the reasons`); ok(hasPoster(t.pid), `${who}: is drawn`);
  ok(w.sources.every((s) => s.day >= "2026-12-01" && /^\d{4}-\d\d-\d\d$/.test(s.day)), `${who}: who said it and when`);
  // room to spare: a small move of any number keeps the poster (the Jazz lost theirs the first evening)
  const tight = [e.if, ...e.rows.map((r) => r.if)].flatMap((c) => (c ?? "").split(" ").filter(Boolean)).filter((x) => { const m = /^(.+?)(<=|>=)([\d.]+)$/.exec(x)!, v = numberOf(m[1], t)!, room = Math.abs(v - +m[3]); return room < (m[1].startsWith("p.") ? 2 : v > 40 ? 2 : v * 0.05) && !m[1].endsWith("-"); }); ok(!tight.length, `${who}: room to spare`, tight.map((x) => `${x} is ${numberOf(x.split(/[<>]=/)[0], t)}`));
}
// it leaves by itself
const f = T[113], r = T[244];
ok(!starOf({ ...f, team: "2" }, now), "gone when he is traded"); ok(!starOf({ ...r, here: r.here.filter((p) => p !== 233) }, now) && !starOf({ ...r, mates: [] }, now), "gone when Luka has left");
ok(!starOf({ ...f, now: { ...f.now!, s: { ...f.now!.s, ast: [4, 70] } } }, now), "gone when the title isn't true anymore"); ok(!starOf(f, new Date("2027-03-01T12:00:00Z")), "gone when the takes are old");
ok(!starOf({ ...f, now: null }, now), "nothing before he has numbers"); ok(INSIDE.test("/player/5041939/why") && !INSIDE.test("/player/5041939/whyy"), "opens without a reload");

const at = process.argv.indexOf("--html");
(async () => {
  { const u = "https://dastonarman.com/player/5041939/why", x = await visitorRoutes(new Request(u), { STATS: null, DB: null } as any, { waitUntil() {} } as any, new URL(u)); ok(/how he is doing/i.test(await x!.text()), "a friend may open it too, and a star with nothing to say leads on"); }
  if (at > 0) {
    const dir = process.argv[at + 1]; fs.mkdirSync(dir + FONT_PATH.replace(/\/[^/]*$/, ""), { recursive: true }); fs.writeFileSync(dir + FONT_PATH, Buffer.from(await fontFile().arrayBuffer()));
    const got = Object.keys(STARS).flatMap((p) => { const w = starOf(T[+p], now); return w ? [w] : []; }), all = process.argv.includes("--all");
    fs.writeFileSync(`${dir}/starposters.html`, await page("Posters", got.map(starPoster).join(""), { css: STAR_CSS }).text());
    for (const w of all ? got : got.filter((x) => [113, 516, 244].includes(x.pid))) fs.writeFileSync(`${dir}/star-${w.name.split(" ").pop()!.toLowerCase()}.html`, await starHtml(w).text());
  }
  console.log(`${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
})();
