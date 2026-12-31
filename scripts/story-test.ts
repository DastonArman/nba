/** Tests for the written explanations (src/gamestory.ts) on the saved real game, Utah at New York, Dec 23 2026. No network, no model. Run: npm run test:story */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { buildReport, REPORT_DDL } from "../src/gamereport";
import { gameText } from "../src/gamenotes";
import { buildStory, draftTrouble, finish, flowLines, pickClips, playerLines, readStory, readyAt, shadeOf, STORY_CAP_USD, STORY_DDL, storySchema, storyTick, writeStory, type Draft, type Notes } from "../src/gamestory";
import { lastNight, nightResults, plainKey, rankWords } from "../src/gamestoryview";
import { parsePlays, stints } from "../src/livewhy";
import { gamePage, nightPage, renderGame } from "../src/live";

let fails = 0, n = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { fails++; console.log("FAIL", m); } };
const inputs = JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), r = buildReport(inputs, 0), base = new Map<string, any>(inputs.base.players);
const st = stints(parsePlays(inputs.espn, r.home.id), 2880), shades: Notes["shades"] = new Map(); for (const p of r.players) { const s = shadeOf(r, p.id, st); if (s) shades.set(p.full, s); }
const clip = { id: "Q1", order: 0, who: "Will Hardy, coach", text: '"We wanted to attack the paint all night."', source: { name: "TalkBasket", date: "2026-12-24", url: null } };
const facts = `${gameText(r)}\n\n${playerLines(r, base, shades)}\n\n${flowLines(r, inputs.espn, st)}`, notes: Notes = { shades, clips: [clip], chars: 40, facts, text: `${facts}\n\n[Q1] ${clip.who}: ${clip.text} They had 61 paint points.` };
const good: Draft = { verdict: "New York fell apart when Towns sat, and Utah won the threes.", shade: "Karl-Anthony Towns",
  reasons: [{ head: "New York stops scoring when Towns sits.", text: "Towns finished even in 38 minutes of a 13-point loss.", used: [] }, { head: "Markkanen won the shooting.", text: "Markkanen made 7 of 12 threes. Coach Hardy said \"We wanted to attack the paint all night.\"", used: ["Q1"] }],
  players: [{ name: "Lauri Markkanen", effect: "helped", stat: "points", detail: "7 of 12 on threes" }, { name: "Jose Alvarado", effect: "hurt", stat: "plus-minus", detail: "In only 16 minutes" }], last: [{ head: "Mostly luck", text: "Markkanen making 7 of 12 will not last.", used: [] }] };
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)), broke = (f: (d: Draft) => void) => { const d = copy(good); f(d); return draftTrouble(d, notes, r); };
(async () => {
  const t = shades.get("Karl-Anthony Towns"); ok(t && /on the bench\. New York Knicks lost those 10 minutes by 13\./.test(t.caption), `Towns' bench minutes: ${t?.caption}`);
  ok(t && Math.abs(t.bands.reduce((s, b) => s + b.to - b.from, 0) / 60 - 10) < 1, "the shaded stretches add up to his bench minutes");
  { const cam = r.players.find((p) => p.full === "Cam Thomas")!, wrong = new Map(st).set(cam.id, [...st.get(cam.id)!, [2400, 2880] as [number, number]]); // ESPN never logged the change that sent him in: his stretches now match the box score, and once ran 9 minutes long
    ok(shades.has("Cam Thomas") && shadeOf(r, cam.id, wrong) === null, "a player whose stretches don't match his box score is never shaded"); }
  ok(/Karl-Anthony Towns: 38 minutes, 22 points .*Plus-minus 0; the other 10 minutes without him -13\./.test(notes.text), "his line says what happened without him");
  ok(!draftTrouble(good, notes, r).length, `a true draft passes: ${JSON.stringify(draftTrouble(good, notes, r))}`);
  ok(broke((d) => { d.reasons[0].text = "New York lost those minutes by 97."; }).length === 1, "an invented number is caught");
  ok(broke((d) => { d.reasons[1].text = "Markkanen made 10 of 18 shots."; }).some((b) => /Markkanen/.test(b.why)), "another player's line is caught");
  ok(broke((d) => { d.reasons[1].text = "Markkanen had 27 points."; }).length === 1, "another player's points are caught");
  ok(broke((d) => { d.reasons[1].text = 'Hardy said "We wanted to run them off the line."'; }).length === 1, "a made-up quote is caught");
  ok(broke((d) => { d.reasons[1].text = "They had no answer for Wembanyama inside."; }).length === 1, "a name from outside the notes is caught");
  ok(!broke((d) => { d.reasons[1].text = "They never solved the George-Markkanen pick-and-roll."; }).length && broke((d) => { d.reasons[1].text = "They never solved the Doncic-Markkanen pick-and-roll."; }).length > 0, "two players joined by a hyphen are two names, and both must be in the notes");
  ok(!broke((d) => { d.reasons[1].text = "Utah broke the tie on a George-assisted jumper."; }).length && broke((d) => { d.reasons[1].text = "Utah broke the tie on a Doncic-assisted jumper."; }).length > 0, "an ordinary word after the hyphen is not a name");
  ok(!broke((d) => { d.reasons[1].text = "Markkanen missed 5 of 12 threes."; }).length && broke((d) => { d.reasons[1].text = "Markkanen missed 7 of 12 threes."; }).length > 0, "misses are checked against the makes");
  ok(!broke((d) => { d.reasons[1].text = "The Knicks' defense never recovered."; d.players[0].detail = "Added 5 rebounds"; }).length, "a plural owner or a detail that opens with a verb is fine");
  ok(broke((d) => { d.reasons[1].text = "Utah had 61 paint points."; }).length === 1, "a number only heard in a clip is caught");
  ok(/First half shots\. UTAH: 8 of 20 on threes/.test(facts) && /Of Keyonte George's 17 assists, 7 were for threes/.test(facts) && /The bench scored 13 of 114\./.test(facts), "the notes say how each half was played, who set up what, and the bench");
  { const d = copy(good); d.reasons.push({ head: "Bad.", text: "They made 99 stops.", used: [] }); const s = finish(d, draftTrouble(d, notes, r), notes, r)!; ok(s.reasons.length === 2, "a reason that fails is left out"); ok(s.players[0].key === "30 pts" && s.players[1].key === "-20", "player numbers come from the box score"); ok(s.sources.length === 1, "only used sources are listed"); }
  { const hurt = (detail: string, stat = "assists") => { const d = copy(good); d.players[1] = { name: "Jose Alvarado", effect: "hurt", stat, detail }; const bad = draftTrouble(d, notes, r); return { bad: bad.some((b) => /what went wrong/.test(b.why)), p: finish(d, bad, notes, r)!.players[1] }; };
    const a = hurt("Set up teammates all night"), b = hurt("Set up teammates, but missed at the rim"); ok(a.bad && a.p.detail === "" && !b.bad && b.p.detail !== "", "a hurt line that reads like praise is left out"); ok(a.p.key === "-20" && hurt("Missed his shots", "shooting").p.key !== "-20", "a hurt player's big number shows the damage, not his assists"); }
  { const old = "New York's shooters would normally make 10 threes on those attempts."; ok(broke((d) => { d.last[0].text = old; }).some((b) => b.at === "last.0") && !broke((d) => { d.reasons[1].text = "Utah made more threes than usual."; }).length, "counting the shots that should have gone in is refused");
    const s = finish(good, [], notes, r)!; s.last = [{ head: "Mostly luck", text: old }, { head: "Likely to last", text: "The Towns problem." }]; const html = renderGame(r, "", s); ok(!html.includes("would normally make") && /Shooting luck:<\/b> [^<]*Adjusted for shooting luck/.test(html) && html.includes("The Towns problem."), "a story written before this shows the score instead of the count"); }
  ok(finish(good, [{ at: "verdict" }], notes, r) === null, "no page without a verdict that passed");
  { let calls = 0; const w = await writeStory(r, notes, async () => { calls++; const d = copy(good); if (calls === 1) d.verdict = "Utah won by 55."; return { data: d, usd: 0.01 }; }); ok(calls === 2 && w.usd === 0.02 && w.notes.length === 1, "one repair, both calls counted"); }
  { let calls = 0; const w = await writeStory(r, notes, async () => { calls++; const d = copy(good); d.reasons.push(copy(good.reasons[0]), { head: "Bad.", text: "They made 99 stops.", used: [] }); return { data: d, usd: 0.01 }; }); ok(calls === 1 && w.story.reasons.length === 3, "one bad line is left out without paying for a second call"); }
  { let calls = 0; await writeStory(r, notes, async () => { calls++; const d = copy(good); d.reasons.push(d.reasons[0]); return { data: d, usd: 0.01 }; }); ok(calls === 1, "no second call when nothing is wrong"); }
  ok(JSON.stringify(storySchema(["A B"])).includes('"enum":["A B"]'), "only players in the game can be named");
  // clips
  const seg = (item: number, idx: number, title: string, text: string) => ({ id: item * 100 + idx, item, idx, speaker: "X", text, show: "S", title, url: null, at: "2026-12-24T03:00", block: 0, probably: 0 });
  const real = "The Jazz went right at the Knicks. Markkanen and George kept finding shooters because Towns and Brunson could not get back, and Bailey closed it out for Utah over Bridges and Hart. ".repeat(8);
  const got = pickClips(r, [seg(1, 0, "Trade talk", "The Lakers want a center and the Celtics do not. ".repeat(30)), seg(2, 0, "Jazz beat Knicks", real), seg(3, 0, "Knicks money", "The Knicks and Brunson have a cap problem this summer that nobody can solve. ".repeat(20))], () => null);
  ok(got.length === 1 && got[0].segs[0].item === 2, "only talk about both teams is used");
  // page
  const story = finish(good, [], notes, r)!, html = renderGame(r, "", story);
  ok(/Why the Jazz won/.test(html) && html.includes("minutes of a 13-point loss") && /Who made the difference/.test(html) && html.indexOf("Utah Jazz</h3>") < html.indexOf("New York Knicks</h3>") && /class="gaps"/.test(html) && /opacity="\.09"/.test(html), "the page holds every part, winner first");
  ok(!html.includes("weren’t falling") && renderGame(r).includes("weren’t falling"), "without an explanation the page keeps its automatic reasons");
  ok(renderGame(r) === renderGame(r, "", null), "nothing else changes");
  const evil = copy(story); evil.verdict = "<img src=x>"; evil.reasons[0].text = "<script>1</script>"; ok(!/<img src=x|<script>1/.test(renderGame(r, "", evil)), "words are escaped");
  // storage
  const db = new DatabaseSync(":memory:"), stmt = (sql: string, a: any[] = []): any => ({ bind: (...b: any[]) => stmt(sql, b), first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }) });
  const env = { DB: { prepare: (s: string) => stmt(s) } } as any; for (const q of [...REPORT_DDL, STORY_DDL, "CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"]) db.exec(q);
  const set = (k: string, v: string) => db.prepare("INSERT OR REPLACE INTO jobs_settings VALUES (?,?)").run(k, v), row = () => db.prepare("SELECT * FROM game_stories").get() as any;
  db.prepare("INSERT INTO game_reports(event_id,v,status,night,home,away,saved_at,facts) VALUES (?,2,'ok',?,'NY','UTAH',0,?)").run(r.id, r.night, JSON.stringify(r));
  const now = new Date("2026-12-24T12:00:00Z"), ask = async () => ({ data: good, usd: 0.013 });
  ok((await storyTick(env, now, { ask })) === null && !row(), "off: nothing is written"); set("game_story", "preview");
  ok(readyAt("2026-12-23") === Date.parse("2026-12-24T10:45:00Z"), "ready the next morning"); ok((await storyTick(env, new Date("2026-12-24T09:00:00Z"), { ask })) === null && !row(), "not before the morning");
  good.reasons.push(copy(good.reasons[0])); ok(await buildStory(env, r.id, now, { ask, notes }), "written"); ok(row().status === "ok" && Math.abs(row().usd - 0.013) < 1e-9, "the real cost replaces the hold");
  ok((await readStory(env, r.id)) === null && (await readStory(env, r.id, true)) !== null, "preview shows only when asked for");
  ok(!/fell apart/.test(await nightResults(env, r.night)) && /fell apart/.test(await nightResults(env, r.night, true)), "the night's list follows the same switch"); set("game_story", "on"); ok((await readStory(env, r.id)) !== null, "on shows everyone");
  { const k = (key: string, side: "home" | "away" = "away") => { const x = plainKey({ id: "", side, effect: "helped", key, detail: "" }, r, "Jaren Jackson"); return [`${x.big} ${x.unit}`.trim(), x.line].filter(Boolean).join(" | "); };
    ok(k("+10") === "Jazz +10 | Outscored the Knicks by 10 while Jaren Jackson played." && k("-31", "home") === "Knicks \u221231 | The Jazz outscored them by 31 while Jaren Jackson played." && k("0") === "Jazz 0 | The score was even while Jaren Jackson played.", "a bare plus-minus says whose score it is and when");
    ok(plainKey({ id: "", side: "away", effect: "helped", key: "+18", detail: "" }, r, "Nickeil Alexander-Walker").big === "UTAH +18", "a long name gets the team's short code, so the row stays on one line on a phone");
    ok(["41 pts", "11 reb", "1 ast", "6 TO", "2 of 13", "4 of 9 3s", "9 of 10 FT"].map((x) => k(x)).join("; ") === "41 points; 11 rebounds; 1 assist; 6 turnovers; 2 of 13 shots; 4 of 9 threes; 9 of 10 free throws", "every other big number says what it counts"); }
  { const m = r.players.find((p) => p.full === "Lauri Markkanen")!, one = (stat: string, detail: string) => finish({ ...good, players: [{ name: m.full, effect: "helped", stat, detail }] }, [], notes, r)!.players[0].key;
    ok(one("assists", `Had ${m.ast} assists.`) === `${m.pts} pts` && one("points", `Scored ${m.pts} points.`) === `${m.fgm} of ${m.fga}` && one("points", "Hit the big shots.") === `${m.pts} pts`, "the big number never repeats the line beside it");
    ok(one("shooting", `Scored ${m.pts} on ${m.fgm}-of-${m.fga} shooting.`) !== `${m.fgm} of ${m.fga}`, "nor when the line writes it with hyphens (McDaniels, Dec 28 2026)");
    ok(rankWords("Boston ranks 8 of 30 in rebounds and 1 of 30 in threes. Tatum made 8 of 30 shots. It ranks 3rd of 30.") === "Boston ranks 8th of 30 in rebounds and 1st of 30 in threes. Tatum made 8 of 30 shots. It ranks 3rd of 30.", "a rank reads as a rank, and shots stay shots"); }
  { set("game_story", "preview"); const get = async (p: Promise<Response>) => (await p).text(), [shut, peek, night, list] = await Promise.all([get(gamePage(env, r.id)), get(gamePage(env, r.id, { peek: true })), get(nightPage(env, r.night, true)), lastNight(env, "2026-12-25", true)]);
    ok(!/Who made the difference/.test(shut) && /Why the Jazz won/.test(shut) && /Who made the difference/.test(peek) && peek.includes(`/api/live/game/${r.id}?story=1`), "the real page shows it in preview only when asked, and keeps asking on refresh");
    ok(night.includes(`/game/${r.id}?story=1`) && /<b>Jazz<\/b><strong>127</.test(night) && /class="gl"/.test(night) && /Wed, Dec 23/.test(list) && (await lastNight(env, "2026-12-25")) === "", "the night's page and the list under tonight's games"); set("game_story", "on"); }
  await buildStory(env, r.id, now, { notes, ask: async () => { throw Object.assign(new Error("x"), { usd: 0.02 }); } }); ok(row().status === "ok" && row().story && Math.abs(row().usd - 0.033) < 1e-9, "a failed rewrite keeps the story and counts its cost");
  db.prepare("UPDATE game_stories SET usd = ?").run(STORY_CAP_USD); let paid = 0; ok(!(await buildStory(env, r.id, now, { notes, ask: async () => { paid++; return { data: good, usd: 0.01 }; } })) && !paid, "the monthly cap stops every call");
  console.log(`${n - fails}/${n} passed`); if (fails) process.exit(1);
})();
