/** The week ahead on home: the row of days, hurt players days ahead, taps on later nights, and what a visitor sees. On the real week from Dec 29 2026. Run: npm run test:week */
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { boardFragment, tapGame, weekBoards } from "../src/live";
import { doneFor, laterOf } from "../src/livepack";
import { laterNights, nextTick, seasonTick } from "../src/nextgame";
import { pickGames } from "../src/picks";
import { learnedNow, saveTap, tapsOn } from "../src/taps";
import { outlookAhead, pastNights, starsLater, weekTick } from "../src/week";
import { dayLine, dayWord } from "../src/hometop";
const is = (a: string | null, b: string, m: string) => ok(a === b, m, a);
let bad = 0, n = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { bad++; console.error("FAIL", m, got); } };
const F = JSON.parse(readFileSync("scripts/fixtures/week-dec29.json", "utf8")), noon = new Date("2026-12-29T17:06:00Z"), later = (min: number) => new Date(+noon + min * 60_000);

const world = () => {
  const db = new DatabaseSync(":memory:"), st = (sql: string, b: any[] = []): any => ({ bind: (...x: any[]) => st(sql, x), run: async () => db.prepare(sql).run(...b), all: async () => ({ results: db.prepare(sql).all(...b) }), first: async () => db.prepare(sql).get(...b) ?? null });
  db.exec("CREATE TABLE kb_report (key TEXT PRIMARY KEY, value TEXT NOT NULL)"); const put = (k: string, v: unknown) => db.prepare("INSERT OR REPLACE INTO kb_report VALUES (?, ?)").run(k, JSON.stringify(v));
  put("games:week", { at: noon.toISOString(), nights: F.nights }); put("stars:now", { at: noon.toISOString(), report: noon.toISOString(), teams: F.stars }); put("teams:now", { v: 2, at: noon.toISOString(), season: "2026-27", teams: F.teams });
  return { db, put, env: { DB: { prepare: (s: string) => st(s), batch: async (xs: any[]) => { for (const x of xs) await x.run(); } } } as any };
};
const ev = (g: any, state = "pre") => ({ id: g.id, date: g.start, competitions: [{ status: { type: { state } }, competitors: (["home", "away"] as const).map((s) => ({ homeAway: s, score: "0", records: [{ type: "total", summary: g[s].record }], team: { id: g[s].id, abbreviation: g[s].abbr, displayName: g[s].name, shortDisplayName: g[s].short, color: g[s].color.slice(1) } })), broadcasts: [{ names: g.tv }] }] });
const net = (async (u: any) => { const d = /dates=(\d+)/.exec(String(u))?.[1], x = F.nights.find((n: any) => n.night === d); return d ? Response.json({ events: (x?.games ?? []).map((g: any) => ev(g)) }) : new Response("no", { status: 404 }); }) as typeof fetch;
/** What the line on top says and holds: the day shown, today, the last night with games. */
const top = (h: string) => { const m = /<div class="top dayl" data-now="(\d+)" data-eve="(\d*)">.*?<b>([^<]+)<\/b>/.exec(h); return m && `${m[3]} ${m[1]} ${m[2]}`; };

const main = async () => {
  /* ---- hurt players on a later night, from ESPN's own notes of Dec 28 2026 ---- */
  const L = (a: any, c: string, l: string, missed = 0) => laterOf(a, c, l, missed);
  ok(L("out", "The Warriors announced Monday that Curry has been diagnosed with a right knee bone bruise and is considered day-to-day.", "His next chance to suit up will come against the Rockets on Wednesday.") === "questionable", "day-to-day may play on another night");
  ok(L("out", "Post (ankle) has been ruled out for Tuesday's game against the Spurs.", "Post will miss his eighth consecutive game. His next chance to suit up will arrive Sunday, Jan. 3, against the Magic.", 7) === "questionable", "so may someone with a next chance to play");
  ok(L("out", "Hyland (right ankle sprain) is out for Monday's game against the Nuggets.", "The combo guard is out for a fourth time in Minnesota's past five contests.", 2) === "questionable" && L("out", "Duren (hamstring) has been ruled out for Sunday's game against Portland.", "Duren will miss a sixth consecutive contest due to right hamstring injury management.", 6) === "out", "out for one game: open after a few, not after many");
  for (const [c, l, m] of [["Jaquez (ankle) has been ruled out for Tuesday's game against the Thunder.", "Jaquez remains without a clear timetable to return. The 25-year-old swingman can be considered week-to-week.", 3], ["McBride (groin) has been ruled out for Sunday's game against Brooklyn.", "His next opportunity to return to action will come Wednesday against the Jazz, though he remains without a clear return timeline.", 8], ["Haliburton (hamstring) will be re-evaluated in approximately three weeks, Tony East of Forbes.com reports.", "", 2], ["Fox is expected to miss several weeks due to a right hamstring strain, Shams Charania of ESPN reports.", "", 1], ["Edwards (knee) is aiming for a mid-to-late January return, Shams Charania of ESPN reports.", "", 29], ["Shannon (wrist) remains out for Monday's game against Minnesota.", "The swingman can be deemed out indefinitely for the time being.", 3], ["Williams (ankle) has been ruled out for Monday's game against the Pacers.", "Williams remains sidelined following left ankle surgery, with no confirmed return date.", 4]] as const) ok(L("out", c, l, m) === "out", "stays out all week", c);
  ok(L("doubtful", "x is doubtful for Tuesday's game.", "") === "questionable" && L("probable", "", "") === "probable", "doubtful tonight is open later, probable is probable");

  /* ---- which nights ---- */
  const w = world(), { env } = w; ok(!(await weekTick(env, later(1))) && await weekTick(env, noon), "every ten minutes");
  const see = (who: string | null, night: string | null = null) => boardFragment(env, who, net, noon, night), home = await see("daston"), balls = async (who: string | null) => Object.entries(await weekBoards(env, who, net, noon)).map(([d, h]) => `${d.slice(4)}:${(h.match(/class="[^"]* lit\b/g) ?? []).length}`).join(); // how many orange games each later night's list has
  is(top(home), "Today 20261229 ", "the line says today");
  const free = await balls("daston"); ok(!/:0/.test(free) && free.split(",").length === 6, "every later night's list has our usual picks", free);
  const wed = F.nights[1].games.find((x: any) => x.home.abbr === "GS"), eve = new Set<string>(F.nights[0].games.flatMap((x: any) => [x.home.id, x.away.id])), o = outlookAhead(wed, { teams: F.teams } as any, eve)!, rest = outlookAhead(wed, { teams: F.teams } as any, new Set())!;
  const gs = F.teams.find((t: any) => t.abbr === "GS"), steph = gs.men.find((m: any) => m.name === "Stephen Curry"); ok(Math.abs(o.home.tonight - (gs.now + steph.cost - steph.worth / 2)) < 0.05, "a man who may be back costs his team half", [o.home, gs.now]); ok(Math.abs(o.margin - rest.margin - 1.5) < 1e-9, "a team that played the night before is a little worse", [o.margin, rest.margin]);
  ok(outlookAhead(wed, null, eve) === null && pickGames([wed], starsLater(F.stars), new Map()).size === 1, "no strengths saved: rated from the records");

  /* ---- a later night's list ---- */
  const d30 = await see("daston", "20261230"); ok(/data-night="20261230" data-ahead/.test(d30) && top(d30) === "Tomorrow 20261229 " && /Wednesday, December 30/.test(d30) && /worth watching tomorrow<|games tomorrow</.test(d30), "a day shows its own games, and the line and the headline say which day");
  ok(!/href="\/game\//.test(d30) && (d30.match(/class="ongame pre/g) ?? []).length === F.nights[1].games.length && /<i class="fc">[^]*?<u>Steph in doubt<\/u>/.test(d30) && !/margin/i.test(d30), "its games have no page yet, and a man who may play has a question mark");
  ok(/<u>Steph out/.test(JSON.stringify(await weekBoards(env, "daston", net, noon))) === false && !/data-ahead/.test(home), "tonight is not a later night");
  ok(!/data-ahead/.test(await see("daston", "20270301")) && !/data-ahead/.test(await see("daston", "1 OR 1")) && !/data-ahead/.test(await see("daston", "20261229")), "a day we don't have gives tonight");
  const boards = await weekBoards(env, "daston", net, noon); ok(Object.keys(boards).join() === "20261230,20261231,20270101,20270102,20270103,20270104" && boards["20261230"] === d30, "every later night at once, the same as one by one", Object.keys(boards));

  /* ---- taps ---- */
  const small = F.nights[6].games.find((x: any) => x.home.abbr === "UTAH").id, before = home.replace(/ago" data-at="\d+/g, "");
  const more = free.replace(/0104:(\d+)/, (_, n) => `0104:${+n + 1}`); ok(!("error" in await tapGame(env, "daston", small, 1, net, noon)) && await balls("daston") === more, "a game marked days ahead is orange in that night's list", await balls("daston"));
  ok(await balls(null) === free && !/Daston|data-tap/.test(await see(null) + JSON.stringify(await weekBoards(env, null, net, noon))), "a visitor sees our picks: no taps, no names, nothing to tap");
  const rows = (h: string) => h.replace(/ago" data-at="\d+/g, ""); ok(rows(await see("daston")) === rows(before), "and changes nothing in tonight's list");
  ok((await learnedNow(env, [], "20261229")).from === 0, "it teaches the picks nothing before that night");
  for (const x of F.nights[2].games) await tapGame(env, "daston", x.id, -1, net, noon); ok(/1231:0/.test(await balls("daston")) && /1231:0/.test(await balls("deanna")), "a night whose games were turned off has none"); for (const x of F.nights[2].games) await tapGame(env, "daston", x.id, 0, net, noon);
  await tapGame(env, "daston", small, 0, net, noon); ok(await balls("daston") === free && !(await tapsOn(env, [small], "home")).size, "taking it back leaves nothing behind");
  { // a friend's list holds their own marks and nobody else's, tonight and on a later night. Found on the test copy, Dec 29 2026: a friend's tap was saved, and home still read Daston's and Deanna's
    const sam = "v:f:sam", tonight = F.nights[0].games[0].id, pressed = (h: string, id: string) => /aria-pressed="true"/.test(h.split(`data-g="${id}"`)[1].split("data-g=")[0]), day = F.nights.find((n: any) => n.games.some((g: any) => g.id === small)).night, later = (who: string | null) => see(who, day);
    const was = pressed(await see(sam), tonight), clean = [await see(sam), await later(sam)].map(rows).join(); await tapGame(env, "daston", tonight, was ? -1 : 1, net, noon); await tapGame(env, "deanna", small, 1, net, noon);
    ok([await see(sam), await later(sam)].map(rows).join() === clean && !/Daston|Deanna/.test(clean) && await balls(sam) === free, "what the two of them mark changes nothing on a friend's list");
    const ours = [await see("daston"), await later("daston")].map(rows).join(); await tapGame(env, sam, tonight, was ? -1 : 1, net, noon); await tapGame(env, sam, small, 1, net, noon);
    ok(pressed(await see(sam), tonight) !== was && pressed(await later(sam), small) && await balls(sam) === more, "a friend's own marks are still there when the page opens again, on every night");
    ok([await see("daston"), await later("daston")].map(rows).join() === ours, "and change nothing on theirs"); for (const [w, id] of [["daston", tonight], ["deanna", small], [sam, tonight], [sam, small]]) await tapGame(env, w, id, 0, net, noon); }
  { // one list for the two of them (Daston, Dec 29 2026: "How can I make it shared and live between us"): each one's tap is on the other's next refresh, with the name, and never on a visitor's
    const day = F.nights.find((n: any) => n.games.some((g: any) => g.id === small)).night, row = async (who: string | null) => (await boardFragment(env, who, net, noon, day)).match(new RegExp(`data-g="${small}"[^>]*`))?.[0] ?? "";
    const before = await boardFragment(env, null, net, noon, day); await tapGame(env, "deanna", small, 1, net, noon);
    ok(/data-v="0" data-me="Daston" data-x="1" data-by="Deanna"/.test(await row("daston")), "what Deanna marks, Daston sees", await row("daston")); await tapGame(env, "deanna", small, 0, net, noon); await tapGame(env, "daston", small, 1, net, noon);
    ok(/data-v="0" data-me="Deanna" data-x="1" data-by="Daston"/.test(await row("deanna")), "what Daston marks, Deanna sees", await row("deanna")); ok(await boardFragment(env, null, net, noon, day) === before, "a visitor's list doesn't change"); await tapGame(env, "daston", small, 0, net, noon);
    ok(/data-x="0" data-by=""/.test(await row("deanna")), "taken back for one, gone for the other"); }
  const no = await tapGame(env, "daston", "401999999", 1, net, noon); ok("error" in no && no.status === 404, "a made-up game is refused", no);
  const seen = (v: number) => ({ night: "20270101", tips: new Map([["z", "2027-01-02T00:00Z"]]), seen: [{ id: "z", parts: { good: v, close: 0, stars: 0, follow: 0, tv: 0 }, late: false, pick: false }] }), kept = () => JSON.parse((w.db.prepare("SELECT games FROM tap_nights WHERE night='20270101'").get() as any).games)[0].parts.good;
  await saveTap(env, "daston", "z", 1, seen(1), noon); await saveTap(env, "daston", "z", 1, seen(2), new Date("2027-01-01T15:00Z")); await saveTap(env, "daston", "z", 1, seen(3), new Date("2027-01-01T20:00Z")); ok(kept() === 2, "the picks learn from the night as it looked that day, not days ahead", kept());

  /* ---- nights gone by: the last one in the row, the rest on the calendar ---- */
  { const n = (night: string, ids = ["1"]) => ({ night, ids }), w = (past?: string[], first = "20261230") => ({ taps: new Map(), strip: { at: "", past, nights: [n(first), n("20261231"), n("20270101")] } }) as any, all = ["20261228", "20261227", "20261130", "20261110", "20261020", "20260614"];
    ok(pastNights(w(all), "20261230").join() === "20261020,20261110,20261130,20261227,20261228", "last season isn't on the calendar", pastNights(w(all), "20261230"));
    is(top(dayLine(w(all), "20261230", "20261230")), "Today 20261230 20261228", "the way back is the last night with games"); is(top(dayLine(w(all), "20261230", "20261230", true)), "Tonight 20261230 20261228", "tonight once a game has started");
    is([["20261228", "Mon, Dec 28"], ["20261229", "Last night"], ["20261231", "Tomorrow"], ["20270102", "Sat, Jan 2"]].map(([n]) => top(dayLine(w(all), "20261230", n))!.replace(/ \d.*/, "")).join("|"), "Mon, Dec|Last night|Tomorrow|Sat, Jan", "every other day by name or date"); is([-300, -2, -1, 1, 6, 7].map((d) => dayWord(new Date(Date.UTC(2026, 11, 30 + d, 12)).toISOString().slice(0, 10).replace(/-/g, ""), "20261230")).join("|"), "on Mar 5|on Dec 28|last night|tomorrow|Tuesday|on Jan 6", "and inside a headline");
    ok(pastNights(w(["20261228"], "20261229"), "20261230").join() === "20261228,20261229", "just after 6 AM last night counts already"); is(top(dayLine(w(), "20261230", "20261230")), "Today 20261230 ", "saved before there was a past: no way back"); }

  /* ---- when something is missing ---- */
  const bare = world(); ok(top(await boardFragment(bare.env, "daston", net, noon)) === null, "nothing worked out yet: a date and no days to pick"); ok(JSON.stringify(await weekBoards(bare.env, null, net, noon)) === "{}", "and no later nights");
  ok(top(await boardFragment(env, "daston", net, later(60 * 5))) === null, "an old week is not shown"); bare.db.exec("DELETE FROM kb_report WHERE key='stars:now'"); ok(!(await weekTick(bare.env, noon)), "no star list, no week");
  const off = world(); off.put("games:week", { at: noon.toISOString(), nights: F.nights.map((x: any, i: number) => (i === 1 ? { ...x, games: [] } : x)) }); await weekTick(off.env, noon); const e = await boardFragment(off.env, "daston", net, noon, "20261230"); ok(/No games tomorrow/.test(e) && !!top(e), "a night without games says so");
  const t = world(); let asked = 0; await nextTick(t.env, new Date("2026-12-29T23:21:00Z"), (async (u: any) => (asked++, net(u))) as any); const got = JSON.parse((t.db.prepare("SELECT value FROM kb_report WHERE key='games:week'").get() as any).value); ok(asked === 8 && got.nights.length === 8 && got.nights[0].games.length === 9 && got.nights[1].games.some((x: any) => x.tv.length), "the week comes from the same eight reads as each team's next game", asked);
  /* ---- the rest of the season, on the calendar ---- */
  { const s = world(), days = (a: string, k: number) => new Date(Date.parse(a) + k * 86400_000).toISOString().slice(0, 10).replace(/-/g, ""), off = (d: string) => d > "20270411" || (d >= "20270212" && d <= "20270217"), reads: string[] = [], at = (m: number) => new Date(Date.parse("2026-12-29T17:03:00Z") + m * 60_000);
    const src = F.nights[1].games, mk = (d: string) => src.map((g: any, i: number) => ({ ...g, id: `4020${d.slice(4)}${i}`, start: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T23:30Z`, home: { ...g.home, record: "0-0" } }));
    const league = (async (u: any) => { const d = /dates=(\d+)/.exec(String(u))![1]; if (F.nights.some((n: any) => n.night === d)) return net(u); reads.push(d); return Response.json({ events: d === "20270214" ? [ev({ ...src[0], id: "402999999", home: { ...src[0].home, id: "132" } })] : off(d) ? [] : mk(d).map((g: any) => ev(g)) }); }) as typeof fetch;
    ok(await seasonTick(s.env, at(1), league) === 0 && await seasonTick(s.env, at(0), league) === 24 && reads[0] === "20270106", "24 nights at a time, from where the week ends", reads[0]); let runs = 1; while (await seasonTick(s.env, at(5 * runs), league)) runs++;
    const all = await laterNights(s.env, "20270105"); ok(runs <= 6 && all[0] === "20270106" && all.at(-1) === "20270411" && !all.includes("20270214") && all.includes("20270218") && reads.length <= 120, "to the last night of the regular season, past the All-Star break, and then it stops", [runs, all.length, reads.length, all.at(-1)]);
    const once = reads.length; ok(await seasonTick(s.env, at(60), league) === 0 && await seasonTick(s.env, at(24 * 60), league) > 0 && reads.length > once, "each night is read again a day later");
    s.put("games:week", { at: noon.toISOString(), nights: F.nights }); await weekTick(s.env, noon); const see = (who: string | null, night: string | null = null) => boardFragment(s.env, who, league, noon, night), h = await see("daston"), cal = /data-cal="([^"]*)"/.exec(h)![1].split(",");
    ok(cal.includes("20261230") && cal.at(-1) === "20270411" && !cal.includes("20270214") && new Set(cal).size === cal.length, "the calendar opens every one of them", cal.slice(0, 9));
    const far = await see("daston", "20270310"), gs = far.split("data-g=").find((x) => /Warriors/.test(x)) ?? ""; ok(/data-night="20270310" data-ahead/.test(far) && /^Wed, Mar 10 20261229 /.test(top(far) ?? "") && /on Mar 10</.test(far) && (far.match(/class="ongame pre/g) ?? []).length === src.length && !/href="\/game\//.test(far), "a night in March: its date, every game, no page to open yet", far.slice(0, 300));
    ok(!/ doubtful<|<s class="fc|<u>[^<]* out<\/u>/.test(far) && /<u>Steph<\/u>/.test(gs) && / in doubt<\/u><\/i>/.test(far), "nobody is ruled out weeks ahead, and who is out for long has a question mark", gs.slice(0, 900)); ok(!/>0-0</.test(far), "records are today's, not the ones the schedule was read with");
    const v = await see(null, "20270310"); ok(!/data-tap|Daston/.test(v) && /data-ahead/.test(v), "a visitor can look, and has nothing to tap"); ok(!/data-ahead/.test(await see("daston", "20270214")) && !/data-ahead/.test(await see("daston", "20270801")), "a day without games gives tonight");
    const id = mk("20270310")[2].id, pressed = async () => /aria-pressed="true"/.test((await see("daston", "20270310")).split(`data-g="${id}"`)[1].split("data-g=")[0]), was = await pressed(); ok(!("error" in await tapGame(s.env, "daston", id, was ? -1 : 1, league, noon)) && await pressed() !== was, "a ball in March can be tapped, and stays");
    ok((s.db.prepare("SELECT night FROM game_taps").get() as any).night === "20270310" && /data-night="20261229"/.test(await see("daston")) && (await see("daston")).replace(/ago" data-at="\d+/g, "") === h.replace(/ago" data-at="\d+/g, ""), "it is kept for that night and changes nothing this week"); const no = await tapGame(s.env, "daston", "4020", 1, league, noon); ok("error" in no && no.status === 404, "part of a game's number is no game", no);
    s.db.exec("DELETE FROM season_games"); ok(/data-cal="/.test(await see("daston")) && !/data-ahead/.test(await see("daston", "20270310")), "no schedule yet: home as it was");
    ok(doneFor("Smith (knee) will undergo season-ending surgery.", "") && doneFor("", "He will miss the rest of the 2026-27 season.") && doneFor("Lee is out for the season.", "") && !doneFor("Fox is expected to miss several weeks.", "He should avoid season-ending surgery.") && !doneFor("Irving has yet to make his season debut.", "He is out for the seasonal flu."), "done for the season, in the note's own words"); }
  /* ---- the last game is over, 1:36 AM: still tonight, tomorrow a tap away ---- */
  { const o = world(), late = new Date("2026-12-30T06:36:00Z"), end = (async (u: any) => { const d = /dates=(\d+)/.exec(String(u))?.[1]; return Response.json({ events: (F.nights.find((x: any) => x.night === d)?.games ?? []).map((x: any) => ev(x, d === "20261229" ? "post" : "pre")) }); }) as typeof fetch;
    o.put("games:week", { at: late.toISOString(), nights: F.nights }); o.put("stars:now", { at: late.toISOString(), report: late.toISOString(), teams: F.stars }); o.put("teams:now", { v: 2, at: late.toISOString(), season: "2026-27", teams: F.teams }); await weekTick(o.env, late);
    const h = await boardFragment(o.env, "daston", end, late), t = await boardFragment(o.env, "daston", end, late, "20261230"), all = await weekBoards(o.env, "daston", end, late);
    ok(/data-night="20261229"/.test(h) && /^Tonight 20261229/.test(top(h) ?? ""), "home and its line stay on tonight", top(h));
    ok(/data-ahead/.test(t) && (t.match(/href="\/game\//g) ?? []).length === F.nights[1].games.length && !/href="\/game\//.test(all["20261231"]), "tomorrow's games open their pages, the day after's don't");
    const day = new Date("2026-12-30T11:06:00Z"); o.put("stars:now", { at: day.toISOString(), report: day.toISOString(), teams: F.stars }); o.put("teams:now", { v: 2, at: day.toISOString(), season: "2026-27", teams: F.teams }); await weekTick(o.env, day); const m = await boardFragment(o.env, "daston", end, day); ok(/data-night="20261230"/.test(m) && !/data-ahead/.test(m) && /^[^<]*20261230/.test(top(m) ?? ""), "at 6 AM it moves on", top(m)); }
  console.log(bad ? `${bad} of ${n} FAILED` : `${n}/${n} passed`); process.exit(bad ? 1 : 0);
};
main();
