/** A game's page before tip (src/gamebefore.ts), on the 15 real games of Dec 29 and 30 2026 and on every pair of teams that night: the headline, the picture, and which reasons are given. No network. Run: npm run test:gamebefore */
import { previewRow } from "../src/links";
import * as fs from "fs";
import { beforeTip, behind, facesOf, headOf, lineup, perGame, pick, place, reasonsOf, type Tonight } from "../src/gamebefore";
import { looks } from "../src/playerart";
import { chanceOf } from "../src/winchance";
let n = 0, bad = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, got); } };
/** season totals of each team's nine most used men, from the stats database on Dec 31 2026 */
const COLS = "team|pid|name|gp|min|oreb|dreb|stl|fta|tpa|ast|off|def".split("|"), MEN = perGame(fs.readFileSync("scripts/fixtures/team-men-dec30.txt", "utf8").trim().split("\n").map((l) => Object.fromEntries(l.split("|").map((v, i) => [COLS[i], i === 2 ? v : +v]))));
const F = JSON.parse(fs.readFileSync("scripts/fixtures/before-dec30.json", "utf8")), side = (a: string) => ({ ...F.teams.find((t: any) => t.abbr === a), color: "#000", score: 0, record: "16-16" });
const game = (away: string, home: string) => ({ away: side(away), home: side(home), state: "pre", period: 0, clock: "", players: [], teams: null }) as any;
const text = (h: string) => h.replace(/<template>.*?<\/template>/gs, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const real = (away: string, home: string, more: Partial<Tonight> = {}) => { const x = F.games.find((q: any) => q.away === away && q.home === home); return { g: game(away, home), t: { margin: x.margin, b2b: x.b2b, asks: x.asks, pids: F.pids, stars: F.stars, best: F.best, now: F.now, men: MEN, ...more } as Tonight }; };
const head = (a: string, h: string, more = {}) => { const { g, t } = real(a, h, more); return headOf(g, t); }, says = (a: string, h: string, more = {}) => { const { g, t } = real(a, h, more); return pick(g, t).map((x) => `${x.head}: ${x.rows.map((r) => r.say).join("; ")}`); };

// ---- the headline ----
ok(head("BOS", "CHI") === "The Celtics are big favorites", "a clear game", head("BOS", "CHI"));
ok(head("HOU", "GS") === "A coin flip, with five stars out", "both teams' stars counted together", head("HOU", "GS"));
ok(head("PHI", "PHX") === "The Suns are slight favorites, with two 76ers stars out", "whose stars, when they are the other team's", head("PHI", "PHX"));
ok(head("NO", "DET") === "The Pistons should win, even with Cade out" && head("PHI", "SAC") === "The 76ers should win, even with two of their stars out", "the favorite's own", [head("NO", "DET"), head("PHI", "SAC")]);
ok(head("BOS", "CHI", { margin: null }) === "" && head("BOS", "CHI", { margin: null, said: "Boston should win." }) === "Boston should win.", "no chance yet: the written read's first sentence, or nothing");

// ---- the picture ----
{ const { g, t } = real("PHI", "SAC"), h = beforeTip(g, t), s = text(h); ok(/70% to win 30% to win/.test(s), "visitor left, home right", s); ok(/Maxey Embiid ankle LeBron back JB/.test(s), "names in the order of the faces, with what is wrong", s); ok(/Sabonis LaVine/.test(s) && !facesOf(g, "home", t)[0].star, "a team without stars shows its two best");
  ok((h.match(/class="gone"/g) ?? []).length === 2, "who is out is gray"); }
{ const { g, t } = real("HOU", "GS"), s = text(beforeTip(g, t)); ok(/Sengun may play, hand/.test(s) && /AD trade pending/.test(s) && /In doubt for the Rockets: Tari \(thigh\)\. Also out for the Warriors: Melton \(knee\)\./.test(s), "in doubt, traded, and the others who are missing", s); }
{ const { g, t } = real("BOS", "CHI", { stars: null }); ok(facesOf(g, "away", t).length === 0 && /81% to win/.test(text(beforeTip(g, t))), "an old star list: nobody is shown as playing, the chance stays"); }

// his words, Dec 30 2026: "the % chance to win doesn't look represented in the size of the color background in the poster"
{ const wide = (a: string, h: string, more = {}) => { const { g, t } = real(a, h, more); return [...beforeTip(g, t).matchAll(/class="bback" style="width:(\d+)%/g)].map((m) => +m[1]).join(); }; ok(wide("BOS", "CHI") === "81,19" && wide("PHI", "SAC") === "70,30" && wide("BOS", "CHI", { margin: null }) === "50,50", "each color is as wide as the chance, halves when there is none", [wide("BOS", "CHI"), wide("PHI", "SAC")]); }

// his words, Dec 30 2026: "some teams should be more equal between the 2-3 players and not one guy blocked"
{ const stand = (a: string) => lineup(facesOf(game(a, "BOS"), "away", real("BOS", "CHI").t)).map((x) => `${x.man.name.split(" ").pop()}${x.big ? "" : "-"}`).join(" ");
  const want: Record<string, string> = { BOS: "White- Tatum George-", PHI: "Maxey Embiid James Brown", HOU: "Durant Sengun VanVleet-", NY: "Towns Brunson Anunoby-", MIA: "Antetokounmpo Adebayo", MIN: "Edwards Ball-", SA: "Fox- Wembanyama Castle- Harper-", SAC: "Sabonis LaVine" };
  for (const [t, w] of Object.entries(want)) ok(stand(t) === w, `who stands beside whom: ${t}`, stand(t));
}

// his words, Dec 30 2026: "The way the players face; it's not clear on bulls Celtics poster who is on which team even" (picked: own color, stacked)
{ const men = (a: string) => facesOf(game(a, "BOS"), "away", real("BOS", "CHI").t), rows = (a: string, pct: number) => place(men(a), 3.54 * pct).map((x) => x.row).join("");
  for (const t of F.teams) for (let pct = 13; pct <= 87; pct++) { const wide = 3.54 * pct, l = place(men(t.abbr), wide);
    if (l.length !== Math.max(1, men(t.abbr).length)) ok(false, `everyone is in the picture: ${t.abbr} at ${pct}%`, l.length);
    for (const [i, x] of l.entries()) { const r = x.size * 0.29, y = l[i + 1]; if (men(t.abbr).length && (x.x - r < 0 || x.x + r > wide)) ok(false, `no head past the edge of his own color: ${t.abbr} at ${pct}%`, x); if (y && y.row === x.row && y.x - x.x < (x.size + y.size) * 0.29) ok(false, `no head behind another: ${t.abbr} at ${pct}%`, [x.size, y.size]); } }
  ok(rows("CHI", 19) === "01" && rows("CHI", 31) === "00" && rows("PHI", 50) === "0000" && rows("PHI", 26) === "0011" && rows("GS", 26) === "001", "a narrow side stacks its stars", [rows("CHI", 19), rows("CHI", 31), rows("PHI", 50), rows("PHI", 26), rows("GS", 26)]);
  // everyone in the picture ends up looking at the other team, and stands inside his own team's color
  for (const x of F.games) { const { g, t } = real(x.away, x.home), h = beforeTip(g, t), [, a, b] = h.slice(h.indexOf('class="bpic"')).split('class="bback"'); for (const [part, s, want] of [[a, "away", "right"], [b.split('class="bnm"')[0], "home", "left"]] as const) { const got = [...part.matchAll(/--f:(-?1)".*?\/f\/player-(\d+)-/gs)].map((m) => ({ pid: +m[2], to: (looks(+m[2]) === "right") === (m[1] === "1") ? "right" : "left" })), ids = facesOf(g, s, t).map((m) => m.pid); ok(got.length > 0 && got.every((m) => m.to === want && ids.includes(m.pid)), `${s} looks at the other team on its own color: ${x.away} at ${x.home}`, got); } } }

// his ask, Dec 30 2026: "When you tap in a player name or their photo outline, can that open up their player page?"
for (const x of F.games) { const { g, t } = real(x.away, x.home), h = beforeTip(g, t), men = [...facesOf(g, "away", t), ...facesOf(g, "home", t)], n = (re: RegExp) => [...h.matchAll(re)].map((m) => m[1]).sort().join(), want = men.map((m) => String(m.espn)).sort().join(); ok(want && n(/class="bman" href="\/player\/(\d+)"/g) === want && n(/class="bn1"><a href="\/player\/(\d+)"/g) === want, `every face and every name opens his page: ${x.away} at ${x.home}`, want); }
{ const { g, t } = real("PHI", "SAC", { tap: (who, label) => `<u>${who}:${label}</u>` }); ok(/<a href="\/player\/3059318"><span class="x">Embiid<\/span><\/a> <u>398:<small>ankle<\/small><\/u>/.test(beforeTip(g, t)), "the injury beside his name still opens his injury"); }
{ const { g, t } = real("PHI", "SAC"), bare = Object.fromEntries(Object.entries(t.stars!).map(([k, l]) => [k, l.map(({ espn, ...m }) => m)])); ok(!/\/player\/(undefined|")/.test(beforeTip(g, { ...t, stars: bare })), "a list saved before the ids were kept makes no broken link"); }

// ---- the reasons ----
for (const x of F.games) { const { g, t } = real(x.away, x.home); for (const r of pick(g, t).flatMap((y) => y.rows)) if (/are the better team$/.test(r.say)) ok(+String(r.num).replace(/\D/g, "") <= 15, `nobody is "the better team" beside a place in the lower half: ${x.away} at ${x.home}`, r); }
ok(says("PHI", "SAC").join().includes("Kings are the weaker team"), "a #24 against a #30", says("PHI", "SAC"));
ok(says("BOS", "CHI").join() === "Why the Celtics should win: Celtics should score plenty; Celtics should shut them down; Celtics should get second chances", "Celtics at Bulls", says("BOS", "CHI"));
ok(/^What decides it: Whether Sengun plays; Podz and Brandon Williams step up without Steph; Amen leads without KD; Warriors are the rested team$/.test(says("HOU", "GS")[0]), "Rockets at Warriors", says("HOU", "GS"));
{ const { g, t } = real("HOU", "GS"), u = reasonsOf(g, t).find((x) => /without Steph/.test(x.say))!.under; ok(u === "Together, in the last 3 games without him. Usually 29", "only the last three weeks are read, so never \"the 3 games he missed\": he had missed more", u); }
{ const { g, t } = real("HOU", "GS"), r = reasonsOf(g, t), doubt = r.find((x) => x.k === "doubt")!; ok(doubt.under === "Rockets are 57% to win with him, 47% without" && doubt.man!.of === "away", "a star in doubt, both ways, in his own colors", doubt); ok(!r.some((x) => x.side === "away" && x.k === "offense"), "the season's best offense is no reason with Durant and VanVleet out"); }
ok(says("NY", "UTAH").length === 2 && says("NY", "UTAH")[1].startsWith("The Jazz’s best chance") && says("SA", "MEM")[1].startsWith("The Grizzlies’ best chance"), "the other team's best chance", says("NY", "UTAH"));
{ const { g, t } = real("NO", "DET"), out = JSON.parse(JSON.stringify(F.now)); out.teams.find((x: any) => x.abbr === "NO").men = []; ok(!pick(g, { ...t, now: out }).flatMap((x) => x.rows).some((r) => /without MPJ/.test(r.say)), "a question the news has overtaken is no reason"); }
{ const { g, t } = real("BOS", "CHI"), h = beforeTip(g, t, previewRow(g.id, "Full preview")); ok(!/Do the Celtics win the offensive glass\?/.test(h) && /at rebounding their own misses/.test(h) && /preview">Full preview</.test(h), "a question that is a reason is said once, its card says why, and the written preview is on a page of its own"); ok(!/12\.3|margin/i.test(h.replace(/<svg.*?<\/svg>|style="[^"]*"/gs, "")), "never the expected margin"); }

// ---- the faces beside a team's reason (his words, Dec 30 2026, on the empty jersey: "that generic image sucks to see imo") ----
for (const x of F.games) {
  const { g, t } = real(x.away, x.home), at = `${x.away} at ${x.home}`, h = beforeTip(g, t), rows = h.slice(h.indexOf('class="sec"')).replace(/<template>.*?<\/template>/gs, "").split("hr rr").slice(1).map((q) => [...q.matchAll(/\/f\/player-(\d+)/g)].map((m) => +m[1])), all = pick(g, t).flatMap((y) => y.rows);
  ok(rows.length === all.length && rows.every((l) => l.length === 1 || l.length === 2), `a face or two beside every reason, never a jersey: ${at}`, rows);
  const own = rows.filter((l, i) => all[i].man && l.length === 1).map(String), alone = [...new Set(own), ...rows.filter((l, i) => !all[i].man && l.length === 1).map(String)], pairs = rows.filter((l) => l.length === 2).map((l) => [...l].sort().join());
  ok(new Set(alone).size === alone.length && new Set(pairs).size === pairs.length, `a man of a team's reason stands alone nowhere else, and no two stand side by side twice: ${at}`, rows);
  const gone = new Set(F.now.teams.flatMap((q: any) => q.men).filter((m: any) => m.avail !== "probable").map((m: any) => m.pid)); ok(all.every((r, i) => r.man || rows[i].every((p) => !gone.has(p) && MEN[g[r.of ?? r.side].id].some((m) => m.pid === p))), `only men of that team who should play: ${at}`, rows);
}
{ const { g, t } = real("NY", "UTAH"), b = pick(g, t).flatMap((x) => x.rows).filter((r) => !r.man).map((r) => behind(r, g, t)!); ok(b[0].alone && b[0].why === "Most defensive rebounds a game for the Knicks: Karl-Anthony Towns (10.3) and Josh Hart (6.0).", "a third of it is his: he stands alone, and the card says why", b); }
{ const { g, t } = real("PHI", "SAC"), r = reasonsOf(g, t).find((x) => x.k === "better")!; ok(r.say === "Kings are the weaker team" && MEN[g.home.id].some((m) => m.pid === behind(r, g, t)!.pids[0]), "a row about the weaker team shows its own men", r); }
{ const { g, t } = real("BOS", "CHI"); ok(!/undefined|null/.test(beforeTip(g, { ...t, men: null })), "no averages: the page still stands"); }
{ const { g, t } = real("HOU", "GS"), r = reasonsOf(g, t).find((x) => x.say.startsWith("Podz and"))!; ok(r.man!.pids.length === 2, "two men named, two faces", r); }

// ---- every pair of teams that night, at six chances to win ----
for (const a of F.teams) for (const b of F.teams) if (a !== b) for (const margin of [-15, -7, -1, 1, 7, 15]) {
  const g = game(a.abbr, b.abbr), t = { margin, b2b: { home: margin > 0, away: false }, asks: [], pids: {}, stars: F.stars, best: F.best, now: F.now } as Tonight, c = chanceOf(margin, g)!, p = pick(g, t), h = beforeTip(g, t), all = p.flatMap((x) => x.rows), at = `${a.abbr} at ${b.abbr} ${margin}`;
  if (/undefined|NaN|null/.test(h) || all.length > 5 || all.some((r) => typeof r.num === "number" && (r.num < 1 || r.num > 30)) || all.some((r) => !r.unit !== (r.num === undefined))) ok(false, `no holes: ${at}`, text(h));
  if (Math.max(c.home, c.away) >= 56 && p[0]?.head.startsWith("Why") && p[0].rows.some((r) => r.side !== (margin > 0 ? "home" : "away"))) ok(false, `a favorite's reasons are its own: ${at}`, p);
  for (const r of all) if (r.k === "offense" || r.k === "defense") { const it = +/#(\d+)/.exec(r.under)![1]; if (r.num! >= it) ok(false, `better beats worse: ${at}`, r); }
}
ok(F.games.every((x: any) => { const { g, t } = real(x.away, x.home); return reasonsOf(g, t).every((r) => r.more.length > 0 && !r.more.some((m) => m.includes("?"))); }), "a card never asks its own title again (Rockets at Warriors, Dec 30: \"Podz and Brandon Williams step up without Steph\", then \"Do Podz and Brandon Williams step up without Steph?\")");
ok(beforeTip(game("BOS", "CHI"), { margin: null, b2b: null, asks: null, pids: {}, stars: null, best: [], now: null }) === "", "nothing known: nothing made up");
console.log(bad ? `${bad} of ${n} FAILED` : `${n}/${n} passed`); process.exit(bad ? 1 : 0);
