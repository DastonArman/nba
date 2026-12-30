/** Home once games are on: what is said about a game, which group it belongs in, and that a tap doesn't move it. Leads marked "real" are Dec 27 2026's, with the margins saved before tip. Run: npm run test:gamenow */
import { lion } from "../src/lion";
import { onNow } from "../src/gamelist";
import { groupsOf, nowOf, type Placed } from "../src/gamenow";
import type { GameRow } from "../src/live";
import type { Today } from "../src/picks";
let bad = 0, n = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { bad++; console.error("FAIL", m, got); } };

const side = (id: string, short: string, score = 0) => ({ id, abbr: short, name: short, short, score, record: "", color: "#123456" });
const game = (id: string, home: string, hs: number, away: string, as: number, state: "pre" | "in" | "post" = "in", detail = "5:00 - 3rd") => ({ id, state, detail, start: "2026-12-28T00:00Z", home: side("h" + id, home, hs), away: side("a" + id, away, as), tv: [] }) as GameRow;
const L = (s: string) => s.split(" ").map((q) => { const [x, y] = q.split(":").map(Number); return { x, y }; });
const say = (g: GameRow, line: string, margin: number | null, w: string[] = []) => { const r = nowOf(g, L(line), margin, w); return `${r.odd === null ? "?" : r.odd ? "odd" : "usual"} ${r.hot} | ${r.text}`; };
const is = (got: string, want: string, m: string) => ok(got === want, m, `"${got}"`);

is(say(game("1", "Kings", 80, "Jazz", 86), "0:0 144:6 336:-7 432:-12 528:-17 720:-13 768:-18 1008:-8 1152:-16 1296:-17 1488:-14 1584:-9 1680:-11 1827:-6", -0.58), "usual 0 | Kings cut an 18-point hole to 6", "real: a hole cut is worth saying, and no surprise by itself");
is(say(game("2", "Knicks", 58, "Nets", 63), "0:0 96:7 384:-4 432:1 624:-5 912:0 1296:2 1392:-4 1549:-5", 7.37), "usual 0 | Close: Nets by 5", "real: an underdog up 5 just after half isn't an upset yet");
is(say(game("2", "Knicks", 58, "Nets", 68), "0:0 912:0 1392:-4 1549:-10", 7.37), "odd 1 | Upset so far: Nets by 10", "up 10 it is");
is(say(game("3", "Heat", 74, "Raptors", 76), "0:0 720:11 1008:20 1200:14 1344:7 1440:4 1680:1 1728:-2", 10.77), "odd 1 | Raptors came back from 20 down", "real: a 20-point lead erased");
is(say(game("4", "Pistons", 31, "Hawks", 14), "0:0 288:6 480:10 624:17 648:17", 3.3), "usual 0 | Pistons off to a huge start", "real: nothing is unexpected in the first quarter");
is(say(game("5", "Magic", 71, "Wizards", 55), "0:0 720:2 1248:12 1440:7 1743:16", 4.47), "usual 0 | Magic running away with it", "real: up 16 isn't a blowout yet");
is(say(game("5", "Magic", 113, "Wizards", 91), "0:0 720:2 1743:16 2828:22", 4.47), "usual 0 | Magic running away with it", "real: a small favorite running away with it is no surprise (his word)");
is(say(game("5", "Pistons", 65, "Hawks", 40, "in", "Halftime"), "0:0 624:17 1440:25", 3.3), "usual 0 | Pistons running away with it", "real: the same at half");
is(say(game("5", "Spurs", 95, "Hawks", 63), "0:0 1440:20 2010:32", 2.55), "odd 0 | Much bigger lead than expected: Spurs by 32", "real: far past what we expected, and the line says why");
is(say(game("5", "Magic", 113, "Bucks", 92, "post", "Final"), "0:0 2880:21", 4.47), "usual 0 | ", "real: the one he flagged");
is(say(game("5", "Magic", 121, "Bucks", 90, "post", "Final"), "0:0 2880:31", 4.47), "odd 0 | Much bigger win than expected: Magic by 31", "a finished one says why too");
is(say(game("5", "Kings", 60, "Jazz", 82), "0:0 1440:-20 1600:-22", -0.58), "odd 0 | Should have been close: Jazz by 22", "a blowout in an even game");
is(say(game("5", "Nuggets", 70, "Pacers", 40), "0:0 720:15 1600:30", 11.64), "usual 0 | Nuggets running away with it", "and not when it was favored by about 10");
is(say(game("5", "Pacers", 40, "Nuggets", 70), "0:0 720:-15 1600:-30", -9.6), "usual 0 | Nuggets running away with it", "9.6 is about 10, home or away");
is(say(game("6", "Rockets", 102, "Thunder", 119, "post", "Final"), "0:0 2880:-17", 21.38, ["SGA", "Chet"]), "odd 0 | Big upset: Thunder won without SGA and Chet", "real: a finished game follows the Last night rule");
is(say(game("7", "Spurs", 104, "Hornets", 100, "post", "Final"), "0:0 2880:4", 6), "usual 0 | ", "a normal result says nothing");
is(say(game("8", "Spurs", 104, "Hornets", 80, "post", "Final"), "0:0 2880:24", null), "? 0 | ", "no margin saved: never called expected or not");
is(say(game("8", "Spurs", 60, "Hornets", 58), "0:0 1500:2", null), "? 0 | Close: Spurs by 2", "the same while it is on");
is(say(game("9", "Spurs", 100, "Hornets", 98, "in", "2:00 - 4th"), "0:0 1200:6 2700:1", 5), "usual 2 | Close late: Spurs by 2", "the printed score is used, even when the play list is behind");
is(say(game("9", "Spurs", 98, "Hornets", 98, "in", "2:00 - 4th"), "0:0 1200:6 2700:1", 5), "usual 2 | Tied late", "tied late");
is(say(game("9", "Spurs", 0, "Hornets", 0, "in", "12:00 - 1st"), "0:0", 5), "usual 0 | ", "just tipped off: nothing to say");
is(say(game("9", "Thunder", 62, "Nets", 60), "0:0 1440:5 2400:2", 27), "odd 0 | Closer than expected: Thunder by 2", "a heavy favorite in a close game");
{ // harder to earn than to keep: the same score reads by how the game got there
  const g = game("9", "Spurs", 74, "Hornets", 77); is(say(g, "0:0 1440:-9 1700:-8 2000:-3", 4), "odd 1 | Upset so far: Hornets by 3", "called an upset, still one while the lead shrinks"); is(say(g, "0:0 1440:3 1700:1 2000:-3", 4), "usual 0 | Close: Hornets by 3", "not one the moment an underdog goes ahead"); }
for (const [a, b] of [["7.37", "-7.37"]]) { const x = nowOf(game("a", "Knicks", 58, "Nets", 70), L("0:0 800:-5 1549:-12"), +a), y = nowOf(game("a", "Nets", 70, "Knicks", 58), L("0:0 800:5 1549:12"), +b); ok(JSON.stringify(x) === JSON.stringify(y), "home and away swapped say the same"); }

{ // every game in exactly one group
  const P = (id: string, state: "pre" | "in" | "post", o: Partial<Placed<GameRow>> = {}, now: Partial<NonNullable<Placed<GameRow>["now"]>> = {}): Placed<GameRow> => ({ g: game(id, "H", 1, "A", 0, state), now: state === "pre" ? null : { text: "", odd: false, hot: 0, ...now }, want: false, yes: false, no: false, dark: false, score: 50, ...o });
  const all = [P("01", "in", { want: true }), P("02", "in", { want: true }, { text: "X running away with it" }), P("03", "in", { want: true, yes: true }), P("04", "in", {}, { hot: 1, odd: true }), P("05", "in", { score: 20 }, { hot: 1, odd: true }), P("06", "in", { score: 20 }, { hot: 2 }), P("07", "in", { no: true }, { hot: 2 }), P("08", "in", { dark: true }, { hot: 2, odd: true }), P("09", "post", { yes: true, want: true }), P("10", "post", {}, { odd: true }), P("11", "post", {}, { odd: null }), P("12", "pre", { want: true }), P("13", "pre"), P("14", "in", { score: 60 }, { hot: 1 })];
  const s = groupsOf(all), ids = (k: keyof typeof s) => s[k].map((x) => x.g.id).join();
  is(ids("live"), "01,02,03,06,14", "watch now: our picks to the end, a blowout too, a yes, and two offers, the close finish first"); is(ids("later"), "12", "watch later"); is(ids("odd"), "04,05,08,10", "unexpected, games on now first"); is(ids("usual"), "07,09", "going as expected"); is(ids("rest"), "11", "no margin to judge by"); is(ids("also"), "13", "also later");
  ok(Object.values(s).flat().length === all.length, "each game shows once");
}

{ // the page
  const star = (short: string, playing: string, power = 6) => ({ pid: 1, name: `${short} Jr.`, short, power, followed: false, playing }), parts = { good: 0, close: 0, stars: 0, follow: 0, tv: 0 }, pick = (p: boolean) => ({ score: 50, pick: p, reason: "", news: "", parts });
  const games = [game("401900001", "Knicks", 58, "Nets <b>", 70), game("401900002", "Magic", 71, "Wizards", 55), game("401900003", "Warriors", 0, "Wolves", 0, "pre"), game("401900004", "Lakers", 0, "Grizzlies", 0, "pre")];
  const today = { picks: new Map(games.map((g, i) => [g.id, pick(i === 2)])), stars: { h401900001: [star("Brunson", "out"), star("Towns", "playing"), star("Robinson", "maybe")], a401900001: [star("Randle", "playing")] }, report: null, taps: new Map(), margins: new Map([["401900001", 7.37], ["401900002", 4.47]]) } as unknown as Today;
  const box = (s: "home" | "away", ...names: string[]) => names.map((full) => ({ full, side: s, min: 20 })), full = new Map([["401900001", { why: { diff: L("0:0 96:7 384:-4 912:0 1392:-4 1549:-12") }, players: [...box("home", "Brunson", "Towns"), ...box("away", "Somebody")] }], ["401900002", { why: { diff: L("0:0 720:2 1248:12 1743:16") }, players: [] }]]) as any;
  const T = (tap: [string, Record<string, number>][] = [], keep: string | null = null, who: string | null = "daston", t: Today | null = today) => onNow(games, t && { ...t, taps: new Map(tap) as Today["taps"] }, full, who, keep), part = (h: string, t: string) => new RegExp(`<h2 class="gh">${t}</h2>([^]*?)(?=<h2|$)`).exec(h)?.[1] ?? "", has = (h: string, t: string, id: string) => part(h, t).includes(`/game/${id}"`);
  const h = T(); ok(has(h, "Watch", "401900001") && has(h, "Watch", "401900003") && has(h, "Going as expected", "401900002") && has(h, "Also later", "401900004") && !h.includes("Unexpected"), "with no taps: a good game on now and our pick for later lead");
  ok(h.includes("<span>Brunson</span>") && h.includes("<s>Robinson<u> out</u></s>") && h.includes("<s>Randle"), "the box score beats the injury report, both ways"); ok(!h.includes("Nets <b>") && !/7\.37|by 7\b|expected by/.test(h) && !h.includes('id="yp"'), "no code from a name, never our margin, no second list of wanted games");
  const x = T([["401900003", { daston: -1 }], ["401900004", { deanna: 1 }]]); ok(has(x, "Watch", "401900004") && has(x, "Also later", "401900003"), "taps move games: a yes from either, a no");
  const k = T([["401900003", { daston: -1 }], ["401900004", { daston: 1 }]], "401900003:1,401900004:0"); ok(has(k, "Watch", "401900003") && has(k, "Also later", "401900004") && k.includes('data-g="401900004" data-p="0" data-v="1"'), "but not while the page that was tapped is open"); const lv = T([["401900001", { daston: -1 }], ["401900002", { daston: 1 }]], "401900001:3,401900002:2"); ok(has(lv, "Watch", "401900001") && has(lv, "Going as expected", "401900002"), "the same for a game already on"); const lw = T([["401900001", { daston: -1 }], ["401900002", { daston: 1 }]]); ok(!has(lw, "Watch", "401900001") && has(lw, "Watch", "401900002"), "and on the next visit it moves"); ok(T([], "x:1,../:0,<b>") === h, "a made-up keep changes nothing");
  ok(!/data-tap|daston/.test(T([["401900003", { daston: 1 }]], null, null)), "a visitor has nothing to tap and never sees who did");
  { const marks: [string, Record<string, number>][] = [["401900001", { daston: -1 }], ["401900002", { deanna: 1 }], ["401900003", { daston: -1 }], ["401900004", { deanna: 1 }]]; ok(T(marks, null, null) === T([], null, null), "nor where: a visitor's Watch list is our picks, the same whatever the two of them tapped"); }
  { const balls = (h: string) => Object.fromEntries([...h.matchAll(/class="(?:ongame|pg)[^"]*?( lit)?(?: fin)?" data-g="(\d+)"/g)].map((m) => [m[2], !!m[1]])); // one mark: orange exactly where the Watch group says so
    const b = balls(h); ok(b["401900001"] && !b["401900002"] && b["401900003"] && !b["401900004"], "with no taps every game under Watch has an orange ball, and no other", b); const n = balls(T([["401900001", { daston: -1 }], ["401900002", { daston: 1 }]])); ok(!n["401900001"] && n["401900002"], "a tap turns it on or off", n);
    const v = T([], null, null); ok((part(v, "Watch").match(/class="mb"/g) ?? []).length === 2 && (v.match(/class="mb"/g) ?? []).length === 2, "the same balls for a visitor"); }
  const o = T([], null, "daston", null); ok(!/as expected|Unexpected/.test(o) && has(o, "Watch", "401900001") === false && /Other games|Started/.test(o), "nothing saved: scores only, no judgment", o.slice(0, 200));
  { // no game without its stars, whatever its group (Daston, Dec 29 2026: "I consider that essential info")
    const every = { ...today, stars: Object.fromEntries(games.flatMap((g) => [g.home.id, g.away.id]).map((id) => [id, [{ pid: 1, name: `Star ${id}`, short: `Star ${id}`, power: 5, followed: false, playing: "playing" as const }]])) } as Today;
    for (const who of ["daston", null]) { const h = onNow(games, every, new Map(), who), rows = h.split(/(?=<div class="(?:ongame|pg)[ "])/).slice(1); ok(rows.length === games.length && rows.every((x) => (x.match(/<span class="ps"><span>Star /g) ?? []).length === 2), "both teams' stars on every row", rows.length); } }
  const over = games.slice(0, 2).map((g, i) => ({ ...g, state: "post" as const, detail: "Final", home: { ...g.home, score: 100 }, away: { ...g.away, score: i ? 97 : 94 } })), f = onNow(over, today, full, "daston"); ok(f.includes("Nothing unexpected.") && f.includes("Went as expected") && !f.includes("Watch</h2>"), "a finished, normal night says so");
  const poses = (h: string) => [...h.matchAll(/<div class="lh"[^>]*><h2 class="gh">([^<]+)<\/h2>(<svg.*?<\/svg>)/g)].map((m) => `${m[1]}:${(["watch", "sniff", "nap"] as const).find((p) => lion(p, 48).startsWith(m[2]))}`).join(), up = onNow([{ ...over[0], home: { ...over[0].home, score: 90 }, away: { ...over[0].away, score: 118 } }, ...games.slice(1)], today, full, "daston");
  is(poses(up), "Watch:watch,Unexpected:sniff,Going as expected:nap", "Lion stands up for the ball over Watch, sniffs it over Unexpected, sleeps over the rest"); ok(!/lion/.test(o), "with nothing to judge by she isn't there");
}
{ // Dec 29 2026, 9:00 PM: he opened home for Spurs-Grizzlies and Heat-Mavs, both our picks before tip, and both were down the page because one side was up 21 or 22. Real scores and margins
  const row: [string, string, string, number, string, number, string, number, number, boolean][] = [["11", "in", "Hawks", 89, "Bulls", 85, "0:0 720:3 2500:4", 3.15, 40, false], ["12", "in", "Hornets", 79, "Magic", 62, "0:0 1400:6 1900:21 2160:17", 0.96, 38, false], ["13", "in", "Pacers", 87, "Clippers", 104, "0:0 1400:-9 2300:-17", 7.99, 19, false], ["14", "in", "Mavs", 50, "Heat", 29, "0:0 600:19 1040:21", 0.58, 61, true], ["15", "in", "Grizzlies", 28, "Spurs", 50, "0:0 720:-12 1200:-22", -2.86, 93, true], ["16", "in", "Thunder", 56, "Bucks", 44, "0:0 720:8 1320:12", 13.08, 16, false], ["18", "pre", "Kings", 0, "76ers", 0, "", -4.78, 39, false], ["19", "pre", "Lakers", 0, "Rockets", 0, "", -4.29, 87, true]];
  const games = row.map(([k, st, h, hs, a, as]) => ({ ...game(`4019102${k}`, h, hs, a, as, st as "in"), start: st === "pre" ? "2026-12-30T03:30Z" : +k > 13 ? "2026-12-30T01:00Z" : "2026-12-30T00:00Z" })), t = { picks: new Map(row.map((r) => [`4019102${r[0]}`, { score: r[8], pick: r[9], reason: "", news: "", parts: {} }])), stars: {}, report: null, taps: new Map(), margins: new Map(row.map((r) => [`4019102${r[0]}`, r[7]])) } as unknown as Today;
  const h = onNow(games, t, new Map(row.filter((r) => r[1] === "in").map((r) => [`4019102${r[0]}`, { why: { diff: L(r[6]) }, players: [] }])) as any, "daston"), order = [...h.matchAll(/class="rowgo" href="\/game\/4019102(\d+)"/g)].map((m) => m[1]).join();
  is(order.slice(0, 8), "14,15,19", "both of our picks that are on come first, before a later one, with nobody tapping"); is(order, "14,15,19,12,13,11,16,18", "then the surprises, the rest, and later");
  const no = onNow(games, { ...t, taps: new Map([["401910214", { daston: -1 }]]) } as unknown as Today, new Map(), "daston"); ok(no.indexOf("401910214") > no.indexOf("401910219"), "a pick he turns off leaves");
}
console.log(bad ? `${bad} of ${n} FAILED` : `${n}/${n} passed`); process.exit(bad ? 1 : 0);
