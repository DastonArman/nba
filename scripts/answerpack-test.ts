import { askLine, keepPicked, pickAndWrite, PICK_MAX, spoken, withBackup } from "../src/answerwriter";
import { GROUPED } from "../src/answertheme";
// Offline tests for the pack answers: planning cleanup, research SQL on a small real SQLite database, and the quote check.
import { coverage, queryPositions } from "../src/kbtools";
import { chartFor, chartNote, chartSvg } from "../src/answerchart";
import { causes, sortsNoise, staleOf, tally } from "../src/answercover";
import { noLabels, stamp } from "../src/answerstamp";
import { checkDraft, evidenceFor, noCase, oldNumbers, partsOf, refuse, reopen, quoted } from "../src/answercheck";
import { injuryFull, injuryLine, lastGames, nextGame, nowNote, parseStandings } from "../src/answernow";
import { DatabaseSync } from "node:sqlite";
import { teamFor, cleanPlan, planFallback, teamsIn, peopleIn } from "../src/answerplan";
import { markFilter, readMarks } from "../src/answerrun";
import { fixNames, unmarkedRuns } from "../src/answerguard";
import { skillOf, hurtLately, teamTable, replyNews, injuryNews, inShort, passageBlock, pickBriefs, buildAnswerPack, changedMinds, viewsOverTime, packHeader, passageTitle, personKey, ratingsFrom, resolveSubject, sound, stretches, tierOf, type AnswerPack } from "../src/answerpack";
import { hurtIn, injuryExtras } from "../src/injuries";
import { ageOn, factLine, factNotes, LOTTERY, plainRanks } from "../src/answerfacts";
import { byTheme, themeOf } from "../src/answertheme";
import { guardAnswer, locate, parseVerdicts, quotesIn, sentencesOf } from "../src/answerguard";
import { packSystem } from "../src/answerstyle";

let fails = 0, n = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { fails++; console.error("FAIL", m, x); } };

// planning
ok(teamsIn("Why are the Cavs and Blazers bad?").join() === "Portland Trail Blazers,Cleveland Cavaliers", "nicknames", teamsIn("Why are the Cavs and Blazers bad?"));
ok(teamFor("Best big men defenders this season?", "Rockets") === null && teamFor("What did I miss in the US this week?", "Rockets") === null && teamFor("What do we need at the deadline?", "Rockets") === "Rockets" && teamFor("How is my team doing?", "Rockets") === "Rockets" && teamFor("How are we doing?", null) === null, "the asker's team counts only when they mean it");
ok(["What do we know about the Edwards injury?", "How worried should we be about Brunson?", "Tell us the best rookies"].every((q) => teamFor(q, "Rockets") === null), "a general we is not the asker's team");
ok(planFallback("Give me top 10 list of players this year only").kind === "rank", "fallback rank");
ok(planFallback("Why is the Cavs defense so bad?").teams[0] === "Cleveland Cavaliers", "fallback team");
ok(cleanPlan({ kind: "nope", queries: [], days: 9999 }, "hello there").kind === "other", "bad kind"); ok(cleanPlan({ days: 9999 }, "in the last months").days === 120, "days capped");
const jk = cleanPlan({ kind: "checkin", topic: "insider", players: ["Nikola Jokic"], teams: ["Denver Nuggets"], focus: ["jokic", "legs"], days: 30, queries: ["a b"] }, "What is wrong with Jokic");
ok(jk.topic === "iq" && jk.days === 0 && !jk.teams.length && jk.focus.join() === "legs", "check-in covers the season and how he plays", jk); ok(cleanPlan({ kind: "catchup", days: 30 }, "What did I miss last month?").days === 30, "named window kept");
// [12] marks come out, whole or in pieces, and point at the right passage
const mk = { passages: [{ seg: 7, text: "Hello there. He is quick off the dribble now. Bye." }, { seg: 8, text: "x" }] } as unknown as AnswerPack, rm = readMarks("He looks quick off the dribble. [1] Fine [1, 2]. In [2026] he won.", mk);
ok(rm.text === "He looks quick off the dribble. Fine. In [2026] he won." && [...rm.cited.keys()].join() === "7,8" && rm.cited.get(7)!.includes("quick off"), "marks read", rm);
let seen = ""; const mf = markFilter((d) => (seen += d)); for (const c of "Good. [1][12] Next [a] one [3") mf.push(c); mf.end(); ok(seen === "Good. Next [a] one [3", "marks filtered while streaming", seen);
ok(unmarkedRuns('He said that he was being double teamed every time he touches the ball. "he was being double teamed every time he touches the ball"', new Map([[1, "he was being double teamed every time he touches the ball"]])).length === 1, "unquoted runs counted once");
const fx = (x: string) => fixNames(x, ["Sam Vecenie", "Nate Duncan", "Nekias Duncan", "Zach Lowe"], "sam vecenie nate duncan tim lowe is here");
ok(fx("Nick Vecenie said. But Vecenie and Tim Lowe. Nick Duncan. Then Lowe left.") === "Sam Vecenie said. But Vecenie and Tim Lowe. Nick Duncan. Then Lowe left.", "wrong first names fixed, real people left alone", fx("Nick Vecenie said. But Vecenie and Tim Lowe. Nick Duncan. Then Lowe left."));
// ratings: transcripts say "Steve Jones", the ratings say "Steve Jones Jr."
const R = ratingsFrom([{ person: "Steve Jones Jr.", strength: "iq", rating: "Gold" }, { person: "Nate Duncan", strength: "trade_cap", rating: "Gold" }, { person: "Tim Legler", strength: "analytics", rating: "Average" }]);
ok(tierOf(R, "Steve Jones", "iq").tier === 3, "Jr. matches"); ok(tierOf(R, "Nate Duncan", "iq").tier === 1, "gold elsewhere is not gold here"); ok(tierOf(R, "Tim Legler", "analytics").tier === 0, "average is average"); ok(personKey("Coach Daniel (Daniel Li)") === "daniel li", "label noise");
// stretches cover the season with no gap
const st = stretches("2026-10-20", new Date("2026-12-22T12:00:00Z")); ok(st.length === 4 && st.every((b, i) => i === 0 || b.from === st[i - 1].to) && st[3].from === "2026-12-08", "stretches", st);
ok(stretches("2026-10-20", new Date("2026-10-28T00:00:00Z")).length === 1, "early season");

// research on a small database
const db = new DatabaseSync(":memory:");
db.exec(`CREATE TABLE sources(id INTEGER PRIMARY KEY,name TEXT);CREATE TABLE items(id INTEGER PRIMARY KEY,source_id,title,url,published_at,ep_status);CREATE TABLE segments(id INTEGER PRIMARY KEY,item_id,idx,start_s,speaker,probably DEFAULT 0,kind DEFAULT 'analysis',text);
CREATE TABLE passages(id INTEGER PRIMARY KEY,seg_id,item_id,off,text);CREATE VIRTUAL TABLE passages_fts USING fts5(text,content='passages',content_rowid='id');
CREATE TABLE positions(id INTEGER PRIMARY KEY,item_id,variant,speaker,holder,holder_kind,attributed_source,facet,polarity,polarity_basis,centrality,speech_act,word_count,summary,said_at,status);CREATE TABLE position_entities(position_id,entity,role);CREATE TABLE position_quotes(position_id,segment_id,quote,role);CREATE TABLE source_ratings(person,strength,rating);
INSERT INTO sources VALUES(1,'Test Pod (audio)');INSERT INTO source_ratings VALUES('Gold Guy','iq','Gold');`);
const add = (id: number, d: string, sp: string, text: string, pol: string, ent = "ziggy marlow", facet = "player_eval", sum = "sum") => {
  db.prepare("INSERT INTO items VALUES(?,1,?,?,?,'live')").run(id, `Ep ${id}`, `https://x.test/${id}`, d); db.prepare("INSERT INTO segments(id,item_id,idx,start_s,speaker,text) VALUES(?,?,1,30,?,?)").run(id, id, sp, text);
  db.prepare("INSERT INTO passages VALUES(?,?,?,0,?)").run(id, id, id, text); db.prepare("INSERT INTO passages_fts(rowid,text) VALUES(?,?)").run(id, text);
  db.prepare("INSERT INTO positions VALUES(?,?,'main',?,NULL,'speaker',NULL,?,?,'firm','segment','genuine',50,?,?,'ok')").run(id, id, sp, facet, pol, sum, d); db.prepare("INSERT INTO position_entities VALUES(?,?,'primary')").run(id, ent); db.prepare("INSERT INTO position_quotes VALUES(?,?,?,'thesis')").run(id, id, text.slice(0, 40));
};
add(1, "2026-10-28", "Gold Guy", "Ziggy Marlow is flying to start the year and nobody can stay in front of him.", "positive");
add(2, "2026-11-20", "Pod Host", "Marlow has cratered since the point guard went down, he is shooting 34 percent.", "negative");
add(3, "2026-12-15", "Gold Guy", "I was wrong early, Marlow is not a starter on a good team, but the last week was great.", "negative");
add(4, "2026-12-18", "Pod Host", "Marlow is back. Twenty seven last night and the lift is back in the jumper.", "positive");
const deps = { qk: async (s: string, b: unknown[] = []) => db.prepare(s).all(...(b as any[])) as any[], qs: null, visible: "i.ep_status = 'live'", search: async () => [{ seg: 4, quote: "Marlow is back." }], stats: async () => ({ error: "none" }), now: new Date("2026-12-22T12:00:00Z") };
const plan = cleanPlan({ kind: "checkin", topic: "iq", players: ["Marlow"], queries: ["marlow slump", "marlow lately"], focus: ["jumper"] }, "How has Marlow been?");
const main = async () => {
  const pack = await buildAnswerPack(plan, deps);
  ok(pack.subjects[0]?.entity === "ziggy marlow", "last name resolves", pack.subjects); ok(pack.subjects[0]?.turns === 4 && pack.subjects[0]?.turns14 === 2 && pack.subjects[0]?.rated14[0] === "Gold Guy", "counts", pack.subjects);
  // names as the live library stores them: a short stray entry, and transcript spellings of the same person
  const names: Record<string, number> = { "nikola jovic": 30, "nikola jokić": 313, "yaxel lendeborg": 447, "yaxel lindeborg": 34, yaxel: 4, "anthony davis": 50, "anthony edwards": 60, "nikola jokic": 489, jokic: 12, "jacoby walter": 36, "mark walter": 27, "darryn peterson": 235, "darian peterson": 4, "jeff peterson": 2 };
  const nq = async (_s: string, b: unknown[] = []) => Object.entries(names).filter(([e]) => new RegExp("^" + String(b[0]).replace(/%/g, ".*") + "$").test(e)).sort((a, b) => b[1] - a[1]).map(([entity, k]) => ({ entity, n: k }));
  ok((await resolveSubject(nq, "Jokic", "player"))?.entity === "nikola jokic", "most discussed spelling wins"); ok((await resolveSubject(nq, "Ja'Kobe Walter", "player"))?.entity === "jacoby walter" && sound("mark") !== sound("jacoby"), "found by sound");
  ok((await resolveSubject(nq, "Darryn Peterson", "player"))?.entities.join() === "darryn peterson,darian peterson,darryn,peterson", "spellings merged, other people left out"); ok((await resolveSubject(nq, "Nobody Walter", "player")) === null, "no wrong-person fallback");
  ok(pack.passages.length === 4 && pack.passages[0].date === "2026-10-28", "every stretch, oldest first", pack.passages.map((p) => p.seg)); ok(passageTitle(pack.passages[0]).includes("[Gold on basketball IQ]") && !passageTitle(pack.passages[0]).includes("(audio)"), "title", passageTitle(pack.passages[0]));
  ok(packHeader(pack).includes("2 times in 2 episodes in the last 14 days"), "header");
  for (const k of ["why", "rank", "catchup", "didhe", "other"] as const) { const p = await buildAnswerPack({ ...plan, kind: k, players: k === "rank" || k === "catchup" ? [] : plan.players, rank_pool: "players", rank_by: "best" }, deps); ok(p.passages.length >= 2, `${k} pack`, p.passages.length); }
  // a coach in the question gets his own search, and a question with several parts keeps them (Dec 25 2026)
  { const q = "Why are the Lakers good, what is JJ Reddick doing and do players like him?", raw = { kind: "why", topic: "iq", players: [], teams: ["Los Angeles Lakers"], staff: ["JJ Redick", "Erik Spoelstra"], people: [], queries: ["lakers good"], parts: ["Why are the Lakers good?", "What is Redick doing?", "Do players like him?"] }, c = cleanPlan(raw, q);
    ok(c.staff?.join() === "JJ Redick" && c.parts?.length === 3, "coach kept through a misspelling, one nobody named dropped", c);
    ok(!cleanPlan({ ...raw, parts: ["Why are the Lakers good?"] }, q).parts?.length, "one thing asked is not a list of parts");
    for (let i = 0; i < 4; i++) add(800 + i, "2026-12-1" + i, "Gold Guy", `The coach keeps changing his looks, version ${i}.`, "positive", "jj redick", "scheme", "redick changes looks");
    const asked: any[] = [], p = await buildAnswerPack(c, { ...deps, search: async () => [], stats: async (x: any) => { asked.push(x); return { error: "none" }; } });
    ok(p.subjects.some((x) => x.entity === "jj redick" && x.staff) && p.passages.some((x) => /changing his looks/.test(x.text)), "takes on the coach are read", p.subjects);
    ok(!asked.some((x) => x.player), "no player stats for a coach", asked); ok(!/ESPN injury report on the players/.test(packHeader(p)), "no injury line for a coach");
    { const d = packSystem("why", "Dec 25", null, {}, true), o = packSystem("why", "Dec 25", null); ok(d.includes("Show the thinking.") && !d.includes("Fewer points, surer") && d.includes("50 words at most") && !d.includes("35 words"), "the deeper style replaces the word cap"); ok(o.includes("Fewer points, surer") && !o.includes("Show the thinking."), "switched off, the live wording is unchanged"); }
    ok(askLine(p, q).includes("3. Do players like him?") && askLine(pack, "q") === "Question: q", "the writer sees each part"); db.exec("DELETE FROM positions WHERE id BETWEEN 800 AND 803"); }
  // a ranking on one skill (Dec 23 2026): each candidate's takes on that skill, the newest rated one included
  { const who = ["al one", "bo two", "cy three", "di four", "ed five", "flo six"]; let id = 900;
    for (const w of who) { add(++id, "2026-11-01", "Gold Guy", `${w} was a preseason pick to anchor a defense and I love it.`, "positive", w, "player_eval", `${w} anchors the defense`); add(++id, "2026-12-01", "Pod Host", `${w} has scored thirty a night.`, "positive", w, "player_eval", `${w} scores a lot`); }
    add(++id, "2026-12-21", "Gold Guy", "the timing of his rotations at the rim is the best part of that team", "mixed", "al one", "scheme", "al one protects the rim on time every night");
    const rk = (queries: string[]) => cleanPlan({ kind: "rank", rank_pool: "players", rank_by: "best", queries, topic: "iq" }, "Best big men defenders?"), p = await buildAnswerPack(rk(["best defenders", "rim protection leaders", "best rim protectors"]), { ...deps, search: async () => [] });
    ok(p.passages.some((x) => x.date === "2026-12-21") && !p.passages.some((x) => /scored thirty/.test(x.text)), "a skill ranking reads takes on that skill, newest included", p.passages.map((x) => [x.date, x.text.slice(0, 40)]));
    ok(skillOf(rk(["best players this season", "MVP race", "best defenders"])) === null && skillOf({ ...rk(["best defenses", "top defenses"]), rank_pool: "teams" }) === null, "a general or team ranking is untouched");
    db.exec("DELETE FROM items WHERE id > 900; DELETE FROM segments WHERE id > 900; DELETE FROM positions WHERE id > 900; DELETE FROM position_entities WHERE position_id > 900; DELETE FROM position_quotes WHERE position_id > 900"); }
  // injury questions (Dec 22 2026: the live chat told Daston October news about Anthony Edwards)
  { const P = (q: string, kind = "checkin", players = ["Ziggy Marlow"]) => cleanPlan({ kind, players, topic: "iq", queries: ["a b"], days: 7 }, q), im = P("What is the injury outlook on Ziggy Marlow");
    ok(im.kind === "injury" && im.topic === "insider" && im.days === 0 && im.queries.length === 2, "an injury question is its own kind", im);
    ok(P("When is Marlow coming back?").kind === "injury" && P("how long is he out").kind === "injury" && P("How has Marlow been since his return?").kind === "checkin" && P("Why are they winning with Marlow hurt?", "why").kind === "why" && P("How did the injury affect his shooting?").kind === "checkin", "only when the injury is the question");
    ok(cleanPlan({ kind: "injury", queries: ["x"] }, "Which injuries matter right now?").rank_pool === "injuries", "no name means the league"); ok(planFallback("When will the Cavs get healthy, any timetable?").kind === "injury", "fallback");
    const news = "I like him. Marlow (knee) could be back in late December, he is targeting January. Then the Hawks won.", a = injuryNews(news, ["marlow"]); ok(a.score >= 3 && a.quote.startsWith("Marlow (knee)") && injuryNews("Marlow had 30 this week. What a game.", ["marlow"]).score === 0 && injuryNews("Smith is out two weeks with a knee injury.", ["marlow"]).score === 0, "recovery news is about him", a);
    ok(replyNews("Can't wait. When is Marlow returning? Have we heard?", "I would guess mid to late January, based on what I've heard. Kyrie left.", ["marlow"])?.quote.startsWith("I would guess") === true && replyNews("When is Smith returning?", "Maybe January.", ["marlow"]) === null && replyNews("Marlow is back.", "In January they play.", ["marlow"]) === null, "a reply that never says his name");
    add(5, "2026-12-12", "Pod Host", "Marlow is out with a knee injury and could be back in two weeks, he has resumed on-court work.", "neutral", "ziggy marlow", "injury_status"); add(6, "2026-10-30", "Gold Guy", "Marlow will miss up to two months after knee surgery.", "negative", "ziggy marlow", "injury_status");
    const R1 = { id: 9, name: "Ziggy Marlow", team: "Test", abbr: "TST", status: "Out", c: "Marlow (knee) has been ruled out for Monday's game.", lc: "Marlow remains without a firm timetable.", ra: "2026-12-20T22:56Z", d: "2026-12-22", seen: "2026-12-22" };
    const qs = async (s: string) => (/injury_history/.test(s) ? [{ id: 9, c: "Marlow underwent surgery.", ra: "2026-10-29T18:00Z" }, { id: 9, c: "x", ra: "2026-12-20T22:56Z" }] : /injury_latest/.test(s) ? [R1] : []);
    const ip = await buildAnswerPack(im, { ...deps, qs, search: async () => [] }), n = ip.notes.map((x) => x.text).join("\n"); ok(ip.passages.some((x) => x.seg === 5) && ip.passages.some((x) => x.seg === 6), "recovery news pulled", ip.passages.map((x) => x.seg));
    ok(n.includes("without a firm timetable") && n.includes("reported Dec 20") && n.includes("underwent surgery. [reported Oct 29]"), "ESPN's full note and the earlier reports", n); ok(packSystem("injury", "Dec 22", null).includes("If nobody has given a return date"), "injury form");
    const ex = await injuryExtras(qs, deps.qk, deps.visible, "what is the injury outlook on ziggy marlow", "", deps.now); ok(ex!.report[0].includes("without a firm timetable") && ex!.news[0].segment_id === 5 && ex!.news.length === 2, "the live chat gets the same", ex);
    add(7, "2026-12-17", "Gold Guy", "I would guess mid to late January for the Zigzag, based on what I have heard.", "neutral", "ziggy marlow", "injury_status", "Gold Guy guesses Ziggy Marlow returns in mid to late January."); add(8, "2026-12-19", "Pod Host", "The Zigzag looked sad on the bench.", "neutral", "ziggy marlow", "injury_status", "Host says Marlow looked sad on the bench.");
    const nick = (await injuryExtras(qs, deps.qk, deps.visible, "what is the injury outlook on ziggy marlow", "", deps.now))!.news; ok(nick[0].segment_id === 7 && nick[0].text.startsWith("(In short: Gold Guy guesses") && !nick.some((x) => x.segment_id === 8), "a return date said about a nickname comes first", nick);
    ok((await injuryExtras(qs, deps.qk, deps.visible, "How has Marlow played?", "", deps.now))!.news.length === 0 && (await injuryExtras(qs, deps.qk, deps.visible, "Who is good?", "", deps.now)) === null, "news only for injury questions, nothing for others");
    ok(hurtIn([{ name: "Jalen Williams" }, { name: "Mark Williams" }, { name: "Jimmy Butler III" }], "Williams and Butler's knee").map((x) => x.name).join() === "Jimmy Butler III", "a shared last name is nobody");
    ok(injuryFull("A", null, deps.now) === "A" && nextGame({ events: [{ date: "2026-12-24T01:00Z", competitions: [{ status: { type: { state: "pre" } }, competitors: [{ homeAway: "away", team: { abbreviation: "MIN" } }, { homeAway: "home", team: { abbreviation: "PHX" } }] }] }] }, "MIN", deps.now) === "Dec 23 at PHX", "next game");
    db.exec("DELETE FROM position_entities WHERE position_id > 4; DELETE FROM position_quotes WHERE position_id > 4; DELETE FROM positions WHERE id > 4; DELETE FROM passages WHERE id > 4; DELETE FROM segments WHERE id > 4; DELETE FROM items WHERE id > 4; INSERT INTO passages_fts(passages_fts) VALUES('rebuild')"); }
  const cm = await buildAnswerPack({ ...plan, kind: "didhe" }, { ...deps, search: async () => [] }); ok(cm.passages.length === 4, "both sides of a changed mind", cm.passages.map((p) => p.why));
  // Dec 23 sealed test: "did Duncan say the Warriors are for real" missed what he said that day; an episode posted at 7:21 PM ET was "dated after today"
  { for (let i = 0; i < 26; i++) add(100 + i, "2026-11-0" + (1 + (i % 9)), "Gold Guy", `Marlow jumper note number ${i}, the jumper is real.`, "positive", "ziggy marlow", "player_eval", "jumper jumper"); add(140, "2026-12-23", "Gold Guy", "I can not imagine them winning with Marlow.", "negative", "ziggy marlow", "title_odds", "Doubts the title odds.");
    const one = await buildAnswerPack({ ...plan, kind: "didhe", people: ["Gold Guy"] }, { ...deps, search: async () => [], now: new Date("2026-12-23T03:00:00Z") }), hit = one.passages.find((p) => p.seg === 140);
    ok(hit !== undefined && !hit.gist && hit.why.includes("newest") && new Set(one.passages.map((p) => p.seg)).size === one.passages.length, "one person's newest view is always in", one.passages.map((p) => [p.seg, p.why]));
    ok(hit?.date === "2026-12-22", "a date never runs past today in New York", hit?.date);
    db.exec("DELETE FROM position_entities WHERE position_id > 4; DELETE FROM position_quotes WHERE position_id > 4; DELETE FROM positions WHERE id > 4; DELETE FROM passages WHERE id > 4; DELETE FROM segments WHERE id > 4; DELETE FROM items WHERE id > 4; INSERT INTO passages_fts(passages_fts) VALUES('rebuild')"); }
  ok(packSystem("checkin", "Dec 22", null).length < 14000, "prompt size", packSystem("checkin", "Dec 22", null).length);

  // the quote check
  const src = "He gets into the paint. I think he is a star right now. But he cannot guard anybody, so I would not close with him. The lift is back.";
  const base = { ...pack, passages: [{ ...pack.passages[0], seg: 90, speaker: "Gold Guy", text: src, date: "2026-12-15" }, { ...pack.passages[1], seg: 91, speaker: "Pod Host", text: "The defense is a mess every night, and everybody knows it.", date: "2026-12-16" }] } as AnswerPack;
  const turns = new Map(base.passages.map((p) => [p.seg, p.text])); const g = (t: string, j: any = null) => guardAnswer(t, base, turns, "How has Marlow been?", j);
  ok((await g("Even at a .500 pace, he fits.")).text.includes("a .500 pace"), "space before a decimal kept");
  let r = await g('He is good. Gold Guy said "I think he is a star right now."'); ok(/But he cannot guard anybody/.test(r.text) && r.log[0].action === "expanded", "dropped but is put back", r.text);
  r = await g('Pod Host said "The defense is a mess every night" on Test Pod.'); ok(r.log[0].action === "ok" && r.verbatim === 1 && r.segs[0] === 91, "clean quote stays", r.log);
  r = await g('Gold Guy said he is "an absolute lock to win everything" this year.'); ok(!r.text.includes('"') && r.log[0].action === "unquoted", "invented quote loses its marks", r.text);
  r = await g('Marlow is fun. Gold Guy said "The defense is a mess every night" last week. He scores.'); ok(!/mess/.test(r.text) && /Marlow is fun\./.test(r.text) && /He scores\./.test(r.text), "wrong speaker removed cleanly", r.text);
  r = await g("Marlow is back. There is nothing in the library on him since mid-December. He scores 27."); ok(!/library/.test(r.text) && r.absence_dropped.length === 1 && /He scores 27/.test(r.text), "false nothing-recent dropped", r.text);
  r = await g('- **Lift:** Gold Guy says "The lift is back."\n- Two', async () => ["reverses"]); ok(!/lift/i.test(r.text) && /- Two/.test(r.text), "reversed bullet dropped", r.text);
  r = await g("Marlow scores 88 a game, like Marlo Dent."); ok(r.numbers_unseen[0] === "88" && r.leaked.length === 1, "unseen number and sample leak noticed", r);
  ok(sentencesOf("One. Two? Three").length === 3 && locate("he is a star", sentencesOf(src))?.a === 1 && quotesIn('a "b c" "one two three"').length === 1, "helpers");
  ok(parseVerdicts('["preserves","reverses"]', 2)[1] === "reverses", "verdicts"); ok(changedMinds([]).length === 0, "no minds");
  { const V = (speaker: string, d: string, summary: string, o: any = {}) => ({ speaker, d, summary, role: "primary", act: "genuine", centrality: "segment", tier: 1, score: 1, polarity: "positive", ...o });
    const v = viewsOverTime([V("Al Fan", "2026-10-08", "doubts them"), V("Al Fan", "2026-12-18", "believes now", { centrality: "headline" }), V("Al Fan", "2026-12-18", "likes the bench"), V("Bo Gold", "2026-10-20", "a", { tier: 3 }), V("Bo Gold", "2026-12-01", "b", { tier: 3 }), V("Cy One", "2026-12-01", "c"), V("Cy One", "2026-12-08", "d"), V("Di Old", "2026-04-01", "e"), V("Di Old", "2026-12-01", "f")] as any, "2026-09-05");
    ok(v.length === 2 && v[0][0].speaker === "Bo Gold" && v[1][0].summary === "doubts them" && v[1][1].summary === "believes now", "first and latest view, trusted first, last season and one-week gaps left out", v.map((x) => x.map((y) => y.summary))); }
  // ---- charts ----
  const yr = (s: string, pts: number, opp: number, th = 30) => ({ season: s, vals: JSON.stringify({ GamesPlayed: 20, Points: pts, OffPoss: 1000, OpponentPoints: opp, DefPoss: 1000, FG2A: 50, FG3A: 100, FG3M: th }) });
  const sql: string[] = [], fake = async (x: string) => { sql.push(x);
    if (/FROM snapshots/.test(x)) return [{ d: "2026-12-21" }]; if (/FROM players WHERE/.test(x)) return [{ player_id: 1, name: "Nikola Jokić" }];
    if (/entity_id=\?/.test(x)) return [yr("2026-27", 400, 1170), yr("2025-26", 300, 1100)]; if (/GROUP BY season/.test(x)) return ["2026-27", "2025-26", "2024-25"].map((y) => ({ season: y, Points: 230, OffPoss: 1000, OpponentPoints: 1140, DefPoss: 1000, FG3M: 36, FG3A: 100 }));
    if (/team_totals/.test(x)) return Array.from({ length: 30 }, (_, i) => ({ name: i === 4 ? "Houston Rockets" : `T${i}`, abbr: i === 4 ? "HOU" : `T${i}`, vals: JSON.stringify({ Points: 1100 + i, OffPoss: 1000, OpponentPoints: 1110, DefPoss: 1000 }) })); return []; };
  const pl = (kind: any) => cleanPlan({ kind, queries: ["a"] }, "x"), ch = (q: string, k: string, who: string[]) => chartFor(q, pl(k), who, fake);
  let c = await ch("How is Jokic on defense?", "checkin", ["Nikola Jokic"]); ok(c?.form === "cols" || c?.form === "line", "defense chart", c); ok(Math.round(c!.other!.pts[0].y) === 114, "league average uses matching counts, not points per floor player", c!.other); ok(c!.pts[0].x === "25-26" && Math.round(c!.pts[1].y) === 117, "oldest season first", c!.pts);
  c = await ch("How is Jokic doing?", "checkin", ["Nikola Jokic"]); ok(c?.pts.map((p) => p.y).join() === "15,20", "points per game by season", c);
  c = await ch("Catch me up on the Rockets", "catchup", ["Houston Rockets"]); ok(c?.pts.length === 30 && c.pts.filter((p) => p.hi).length === 1 && c.pts.find((p) => p.hi)!.label === "HOU, 26th", "team among 30", c?.pts.find((p) => p.hi));
  c = await ch("Is three-point shooting down?", "other", []); ok(c?.pts.length === 3 && c.unit === "%", "league threes", c);
  ok((await ch("Did he say Jokic is washed?", "didhe", ["Nikola Jokic"])) === null && (await ch("What injuries matter?", "catchup", [])) === null && (await ch("x y z", "checkin", ["Nobody Here"])) === null, "no chart when none helps");
  { const twelve = async (x: string) => /dunksandthrees/.test(x) && /FROM stat_latest/.test(x) ? Array.from({ length: 12 }, (_, i) => ({ name: `P${i}`, v: 12 - i })) : [], rk = (q: string) => chartFor(q, { ...pl("rank"), rank_pool: "players", rank_by: "best" } as any, [], twelve);
    ok((await rk("Who are the best players this season?"))?.pts.length === 12 && (await rk("Best big men defenders this season?")) === null && (await rk("Top 5 rookies?")) === null && (await rk("Best defenders right now?")) === null, "the league-wide list never sits under a ranking of one group"); }
  const cn = chartNote({ form: "line", title: "T", name: "With him", pts: [{ x: "25-26", y: 110.4 }], other: { name: "League", pts: [{ x: "25-26", y: 114 }] }, unit: "", dec: 0, source: "S", as_of: null }); ok(/With him: 25-26 110\. League: 25-26 114\./.test(cn.text), "writer is told what the chart shows", cn);
  // ---- coverage ----
  const cp: any = { passages: [{ seg: 1, speaker: "A", show: "B", date: "2026-12-01", text: "x" }, { seg: 2, speaker: "A", show: "B", date: "2026-12-02", text: "y" }], dropped_segs: [9], notes: [] }, ans = "**He is hurt.**\n- **Role:** He now starts at center for them.";
  const items = [{ what: "starts", segs: [1] }, { what: "invented hit", segs: [1] }, { what: "seen, unused", segs: [] }, { what: "trimmed", segs: [9] }, { what: "never found", segs: [77] }];
  const gr = causes(items, [{ n: 1, answer_words: "he now starts at center", passage: 1, in_notes: false }, { n: 2, answer_words: "he leads the league in blocks", passage: 0, in_notes: false }, { n: 3, answer_words: "", passage: 2, in_notes: false }], ans, cp);
  { const dp: any = { ...base, plan: { ...base.plan, kind: "didhe" } }, hit = [{ n: 1, answer_words: "he now believes in this Rockets team", passage: 0, in_notes: false }], w = (a: string) => causes([{ what: "Tim Legler has come around on Houston.", segs: [] }], hit, a, dp)[0].cause;
    ok(w("- **Lowe:** he now believes in this Rockets team") !== "ok" && w("- **Legler:** he now believes in this Rockets team") === "ok", "a point about a person needs that person"); }
  ok(gr.map((x) => x.cause).join() === "ok,trimmed,writer,trimmed,search", "each miss gets one cause, claimed hits are checked", gr); ok(tally(gr, 1).ok === 1 && tally(gr, 1).stale === 1, "tally");
  { const o = [{ was: "Harden was shooting terribly", now: "He has perked up" }], a = "- Harden is shooting terribly from everywhere\n- On Nov 11 Harden was shooting terribly"; ok(staleOf(o, [{ n: 1, answer_words: "Harden is shooting terribly from everywhere" }, { n: 1, answer_words: "On Nov 11 Harden was shooting terribly" }, { n: 1, answer_words: "not in the answer" }, { n: 5, answer_words: "Harden is shooting terribly" }], a).length === 1, "stale: undated, on the same subject, and really in the answer"); }
  ok(sortsNoise("why", "He now starts at center", ans) === true && sortsNoise("why", "", ans) === false && sortsNoise("rank", "", ans) === null, "noise against lasting is asked of why and check-in");
  ok(cleanPlan({ kind: "why", teams: ["Houston Rockets"], queries: ["a", "b"] }, "Why are the Rockets good?").queries.length === 3 && cleanPlan({ kind: "rank", queries: ["a"] }, "top 10 players").queries.length === 1, "will-it-last search added");
  { const pp: any = { passages: [{ seg: 5, text: "Good team." }] }, rm = readMarks("Good [1]. Third best. [stats] Hurt [ESPN injury report]. He [sic] stays.", pp); ok(rm.text === "Good. Third best. Hurt. He [sic] stays." && rm.cited.size === 1, "made-up labels are stripped", rm.text);
    let o = ""; const mf = markFilter((d) => (o += d)); for (const d of ["Good [st", "ats] now", " [1", "] ok [sic] end"]) mf.push(d); mf.end(); ok(o === "Good now ok [sic] end", "labels never flash while streaming", o); }
  r = await g("Shea is at 33%. Shea Serrano wrote it."); ok(r.text === "Shai is at 33%. Shea Serrano wrote it.", "Shai spelled right", r.text);
  const svg = chartSvg({ form: "cols", title: "<b>x</b>", pts: [{ x: "a", y: -0.2 }, { x: "b", y: 3 }], unit: "", dec: 0, source: "S", as_of: "2026-12-21" }); ok(!/<b>x/.test(svg) && /through Dec 21/.test(svg) && !/>-0</.test(svg) && !/NaN/.test(svg), "drawing is escaped and clean", svg);
  // dates and credit, from the round 2 answers read on Dec 22 2026
  { const P = (speaker: string, date: string, text: string, o: any = {}) => ({ seg: 1, speaker, date, text, before: null, relayed: null, probably: false, episode: "", ...o });
    const pp: any = { built: "2026-12-22T03:00:00Z", passages: [P("Tim MacMahon", "2026-12-07", "Paul George has exceeded expectations."), P("Brian Windhorst", "2026-11-11", "Harden is shooting 36%."), P("Rory Maher", "2026-12-18", "William Guillory views Capela as most likely to be dealt."), P("Zach Lowe", "2026-12-18", "He has perked up."), P("William Guillory", "2026-12-20", "x"), P("Nate Duncan", "2026-12-16", "a"), P("Nekias Duncan", "2026-12-16", "b")] };
    const st = (x: string) => stamp(x, pp).text;
    ok(st("- **George:** Brian Windhorst said Dec 7 he beat expectations. [1]") === "- **George:** Tim MacMahon said Dec 7 he beat expectations. [1]", "credit goes to who said it", st("- **George:** Brian Windhorst said Dec 7 he beat expectations. [1]"));
    ok(st("- Windhorst said Harden is shooting 36%. [2]") === "- Windhorst said Harden is shooting 36% (Nov 11). [2]", "an old take gets its date", st("- Windhorst said Harden is shooting 36%. [2]"));
    ok(st('- He called it "a real mess." [2]') === '- He called it "a real mess." (Nov 11) [2]', "date after a quote", st('- He called it "a real mess." [2]'));
    ok(st("Windhorst said on Nov 11 it was 36%. [2] He expected worse. [2]") === "Windhorst said on Nov 11 it was 36%. [2] He expected worse. [2]", "a dated line stays as it is");
    ok(st("## Nov 1 to Nov 20: cold\n- He shot 36%. [2]") === "## Nov 1 to Nov 20: cold\n- He shot 36%. [2]", "a dated section covers its bullets");
    ok(st("- William Guillory said Capela may go. [3]") === "- William Guillory said Capela may go. [3]", "a relayed view keeps its owner"); ok(st("- Lowe said he is better. [4]") === "- Lowe said he is better. [4]", "a fresh take is left alone");
    pp.notes = [{ title: "Season", text: "Points allowed per 100: 117.2. Record 13-17. Rank 28." }];
    ok(st("- They allow 117 per 100. [2]") === "- They allow 117 per 100. [2]" && st("- At 13-17 they are sinking. [2]") === "- At 13-17 they are sinking. [2]", "a current stat never gets an old date", st("- They allow 117 per 100. [2]"));
    ok(st("- He is shooting 36%. [2]") === "- He is shooting 36% (Nov 11). [2]", "a number from the old take still gets its date"); pp.notes = [];
    ok(st("- Duncan said so. [7]") === "- Duncan said so. [7]", "shared last names are left alone"); ok(st("- Lowe and Windhorst agree he is better. [4][2]") === "- Lowe and Windhorst agree he is better. [4][2]", "two people, one fresh");
    pp.passages = [P("Jason Timpf", "2026-10-29", "MVP candidate every year."), P("Nate Duncan", "2026-12-04", "Top five."), P("Yossi Gozlan", "2026-11-17", "Worst contract."), P("Zach Lowe", "2026-12-20", "Great.")];
    ok(st("- Duncan has him top five. Timpf sees a yearly candidate. [1][2]") === "- Duncan has him top five. Timpf sees a yearly candidate (Oct 29). [1][2]", "the date belongs to the person named", st("- Duncan has him top five. Timpf sees a yearly candidate. [1][2]"));
    ok(st("- He is a future star. [1][2]") === "- He is a future star (Dec 4). [1][2]", "nobody named: the newest take dates it", st("- He is a future star. [1][2]"));
    ok(st("- Gozlan calls it the worst deal. [3][4]") === "- Gozlan calls it the worst deal (Nov 17). [3][4]", "a fresh take beside it does not hide an old one", st("- Gozlan calls it the worst deal. [3][4]")); }
  { const pp: any = { ...base, passages: [{ ...base.passages[0], text: "Just like he looks completely comatose at times on defense, and that's an intractable problem. But a nice win for the Cavs." }] };
    const gg = await guardAnswer('- Lowe said Harden can look "completely comatose at times on defense, and that\'s an intractable problem" some nights.', pp, new Map([[pp.passages[0].seg, pp.passages[0].text]]), "q", null); ok(!gg.text.includes("nice win"), "a quote inside a sentence is never lengthened", gg.text); }
  { const ent = (n: string, a: string, rec: string, seed: string) => ({ team: { displayName: n, abbreviation: a }, stats: [["total", rec], ["playoffseed", seed], ["streak", "W2"], ["lasttengames", "4-6"]].map(([type, displayValue]) => ({ type, displayValue })) });
    const S = { children: [{ name: "Eastern Conference", standings: { entries: [ent("Cleveland Cavaliers", "CLE", "13-17", "8"), ...Array.from({ length: 14 }, (_, i) => ent(`E${i}`, `E${i}`, "10-10", "1"))] } }, { name: "Western Conference", standings: { entries: Array.from({ length: 15 }, (_, i) => ent(`W${i}`, `W${i}`, "10-10", "2")) } }] };
    const ev = (date: string, home: [string, string, boolean], away: [string, string, boolean], completed = true) => ({ date, competitions: [{ status: { type: { completed } }, competitors: [["home", home], ["away", away]].map(([homeAway, [a, sc, winner]]: any) => ({ homeAway, team: { abbreviation: a }, score: { displayValue: sc }, winner })) }] });
    const G = { events: [ev("2026-12-20T23:00Z", ["CLE", "119", true], ["UTAH", "115", false]), ev("2026-12-22T00:00Z", ["CLE", "107", true], ["NY", "100", false]), ev("2026-12-23T00:00Z", ["SA", "", false], ["CLE", "", false], false)] };
    ok(parseStandings(S).length === 30 && lastGames(G, "CLE")[0] === "Dec 21: beat NY 107-100 at home", "tip times in UTC land on the New York date", lastGames(G, "CLE"));
    const nn = (await nowNote(["Cleveland Cavaliers"], async (u) => (u.includes("standings") ? S : G)))!; ok(nn.text.startsWith("Cleveland Cavaliers: 13-17, 8th in the East, 4-6 in the last ten, streak W2. Latest games: Dec 21: beat NY"), "current record note", nn.text);
    ok((await nowNote([], async () => S))!.text.includes("Eastern:") && (await nowNote(["Cleveland Cavaliers"], async (u) => { if (u.includes("standings")) return S; throw new Error("x"); }))!.text.includes("13-17"), "league note, and the record survives a failed schedule"); }
  ok(sortsNoise("why", "Looks lasting", "- **Looks lasting:** the defense") === true, "two words can sort noise");
  { const T = (seg: number, d: string, score: number, role = "primary") => ({ seg, d, score, role }), b = pickBriefs([T(1, "2026-12-20", 9), T(2, "2026-12-19", 8), T(3, "2026-12-18", 7), T(4, "2026-10-28", 1), T(5, "2026-12-20", 9, "context"), T(1, "2026-12-20", 5)], new Set([2]), 2);
    ok(b.map((x) => x.seg).join() === "1,4", "one-line takes: every half-month gets a share, nothing twice", b);
    const one = { ...base.passages[0], gist: "Now believes in them." }, line = passageBlock(one, 6); ok(/^\[7\] .*: Now believes in them\.$/.test(line) && !line.includes('""'), "one line per brief take", line); { const w = passageBlock({ ...base.passages[0], text: "He is great.", before: null, short: "Praises Maxey. (about tyrese maxey)" }, 0); ok(w.endsWith("In short: Praises Maxey. (about tyrese maxey)\nExact words: He is great."), "who a passage is about sits next to the words", w); }
      { const m = await inShort({ qk: async () => [1, 1, 1, 1, 1].map((seg, i) => ({ seg, s: `S${i}.`, e: i ? null : "tyrese maxey" })) } as any, [1, 2]); ok(m.get(1) === "S0. (about tyrese maxey) | S1. | S2. | S3." && !m.has(2), "at most four summaries a passage", m.get(1)); };
    ok(packHeader({ ...base, passages: [...base.passages, one] }).includes("1 more takes in one line each"), "header explains the one-line takes"); }
  { const P = (text: string, date: string) => ({ ...base.passages[0], text, date }), src = [P("The defense switches everything and gives up blow-bys.", "2026-11-01"), P("He tore his knee and is out for the year after surgery.", "2026-11-05"), P("Their rim protection and drop coverage are the best defense in the East.", "2026-12-01"), P("Hello and welcome.", "2026-12-02")];
    const why: any = { ...base, plan: { ...base.plan, kind: "why" }, passages: src }, g = byTheme(why);
    ok(themeOf(src[0]) === "How they defend" && themeOf(src[1]) === "Health and availability" && themeOf(src[3]) === "Everything else", "a passage lands under its subject", src.map(themeOf));
    ok(g.passages.map((x) => x.date).join() === "2026-12-01,2026-11-01,2026-11-05,2026-12-02" && g.notes[0].text.includes("How they defend: [1] to [2]") && g.notes[0].text.includes("Everything else: [4] to [4]"), "research is grouped by subject, newest first, nothing lost", g.notes[0]);
    ok(byTheme({ ...why, plan: { ...base.plan, kind: "rank" } }).passages === src, "a ranking keeps its order"); }
  ok(peopleIn(["Jonathan Givony"], "What does Vecenie think of Darryn Peterson?").join() === "Vecenie" && peopleIn(["Sam Vecenie"], "What does Vecenie think of Darryn Peterson?").join() === "Sam Vecenie" && peopleIn(["Zach Lowe"], "did zach low say the Cavs are done?").join() === "Zach Lowe" && !peopleIn([], "Has anyone changed their mind on the Rockets?").length, "the planner never swaps the person asked about");
  { const mon = new Date("2026-12-22T04:00:00Z"), L = (c: string) => injuryLine(c, mon); // still Monday evening in New York
    ok(L("Queta (knee) is out for Sunday's game against the Pistons.").includes("has been played") && L("Adams (back) won't play Sunday in Toronto.").includes("has been played"), "yesterday's game is history");
    ok(!L("Brown has been ruled out for Monday's game.").includes("[") && !L("Tomlin is out for Tuesday's game.").includes("[") && !L("Holmgren had treatment Friday and will miss 8-10 weeks.").includes("["), "tonight and tomorrow are left alone, and so is a surgery day");
    ok(L("Wallace will be re-evaluated before the end of the regular season.").includes("likely out for the rest"), "a season-long absence is spelled out"); }
  // facts settled in code, from the round 4 answers
  { const now = new Date("2026-12-22T19:00:00Z"), L = (c: string, r: string) => injuryLine(c, now, r);
    ok(L("Holmgren had treatment Friday and will miss at least 8-10 weeks.", "2026-10-31T01:02Z").includes("reported Oct 30; counting from then that is Dec 25 to Jan 8"), "a timeline counts from its report", L("Holmgren had treatment Friday and will miss at least 8-10 weeks.", "2026-10-31T01:02Z"));
    ok(L("Cunningham (knee) will miss at least two more weeks.", "2026-12-10T20:24Z").includes("that is about Dec 24]") && L("He will be re-evaluated in 10-to-14 days.", "2026-12-15T18:49Z").includes("Dec 25 to Dec 29"), "more weeks and 10-to-14 days", L("He will be re-evaluated in 10-to-14 days.", "2026-12-15T18:49Z"));
    ok(L("Prince will be re-evaluated in four weeks.", "2026-11-18T18:33Z").includes("which has passed"), "a window that is over says so"); ok(L("Fox is expected to miss several weeks.", "2026-12-14T17:28Z").endsWith("[reported Dec 14]"), "a vague timeline gets only its date"); ok(L("He is out for Monday's game.", "2026-12-07T17:00Z").includes("has been played"), "an old line about a game is history");
    ok(ageOn("2004-01-04", now) === 22 && ageOn("2006-12-21", now) === 20 && ageOn("2006-12-23", now) === 19, "age is as of today");
    ok(plainRanks("Net rating , pct_rank :92 , 8th percentile, 100th percentile") === "Net rating , rank : #3 of 30 teams , above 8% of regular players, at or near the top of the league", "percentiles in plain words", plainRanks("Net rating , pct_rank :92 , 8th percentile, 100th percentile"));
    const W = { id: 1, name: "Franz Wagner", birth: "2001-08-27", abbr: "ORL", team: 9 }, e = (id: number, kind: string, status: string | null, c: string | null, seen: string) => ({ id, kind, status, c, seen });
    const f1 = factLine(W, [e(1, "set", "Out", "Wagner (back) is out.", "2026-12-10T10:00:00Z"), e(2, "cleared", null, null, "2026-12-11T10:00:00Z"), e(3, "set", "Out", "Wagner won't return due to an ankle sprain.", "2026-12-13T10:30:00Z"), e(4, "set", "Out", "Wagner (ankle) is out for Monday's game.", "2026-12-21T22:00:00Z")], { played: 24, team: 28, asOf: "2026-12-21" }, now, "2026-12-09T15:00:00Z");
    ok(f1 === "Franz Wagner (ORL): age 25. Played 24 of the team's 28 games through Dec 21. Now: Out, ankle (on the report since Dec 13). Over, not current: back.", "hurt now against hurt earlier", f1);
    ok(factLine(W, [e(1, "set", "Out", "x (Jan. 3) (knee)", "2026-12-10T10:00:00Z"), e(2, "cleared", null, null, "2026-12-11T10:00:00Z")], null, now, "2026-12-09T15:00:00Z") === "Franz Wagner (ORL): age 25. Now: not on the injury report. Over, not current: knee.", "a healed injury is over");
    const fq = async (sql: string) => (/FROM players/.test(sql) ? [W] : /MIN/.test(sql) ? [{ s: "2026-12-09T15:00:00Z" }] : []), fp: any = { ...base, season_start: "2026-10-20", subjects: [], passages: [{ ...base.passages[0], text: "Franz Wagner is great. Franz Wagner drives." }] };
    const fn = await factNotes(fq, fp, "How does the new lottery change tanking?", now); ok(fn.length === 2 && fn[0].title === LOTTERY.title && fn[1].text.startsWith("Franz Wagner (ORL): age 25"), "fact notes", fn); ok((await factNotes(fq, { ...fp, passages: [] }, "Who is good?", now)).length === 0, "nothing to say, no note");
    ok(passageTitle({ ...base.passages[0], early: true }).includes("(before this season started)") && !passageTitle(base.passages[0]).includes("before this season"), "a preseason view is labelled"); }
  { const D = "**They are bad.** [1]\n\n## 1. Defense\n- **Old slump:** He shoots 20%. [1]\n\n## 2. Luck\n- **Fine:** Bad luck. [1]", pk: any = { ...base, passages: [{ ...base.passages[0], text: "He was at 34 percent." }], notes: [] };
    const say = (f: Record<number, string>) => async (_s: string, u: string) => ({ usd: 0.001, data: { lines: Object.entries(f).filter(([k]) => u.split("Check only these lines:")[1].includes(`\n${k}: `)).map(([k, fix]) => ({ n: +k, evidence: "", kind: "out_of_date", proof: "was at 34 percent", problem: "x", fix })) } });
    const a = await checkDraft(D, pk, "q", "today", say({ 1: "DELETE", 4: "DELETE", 7: "**Fine:** He is at 34%. [1]" }));
    ok(a.text === "**They are bad.** [1]\n\n## 1. Luck\n- **Fine:** He is at 34%. [1]", "a dropped line takes its empty heading along, the verdict stays, the bullet mark is kept", a.text);
    ok(a.log.length === 3 && a.log.filter((x) => x.used).length === 2 && a.usd > 0, "every suggestion is logged", a.log);
    const b = await checkDraft(D, pk, "q", "today", say({ 7: "- **Fine:** He is at 47%. [1]" })); ok(b.text === D && b.log[0].why!.includes("47"), "a made-up number is refused", b.log);
    const c = await checkDraft(D, pk, "q", "today", async () => { throw new Error("down"); }); ok(c.text === D && c.failed === c.parts, "a failed check keeps the draft");
    const s = await checkDraft(D, pk, "q", "today", () => new Promise(() => undefined), 20); ok(s.text === D && s.failed === s.parts, "a slow check is not waited for");
    ok(partsOf(D.split("\n")).flat().join() === "0,2,3,5,6" && partsOf(D.split("\n")).every((p, i, all) => i === all.length - 1 || ![2, 5].includes(p[p.length - 1])), "every line is checked once, headings stay with their bullets", partsOf(D.split("\n")));
    { const q: any = { ...pk, built: "2026-12-22T00:00:00Z", passages: [{ ...base.passages[0], date: "2026-12-14", text: "They are hitting 38.5% of threes, 19 a game, at 97 pace." }, { ...base.passages[0], date: "2026-12-20", text: "Now 41 percent." }], notes: [{ title: "s", text: "pace 96.5" }] };
      ok(oldNumbers("- They hit 38.5% at a 97 pace. [1]", q).join() === "38.5 was said on 2026-12-14 and is not in the current stats" && !oldNumbers("- He hits 41%. [2]", q).length, "an old number is pointed out, a current one is not", oldNumbers("- They hit 38.5% at a 97 pace. [1]", q));
      ok(evidenceFor("**Verdict.**", q, "- x [2]").includes("Now 41 percent"), "the verdict is checked against everything the answer cites");
      ok(noLabels("one Gold voice doubts it; an Expert analyst agrees; Gold Coast") === "one top voice doubts it; a top analyst agrees; Gold Coast", "trust labels never reach the reader", noLabels("one Gold voice doubts it; an Expert analyst agrees")); }
    { const c = (kind: any, proof = "") => ({ n: 1, evidence: "", kind, proof, problem: "x", fix: "y" });
      ok(noCase(c("reversed", "Washington got in foul trouble"), "- x [1]", "So, Washington got in foul trouble.", false) === null && noCase(c("reversed", "Wemby got in foul trouble"), "- x [1]", "So, Washington got in foul trouble.", false) !== null, "a change needs words that are really there");
      ok(noCase(c("not_in_evidence"), "**v** [1]", "", true) !== null && noCase(c("not_in_evidence"), "- x", "", false) !== null && noCase(c("not_in_evidence"), "- x [1]", "", false) === null && noCase(c("too_strong", "a b c d"), "## H", "a b c d", false) !== null, "not finding something never rewrites the verdict or a line with no mark");
      ok(reopen("2. **Luka**: x", "**2. Luka**: y") === "2. **Luka**: y" && reopen("- **A:** x", "**A:** y") === "- **A:** y" && reopen("2. **Luka**: x", "2. **Luka**: y") === "2. **Luka**: y", "a list number is never doubled", reopen("2. **Luka**: x", "**2. Luka**: y"));
      ok(quoted("they were just not doing any switching at all", "they were just not doing, um, any switching at all, so") && quoted("offensive rating 122.1 ... pct_rank 98 , label", "label : Offensive rating , value :122.1, display : 122 , pct_rank :98 , label : Defensive") === false && quoted("stats: Offensive rating value 122.1 display 122", "label : Offensive rating , value :122.1, display : 122 , pct_rank :98"), "nearly exact proof counts, stat labels too");
      ok(!quoted("Wemby got in foul trouble", "So, Washington got in foul trouble.") && !quoted("the Thunder never switch on Shai at all", "they were just not doing any switching at all"), "made-up proof still fails");
      ok(refuse("7. **Shai**: his drives fell.", "7. Early on his drives fell.", "", false) === "lost its bold start", "a fix keeps the name in bold");
      ok(refuse("- He ranks behind Luka.", "- He ranks behind Luka, though the reason is not stated in the sources.", "", false) !== null, "a fix never mentions the sources"); }
    ok(refuse("- He is good.", "- The passage does not say he is good.", "", false) !== null, "a fix never talks about the check"); }
  // Dec 22: 4 of 10 answers failed with "D1 DB is overloaded", because every search in an answer repeated the same full reads of the library
  { const seen: string[] = [], st: any = (sql: string) => ({ bind: () => st(sql), all: async () => { seen.push(sql); return { results: [] }; }, first: async () => { seen.push(sql); return { episodes: 3, positions: 9, held: 1, n: 4 }; } }), env: any = { DB: { prepare: st } }, counts = () => seen.filter((x) => x.includes("COUNT(DISTINCT p.item_id) episodes, COUNT(*) positions")).length;
    const a: any = await queryPositions(env, { entity: "houston rockets" }, false);
    ok(counts() === 0 && !("coverage" in a), "a search inside an answer does not count the library", counts());
    ok(seen.filter((x) => x.includes("IN (SELECT position_id")).every((x) => x.includes("+p.id IN (SELECT position_id")) && seen.some((x) => x.includes("+p.id IN")), "matching ids are not looked up once per episode");
    const b: any = await queryPositions(env, {}), c: any = await coverage(env);
    ok(counts() === 1 && b.coverage.positions === 8 && c.positions === 8, "the library is counted once, then remembered", counts()); }
  // Dec 23 sealed test: "what did I miss" left out a star's surgery; a defense ranking used a month-old take
  { const now = new Date("2026-12-23T20:00:00Z"), h = (name: string, status: string, c: string, ra: string) => ({ name, abbr: "TOR", status, c, ra });
    const t = hurtLately([h("Star One", "Out", "One (knee) had surgery.", "2026-12-17T19:26Z"), h("Old News", "Out", "Out for the season.", "2026-10-30T00:00Z"), h("One Game", "Out", "Game (ankle) is out for Wednesday's game against the Heat.", "2026-12-22T00:00Z"), h("Maybe", "Day-To-Day", "x", "2026-12-22T00:00Z")], now, 7);
    ok(t !== null && t.text.includes("Star One") && !/Old News|One Game|Maybe/.test(t.text) && hurtLately([], now, 7) === null, "a catch-up lists the week's real injuries", t);
    const rows = Array.from({ length: 30 }, (_, i) => ({ name: `T${i}`, vals: JSON.stringify({ Points: 110 + i, OffPoss: 100, OpponentPoints: 125 - i, DefPoss: 100 }), d: "2026-12-23" })), tt = teamTable(rows);
    ok(tt !== null && /Defense[^:]*: 1\. T29 96\.0/.test(tt.text) && /Offense[^:]*: 1\. T29 139\.0/.test(tt.text) && /Point margin[^:]*: 1\. T29 \+43\.0/.test(tt.text) && teamTable(rows.slice(0, 5)) === null, "a team ranking gets today's ratings", tt?.text.slice(0, 200)); }
  // Terra writes from Haiku's pick
  { const P = (i: number): any => ({ seg: i, item: 1, idx: i, speaker: "A", show: "S", episode: "E", date: "2026-12-01", link: null, text: `line ${i} about defense`, before: null, tier: 0, rated: "", why: "", probably: false, relayed: null, score: i });
    const pk: any = byTheme({ plan: { kind: "why" }, built: "2026-12-22T00:00:00Z", season_start: "2026-10-20", subjects: [], passages: Array.from({ length: 40 }, (_, i) => P(i)), notes: [{ title: "Stats", text: "x" }], chars: 0, dropped: 0, ms: {} } as any);
    const good = { choices: [{ message: { content: "**They defend.** " + "x".repeat(60) + " [1]" }, finish_reason: "stop" }], usage: { prompt_tokens: 1000, completion_tokens: 100 } }, blank = { choices: [{ message: { content: "" }, finish_reason: "length" }], usage: { prompt_tokens: 1000, completion_tokens: 100 } };
    const sent: any[] = [], env = (...rs: any[]): any => ({ AI: { run: async (_m: string, i: any) => { sent.push(i); const r = rs.shift(); if (r instanceof Error) throw r; return r; } } }), pick: any = async () => ({ data: { passages: [3, 9, 9, 1, 12, 20, 999, 40] }, usd: 0.004 });
    const k = keepPicked(pk, [3, 9, 9, 1, 12, 20, 999, 40]);
    ok(k.passages.length === 6 && k.notes.filter((x: any) => x.title === GROUPED).length === 1 && k.notes.find((x: any) => x.title === GROUPED)!.text.includes("to [6]"), "the pick keeps each passage once and renumbers the groups", k.notes);
    ok(keepPicked(pk, []).passages.length === PICK_MAX, "an empty pick uses the best-scored passages");
    // Dec 23 sealed test: 863 mentions of the Sixers, but the pick was mostly one-line takes, so the answer said "barely covered"
    { const many: any = byTheme({ ...pk, passages: Array.from({ length: 40 }, (_, i) => (i < 20 ? P(i) : { ...P(i), gist: `take ${i}` })) } as any), few: any = byTheme({ ...pk, passages: [P(1), P(2), { ...P(3), gist: "take" }] } as any), says = (x: any) => packHeader(x).includes("barely covered");
      ok(!says(keepPicked(many, [1, 2, 25, 26, 27, 28, 29, 30])) && says(few) && says(keepPicked(few, [1, 2, 3])), "a pick of one-line takes is not called a quiet library"); }
    // Dec 23 sealed test: "first in offense since December 1" came from a wrong stored summary; the clip said one to seven
    { const g: any = { ...pk, passages: [P(1), { ...P(2), text: "It's number one!", gist: "First since December 1." }] }, db = (f: () => any): any => ({ DB: { prepare: () => ({ bind: () => ({ all: async () => f() }) }) } });
      const s = await spoken(db(() => ({ results: [{ id: 2, text: "It's number one! But from December 1st it's like from one to seven." }] })), g), l = passageBlock(s.passages[1], 1), down = await spoken(db(() => { throw new Error("busy"); }), g);
      ok(l.includes("one to seven") && l.includes("In short: First since") && !s.passages[1].gist && s.passages[0] === g.passages[0] && down === g, "a picked one-line take is read in the speaker's own words", l); }
    // a slow Terra never holds the reader up, and a quick one never costs a second answer
    { const after = <T,>(ms: number, v: T, bad = false) => new Promise<T>((y, no) => setTimeout(() => (bad ? no(new Error(String(v))) : y(v)), ms)); let ran = 0;
      const go = (ms: number, bad = false, b = 20, badB = false) => { ran = 0; return withBackup((began) => { began(); return after(ms, "T", bad); }, () => { ran++; return after(b, "H", badB); }, 30); };
      const q1 = await go(5), n1 = ran, q2 = await go(200), n2 = ran, q3 = await go(5, true), q4 = await go(45, false, 200), q5 = await go(45, true), q6 = await go(60, false, 5, true), q7 = await go(60, true, 5, true).then(() => "ok", () => "failed");
      ok(q1.got === "T" && n1 === 0 && q2.got === "H" && q2.both && n2 === 1 && q3.got === "H" && !q3.both && q3.error !== undefined && q4.got === "T" && q4.both && q5.got === "H" && q6.got === "T" && q7 === "failed", "a slow writer gets a backup, a quick one does not", [q1, q2, q3, q4, q5, q6, q7]); }
    const a = await pickAndWrite(env(good), pk, "Would Deanna like Daston's team?", "today", null, {}, undefined, pick);
    ok(a.tries === 1 && a.usd > 0.004 && a.pack.passages.length === 6 && !/daston|deanna/i.test(JSON.stringify(sent)), "Terra gets the picked passages and no reader names", a.usd);
    ok((await pickAndWrite(env(blank, good), pk, "q", "today", null, {}, undefined, pick)).tries === 2, "a blank answer is tried once more");
    sent.length = 0; const std = await pickAndWrite(env(good), pk, "q", "today", null, {}, undefined, pick), fast = await pickAndWrite(env(good), pk, "q", "today", null, {}, undefined, pick, { fast: true });
    ok(!("service_tier" in sent[0]) && sent[1].service_tier === "fast" && Math.abs(fast.usd - 0.004 - 2 * (std.usd - 0.004)) < 1e-9, "the fast tier is asked for only when wanted, and counted at twice the price", sent.map((x) => x.service_tier));
    const slow: any = { AI: { run: () => new Promise((r) => setTimeout(() => r(good), 60)) } }; ok(await pickAndWrite(slow, pk, "q", "today", null, {}, undefined, pick, { waitMs: 10 }).then(() => false, (e) => String(e).includes("timed out")) && (await pickAndWrite(slow, pk, "q", "today", null, {}, undefined, pick, { waitMs: 900 })).tries === 1, "the wait limit can be set");
    const bad = await pickAndWrite(env(blank, new Error("down")), pk, "q", "today", null, {}, undefined, pick).then(() => null, (e) => e);
    ok(bad && bad.usd > 0.004, "two failures raise an error that carries the cost", bad);
    ok((await pickAndWrite(env(good), pk, "q", "today", null, {}, undefined, (async () => { throw new Error("x"); }) as any)).pack.passages.length === PICK_MAX, "a failed pick still gets an answer"); }
  console.log(`${n - fails}/${n} passed`); process.exit(fails ? 1 : 0);
};
main();
