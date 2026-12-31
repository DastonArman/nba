/** What the Ask page offers before anyone types (src/askstart.ts), on the real games of Dec 28 2026. How it behaves under a thumb: npm run check:app and check:taps. */
import { askTaps, pastList } from "../src/askbox";
import { askFacts, EVERYONE, PLAIN, startFrom } from "../src/askstart";
import { askPage } from "../src/chatui";
import { askFixture } from "./ask-fixture";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x?: unknown) => { n++; if (!c) { bad++; console.log("FAIL", m, x ?? ""); } };
(async () => {
  const f = askFixture(), s = startFrom(f), q = (name: string) => s.names.find((x) => x.n === name)?.q ?? [];
  ok(s.day === "Tonight" && s.games.length === 4 && s.games[2].join() === "Warriors,Suns", "tonight's games, visitor first", s.games);
  ok(s.lastDay === "Last night" && s.last.includes("Rockets") && !s.last.includes("Warriors") && new Set(s.last).size === s.last.length, "a team that plays again tonight is listed once", s.last);
  ok(q("Rockets")[0] === "Why did the Rockets lose last night?" && q("Thunder")[0] === "Why did the Thunder win last night?", "who won and who lost is the saved score");
  for (const r of f.reports) for (const [a, b] of [[r.home, r.away], [r.away, r.home]]) { const t = f.teams.get(a.name.toLowerCase())!.nick; ok(q(t)[0] === `Why did the ${t} ${a.score > b.score ? "win" : "lose"} last night?`, `${t}'s result`, q(t)); }
  ok(q("Steph").join() === "When is Steph back?" && !q("Jokic").length, "only someone who is out is asked about coming back", q("Steph"));
  ok(!q("Luka").length, "a player in doubt without a game tonight gets no question about tonight");
  { const g = askFixture(); g.stars!.teams["7"][0].playing = "maybe"; ok(startFrom(g).names.find((x) => x.n === "Jokic")!.q?.[0] === "Is Jokic playing tonight?", "a player in doubt with a game tonight does"); }
  ok(s.ex[0] === "Why did the Rockets lose to the Thunder?" && s.ex[1] === "How do the Raptors play without Kawhi?" && s.ex.length === 3, "the examples are about the biggest surprise and the biggest absence", s.ex);
  const names = new Set(s.names.map((x) => x.n)); ok(names.size === s.names.length && [...s.stars, ...s.lastStars, ...s.last, ...s.games.flat()].every((x) => names.has(x)), "every name on the page is one it knows, once");
  ok(s.names.filter((x) => !x.p).length === 30 && s.names.find((x) => x.n === "Luka")!.c === s.names.find((x) => x.n === "Lakers")!.c, "thirty teams, and a player wears his team's color");
  ok(!s.names.some((x) => !x.p && /\b(?:new|city|state|los|golden)\b/.test(x.w)), "\"new\" and \"city\" don't mean a team");
  { const g = askFixture(); g.now = new Date("2026-12-29T15:00:00Z"); g.night = "2026-12-29"; g.games = []; const t = startFrom(g); ok(t.lastDay === "Sunday" && t.names.find((x) => x.n === "Rockets")!.q![0] === "Why did the Rockets lose on Sunday?" && !t.games.length && !t.stars.length, "two days later it says the day, and shows no games", [t.lastDay, t.names.find((x) => x.n === "Rockets")]); }
  { const g = askFixture(); g.reports = []; g.stars = null; g.news = []; g.games = []; g.players = []; const t = startFrom(g); ok(t.ex.join() === PLAIN.join() && !askTaps(t).includes("<h2>") && t.names.length === 30, "with nothing saved it is still a place to type"); }
  ok(EVERYONE.team.every((x) => x.includes("{n}")) && EVERYONE.man.every((x) => x.includes("{n}")), "every shared question has a name in it");

  const past = pastList([{ qid: 9, question: "Why did the rockets lose today" }, { qid: 8, question: "why did the Rockets lose today?" }, { qid: 7, question: "<b>x</b>" }]);
  ok(past.split("<a ").length === 3 && past.includes("/q/9") && !past.includes("/q/8") && past.includes("&lt;b&gt;"), "the same question asked twice is listed once", past);
  const me = { id: "daston", name: "D", team: "" }, open = { deeper_ok: true, haiku_ok: true }, html = await askPage(me, open, true, s).text(), shut = await askPage(me, { ...open, closed: "Paused right now." }, true, s).text(), bare = await askPage(me, open).text();
  ok(html.includes('data-n="Rockets"') && html.includes('id="go"') && !html.includes("Research<"), "the page has the names");
  ok(shut.includes("Paused right now.") && !shut.includes('data-n="Rockets"') && /id="go"[^>]*disabled/.test(shut), "closed, it says why and offers nothing to tap"); ok(bare.includes('id="q"') && !bare.includes("data-n="+'"R'), "no saved names: still a page");
  // the two key listeners on every page close a bubble and open what is behind a focused name (src/tapopen.ts, src/ui.ts), and never hear a text box
  const card = /^document\.addEventListener\("keydown",e=>\{if\((?:e\.key==="Escape"&&on|\(e\.key==="Enter"\|\|e\.key===" "\)&&e\.target\.matches\?\.\("span\[data-sheet\]"\)).*$/gm;
  ok(html.search(card) > 0 && !/keydown|enterkeyhint="send"/.test(html.replace(card, "")), "Enter starts a new line in both question boxes: only the button sends");
  const db = (v: unknown) => ({ DB: { prepare: () => ({ bind: () => ({ first: async () => (v ? { value: JSON.stringify(v) } : null) }) }) } }) as any, now = new Date("2026-12-28T20:00:00Z");
  ok(await askFacts(db({ at: +now - 60_000, ...s }), now) && !(await askFacts(db({ at: +now - 4 * 3600_000, ...s }), now)) && !(await askFacts(db(null), now)), "hours-old names are not called tonight's");
  console.log(bad ? `${bad} of ${n} failed` : `all ${n} ask checks passed`); process.exit(bad ? 1 : 0);
})();
