/** What a big trade means: what the checks refuse, whose take came before the deal, when a page is written and what it may cost, who may open it, and what it shows. The Davis trade of Dec 29 2026, by hand. Picture: --html <folder>. */
import * as fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { INSIDE } from "../src/app";
import { FONT_PATH, fontFile } from "../src/font";
import { hasNames } from "../src/nametap";
import { checkTrade, oneName, chooseTakes, draftOf, pageOf, savedTrade, splitTakes, stageOf, stillPending, TRADE_CAP_USD, tradesOn, tradeTick, whoOf, WORST_TRADE, writeTrade, type Raw, type TradeDraft, type TradeFacts } from "../src/tradepage";
import { dealt, renderTrade, tradeHtml, tradeName, tradePage } from "../src/tradeview";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, typeof x === "string" ? x : JSON.stringify(x)); } };
const J = JSON.parse(fs.readFileSync("scripts/fixtures/trade-ad.json", "utf8")), people = new Map<string, any>(J.facts.people), byId = (ids: number[]) => ids.map((i) => [...people.values()].find((p) => p.id === i));
const f: TradeFacts = { ...J.facts, people, must: byId(J.facts.must), stars: byId(J.facts.stars) }, now = new Date("2026-12-31T20:20:00Z");
const draft = (change?: (d: TradeDraft) => void): TradeDraft => { const d = draftOf(structuredClone(J.draft)); change?.(d); return d; }, why = (change: (d: TradeDraft) => void, facts = f) => checkTrade(draft(change), facts).map((p) => `${p.where}: ${p.why}`).join("; ");
const text = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>|<template>[\s\S]*?<\/template>|<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/’/g, "'");
const d1 = (db: DatabaseSync): any => { const st = (q: string, a: any[] = []): any => ({ bind: (...b: any[]) => st(q, b), first: async () => db.prepare(q).get(...a) ?? null, all: async () => ({ results: db.prepare(q).all(...a) }), run: async () => ({ meta: { changes: db.prepare(q).run(...a).changes } }) }); return { prepare: (q: string) => st(q) }; };

(async () => {
  // the checks
  ok(!checkTrade(draft(), f).length, "a true page passes", checkTrade(draft(), f));
  ok(/"LeBron" is not in/.test(why((d) => { d.sides[0].gain[0].text = "LeBron James likes it."; })), "a name nobody gave it");
  ok(/not in/.test(why((d) => { d.sides[0].gain[0].text = "Anthony Davis makes 81% of his shots at the rim."; })), "a number nobody gave it", why((d) => { d.sides[0].gain[0].text = "Anthony Davis makes 81% of his shots at the rim."; }));
  ok(/Moses Moody is missing/.test(why((d) => { d.moves = d.moves.filter((m) => m.who !== "Moses Moody"); })), "everyone in the deal is on the page");
  ok(/doesn't go to the Warriors/.test(why((d) => { d.moves[1].to = "Warriors"; })), "a man can't go where he came from", why((d) => { d.moves[1].to = "Warriors"; }));
  ok(/not a pick in the reports/.test(why((d) => { d.picks[0].year = "2031"; })), "a pick nobody reported");
  ok(/isn't on the Wizards after/.test(why((d) => { d.sides[1].star = "Anthony Davis"; })), "nobody stands on the poster of the team he left");
  ok(/weekday/.test(why((d) => { d.next[0].text = "Anthony Davis could play on Saturday."; })), "no weekday, the page is read for weeks");
  ok(/dash/.test(why((d) => { d.question = "They differ – how long can Stephen Curry's Warriors last?"; })), "no dashes");
  { const early = Object.keys(f.takes).find((k) => !f.takes[k].after)!; ok(/before the deal, and experts have talked since/.test(why((d) => { d.takes[0].take = early; })), "an old take isn't passed off as a view of the deal"); }
  ok(/must name him/.test(why((d) => { d.sides[1].poster = "Help for later"; })) && /say who AJ Dybantsa is/.test(why((d) => { d.sides[1].gain.pop(); })), "a face that wasn't in the trade is named and introduced");
  ok(/same face twice/.test(why((d) => { d.sides[0].gain[1].who = d.sides[0].gain[0].who; })) && /whole percent/.test(why((d) => { d.sides[0].gain[0].text = "He makes 75.4% there."; })) && /"coverages"/.test(why((d) => { d.sides[0].gain[0].text = "He can play many coverages."; })), "what the first real page got wrong: one face twice, decimals, words a newer fan doesn't know");
  { const g = oneName(draft((d) => { d.sides[1].gain[0].head = "Golden State's 2032 pick could land high"; d.sides[1].gain[0].text = "Washington gets it wherever it lands."; }), f).sides[1].gain[0]; ok(g.head === "The Warriors' 2032 pick could land high" && g.text === "The Wizards get it wherever it lands.", "one name per team", g); }
  ok(/biggest gain is the 2032 pick/.test(why((d) => { d.sides[1].when = "2027"; })) && /"timeline"/.test(why((d) => { d.sides[0].gain[0].text = "It fits their timeline."; })), "a poster's year is the pick's, and no front office words");
  { const p = pageOf(draft((d) => { d.sides[0].risk[0].who = "Warriors"; }), f, now)!, w = p.sides[0].risk[0].who; ok(w.k === "man" && /Butler/.test(w.name), "a row about a team shows the man it names, never an empty circle", w); }
  ok(/already stands beside it/.test(why((d) => { d.takes[0].text = "Nate Duncan thinks one pick is a fair price."; })), "a take doesn't repeat whose it is");
  { const g = { ...f, takes: { ...f.takes, V99: { ...f.takes[draft().takes[0].take], speaker: "Nekias Duncan" } } }, twin = (say: string) => checkTrade(draft((d) => { d.verdict.say = say; }), g).map((x) => x.why).join(" "); ok(/"Duncan" could be/.test(twin("Duncan likes it for Curry.")) && !/could be/.test(twin("Nate Duncan likes it for Curry.")), "two Duncans get their full names", twin("Duncan likes it for Curry.")); }
  ok(/used twice/.test(why((d) => { d.sides[0].gain[1].num = d.sides[0].gain[0].num; })), "a number stands once");
  ok(whoOf(f, "pick 2032", new Map())?.k === "pick" && whoOf(f, "Wizards", new Map())?.k === "team" && whoOf(f, "Nobody Here", new Map()) === null, "who may stand beside a row");

  // what is left of a bad draft
  { const p = pageOf(draft((d) => { d.sides[0].gain[1].text = "LeBron James likes it."; d.takes[0].text = "He scored 99 points."; }), f, now)!; ok(p.sides[0].gain.length === 1 && p.talk[0].said.length === 1 && p.talk[1].said.length === 1, "a false row and a false take are gone, the rest stands", p?.talk); }
  ok(pageOf(draft((d) => { d.sides[1].risk[0].text = "LeBron James likes it."; }), f, now) === null, "no page without a risk for both teams");
  { let asked = 0; const w = await writeTrade(f, async (_, u) => { asked++; if (asked === 1) return draft((d) => { d.moves.pop(); }); ok(/moves: Kristaps Porzingis is missing/.test(u), "told what was wrong"); return draft(); }, now); ok(asked === 2 && !w.notes.length && w.page.moves.length === 2, "written again once"); }
  { const e = await writeTrade(f, async () => ({}), now).catch((x) => String(x)); ok(/failed the check/.test(String(e)), "an empty answer is no page", String(e)); }

  // the page
  const p = pageOf(draft(), f, now)!, h = renderTrade(p, true, now), t = text(h);
  ok(tradeName(p) === "The AD trade" && /Agreed Tuesday, not official yet/.test(t), "its name, and that it isn't official", t.slice(0, 300));
  ok(p.moves[0].nick === "Warriors" && p.moves[1].men.length === 3 && p.moves[1].picks[0].year === "2032", "who went where, in the posters' order", p.moves);
  ok(t.indexOf("Why the Warriors did it") < t.indexOf("Why the Wizards did it") && t.indexOf("Why the Wizards did it") < t.indexOf("So was it worth it?") && t.indexOf("So was it worth it?") < t.indexOf("What's next"), "one order, top to bottom");
  ok(/#29 Warriors in shots at the rim/.test(t) && !/undefined|\bnull\b|NaN/.test(t), "a number says whose it is", t);
  ok(/Nate Duncan: yes/.test(t) && /Danny Leroux: no/.test(t), "both sides of a split");
  ok(!/could play his first Warriors game/.test(text(renderTrade(p, false, new Date("2027-01-04T17:00:00Z")))) && /bigger question is when Butler/.test(text(renderTrade(p, false, new Date("2027-01-04T17:00:00Z")))), "a day that has passed leaves");
  ok(dealt(p.agreed, false, new Date("2027-01-20T17:00:00Z")) === "Agreed Dec 29" && dealt(p.agreed, true, new Date("2026-12-29T22:00:00Z")) === "Agreed today, not official yet", "when it was agreed", dealt(p.agreed, false, new Date("2027-01-20T17:00:00Z")));
  { const old = Object.fromEntries(Object.entries(f.takes).filter(([, x]) => !x.after)), k = Object.keys(old), g = { ...f, takes: old, heard: 0 }, e = pageOf(draft((d) => { d.verdict.say = ""; d.takes = [{ team: "Wizards", take: k[0], yes: "no", text: "The Wizards need more than one pick." }]; }), g, now)!, x = text(renderTrade(e, true, now)); ok(e.before && /Experts haven't talked about the deal yet\. One had looked at a move like it before it happened/.test(x) && /Tim Legler wasn't sold/.test(x) && /\(Dec 21\)/.test(x), "in the first hours: what they said before, with the day", x.slice(-700)); }

  // before or after the deal
  const raw = (id: number, item: number, at: string, summary: string, o: Partial<Raw> = {}): Raw => ({ id, item, at, day: at.slice(0, 10), speaker: `Voice ${id}`, show: "A Show", facet: "trade", c: "headline", summary, who: '["a","b"]', ...o }), agreed = "2026-12-29T18:00:00.000Z";
  { const r = [raw(1, 1, "2026-12-29T13:00:00Z", "He likes the Davis trade."), raw(2, 1, "2026-12-29T13:00:00Z", "The Anthony Davis trade costs a pick."), raw(3, 2, "2026-12-29T13:00:00Z", "He likes the trade."), raw(4, 3, "2026-12-20T13:00:00Z", "Davis fits there."), raw(5, 4, "2026-12-30T13:00:00Z", "It is a win."), raw(6, 5, "2026-12-20T13:00:00Z", "He is hurt.", { who: "[]" })];
    const s = splitTakes(r, agreed, (x) => x.who !== "[]"), ids = (l: Raw[]) => l.map((x) => x.id).join(); ok(ids(s.since) === "1,2,5" && ids(s.early) === "4", "an episode stamped too early counts as after, one stray remark that morning as neither", [ids(s.since), ids(s.early)]); }
  { const many = Array.from({ length: 9 }, (_, i) => raw(i, i, agreed, `A different view of the trade ${i}`, { speaker: "Nate Duncan" })); ok(chooseTakes([...many, raw(20, 20, agreed, "x y", { speaker: "Guest A" })], () => 1).length === 5, "five at most from one voice, none from a nameless guest"); }

  // when it is written, and for how much
  ok(stageOf(0, 1e6) === 1 && stageOf(3, 1e6) === 2 && stageOf(3, 3 * 86400_000) === 3 && stageOf(1, 9 * 86400_000) === 1, "just broke, talked about, two days in");
  ok(WORST_TRADE < TRADE_CAP_USD / 5 && TRADE_CAP_USD === 3, "the cap leaves room for a trade's writings", WORST_TRADE);
  const db = new DatabaseSync(":memory:"); db.exec("CREATE TABLE jobs_settings (key TEXT PRIMARY KEY, value TEXT, updated_at INT)"); const set = (v: string) => db.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('trade_pages', ?)").run(v);
  const st = new DatabaseSync(":memory:"); st.exec("CREATE TABLE players (player_id INT, team_espn_id TEXT); CREATE TABLE injury_latest (player_id INT, short_comment TEXT, long_comment TEXT); INSERT INTO players VALUES (516, '9'); INSERT INTO injury_latest VALUES (516, 'Davis (trade pending) will not play on Wednesday.', '')");
  const env: any = { DB: d1(db), STATS_DB: d1(st) }, story: any = { id: 56, kind: "trade", happened: true, itemIds: [1], firstAt: agreed }, find = async () => [story, { ...story, id: 57, happened: false }, { ...story, id: 58, kind: "injury" }]; let calls = 0, heard = 0; const call = async () => { calls++; return draft(); }, tick = (at: string, c = call) => tradeTick(env, new Date(at), find as any, (async () => ({ ...f, heard })) as any, c);
  set("off"); ok((await tick("2026-12-29T19:04:00Z")) === null && !calls, "off: nothing is written");
  set("check"); ok((await tick("2026-12-29T18:14:00Z")) === null && (await tick("2026-12-29T19:05:00Z")) === null && !calls, "not in the first half hour, and every ten minutes only");
  ok((await tick("2026-12-29T19:04:00Z")) === "56:1" && (await tick("2026-12-29T19:14:00Z")) === null && calls === 1, "a trade that happened, once", calls);
  heard = 4; ok((await tick("2026-12-30T15:04:00Z")) === "56:2" && (await tick("2026-12-30T19:04:00Z")) === null && (await tick("2027-01-01T15:04:00Z")) === "56:3" && (await tick("2027-01-02T15:04:00Z")) === null && calls === 3, "again when experts have talked, and two days in, then never", calls);
  { const r = await tradePage(env, "56", false, now), v = await tradePage(env, "56", true, now); ok(/AD trade/.test(await r.text()) && /nothing on this trade yet/.test(await v.text()) && !(await tradesOn(env, [56])).size, "being checked: only signed in, and News doesn't lead to it"); set("on"); ok((await savedTrade(env, 56, true)) && (await tradesOn(env, [56, 9])).has(56) && !(await savedTrade(env, 9, true)), "on: everyone, from News"); }
  ok(await stillPending(env, p), "not official while ESPN says trade pending"); st.exec("UPDATE injury_latest SET short_comment = 'Davis (rest) is out Friday.'"); ok(!(await stillPending(env, p)), "official once the note is gone and he is on the new team");
  db.exec("DELETE FROM trade_pages"); const quiet = console.error; console.error = () => {}; const broken = async () => { calls++; throw new Error("no answer"); }; heard = 0; calls = 0;
  await tick("2026-12-29T19:04:00Z", broken as any); await tick("2026-12-29T19:14:00Z", broken as any); await tick("2026-12-29T19:44:00Z", broken as any); await tick("2026-12-29T20:44:00Z", broken as any); console.error = quiet; ok(calls === 2, "a failure is tried once more, half an hour later", calls);
  db.exec(`DELETE FROM trade_pages; INSERT INTO trade_pages (story_id, stage, status, at, month, usd) VALUES (1, 1, 'ok', 0, '2026-12', ${TRADE_CAP_USD - 0.01})`); const w = console.warn; console.warn = () => {}; calls = 0; ok((await tick("2026-12-29T19:04:00Z")) === null && !calls, "the month's money used up: nothing is written"); console.warn = w;

  // it is part of the app
  ok(INSIDE.test("/trade/56") && hasNames("/trade/56"), "opens without a reload, and names open their pages");
  const i = process.argv.indexOf("--html"); if (i > 0) { const font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`; fs.writeFileSync(`${process.argv[i + 1]}/trade.html`, (await tradeHtml(p, true, now).text()).replaceAll(FONT_PATH, font)); }
  console.log(bad ? `${bad} of ${n} failed` : `tradepage: ${n} checks passed`); process.exit(bad ? 1 : 0);
})();
