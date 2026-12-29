/** What players said on the News page (src/pquotes.ts): the words shown are the saved words, said by that player, and the line beside them holds nothing its sources don't. Quotes are real ones of Dec 23 to 27 2026. Run: npm run test:pquotes */
import { DatabaseSync } from "node:sqlite";
import { check, DDL, exact, fromArticle, gather, newNumbers, prompt, quotesTick, todaysQuotes, type Asked, type Said } from "../src/pquotes";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const d1 = (db: DatabaseSync): any => { const s = (q: string, b: any[] = []): any => ({ bind: (...x: any[]) => s(q, x), all: async () => ({ results: db.prepare(q).all(...b) }), first: async () => db.prepare(q).get(...b) ?? null, run: async () => ({ meta: { changes: Number(db.prepare(q).run(...b).changes) } }) }); return { prepare: (q: string) => s(q) }; };

/* the words */
const jok = "The level that I used to play, I think it was really high, and now it’s not there, but I think it’s still up there. I’m not that far away.";
ok(exact("The level that I used to play, I think it was really high, and now it's not there, but I think it's still up there.", [jok])?.includes("it’s not there"), "straight and curly quote marks are the same words, and the saved ones are shown");
ok(exact("The level that I used to play, I think it was really high, and now it's not there.", [jok]) === null, "cutting off his caveat is refused");
ok(exact("I think it's still up there.", [jok]) === null, "a quote that starts mid-sentence is refused");
ok(exact("It happens. I'm sad. But that's his choice.", ["It happens. I’m sad. But that’s his decision,"]) === null, "a changed word is refused");
ok(exact("It happens. I’m sad. But that’s his decision", ["It happens. I’m sad. But that’s his decision,"]) === "It happens. I’m sad. But that’s his decision.", "the comma before “he said” becomes a period");
ok(exact("I was scared. That first one left my hands and I was like, ‘Oh, that’s going in,’", ["I was scared. That first one left my hands and I was like, ‘Oh, that’s going in,’"])?.endsWith("that’s going in.’"), "also inside a quote in a quote");
ok(exact("My heart is with Nike and I love the shoes.", ["My heart is with Nike", "I love the shoes."]) === null, "two parts are never joined");
ok(exact(Array(40).fill("word").join(" "), [Array(40).fill("word").join(" ")]) === null, "a long one is refused");

/* articles */
const art = { title: "Knicks Notes: Slump, Reserves", body: "The loss was the Knicks' third in a row.\n\n&#8220;We have to make things more joyful for each other,&#8221; star point guard Jalen Brunson agreed. &#8220;We can't be stuck in our own ways. We can't be feeling sorry for ourselves when we're not playing the best that we could be.&#8221;\n\nNo quote here." };
const A = fromArticle(art); ok(A.length === 1 && A[0].parts.length === 2 && A[0].around.startsWith("The loss was") && A[0].around.includes("“We can't be stuck"), "a paragraph with a quote comes with the one before it", A);
// Dec 29 2026: his line said only "on declining a home-opener introduction", so a new quote read as two months old. What had just happened stood two paragraphs up.
const back = fromArticle({ title: "Northwest Notes: DiVincenzo", body: "Donte DiVincenzo played his first game in eight months on Christmas Day.\nIt came two months after the guard turned down a chance to be introduced during the home opener.\n“I wanted to just be out, be present with my guys,” DiVincenzo said.\nMara spoke next.\n“I was having breakfast with him yesterday,” Daigneault said." });
ok(back[0].around.includes("first game in eight months") && back[0].around.includes("home opener"), "what just happened comes along from two paragraphs up", back);
ok(back[1].around.startsWith("Mara spoke next.") && !back[1].around.includes("DiVincenzo"), "nothing from before another man's quote", back);

/* the check */
const players = new Map([["cooper flagg", "Cooper Flagg"], ["jalen brunson", "Jalen Brunson"], ["trey murphy", "Trey Murphy III"], ["josh hart", "Josh Hart"]]);
const S = (id: string, who: string | null, parts: string[], around: string, line: string | null = null): Said => ({ id, who, parts, title: "", around, game: line && "Dec 26: Dallas Mavericks 117, Phoenix Suns 109 (at Dallas Mavericks).", line, url: `https://x.test/${id}`, source: "TalkBasket" });
const a: Asked = { players, stories: ["Cooper Flagg has 41 points and 15 assists against the Suns"], said: [
  S("Q1", "Cooper Flagg", ["I think six turnovers is terrible."], "Flagg was asked about his night.", "after 41 points in a win over the Suns"),
  S("Q2", null, A[0].parts, A[0].around),
  S("Q3", "Trey Murphy III", ["Me and him, that’s really like a brother of mine. Blood wouldn’t even make us closer."], "Murphy hugged Herb Jones.", "after 27 points in a win over the Pelicans")] };
const pick = (used: string[], who: string, quote: string, about: string) => check({ picks: [{ used, who, quote, about }] }, a);
const six = "I think six turnovers is terrible.", joy = "We can't be feeling sorry for ourselves when we're not playing the best that we could be.";
ok(pick(["Q1", "S1"], "Cooper Flagg", six, "After 41 points and 15 assists against the Suns.").picks[0]?.about === "after 41 points and 15 assists against the Suns", "a good pick goes through, with a fact from a big story it cites");
ok(pick(["Q1"], "Cooper Flagg", six, "after 41 points and 15 assists against the Suns").picks[0]?.about === "after 41 points in a win over the Suns", "a number its sources don't hold: the code's own line stands in");
ok(pick(["Q1"], "Cooper Flagg", six, "on his turnovers against the Lakers").picks[0]?.about.endsWith("over the Suns"), "so does a team that isn't there");
ok(!pick(["Q1"], "Jalen Brunson", six, "on turnovers").picks.length, "the wrong player is refused");
ok(pick(["Q2"], "Jalen Brunson", joy, "on the Knicks’ third loss in a row").picks.length === 1, "an article quote needs its speaker named beside it");
ok(!pick(["Q2"], "Josh Hart", joy, "on the Knicks’ slump").picks.length, "a teammate who isn't in that paragraph is refused");
ok(!pick(["Q2"], "Mike Brown", joy, "on the Knicks’ slump").picks.length && !pick(["Q2"], "Jalen Brunson", joy, "on the Knicks’ fourth loss in a row").picks.length, "a coach, and a wrong count, are refused");
ok(check({ picks: Array(3).fill({ used: ["Q1"], who: "Cooper Flagg", quote: six, about: "on turnovers" }) }, a).picks.length === 1 && check({}, a).picks.length === 0, "one quote a player, and an empty answer is an empty day");
ok(newNumbers("after a 27-point loss", "lost by 27").length === 0 && newNumbers("his 3rd game", "the third game").length + newNumbers("eight months later", "8 months").length === 0 && newNumbers("in two weeks", "soon").join() === "two", "numbers as digits or words", newNumbers("his 3rd game", "the third game"));
ok(newNumbers("after the 76ers lost", "a loss").length === 0, "76ers is a name");
ok(prompt(a).includes("## ") && prompt(a).includes("S1 Cooper Flagg has 41"), "the notes");

/* the first morning, Dec 28 2026 */
const green = "I’ve never been a guy who let elephants stay in rooms. They’re too big. They take up too much space. So address the elephant in the room.";
ok(exact("They're too big. They take up too much space. So address the elephant in the room.", [green]) === null && exact(green, [green]) !== null, "a quote can't open on a “They” that the sentence before explains");
const again: Asked = { players, stories: [], teams: new Map([["Josh Hart", "New York Knicks"]]), shown: [{ text: "It’s tough looking at them on the other side, but you got to compete.", who: "Trey Murphy III", about: "", url: "", source: "" }], said: [
  S("Q1", null, ["I know that they wouldn’t let me hear the end of it if they would’ve got that win."], "“It’s one of those things where it’s tough looking at them on the other side,” Murphy said. “I know that they wouldn’t let me hear the end of it if they would’ve got that win.”"),
  S("Q2", null, ["I might be playing for free next year."], "“I might be playing for free next year,” Hart said."), S("Q3", "Trey Murphy III", ["I never want to play in that building again."], "")] };
const two = check({ picks: [{ used: ["Q1"], who: "Trey Murphy III", quote: "I know that they wouldn’t let me hear the end of it if they would’ve got that win.", about: "after beating his old team" }, { used: ["Q2"], who: "Josh Hart", quote: "I might be playing for free next year.", about: "on his future with the Knicks" }, { used: ["Q3"], who: "Trey Murphy III", quote: "I never want to play in that building again.", about: "on his return" }] }, again);
ok(two.picks.map((x) => x.who).join() === "Josh Hart,Trey Murphy III" && two.picks[0].about.endsWith("Knicks"), "an interview already shown is out, the same player on something new is in, and his own team needs no mention in the article", two);

/* a morning */
(async () => {
  const kb = new DatabaseSync(":memory:"), st = new DatabaseSync(":memory:"), now = new Date("2026-12-27T12:00:00Z");
  kb.exec(`CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE sources (id INTEGER, name TEXT); CREATE TABLE items (id INTEGER, source_id INTEGER, title TEXT, body TEXT, url TEXT, published_at TEXT); CREATE TABLE game_reports (event_id TEXT, status TEXT, facts TEXT); INSERT INTO sources VALUES (28,'Hoops Rumors'); ${DDL}`);
  st.exec("CREATE TABLE players (name TEXT, active INTEGER, team_espn_id TEXT); CREATE TABLE game_quotes (url TEXT, title TEXT, source TEXT, published TEXT, event_id TEXT, status TEXT, quotes TEXT, fetched_at TEXT); INSERT INTO players VALUES ('Cooper Flagg',1,'6'),('Jalen Brunson',1,'18'); CREATE TABLE teams (espn_id TEXT, name TEXT); INSERT INTO teams VALUES ('6','Dallas Mavericks'),('18','New York Knicks')");
  const side = (name: string, short: string, score: number) => ({ name, short, score });
  kb.prepare("INSERT INTO game_reports VALUES ('9','ok',?)").run(JSON.stringify({ night: "2026-12-26", home: side("Dallas Mavericks", "Mavericks", 117), away: side("Phoenix Suns", "Suns", 109), players: [{ full: "Cooper Flagg", side: "home", pts: 41 }] }));
  kb.prepare("INSERT INTO items VALUES (1,28,?,?,'https://www.hoopsrumors.com/a.html','2026-12-26T15:00:00Z')").run(art.title, art.body);
  const post = (url: string, got: string, q: object[]) => st.prepare("INSERT INTO game_quotes VALUES (?,?,?,?,?,?,?,?)").run(url, "Flagg on turnovers", "TalkBasket", "2026-12-27T08:30:00Z", "9", "ok", JSON.stringify(q), got);
  post("https://t.test/1", "2026-12-27T10:30:00Z", [{ speaker: "Cooper Flagg", role: "player", text: "I think six turnovers is terrible. … Real talk, I know better.", lead: "" }, { speaker: "Jason Kidd", role: "coach", text: "He was great tonight for all of us.", lead: "" }]);
  post("https://t.test/2", "2026-12-27T16:00:00Z", [{ speaker: "Jalen Brunson", role: "player", text: "This one came in after the run.", lead: "" }]);
  let calls = 0, reply: any = { picks: [{ used: ["Q2"], who: "Cooper Flagg", quote: six, about: "on his turnovers" }] };
  const env: any = { DB: d1(kb), STATS_DB: d1(st), AI: { run: async () => { calls++; return { choices: [{ message: { content: JSON.stringify(reply) }, finish_reason: "stop" }], usage: { prompt_tokens: 9000, completion_tokens: 900 } }; } } };
  const g = await gather(env, new Date("2026-12-26T12:00:00Z"), now, []);
  ok(g.said.length === 2 && g.said[0].who === null && g.said[1].parts.length === 2 && g.said[1].line === "after 41 points in a win over the Mavericks".replace("Mavericks", "Suns"), "players only, our joined parts cut apart, and what came in later waits for tomorrow", g.said);
  const tick = (t: Date) => quotesTick(env, async () => [], t), row = () => kb.prepare("SELECT * FROM quote_days").all() as any[];
  await tick(now); ok(!calls && !row().length, "off until it is switched on");
  kb.exec("INSERT INTO jobs_settings VALUES ('player_quotes','on')");
  await tick(new Date("2026-12-27T11:30:00Z")); ok(!calls, "not before 6:50 AM");
  await tick(now); await tick(now); const r = row()[0];
  ok(calls === 1 && r.status === "ok" && r.usd > 0.005 && r.usd < 0.02 && (await todaysQuotes(env, now))[0].text === six, "one call a morning, booked at its real cost", r);
  ok((await todaysQuotes(env, new Date("2026-12-28T08:00:00Z"))).length === 1 && !(await todaysQuotes(env, new Date("2026-12-29T14:00:00Z"))).length, "yesterday's stay until this morning's are in, never longer");
  kb.exec("DELETE FROM quote_days"); reply = { picks: [{ used: ["Q2"], who: "Cooper Flagg", quote: "Words he never said at all.", about: "on his turnovers" }] };
  const err = console.error; console.error = () => {}; await tick(now); await tick(new Date("2026-12-27T12:05:00Z")); await tick(new Date("2026-12-27T12:15:00Z")); await tick(new Date("2026-12-27T12:40:00Z")); console.error = err;
  ok(calls === 3 && row()[0].status === "failed" && !(await todaysQuotes(env, now)).length, "invented words show nothing, and two tries is the most", [calls, row()]);
  kb.exec("DELETE FROM quote_days; INSERT INTO quote_days (day,status,at,usd) VALUES ('2026-12-02','ok',0,1.29)"); await tick(now); ok(calls === 3, "the month's limit holds");
  kb.exec("DELETE FROM quote_days"); reply = { picks: [] }; await tick(now); ok(row()[0].status === "empty" && !(await todaysQuotes(env, now)).length, "a dull day shows none");
  console.log(fails ? `${fails} of ${n} failed` : `pquotes: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
