/** Each team with everyone in, and with the men it has today (src/teamsnow.ts). Run: npm run test:teamsnow */
import { buildNow, nowTick, readNow, stopped } from "../src/teamsnow";
let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
(async () => {
  // A and B, eight even games, nine men each. 10 is A's star; 19 is a star who played last season and not yet this one
  const nights = [...Array(8).keys()].map((i) => `2026-12-${String(10 + 2 * i).padStart(2, "0")}`), inj = new Map<number, [string, string]>(), missed = new Map<number, number>(); let on = true;
  const roster = () => [1, 2].flatMap((t) => [...Array(10).keys()].map((i) => ({ pid: t * 10 + i, name: `P${t * 10 + i}`, team: String(t), status: inj.get(t * 10 + i)?.[0] ?? null, c: inj.get(t * 10 + i)?.[1] ?? null, ra: "2026-12-25T18:00:00Z", lg: i === 9 && t === 1 ? 70 : null, lm: i === 9 && t === 1 ? 70 * 30 : null }))).filter((r) => on || r.pid !== 10);
  let deal: any[] = [];
  const qs = async (sql: string) => /injury_history/.test(sql) ? deal : /dataset='boxscore'/.test(sql) ? nights.flatMap((_, k) => [1, 2].flatMap((t) => [...Array(9).keys()].filter((i) => 8 - k > (missed.get(t * 10 + i) ?? 0)).map((i) => ({ id: `g${k}`, pid: t * 10 + i, eid: "e", team: String(t), m: 24 })))) : /LEFT JOIN injury_latest/.test(sql) ? roster()
    : /FROM teams/.test(sql) ? [{ id: "1", abbr: "A", name: "Ayton Aces" }, { id: "2", abbr: "B", name: "Boone Bears" }] : /dunksandthrees/.test(sql) ? [10, 19].map((pid) => ({ pid, source: "dunksandthrees", vals: '{"off":9,"def":-1,"tot":8}' })).concat([11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28].map((pid) => ({ pid, source: "dunksandthrees", vals: '{"tot":-2}' }))) : [];
  const qk = async (sql: string) => (/json_each/.test(sql) ? [] : nights.map((night, k) => ({ id: `g${k}`, night, home: k % 2 ? "A" : "B", away: k % 2 ? "B" : "A", hs: 102, aws: 100, early: null })));
  const run = async (per100?: any) => { const d = await buildNow(qs as any, qk as any, { season: "2026-27", prev: "2025-26" }, new Date("2026-12-25T20:00:00Z"), per100); return d.teams.find((t) => t.abbr === "A")!; }, near = (a: number, b: number) => Math.abs(a - b) < 0.02;
  const all = await run(); ok(near(all.now, all.full) && !all.men.length, "nobody listed: the two are the same", all);
  inj.set(10, ["Out", "P10 (rest) is out for Friday's game."]); missed.set(10, 1); const one = await run();
  ok(one.men[0]?.worth === 5 && one.men[0].cost === 5 && near(one.full - one.now, 5), "one game missed counts in full (his pick)", one);
  missed.set(10, 3); const three = await run(); ok(three.men[0].cost === 5 && near(three.full - three.now, 5), "the third game missed counts in full", three);
  inj.set(10, ["Out", "P10 (knee) is listed as questionable for Friday's game."]); const half = await run(); ok(half.men[0].cost === 2.5, "questionable is half", half);
  missed.delete(10); inj.set(10, ["Out", "P10 (knee) will miss at least three weeks."]); ok((await run()).men[0].cost === 5, "out for weeks counts from the first day");
  // offense and defense: A scores 4 above the average and allows 4 fewer over 8 games; its star is all offense (+9, -1), worth 5 = 5.2 on offense and -0.2 on defense
  const P = new Map([["1", { o: 114, d: 106 }], ["2", { o: 106, d: 114 }]]), adds = (t: any) => near(t.off + t.def, t.now) && near(t.fullOff + t.fullDef, t.full);
  const o1 = await run(P); ok(adds(o1) && near(o1.fullOff! - o1.off!, 5.2) && near(o1.fullDef! - o1.def!, -0.2), "his absence comes off each end by its own half, and the halves add up", o1);
  inj.clear(); const o0 = await run(P); ok(adds(o0) && near(o0.off!, o0.fullOff!) && near(o0.fullOff!, o0.fullDef!), "nobody out: an even team is even at both ends", o0);
  inj.set(10, ["Out", "P10 (knee) is listed as questionable for Friday's game."]); const oh = await run(P); ok(adds(oh) && near(oh.fullOff! - oh.off!, 2.6), "questionable is half at each end", oh);
  ok((await run()).off === undefined, "no season numbers: the totals come without the two ends");
  inj.clear(); inj.set(19, ["Out", "P19 (knee) underwent surgery and will miss 8-10 weeks."]); const few = await run(); ok(near(few.full - few.now, 6.25) && near(few.full - all.full, 6.25 / 2) && few.men[0].missed === 8, "a star the season hasn't seen counts at full strength, and not now (two teams here, so half of his worth shows as the other one falling: the ratings add up to zero)", few);
  inj.set(19, ["Out", "P19 announced on his social media that he's stepping away from basketball."]); const quit = await run(); ok(near(quit.full, all.full) && !quit.men.length, "a man who has stopped playing isn't in either, though ESPN lists him as out", quit);
  ok(!stopped("Siakam (personal reasons) is questionable for Tuesday's game against the Clippers.") && !stopped("He retired to the locker room in the second quarter with a sore knee.") && stopped("He has retired from the NBA."), "one night away for personal reasons is not stopping");
  const KP = "Porzingis (illness) was traded to the Wizards as part of Washington's deal with the Warriors.";
  ok(stopped(KP, "Porzingis stepped away from basketball earlier this year to prioritize his health.") && !stopped(KP) && !stopped("Curry (knee) is out.", "He once stepped away from basketball."), "a trade in the short note doesn't hide that he has stopped playing");
  // a trade ESPN has reported and not made: A's star for one of B's men
  inj.clear(); inj.set(10, ["Day-To-Day", "P10 was traded to the Bears on Friday as part of a deal that sends P20 to the Aces."]); deal = [{ pid: 10, c: inj.get(10)![1], ra: "2026-12-25T18:00:00Z" }];
  const both = await buildNow(qs as any, qk as any, { season: "2026-27", prev: "2025-26" }, new Date("2026-12-25T20:00:00Z")), [ta, tb] = ["A", "B"].map((x) => both.teams.find((t) => t.abbr === x)!), star = tb.men.find((m) => m.pid === 10);
  ok(ta.full < all.full - 4 && near(ta.full + tb.full, 0), "his old team is without him at full strength, the new one has him", [all.full, ta.full, tb.full]);
  ok(star?.avail === "out" && star.from === "A" && star.what === "just traded" && star.cost === 5 && star.later === "probable" && !ta.men.some((m) => m.pid === 10), "he is out for the new team until ESPN moves him, and not on the old one's list", [ta.men, tb.men]);
  deal = [];
  inj.clear(); on = false; const gone = await run(); const og = await run(P); ok(adds(og) && near(og.fullOff! - o0.fullOff! + (og.fullDef! - o0.fullDef!), -2.5) && og.fullOff! < o0.fullOff! - 2, "a man who left takes his offense with him", og);
  ok(near(all.full - gone.full, 2.5) && near(gone.now, gone.full) && !gone.men.length, "a man who left the roster isn't in either (two teams here, so half of his worth shows as the other one rising)", gone);
  let asked = 0; const same = async (min: string, sig: string) => { asked = 0; await nowTick({ STATS_DB: { prepare: (q: string) => ({ bind: () => ({ all: async () => { if (!/row_hash/.test(q)) throw new Error("built"); asked++; return { results: [{ id: 1, t: 7, h: "x" }] }; } }) }) }, DB: { prepare: () => ({ bind: () => ({ first: async () => ({ value: JSON.stringify({ v: 2, at: "2026-12-25T20:00:00Z", sig, teams: [] }) }) }) }) } } as any, new Date(`2026-12-25T20:${min}:00Z`)).then((r) => (asked += r ? 100 : 0), () => (asked += 10)); return asked; };
  const h = [..."1:7:x;"].reduce((a, c) => ((a * 33) ^ c.charCodeAt(0)) >>> 0, 5381).toString(36);
  ok((await same("12", h)) === 0, "not every minute"); ok((await same("18", h)) === 1, "the same injury report: nothing is built", asked); ok((await same("18", "old")) >= 10, "a changed report or roster is built within five minutes", asked); ok((await same("13", h)) >= 10, "and twice an hour whatever the report says", asked);
  const env = (at: string) => ({ DB: { prepare: () => ({ bind: () => ({ first: async () => ({ value: JSON.stringify({ v: 2, at, teams: [] }) }) }) }) } }) as any;
  ok(await readNow(env("2026-12-25T18:00:00Z"), new Date("2026-12-25T20:00:00Z")) && (await readNow(env("2026-12-25T01:00:00Z"), new Date("2026-12-25T20:00:00Z"))) === null, "an old injury list is not shown");
  console.log(`${n - fails} of ${n} passed`); process.exit(fails ? 1 : 0);
})();
