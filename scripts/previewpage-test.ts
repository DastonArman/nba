/** The full preview of a game (src/previewpage.ts) on the 15 real games of Dec 29 and 30 2026: who should win, why, the questions, who is out, and what is left once a game starts. No network. Run: npm run test:previewpage */
import * as fs from "fs";
import { because, missing, previewHtml, questions } from "../src/previewpage";
import { headOf, perGame, type Tonight } from "../src/gamebefore";
const COLS = "team|pid|name|gp|min|oreb|dreb|stl|fta|tpa|ast|off|def".split("|"), MEN = perGame(fs.readFileSync("scripts/fixtures/team-men-dec30.txt", "utf8").trim().split("\n").map((l) => Object.fromEntries(l.split("|").map((v, i) => [COLS[i], i === 2 ? v : +v]))));
const F = JSON.parse(fs.readFileSync("scripts/fixtures/before-dec30.json", "utf8")), side = (a: string) => ({ ...F.teams.find((t: any) => t.abbr === a), color: "#000", score: 0, record: "16-16" });
const game = (away: string, home: string) => ({ away: side(away), home: side(home), state: "pre", period: 0, clock: "", players: [], teams: null }) as any;
const text = (h: string) => h.replace(/<\/(?:p|h\d|b|small|div|span)>/g, " | ").replace(/<[^>]+>/g, "").replace(/(\| *)+/g, "| ").trim();
let n = 0, bad = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, got); } };
const real = (a: string, h: string, more: Partial<Tonight> = {}) => { const x = F.games.find((q: any) => q.away === a && q.home === h); return { g: game(a, h), t: { margin: x.margin, b2b: x.b2b, asks: x.asks, pids: F.pids, stars: F.stars, best: F.best, now: F.now, men: MEN, ...more } as Tonight }; };
const why = (a: string, h: string) => { const { g, t } = real(a, h); return because(g, t); }, asks = (a: string, h: string) => { const { g, t } = real(a, h); return questions(g, t).map((q) => q.title).join(" "); };
const READ = { v: 3, verdict: "The Thunder should win.", out: [], regulars: [], players: [], watch: [], takes: [{ speaker: "Nekias Duncan", show: "The Dunker Spot", episode: "x", date: "Dec 29", quote: "I don't think McCain does this for the rest of the year.", link: null }], stats_as_of: "2026-12-30" } as any;

for (const x of F.games) {
  const { g, t } = real(x.away, x.home), h = previewHtml(g, t, null, "tonight"), s = text(h), l = questions(g, t), who = `${x.away} at ${x.home}`;
  ok(l.length >= 2 && l.length <= 3, `${who}: two or three questions`, l.map((q) => q.title)); ok(/class="pd"/.test(h), `${who}: both stars on top`); ok(!/undefined|NaN|null|[–—]/.test(s), `${who}: nothing broken, no dashes`, s);
  ok(headOf(g, t).startsWith(s.match(/\| (The [^|]+?|A coin flip) \|/)?.[1] ?? "?"), `${who}: says who should win in the words of the game's page`, [headOf(g, t), s.slice(0, 120)]);
  const gone = new Set(F.now.teams.flatMap((q: any) => q.men.filter((m: any) => m.avail === "out").map((m: any) => m.pid))); ok(!l.some((q) => gone.has(q.pid)), `${who}: nobody who is out stands beside a question`, l);
  ok(l.every((q) => q.pid == null || MEN[g[q.side].id].some((m) => m.pid === q.pid)), `${who}: every face is on the team the question is about`, l); ok(because(g, t).split(/(?<=\.) /).length <= 4, `${who}: four sentences at most`, because(g, t));
}
ok(why("CHI", "ATL") === "They defend better and play at home.", "why, in one sentence", why("CHI", "ATL"));
ok(why("WSH", "TOR") === "They defend better and play at home. But with three key players out, their offense is no better than the Wizards’.", "what the absences do", why("WSH", "TOR"));
ok(why("PHI", "PHX") === "They play at home. The 76ers are without Embiid and LeBron.", "the other team's absences", why("PHI", "PHX"));
ok(/^The Rockets are better tonight, but the Warriors are at home, so it’s about even\./.test(why("HOU", "GS")) && /Sengun may not play either/.test(why("HOU", "GS")), "a coin flip between unequal teams says why, and that a star may sit", why("HOU", "GS"));
ok(asks("PHI", "SAC") === "Can the Kings force turnovers? Can the Kings get stops?" && asks("MIA", "DAL") === "Can Cooper Flagg keep this up? Do the Heat shoot enough threes? Can the Mavs keep up on offense?", "the questions", [asks("PHI", "SAC"), asks("MIA", "DAL")]);
{ const { g, t } = real("MIL", "OKC"), h = previewHtml(g, t, READ, "tonight"), s = text(h); ok(missing(g, t).map((m) => m.name).join() === "Chet Holmgren,Jalen Williams,Ajay Mitchell,Cason Wallace", "who is out, biggest first", missing(g, t)); ok(/keep this up\?.*McCain does this.*Nekias Duncan, The Dunker Spot, Dec 29.*Can the Bucks/.test(s), "a quote stands under the question it is about", s);
  const v = text(previewHtml(g, t, READ, "tonight", { bare: true })); ok(!/does this/.test(v) && /With what Nekias Duncan said/.test(v), "a visitor sees who said it, not the words", v); ok(/Numbers through Dec 30/.test(s), "how fresh");
  const after = text(previewHtml({ ...g, state: "post" }, { ...t, now: null }, READ, "Bucks at Thunder", { out: [{ pid: 362, name: "Chet Holmgren", side: "home", what: "knee", out: true, worth: 0 }] })); ok(/What we said before tip\. Bucks at Thunder/.test(after) && /What we asked/.test(after) && /The Thunder should win\./.test(after) && !/tonight/.test(after) && /Out for the Thunder \| Chet Holmgren \| knee/.test(after), "after the game: what was said, nothing about tonight", after); }
{ const { g, t } = real("BOS", "CHI", { margin: null, asks: null, now: null, stars: null, men: null }); ok(previewHtml(g, t, null, "tonight") === "", "nothing known: no page"); }
console.log(`${n - bad}/${n} passed`); if (bad) process.exit(1);
