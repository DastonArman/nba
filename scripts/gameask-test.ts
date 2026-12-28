/** Asking during a game (src/gameask.ts): one real live game, San Antonio at New York on Dec 25 2026 with 3:46 left. No network, no model. Run: npm run test:gameask */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { answerHtml, answerOf, askBox, checkAnswer, factsOf, gameAskRoute, numberAnswer, tapsFor, whenOf } from "../src/gameask";
import { loadGame, renderGame, seasonLines } from "../src/live";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, x); } };
const ID = "401909097", snap = JSON.parse(gunzipSync(readFileSync("scripts/fixtures/live-401909097.json.gz")).toString()), now = new Date("2026-12-25T19:30:00Z");
let off = false; const rows: any[][] = [];
const stmt = (q: string, args: any[] = []): any => ({ bind: (...a: any[]) => stmt(q, a), all: async () => ({ results: /FROM players/.test(q) ? snap.p : /stat_latest/.test(q) ? snap.t : [] }), first: async () => (/'live_ask'/.test(q) && off ? { value: "off" } : null), run: async () => { if (/INSERT INTO chat_runs/.test(q)) rows.push(args); return { meta: { last_row_id: 1, changes: 1 } }; } });
const db = { prepare: (q: string) => stmt(q), batch: async (s: any[]) => s.map(() => ({ results: [], meta: {} })), exec: async () => ({}) }, env = { DB: db, STATS_DB: db } as any;
const comp = snap.g.header.competitions[0], fetcher = (async (u: string) => new Response(JSON.stringify(/scoreboard/.test(String(u)) ? { events: [{ id: ID, status: comp.status, date: comp.date, competitions: snap.g.header.competitions }] } : snap.g))) as unknown as typeof fetch;

(async () => {
  const g = await loadGame(env, ID, fetcher, now), f = factsOf(snap.g, g, seasonLines(ID)), has = (t: string) => f.text.includes(t), line = (who: string) => f.text.split("\n").find((l) => l.startsWith(`- ${who} (`)) ?? "";
  ok(whenOf(g) === "4th, 3:46 left, Spurs 79–74", "when it was asked", whenOf(g));
  ok(has("On the floor now: Bridges, Brunson, OG, Hart, Clarkson.") && has("On the floor now: Vassell, Julian Champagnie, Wemby, Harper, Castle."), "the ten on the floor");
  ok(/5 fouls .*3:47 left in the 4th.*On the bench since 3:47 left in the 4th\./.test(line("KAT")) && !/bench now/.test(line("KAT")), "Towns sits with five fouls", line("KAT"));
  ok((f.text.match(/His minutes on the floor/g) ?? []).length === g.players.length, "the score with each player agrees with ESPN's plus-minus for all 19");
  { const kat = line("KAT"); ok(/His minutes on the floor: the Knicks won them 64–63\. All the minutes without him: the Spurs won them 16–10\./.test(kat), "and says who won them", kat); }
  ok(checkAnswer({ answer: "The Spurs won his minutes 63–16.", points: [] }, f, "KAT?").a === null, "two real numbers can't be put together as a score");
  ok(!/undefined|NaN|<[a-z]/.test(f.text), "no holes in the facts"); ok(f.ask.length === 3 && new Set(f.ask).size === 3, "three questions to tap", f.ask);

  { const kat = f.people.find((p) => p.name === "KAT")!, asks = (clock: string) => tapsFor({ ...g, clock }, [{ ...kat, ppg: 21, pf: 5, now: false, sat: 60 }], () => 0, 0); ok(asks("3:46").includes("Why is KAT on the bench?") && !asks("0.0").some((q) => /bench/.test(q)), "nobody is asked about on the bench at halftime", asks("0.0")); }

  const who = (q: string) => numberAnswer(q, f, snap.g);
  for (const q of ["Who is number 24?", "who's #24", "whos 24 on the spurs", "Who is the guy wearing 24"]) ok(who(q)?.head === "Devin Vassell of the Spurs.", q, who(q));
  ok(who("who is number 0")?.points.length === 2, "two players with the same number are both named"); ok(/^Nobody in this game/.test(who("who is 99")?.head ?? ""), "a number nobody wears");
  for (const q of ["Who is guarding number 24?", "Why is number 32 on the bench?", "who has 24 points", "Who is winning?"]) ok(who(q) === null, `not a jersey question: ${q}`, who(q));

  const c = checkAnswer({ known: true, answer: "Towns has 5 fouls, one short of 6.", points: ["He has 15 points in 35 minutes.", "He has scored 29 since.", "Spurs lead 79-74."] }, f, "why");
  ok(c.a?.points.length === 2 && c.dropped.length === 1 && c.a.points[1].includes("79–74"), "a line with a number the facts don't hold is dropped", c);
  ok(checkAnswer({ answer: "They need 13 straight stops in 99 seconds.", points: [] }, f, "q").a === null, "a wrong headline drops the answer");
  ok(checkAnswer({ answer: "Wemby has 29 points.", points: ["Brunson has 29 points.", "KAT has 15 points and Wemby 29."] }, f, "q").a?.points.length === 1, "one player's number can't be given to another");
  let asked = 0; const model = (...a: any[]) => async () => ({ data: a[Math.min(asked++, a.length - 1)], usd: 0.001 });
  let r = await answerOf(f, snap.g, "Why is KAT out?", model({ answer: "He has 29 fouls.", points: [] }, { answer: "He has 5 fouls.", points: [] })); ok(asked === 2 && r.a.head === "He has 5 fouls.", "asked once more after a wrong number", r); ok(Math.abs(r.usd - 0.002) < 1e-9, "both tries are counted");
  asked = 0; r = await answerOf(f, snap.g, "Why is KAT out?", model({ answer: "He has 29 fouls.", points: [] })); ok(asked === 2 && /couldn’t/.test(r.a.head), "then it says it couldn't");
  ok(!/<script/.test(answerHtml("<script>x</script>", f.when, { head: "<script>", points: ["<script>"] }, g)), "nothing typed or written becomes markup");
  const html = renderGame(g, "", null, askBox(f)); ok(html.trimEnd().endsWith("</section></div>") && html.indexOf('id="box"') > html.indexOf('class="src"'), "the box is the last thing in the game");

  const post = (b: unknown, m: any = model({ answer: "He has 5 fouls.", points: ["He has 15 points."] })) => gameAskRoute(new Request("https://x/api/live/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }), env, { id: "daston", name: "Daston" } as any, { fetcher, now, ask: m });
  console.warn = () => {}; // the failure below is meant
  asked = 0; let res = await post({ id: ID, q: "Why is KAT on the bench?" }), j = (await res.json()) as any; ok(res.status === 200 && /He has 5 fouls/.test(j.html) && /4th, 3:46 left/.test(j.html), "the route answers", j);
  ok(rows.length === 1 && rows[0].some((x) => /San|Spurs at Knicks/.test(String(x))) && rows[0].some((x) => /"facts"/.test(String(x))), "it is kept with past questions, with its facts");
  ok((await post({ id: "401900001", q: "Who is up?" })).status === 404 && (await post({ id: "x", q: "Who is up?" })).status === 400 && (await post({ id: ID, q: "a" })).status === 400, "only a game on today's list, only a real question");
  res = await post({ id: ID, q: "Why?!" }, async () => { throw new Error("down"); }); ok(res.status === 502 && rows.at(-1)!.includes("error"), "a failure says so and is kept");
  off = true; ok((await post({ id: ID, q: "Who is up?" })).status === 404, "the switch closes it"); off = false;
  console.log(`gameask: ${n - bad}/${n} ok`); process.exit(bad ? 1 : 0);
})();
