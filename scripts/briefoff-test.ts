/** Tests for the off-court brief (src/briefoff.ts). Report text is from real Hoops Rumors posts, Dec 22 2026. No model is called. Run: npm run test:briefoff */
import { DatabaseSync } from "node:sqlite";
import type { BigStory } from "../src/bigstories";
import { BRIEF_CAP_USD } from "../src/brief";
import { checkOff, offDraft, OFF_DDL, offTick, strangers, tidyOff, WORST_OFF, type OffDraft, type OffRef } from "../src/briefoff";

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
  const kb = new DatabaseSync(":memory:"); kb.exec(`CREATE TABLE jobs_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE briefs(day TEXT PRIMARY KEY, usd REAL); ${OFF_DDL}`);
  if (on) kb.exec("INSERT INTO jobs_settings VALUES ('brief_off','on')"); return { kb, env: { DB: d1(kb) } as any };
};
const story = (o: Partial<BigStory> = {}): BigStory => ({ id: 1, title: "Bucks fire Jon Horst", what: null, size: 72, standing: "confirmed", kind: "firing", claim: null, basis: null, firstAt: "2026-12-22T22:49:00Z", updatedAt: "2026-12-22T22:49:00Z", itemIds: [1], names: [], happened: true, experts: [], court: "off", ...o }), at = new Date("2026-12-23T11:40:00Z");
(async () => {
  let asked = 0; const find = (l: BigStory[]) => async () => { asked++; return l; };
  { const w = world(false); await offTick(w.env, at, find([story()])); ok(asked === 0, "nothing runs until it is switched on"); }
  { const w = world(); await offTick(w.env, at, find([story({ court: "on" })])); const r = w.kb.prepare("SELECT status, usd FROM briefs_off").get() as any; ok(r.status === "empty" && r.usd === 0, "a day with nothing big off the court costs nothing"); await offTick(w.env, new Date(at.getTime() + 3600_000), find([story()])); ok(asked === 1, "and is not looked at twice"); }
  { const w = world(); await offTick(w.env, at, find([story({ happened: false, experts: ["Zach Lowe"] })])); ok((w.kb.prepare("SELECT status FROM briefs_off").get() as any).status === "empty", "a rumor alone never makes a brief"); }
  { const w = world(); w.kb.prepare("INSERT INTO briefs VALUES ('2026-12-10', ?)").run(BRIEF_CAP_USD - WORST_OFF / 2); await offTick(w.env, at, find([story()])); const r = w.kb.prepare("SELECT status, attempts FROM briefs_off").get() as any; ok(r.status === "new" && r.attempts === 0, "both briefs share one monthly limit, and it stops before any call"); }
  console.log(`${n - fails}/${n} off-court brief checks passed`); process.exit(fails ? 1 : 0);
})();
