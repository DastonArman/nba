/** What injuries have cost each team, on every game of 2026-27 through Dec 30 2026 (scripts/fixtures/hurtseason-dec31.ts): who counts as missing and for whom, that the league adds up, and the words on the page. Add each team it gets wrong. Run: npm run test:hurtseason. */
import { costOf, dealtOf, idle } from "../src/hurtseason";
import { missedFaces, SEASON_JS, seasonView, signed } from "../src/hurtseasonview";
import type { RatedGame } from "../src/teamrating";
import { season } from "./fixtures/hurtseason-dec31";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const S = season(), T = S.cost.teams, t = (a: string) => T.find((x) => x.abbr === a)!, missed = (a: string, name: string) => t(a).men.find((m) => m.name === name)?.missed;
ok(T.length === 30 && T.slice(0, 5).map((x) => x.abbr).join() === "OKC,TOR,GS,MIN,DET", "the five hurt most", T.slice(0, 6).map((x) => [x.abbr, x.wins]));
ok(Math.abs(T.reduce((s, x) => s + x.wins, 0)) < 8 && T.every((x) => x.wins > -8 && x.wins < 4) && T.filter((x) => x.wins > 0).length >= 15, "next to the league's average: about as much lost as gained", T.reduce((s, x) => s + x.wins, 0));
ok(missed("OKC", "Chet Holmgren") === 30 && missed("DET", "Cade Cunningham") === 18 && missed("TOR", "Kawhi Leonard") === 30, "stars and the games they missed", [t("OKC").men, t("DET").men]);
ok(missed("GS", "Moses Moody") === 33 && !T.some((x) => x.abbr === "WSH" && x.men.some((m) => /Moody|Porzingis|Draymond/.test(m.name))), "traded before he played: his old team missed him, not his new one", t("WSH").men);
ok(missed("NO", "Trey Murphy III") === 9 && missed("BKN", "Trey Murphy III") === undefined || missed("BKN", "Trey Murphy III")! < 5, "a traded man counts for each team only while he was there", [t("NO").men, t("BKN").men]);
{ const w = t("GS").worst!, day = (d: number) => new Date(Date.parse(S.cost.first + "T12:00:00Z") + d * 86400_000).toISOString().slice(5, 10); ok(day(w.from) === "11-16" && day(w.to) === "11-29" && w.men[0].name === "Stephen Curry" && !t("DEN").worst, "the worst two weeks, only for a team that had one", [day(w.from), day(w.to), w.men]); }
ok(T.every((x) => x.run.every((r, i) => !i || r[0] > x.run[i - 1][0]) && Math.abs(x.run[x.run.length - 1][1] / 100 - x.wins) < 0.011), "the line ends where the bar says");
{ const g = S.games.filter((x) => x.home === "2" || x.away === "2").length; ok(t("BOS").run.length === g - 1, "the Cup final isn't counted", [t("BOS").run.length, g]); }
ok(costOf([], S.value, S.known, () => ({ espn: "", name: "" }), String) === null, "nothing before the first game");
{ const even: RatedGame[] = Array.from({ length: 12 }, (_, i) => ({ night: `2026-11-${10 + i}`, home: "1", away: "2", margin: 0, mins: { home: new Map([1, 2, 3, 4, 5].map((p) => [p, 30])), away: new Map([6, 7, 8, 9, 10].filter((p) => p !== 10 || i < 6).concat(11).map((p) => [p, 30])) } })); const c = costOf(even, () => 3, {}, (p) => ({ espn: String(p), name: `P${p}` }), (x) => x)!; ok(c.teams[0].abbr === "2" && c.teams[0].men[0].missed === 6 && c.teams[0].wins < 0 && c.teams[1].wins > 0, "one man out half the time costs his team, and the other gains", c.teams); }
ok(idle("Porzingis and the Wizards are working on and expected to finalize a contract buyout in the coming days") && idle("The Wizards will allow Green to remain away from the team") && !idle("Curry (knee) is out for Friday's game."), "not hurt, only gone");
{ const d = dealtOf([{ pid: 1, c: "Moody was traded by the Warriors to Washington as part of the deal", at: "2026-12-29T02:35Z" }, { pid: 2, c: "Dunn (trade pending) won't play Thursday", at: "2026-12-17T19:13Z" }], [{ id: "9", nick: "Warriors" }]); ok(d.get(1)?.from === "9" && d.get(1)?.night === "2026-12-28" && d.get(2) && !d.get(2)!.from, "when a deal was and who he left", [...d]); }
const clubs = new Map(S.clubs.map(([a, nick, id]: [string, string, string]) => [a, { nick, id }])), h = seasonView({ v: 1, at: "", season: "", ...S.cost }, clubs), text = h.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
ok((h.match(/class="hqb"/g) ?? []).length === 30 && /Thunder: 5\.6 wins lost Hurt the most of any team/.test(text) && /Who the Thunder have missed/.test(text.replace(/ +/g, " ")) && !/undefined|NaN|null|—|–|because of them/.test(text), "the words", text.slice(0, 600));
ok(signed(-0.04) === "0" && signed(-5.64) === "−5.6" && signed(2) === "+2.0" && /This starts once/.test(seasonView(null, clubs)), "signs, and a season that hasn't begun");
ok((missedFaces(t("DET"), "8").match(/href="\/player\//g) ?? []).length === 4 && /1[78] games/.test(missedFaces(t("DET"), "8")), "a face opens his page");
ok(!/\bLOST\b|\bWON\b|"DARK"/.test(SEASON_JS) && new Function(SEASON_JS), "the script is whole");
console.log(bad ? `${bad} of ${n} failed` : `hurtseason: ${n} checks passed`); process.exit(bad ? 1 : 0);
