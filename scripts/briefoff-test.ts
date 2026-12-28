/** Tests for the off-court brief (src/briefoff.ts). Report text is from real Hoops Rumors posts, Dec 22 2026. No model is called. Run: npm run test:briefoff */
import { DatabaseSync } from "node:sqlite";
import type { BigStory } from "../src/bigstories";
import { BRIEF_CAP_USD, briefNews, briefPage } from "../src/brief";
import { checkOff, offDraft, OFF_DDL, offStories, offTick, strangers, tidyOff, WORST_OFF, type OffDraft, type OffRef } from "../src/briefoff";

let fails = 0, n = 0;
const ok = (c: unknown, msg: string) => { n++; if (!c) { fails++; console.log("FAIL", msg); } };
const HORST = "The Bucks have decided to fire general manager Jon Horst. The violation with Gary Trent Jr. resulted in the Bucks being fined $15MM and forfeiting two future first-round picks. It doesn't control its own first-rounder until 2033. At 5-26, the Bucks currently rank last in the Eastern Conference.";
const refs: Record<string, OffRef> = {
  N1: { text: `Bucks Fire General Manager Jon Horst. ${HORST}`, sec: 0, standing: "confirmed" },
  N2: { text: "Expansion. The new Vegas team is scheduled to join the league for the start of the 2029/30 season. The Vegas franchise will become the league's 31st team.", sec: 1, standing: "confirmed" },
  N3: { text: "Nets talk. The Nets have called the Bucks about Ryan Rollins.", sec: 2, standing: "talk" },
};
const D = (o: Partial<OffDraft> = {}): OffDraft => ({ headline: "Bucks fire Jon Horst with no quick way back.", call: "Expect a long rebuild.", used: ["N1"], rows: [
  { tag: "Why now", bold: "The league just punished the team", rest: "It loses two first-round picks and $15 million over Gary Trent Jr.", court: "", used: ["N1"] },
  { tag: "Way out", bold: "Losing doesn't help", rest: "The Bucks don't control their own first-round pick until 2033.", court: "", used: ["N1"] }], also: [
  { tag: "League", bold: "Las Vegas gets the 31st team", rest: "", court: "Nothing until 2029-30.", used: ["N2"] }], ...o });
const facts = (d: OffDraft) => checkOff(d, refs).filter((p) => p.fact);

ok(facts({ ...D(), also: [{ ...D().also[0], bold: "Vegas gets the league's 31st team" }] }).length === 0, `true lines pass: ${JSON.stringify(facts(D()))}`);
const row = (rest: string, used = ["N1"]) => facts(D({ rows: [{ tag: "x", bold: "The Bucks move on", rest, court: "", used }, ...D().rows], also: [] }));
ok(row("They were fined $25 million.").length === 1, "a wrong number fails");
ok(row("They may call Masai Ujiri.").some((p) => /Masai|Ujiri/.test(p.why)), "a name that is in no report fails");
ok(row("The Bucks are 5-26.").length > 0, "a win-loss record fails: it is old by morning");
ok(row("Horst was fired Tuesday.").length > 0, "a weekday fails");
ok(row("Ryan Rollins is going to the Nets.", ["N3"]).some((p) => /talked about/.test(p.why)) && row("The Nets may want Ryan Rollins.", ["N3"]).length === 0, "talk has to be worded as talk");
ok(facts(D({ headline: "The Nets may want Ryan Rollins.", used: ["N3"] })).some((p) => /rumor/.test(p.why)), "a rumor never leads (Bulls, Dec 22)");
ok(strangers("Horst's exit hurts.", ["N1"], refs).length === 0 && strangers("Losing hurts Milwaukee.", ["N1"], refs).join() === "Milwaukee", "a possessive is the same name; the first word of a sentence is not a name");
ok(tidyOff(D({ headline: "Lakers fire Jon Horst." }), refs) === null, "a wrong headline means no brief");
{ const t = tidyOff(D({ also: [{ tag: "League", bold: "The new Vegas team joins the league", rest: "", court: "Nothing until 2035.", used: ["N2"] }] }), refs); ok(t?.also.length === 1 && t.also[0].court === "", "a wrong on-court line goes, its story stays"); }
ok(offDraft({ also: [{ bold: "x.", court: "On the court: no effect" }] }).also[0].court === "no effect" && offDraft(null).rows.length === 0, "the model's JSON is read whatever it left out");

/* ---------- the morning run ---------- */
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: Number(db.prepare(q).run(...a).changes) } }) }); return { prepare: (q: string) => st(q) }; };
const world = (on = true) => {
  const kb = new DatabaseSync(":memory:"); kb.exec(`CREATE TABLE jobs_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE briefs(day TEXT PRIMARY KEY, usd REAL); CREATE TABLE items(id INTEGER PRIMARY KEY, title TEXT, published_at TEXT); ${OFF_DDL}`);
  if (on) kb.exec("INSERT INTO jobs_settings VALUES ('brief_off','on')"); return { kb, env: { DB: d1(kb) } as any };
};
const story = (o: Partial<BigStory> = {}): BigStory => ({ id: 1, title: "Bucks fire Jon Horst", what: null, size: 72, standing: "confirmed", kind: "firing", claim: null, basis: null, firstAt: "2026-12-22T22:49:00Z", updatedAt: "2026-12-22T22:49:00Z", itemIds: [1], names: [], happened: true, experts: [], court: "off", ...o }), at = new Date("2026-12-23T11:40:00Z");
(async () => {
  let asked = 0; const find = (l: BigStory[]) => async () => { asked++; return l; };
  { const w = world(false); await offTick(w.env, at, find([story()])); ok(asked === 0, "nothing runs until it is switched on"); }
  { const w = world(); await offTick(w.env, at, find([story({ court: "on" })])); const r = w.kb.prepare("SELECT status, usd FROM briefs_off").get() as any; ok(r.status === "empty" && r.usd === 0, "a day with nothing big off the court costs nothing"); await offTick(w.env, new Date(at.getTime() + 3600_000), find([story()])); ok(asked === 1, "and is not looked at twice"); }
  { const w = world(); await offTick(w.env, at, find([story({ happened: false, experts: ["Zach Lowe"] })])); ok((w.kb.prepare("SELECT status FROM briefs_off").get() as any).status === "empty", "a rumor alone never makes a brief"); }
  { const w = world(); w.kb.prepare("INSERT INTO briefs VALUES ('2026-12-10', ?)").run(BRIEF_CAP_USD - WORST_OFF / 2); await offTick(w.env, at, find([story()])); const r = w.kb.prepare("SELECT status, attempts FROM briefs_off").get() as any; ok(r.status === "new" && r.attempts === 0, "both briefs share one monthly limit, and it stops before any call"); }
  /* ---------- which day a story belongs to: real ones, Dec 20 to 27 2026 ---------- */
  {
    const kb = new DatabaseSync(":memory:"); kb.exec(`CREATE TABLE items(id INTEGER PRIMARY KEY, title TEXT, published_at TEXT); ${OFF_DDL}`); const env: any = { DB: d1(kb) }, item = (id: number, title: string, t: string) => kb.prepare("INSERT INTO items VALUES (?,?,?)").run(id, title, t);
    item(1334, "Bucks Evaluating Future Of General Manager Jon Horst", "2026-12-20T03:40:33.000Z"); item(1407, "Bucks Fire General Manager Jon Horst", "2026-12-22T22:49:00.000Z"); item(1469, "Haynes: DeRozan's Future With Nuggets &#8216;In Question'", "2026-12-24T16:19:34.000Z"); item(1489, "DeMar DeRozan Away From Nuggets, Sides May Part Ways", "2026-12-24T23:35:00.000Z"); item(1584, "Adelman Addresses DeRozan's Absence", "2026-12-26T05:00:01.000Z"); item(1390, "Rockets Notes: Durant, Smith", "2026-12-22T04:15:46.000Z"); item(1616, "Kevin Durant Says", "2026-12-24T16:04:58.000Z");
    const all = [story({ id: 12, title: "Bucks Fire General Manager Jon Horst", firstAt: "2026-12-20T03:40:33.000Z", updatedAt: "2026-12-22T22:49:00.000Z", itemIds: [1334, 1407] }), story({ id: 29, size: 75, title: "DeMar DeRozan Away From Nuggets, Sides May Part Ways", firstAt: "2026-12-24T16:19:34.000Z", updatedAt: "2026-12-26T05:00:01.000Z", itemIds: [1469, 1489, 1584] }), story({ id: 21, size: 75, title: "Rockets forward Kevin Durant had his Nike deal terminated", firstAt: "2026-12-22T04:15:46.000Z", updatedAt: "2026-12-24T16:04:58.000Z", itemIds: [1390, 1616] })];
    const on = async (d: string) => (await offStories(env, new Date(Date.parse(`${d}T11:35:00Z`) - 86400_000), new Date(`${d}T11:35:00Z`), async (_e, from, to) => all.filter((s) => s.firstAt >= from.toISOString() && s.firstAt < to.toISOString()))).map((s) => s.id).join(), days: string[] = []; for (let d = 20; d <= 27; d++) days.push(`${d}:${await on(`2026-12-${d}`)}`);
    ok(days.join(" ") === "20: 21: 22:21 23:12 24: 25:29 26: 27:", `a story that was talk on Dec 20 runs the morning after it happens, once (${days.join(" ")})`);
    kb.prepare("INSERT INTO briefs_off(day,status,at,stories) VALUES ('2026-12-24','ok',1,?)").run(JSON.stringify([{ id: 29, size: 75 }])); ok((await on("2026-12-25")) === "", "a story already in a brief doesn't run again");
    kb.prepare("UPDATE briefs_off SET stories = ?").run(JSON.stringify([{ id: 29, size: 60 }])); ok((await on("2026-12-25")) === "29", "unless it has grown since");
  }
  /* ---------- the pages ---------- */
  {
    const line = (tag: string, bold: string) => ({ tag, bold, rest: "", flag: "just talk", used: [] }), on = { headline: "The Lakers win on steals.", call: "", rows: [line("Steals", "They rank third")], graph: null, also: [], trade: line("Trade idea", "Bucks could move Herro"), quietFrom: null, sources: [], asOf: "2026-12-23" };
    const off = { headline: "Bucks fire Jon Horst.", call: "Expect a committee.", rows: [{ tag: "Why now", bold: "He broke the cap rules", rest: "", court: "", used: ["N1"] }], also: [{ tag: "League", bold: "Las Vegas gets a team", rest: "", court: "Nothing until 2029-30", used: ["N2"] }], sources: [{ title: "Bucks Fire <GM>", show: "Hoops Rumors", date: "2026-12-22", url: "https://www.hoopsrumors.com/x" }, { title: "No link", show: "A show", date: "2026-12-22", url: null }] };
    const kb = new DatabaseSync(":memory:"); kb.exec(`CREATE TABLE jobs_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE briefs(day TEXT PRIMARY KEY, status TEXT, brief TEXT); ${OFF_DDL}`);
    const env: any = { DB: d1(kb) }, morning = new Date("2026-12-23T13:00:00Z"), read = async (day?: string, o = false, now = morning) => (await briefPage(env, day, now, o)).text(), set = (v: string) => kb.prepare("INSERT OR REPLACE INTO jobs_settings VALUES ('brief_off', ?)").run(v);
    kb.prepare("INSERT INTO briefs VALUES ('2026-12-23','ok',?), ('2026-12-22','ok',?)").run(JSON.stringify(on), JSON.stringify(on)); const put = kb.prepare("INSERT INTO briefs_off(day,status,at,brief) VALUES (?,?,1,?)"); put.run("2026-12-23", "ok", JSON.stringify(off)); put.run("2026-12-22", "empty", null);
    ok(!/off the court/i.test((await briefNews(env, morning)).top) && !/brief\/off/.test(await read()) && /Bucks could move Herro/.test(await read()) && !/Horst/.test(await read(undefined, true)), "switched off: nothing on News, no switch, no page, and the trade idea stays where it was");
    set("on"); const home = await briefNews(env, morning), a = await read(), b = await read(undefined, true);
    ok(/<h1>The Lakers win on steals\.<\/h1>/.test(home.top) && /Off the court, Wednesday<\/p><h2>Bucks fire Jon Horst\.<\/h2>/.test(home.top) && /He broke the cap rules/.test(home.top) && home.top.indexOf("Lakers") < home.top.indexOf("Horst"), "News holds both briefs in full, on-court first");
    ok(/Las Vegas gets a team/.test(home.more) && /Bucks could move Herro\.<\/b> <em>just talk<\/em>/.test(home.more) && !/Herro/.test(home.top), "and the smaller points, a trade idea marked as talk, go under the stories");
    ok(/href="\/brief\/off\/2026-12-23"/.test(a) && !/Herro/.test(a), "the on-court brief links to it and hands over the trade idea");
    ok(/Expect a committee/.test(b) && /On the court: Nothing until 2029-30\./.test(b) && /Herro/.test(b) && /href="\/brief\/2026-12-23"/.test(b), "the off-court page holds its stories, what each changes on the court, and the trade idea");
    ok(/<a href="https:\/\/www\.hoopsrumors\.com\/x"[^>]*>Bucks Fire &lt;GM&gt;<\/a>/.test(b) && /No link/.test(b) && !/Stats as of/.test(b), "its sources link to the reports, safely");
    const quiet = await read("2026-12-22"); ok(!/brief\/off/.test(quiet) && /Herro/.test(quiet) && /Nothing big/.test(await read("2026-12-22", true)), "a quiet day has no switch and keeps its trade idea");
    ok((await briefNews(env, new Date("2026-12-24T13:00:00Z"))).top === "" && /latest one/.test(await read(undefined, true, new Date("2026-12-24T18:00:00Z"))), "yesterday's is never shown as today's");
    ok(/No off-court brief/.test(await read("2026-12-01", true)), "a day without one says so");
  }
  console.log(`${n - fails}/${n} off-court brief checks passed`); process.exit(fails ? 1 : 0);
})();
