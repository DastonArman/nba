/** The season awards (src/awards.ts): reading ESPN's list, prices as chances, days in order, what each row says, and a graph whose words stay apart. Real prices of 2026-27. Run: npm run test:awards. `--html <folder>` also draws the pages. */
import * as fs from "fs";
import { awardHtml, awardList, awardPage, awardsLate, awardTick, buildAwards, chances, lineColors, parseFutures, readAwards, saveAwards, type Awards } from "../src/awards";
import { headline, verdict, whyCoach, whyMan } from "../src/awardsay";
import { SEED, SEED_FROM } from "../src/awardseed";
import { FONT_PATH, fontFile } from "../src/font";
import { apart, onWhite } from "../src/gameline";
import { awardsHtml, statsHtml } from "../src/statspage";
import { implied } from "../src/titleodds";
import { visitorRoutes } from "../src/visitor";
import { allNbaHtml, allStarsHtml, teamPosters } from "../src/awardteams";
import { teamsNow } from "./awardteams-world";
import { awardsNow, awardWorld } from "./award-world";
let fails = 0, n = 0; const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const market = (name: string, odds: string) => ({ name, displayName: name, futures: [{ provider: { name: "DraftKings" }, books: odds.split(" ").map((x) => { const [id, value] = x.split(":"); return { athlete: { $ref: `http://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/2027/athletes/${id}?lang=en&region=us` }, value }; }) }] });
const whole = (k: string) => SEED.find((s) => s.award === k && s.day === "2026-12-18")!.odds;
const text = (h: string) => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ""), at = (s: string) => new Date(s);
const SAID = [
  "Running away with it: Wemby is running away with MVP. He averages 31.9 points and 12.6 rebounds a game, and is #1 in the league in EPM.",
  "Real race: Acuff leads a three-way race for Rookie of the Year. He averages 25 points and 7.2 assists a game.",
  "Almost decided: Wemby has Defensive Player almost locked up. He averages 3.6 blocks a game, and is #1 in the league in Def. EPM.",
  "Real race: Davion Mitchell leads Barnes for Most Improved. He averages 14.8 points and 8.6 assists a game, up from 9.3 and 6.5 last season.",
  "Real race: Holiday leads a three-way race for Sixth Man. He averages 13.7 points and 4.6 assists a game.",
  "Wide open: Coach of the Year is wide open, and Iisalo leads. The Grizzlies went from #23 to #2 on offense and #27 to #4 on defense since last season.",
  "Wide open: Clutch Player is wide open, and Luka leads. ",
];
(async () => {
  // the list as ESPN sent it on Dec 29: five awards, with the title and the conferences among them
  const items = [market("NBA - Winner", "1:+200 2:-110"), market("NBA - Regular Season MVP", whole("MVP")), market("NBA Finals MVP", "5104157:+200 3945274:+300"), market("NBA - Rookie of the Year", whole("ROY")), market("NBA - Most Improved Player", whole("MIP")), market("NBA - 6th Man of the Year", whole("6MOY")), market("NBA - Coach of the Year", "5277133:+250 866:+600 2613479:+750 3024:+900 2487822:+1000 6749:+1100")];
  const got = parseFutures({ items }); ok([...got.keys()].join() === "MVP,ROY,MIP,6MOY,COY" && got.get("MVP")!["5104157"] === "-275", "the awards, not the title or the Finals MVP", [...got.keys()]);
  ok(parseFutures({ items: [market("MVP", "1:OFF 2:x")] }).size === 0 && parseFutures(null).size === 0 && parseFutures({ items: [market("MVP", "1:-400 2:-400 3:-400")] }).size === 0, "prices that can't be right are left out");
  const c = chances(got.get("MVP")!, true), sum = [...c.values()].reduce((a, b) => a + b, 0); ok(Math.abs(sum - 1) < 1e-6 && Math.round(100 * c.get("5104157")!) === 70, "a whole list adds up to 100%", sum);
  const few = Object.fromEntries(whole("MVP").split(" ").slice(0, 5).map((x) => x.split(":"))), f = chances(few, false); ok(Math.abs(f.get("5104157")! - c.get("5104157")!) < 0.01 && [...f.values()].reduce((a, b) => a + b, 0) < 1, "an article's five favorites give the same chances as the whole list, within a point");
  ok(SEED.every((s) => SEED_FROM[s.day] && s.odds.split(" ").every((x) => /^\d+:[+-]\d{3,6}$/.test(x) && implied(x.split(":")[1]) !== null)) && new Set(SEED.map((s) => s.day + s.award)).size === SEED.length, "every day collected by hand has a source and real prices");

  const w = awardWorld(), now = at("2026-12-29T08:00:00Z"); ok((await readAwards(w.env, now)) === null, "nothing saved, nothing shown");
  ok(!(await statsHtml(null, null).text()).includes("/stats/awards") && (await awardsHtml(null).text()).includes("No award odds yet"), "then the Stats tab has no tile for them, and their page says so");
  ok((await awardTick(w.env, at("2026-12-29T08:03:00Z"))) === false && (await awardTick(w.env, at("2026-12-29T08:07:00Z"))) === true && (await awardTick(w.env, at("2026-12-29T08:17:00Z"))) === false && (await awardTick(w.env, at("2026-12-29T09:07:00Z"))) === true, "worked out at once, then hourly");
  const a = (await readAwards(w.env, now))!, race = (x: Awards, k: string) => x.races.find((r) => r.key === k)!;
  ok(a.races.map((r) => r.men[0].name).join() === "Victor Wembanyama,Darius Acuff Jr.,Victor Wembanyama,Davion Mitchell,Jrue Holiday,Tuomas Iisalo,Luka Doncic", "each award's favorite", a.races.map((r) => r.men[0].name));
  ok(race(a, "MVP").days[0] === "2026-10-13" && race(a, "MVP").days.join() === [...race(a, "MVP").days].sort().join() && a.races.every((r) => r.men.every((m) => m.pts.every(([i, v]) => r.days[i] && v >= 0 && v <= 1))), "days in order, chances between 0 and 1");
  ok(race(a, "COY").men[0].team === "29" && !race(a, "COY").men[0].page && race(a, "MVP").men[0].team === "24", "teams come from the stats database, a coach has no page");
  ok((await awardsLate(w.env, now)) === null, "no alarm before the Mac has ever sent one");

  // the Mac's first day
  ok(typeof (await saveAwards(w.env, { at: "2026-12-29T07:59:00Z", espn: { items: [] } }, now)) === "string" && typeof (await saveAwards(w.env, { at: "2024-01-01", espn: { items } }, now)) === "string" && typeof (await saveAwards(w.env, null, now)) === "string", "an empty or undated day is refused");
  const s = await saveAwards(w.env, { at: "2026-12-29T07:59:00Z", espn: { items } }, now) as any; ok(s.day === "2026-12-29" && s.awards.length === 5, "a day is saved under New York's date", s);
  const b = (await readAwards(w.env, now))!; ok(race(b, "MVP").days.at(-1) === "2026-12-29" && Math.round(100 * race(b, "MVP").men[0].now!) === 70 && race(b, "COY").days.at(-1) === "2026-12-29" && race(b, "MVP").days.filter((d) => d === "2026-12-29").length === 1, "it is on the page at once, over the one typed in for the same day");
  ok(race(b, "CLUTCH").days.at(-1) === "2026-12-23" && race(b, "DPOY").men[0].now! > 0.8, "a race the book has taken down keeps its last day");
  await saveAwards(w.env, { at: "2026-12-29T08:30:00Z", espn: { items } }, at("2026-12-29T09:00:00Z")); ok((w.kb.prepare("SELECT COUNT(*) n FROM award_odds").get() as any).n === 5, "the same day twice is one day");
  ok((await awardsLate(w.env, at("2027-01-01T09:00:00Z"))) === 3 && (await awardsLate(w.env, at("2027-06-10T09:00:00Z"))) === null, "missed days are noticed, but not once the awards are given out");
  ok((await readAwards(w.env, at("2027-08-20T09:00:00Z"))) === null && (await buildAwards(w.env, at("2027-08-20T09:00:00Z"))).races.length === 0, "a new season starts empty");

  // what it says
  const list = text(awardList(b)); ok(list.match(/<a class="pc/g)?.length === 7 && list.includes("from US betting odds, Dec 29.") && list.includes('href="/award/mvp"') && list.includes("70%") && list.includes("<b>Victor Wembanyama</b>"), "seven posters, the day, a way in");
  ok(!/\bOct\b|\bAug\b/.test(list), "no October in the list (his words)"); ok((list.match(/<br>Dec 23</g) ?? []).length === 1, "only a race with older odds says its day");
  ok(!/undefined|NaN|null/.test(list), "no holes");
  const words = (x: Awards) => x.races.map((r) => `${verdict(r)}: ${headline(r)}. ${r.why}`), W = words(b); ok(W.join("\n") === SAID.join("\n"), "each race in words, on real odds", W);
  { const n = await awardsNow(), one = (k: string) => headline(race(n, k)); ok(one("ROY") === "Acuff is pulling away for Rookie of the Year" && one("MIP") === "Davion Mitchell came from nowhere to lead Most Improved", "a favorite whose lead grew, and one nobody had in October", n.races.map((r) => `${verdict(r)}: ${headline(r)}`)); }
  ok(b.races.every((r) => !list.includes(r.men[1].name)), "no rivals on the posters: they are a tap away");
  { const R = (...now: number[]) => ({ key: "MVP", days: ["2026-12-01", "2026-12-29"], men: now.map((n, i) => ({ id: String(i), pid: null, name: ["Luka Doncic", "Jayson Tatum", "Cooper Flagg", "Jalen Brunson"][i], team: "13", nick: "", page: true, pts: [[0, n], [1, n]] as [number, number][], now: n })) });
    ok(headline(R(0.44, 0.42)) === "Luka and Tatum are neck and neck for MVP" && headline(R(0.45, 0.3)) === "Luka leads Tatum for MVP" && headline(R(0.55, 0.2)) === "Luka is the clear favorite for MVP" && headline(R(0.9)) === "Luka has MVP almost locked up" && verdict(R(0.12, 0.11, 0.1)) === "Wide open", "two men level, one ahead, one alone", [headline(R(0.44, 0.42)), headline(R(0.45, 0.3)), headline(R(0.55, 0.2)), headline(R(0.9))]);
    ok(whyMan("MIP", { s: { pts: [12, 40], reb: [4, 50], ast: [2, 20] } }, { s: { pts: [14, 50], reb: [4, 50], ast: [2, 20] } }) === "He averages 12 points and 4 rebounds a game." && whyMan("MVP", undefined, undefined) === "" && whyCoach({ name: "Rockets", off: 9, def: 8, was: { off: 7, def: 10 } }) === "The Rockets are #9 on offense and #8 on defense.", "never 'up from' a number that was higher, and nothing without a season"); }
  { const { why: _, ...old } = race(b, "MVP"); ok(!/undefined|class="dy">/.test(text(await awardHtml(b, old).text())), "a row saved before there was a why still draws"); }
  { const x = awardWorld(); x.stats.exec("DROP TABLE season_marks; DROP TABLE team_marks"); const e = console.error, q = console.warn; console.error = console.warn = () => {}; const z = await buildAwards(x.env, now); console.error = e; console.warn = q; ok(z.races.length === 7 && z.races.every((r) => r.why === ""), "without the season numbers the odds still show"); }
  for (const r of b.races) {
    const h = text(await awardHtml(b, r).text()); ok(!/undefined|NaN|null|Infinity/.test(h) && h.includes("<svg viewBox") && h.includes('href="/stats/awards"'), `${r.key}: draws`);
    for (const svg of h.match(/<svg viewBox="0 0 \d+ 250"[\s\S]*?<\/svg>/g) ?? []) { const W = +/0 0 (\d+)/.exec(svg)![1], ends = [...svg.matchAll(/class="e" x="([\d.]+)" y="([\d.]+)"/g)].map((m) => [+m[1], +m[2]]); ok(ends.length > 0 && ends.every(([x, y], i) => x < W && y > 0 && y < 250 && ends.every((e, j) => i === j || Math.abs(e[1] - y) >= 17.9)), `${r.key} at ${W}: the names beside the lines don't touch`, ends); }
  }
  ok(text(await awardHtml(b, race(b, "MIP")).text()).includes("Davion Mitchell") && /class="h"[^>]*>Jerome</.test(await awardHtml(b, race(b, "MIP")).text()), "someone who led and faded keeps a gray line with his name");
  const same = lineColors([{ team: "24" }, { team: "2" }, { team: "25" }, { team: "25" }]); ok(same.every((x, i) => onWhite(x) >= 4.5 && same.every((y, j) => i === j || apart(x, y) >= 80)), "teammates and black jerseys still get their own colors, dark enough to read", same);
  { // what a finger on the graph reads is what the list says, and a day nobody printed stays empty
    const r = race(b, "MIP"), d = JSON.parse(/data-race="([^"]*)"/.exec(await awardHtml(b, r).text())![1].replaceAll("&quot;", '"')); ok(d.days.length === r.days.length && d.at[0] === 0 && d.at.at(-1) === 1 && d.men.every((m: any) => m.p.length === r.days.length) && d.men[0].p.at(-1) === Math.round(1000 * r.men[0].now!), "a finger reads the days there are", d);
    ok(d.men.some((m: any) => m.p.includes("")) && !d.men.some((m: any) => m.p.includes(null)), "a day without a price is empty, never filled in"); }
  const one = await awardHtml(b, { ...race(b, "COY"), days: ["2026-12-29"], men: race(b, "COY").men.map((m) => ({ ...m, pts: [[0, m.now ?? 0]] })) }).text(); ok(!text(one).includes("<svg viewBox=\"0 0 280") && !text(one).includes("<span>Now</span>"), "one day has no graph");
  { // a whole season of days still draws, and stays small
    const long = JSON.parse(JSON.stringify(race(b, "MVP"))); long.days = Array.from({ length: 180 }, (_, i) => new Date(Date.UTC(2026, 9, 13 + i)).toISOString().slice(0, 10)); for (const m of long.men) m.pts = long.days.map((_: string, i: number) => [i, m.now ?? 0]); const h = text(await awardHtml(b, long).text()); ok([..."Oct,Dec,Jan,Feb,Mar".split(",")].every((m) => h.includes(`>${m}</text>`)) && h.length < 400_000, "months along the bottom, as many as fit", h.length); }

  const go = (p: string) => visitorRoutes(new Request("https://x.test" + p), w.env, { waitUntil() {} } as any, new URL("https://x.test" + p));
  const p = await awardPage(w.env, "6moy", now); ok(p.status === 200 && (await p.text()).includes(">Sixth Man</button><template><h3>Sixth Man</h3><p>The best player who doesn’t start games.") && (await awardPage(w.env, "nope", now)).status === 404, "an award's own page, and one that isn't there");
  ok((await go("/award/mvp")).status !== 302 && (await go("/award/nope")).status === 404, "a visitor can open one");
  { const h = await awardsHtml(b).text(), s = await statsHtml(null, null, b).text(); ok(h.includes("<h1>Awards</h1>") && h.includes('href="/award/mvp"') && h.includes('href="/stats"') && s.includes('class="tl" href="/stats/awards"') && !/7\d%/.test(text(s)), "the seven races are a page of their own, and the tile to it holds no numbers"); ok((await go("/stats/awards")).status === 200 && (await go("/stats/nope")).status !== 200, "a visitor can open it, and nothing else under Stats"); }
  const h = process.argv.indexOf("--html"); if (h > 0) {
    const dir = process.argv[h + 1], font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`, d = await awardsNow();
    fs.writeFileSync(`${dir}/awards.html`, (await awardsHtml(d, teamPosters(teamsNow(), new Date("2026-12-30T21:10:00Z"))).text()).replaceAll(FONT_PATH, font));
    fs.writeFileSync(`${dir}/allnba.html`, (await allNbaHtml(teamsNow()).text()).replaceAll(FONT_PATH, font)); fs.writeFileSync(`${dir}/allstars.html`, (await allStarsHtml(teamsNow()).text()).replaceAll(FONT_PATH, font));
    for (const [k, name] of [["MVP", "award"], ["MIP", "awardfaded"], ["COY", "awardcoach"], ...(process.argv[h + 2] ? [["ROY", "awardroy"], ["DPOY", "awarddpoy"], ["6MOY", "award6"], ["CLUTCH", "awardclutch"]] : [])]) fs.writeFileSync(`${dir}/${name}.html`, (await awardHtml(d, race(d, k)).text()).replaceAll(FONT_PATH, font));
  }
  console.log(fails ? `${fails} of ${n} failed` : `awards: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
