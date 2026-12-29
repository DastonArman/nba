/** Who played when (src/rotation.ts, `stints` in src/livewhy.ts): two real games, one live and one finished with a change ESPN never logged. No network. Run: npm run test:rotation */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { loadGame, renderGame, startersOf } from "../src/live";
import { buildReport } from "../src/gamereport";
import { floorOf } from "../src/gameask";
import { parsePlays, stints, type Ev } from "../src/livewhy";
import { rotationChart, rotationOf } from "../src/rotation";

let n = 0, bad = 0; const ok = (c: unknown, m: string, x: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, x); } };
const read = (f: string) => JSON.parse(gunzipSync(readFileSync(`scripts/fixtures/${f}`)).toString());
const secs = (l: [number, number][]) => l.reduce((s, [a, b]) => s + b - a, 0), onAt = (st: Map<string, [number, number][]>, ids: string[], t: number) => ids.filter((id) => (st.get(id) ?? []).some(([a, b]) => a <= t && t < b));

(async () => {
  // New York against Utah, Dec 23 2026: Cam Thomas came in at a change ESPN never logged, and once counted for 21.8 minutes against 13 in the box score
  const inputs = read("game-401910178.json.gz"), done = buildReport(inputs, Date.now()), evs = parsePlays(inputs.espn, done.home.id), st = stints(evs, 2880);
  const off = done.players.map((p) => ({ p, d: Math.abs(secs(st.get(p.id) ?? []) / 60 - p.min) })).sort((a, b) => b.d - a.d);
  ok(off[0].d <= 1, "every player's stretches add up to his box-score minutes, within a minute", `${off[0].p.full} ${off[0].d.toFixed(1)}`);
  for (const s of ["home", "away"] as const) { const ids = done.players.filter((p) => p.side === s).map((p) => p.id), wrong = Array.from({ length: 96 }, (_, i) => i * 30 + 15).filter((t) => onAt(st, ids, t).length !== 5); ok(!wrong.length, `always five on the floor (${s})`, wrong); }
  ok(done.rot && done.rot.rows.length === done.players.filter((p) => p.min > 0).length && done.rot.now === 2880, "a finished game is saved with everyone who played", done.rot?.rows.length);
  ok(done.rot!.rows.filter((r) => r.start).length === 10 && done.rot!.rows.slice(0, 5).every((r) => r.start && r.st[0][0] === 0), "starters come first, and each started");
  { const html = renderGame(done); ok(html.includes("Who played when") && !/class="r on/.test(html) && !html.includes("Bold is on the floor now"), "a finished game shows the chart, with nobody in bold");
    ok(html.indexOf('class="rot') > html.indexOf('class="cv"') && html.indexOf('class="rot') > html.indexOf(">Box score<") && html.indexOf(">Box score<") > html.indexOf('data-p="players"'), "on the Players tab, under the box score");
    for (const p of done.players) ok(html.includes(`<span>${p.name}</span>${p.pf >= 4 ? `<u>${p.pf} fouls</u>` : "</span>"}`) || p.min === 0, `a tag for four or more fouls only: ${p.name}`); }

  // a change with the wrong name on it, and a player who was never sent in at all
  const ev = (t: number, x: Partial<Ev>): Ev => ({ id: `e${t}`, k: "other", side: "home", who: "", made: false, pts: 0, t, period: 1, clock: "", home: 0, away: 0, ...x }), shot = (t: number, who: string) => ev(t, { k: "two", who, made: true, pts: 2 } as Partial<Ev>);
  const kind = evs.find((e) => e.who && e.k !== "other" && !e.sub)!.k, play = (t: number, who: string) => ({ ...shot(t, who), k: kind });
  { const q = [...["a", "b", "c", "d", "e"].map((id, i) => play(10 + i, id)), ev(100, { who: "a", sub: ["a", "e"] }), play(200, "f"), play(300, "a"), play(400, "b")], s = stints(q, 720);
    ok(JSON.stringify(s.get("e")) === "[[0,100]]" && JSON.stringify(s.get("f")) === "[[100,720]]" && JSON.stringify(s.get("a")) === "[[0,720]]", "a change that sends in someone already playing really sent in the new man", [...s]); }
  { const q = [...["a", "b", "c", "d", "e"].map((id, i) => play(10 + i, id)), ev(250, { k: "foul", who: "x", side: "away" } as Partial<Ev>), play(260, "a"), play(270, "b"), play(280, "c"), play(290, "d"), play(400, "g"), play(500, "a")], s = stints(q, 720), ids = ["a", "b", "c", "d", "e", "g"];
    ok([30, 200, 300, 450, 700].every((t) => onAt(s, ids, t).length === 5) && s.get("g")![0][0] > 0 && s.get("e")![0][1] < 720, "a player nobody sent in came in for the one not seen again", [...s]); }

  // San Antonio at New York, Dec 25 2026, 3:46 left
  const ID = "401909097", snap = read("live-401909097.json.gz"), now = new Date("2026-12-25T19:30:00Z");
  const stmt = (q: string): any => ({ bind: () => stmt(q), all: async () => ({ results: /FROM players/.test(q) ? snap.p : /stat_latest/.test(q) ? snap.t : [] }), first: async () => null, run: async () => ({ meta: {} }) });
  const db = { prepare: (q: string) => stmt(q), batch: async (s: any[]) => s.map(() => ({ results: [], meta: {} })), exec: async () => ({}) }, env = { DB: db, STATS_DB: db } as any;
  const comp = snap.g.header.competitions[0], fetcher = (async (u: string) => new Response(JSON.stringify(/scoreboard/.test(String(u)) ? { events: [{ id: ID, status: comp.status, date: comp.date, competitions: snap.g.header.competitions }] } : snap.g))) as unknown as typeof fetch;
  const g = await loadGame(env, ID, fetcher, now), html = rotationChart(g), le = parsePlays(snap.g, g.home.id), fl = floorOf(le, new Map(g.players.map((p) => [p.id, p.side])));
  const bold = [...html.matchAll(/class="r on[^"]*"[^>]*><span class="nm"><span>([^<]+)/g)].map((m) => m[1]), name = new Map(g.players.map((p) => [p.id, p.name]));
  ok(bold.length === 10 && [...fl.now].every((id) => bold.includes(name.get(id)!)), "the ten in bold are the ten Ask says are on the floor", bold);
  ok(html.includes("<span>KAT</span><u>5 fouls</u>") && !bold.includes("KAT"), "Towns sits with five fouls");
  ok(html.includes('<p class="rd">Spurs by 5, 4th 3:46</p>'), "the line over it is the score on the page", html.match(/<p class="rd">[^<]*/)?.[0]);
  ok(g.rot!.rows.every((r) => r.st.every(([a, b]) => b > a && b <= g.rot!.now)), "no stretch runs past now");
  ok(!/undefined|NaN/.test(html), "no holes in the drawing");
  ok(html.includes("720fr 720fr 720fr 720fr") && !html.includes("300fr"), "late in the 4th the clock is the whole game");
  { const early = rotationChart({ ...g, period: 2, rot: { ...g.rot!, now: 905, rows: g.rot!.rows.map((r) => ({ ...r, st: r.st.filter(([a]) => a < 905).map(([a, b]) => [a, Math.min(b, 905)] as [number, number]) })) } }); ok(/grid-template-columns:720fr 720fr"/.test(early) && early.includes('end&quot;:1440'), "early in the 2nd quarter the clock is the first half (his pick, Dec 29)");
    ok(rotationChart({ ...done, rot: { ...done.rot!, now: 905 } }).includes('end&quot;:2880'), "a finished game is always whole"); }
  ok(html.indexOf("Spurs ahead") < html.indexOf("Knicks ahead") && html.indexOf('</i>Spurs<small>') < html.indexOf('</i>Knicks<small>') && html.indexOf('</i>Spurs<small>') > 0, "home is on the bottom, in the graph and in the list, like the graph at the top of the page");
  { const at = (t: number) => { let y = 0; for (const q of g.why!.diff) { if (q.x > t) break; y = q.y; } return y; }, pts = html.match(/<polyline[^>]* points="([^"]+)"/)![1].split(" ").map((p) => p.split(",").map(Number)), lastY = pts[pts.length - 1][1]; ok(at(g.rot!.now) < 0 && lastY < 55, "the visitors lead, so the line ends above the middle", lastY); }
  { const w = +html.match(/--nm:(\d+)px/)![1]; ok(g.players.every((p) => p.name.length * 8.2 + (p.pf >= 4 ? 62 : 0) <= w), "the name column fits the longest name and its tag", w); }
  ok(rotationChart({ ...g, rot: null }) === "" && rotationChart({ ...g, state: "pre", rot: null }) === "", "nothing is drawn without it");
  ok(rotationOf(le, g.players.map((p) => (p.name === "KAT" ? { ...p, min: p.min - 8 } : p)), startersOf(snap.g)) === null, "a play list that disagrees with the box score by minutes draws nothing");
  ok(rotationOf(le.filter((e) => !e.sub), g.players, startersOf(snap.g)) === null, "nor does one without substitutions");
  { const ot = { ...done, rot: { ...done.rot!, now: 3180 } }, h = rotationChart(ot); ok(h.includes("<span>OT</span>") && h.includes("720fr 720fr 720fr 720fr 300fr"), "overtime gets its own, shorter column"); }
  console.log(bad ? `${bad} of ${n} FAILED` : `rotation: ${n} checks passed`); process.exit(bad ? 1 : 0);
})();
