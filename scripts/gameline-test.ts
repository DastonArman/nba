/** Tests for the drawn game line (src/gameline.ts), on the saved real game Utah at New York, Dec 23 2026. No network. Run: npm run test:gameline */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { buildReport } from "../src/gamereport";
import { apart, gameLine, inks, lineLabel, onWhite, readable, thin, type Pt } from "../src/gameline";

import { inksOf } from "../src/rows";
import { POSTER_COLORS } from "../src/playerart";
let fails = 0, n = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { fails++; console.log("FAIL", m); } };
const r = buildReport(JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/game-401910178.json.gz")).toString()), 0);
const pts: Pt[] = r.why!.diff.map((q) => [q.x, q.y]), won = r.home.score - r.away.score;
const opts = { id: "g1", home: { short: "Knicks", color: "#1d428a" }, away: { short: "Jazz", color: "#4e008e" }, span: 20, label: "x" };
ok(pts[pts.length - 1][1] === won, `the line ends on the real margin: ${pts[pts.length - 1][1]} and ${won}`);
ok(thin(pts)[thin(pts).length - 1][1] === won, "a small line still ends on the real margin");
ok(thin(pts).length < 70 && thin(pts).every((q, i, a) => !i || q[0] >= a[i - 1][0]), "a small line is short and in time order");
const end = (h: string) => { const d = /<path d="(M[^"]+)" fill="none"/.exec(h)![1], mid = +/<path d="M0 ([\d.]+)H400"/.exec(h)![1]; return { y: +d.split("V").pop()!, mid }; };
for (const height of [58, 240]) { const e = end(gameLine(pts, { ...opts, height })); ok(won < 0 ? e.y < e.mid : e.y > e.mid, `the visitor's lead is above the middle at ${height}px`); }
ok(end(gameLine(pts.map(([t, v]) => [t, -v]), { ...opts, height: 58 })).y > end(gameLine(pts.map(([t, v]) => [t, -v]), { ...opts, height: 58 })).mid, "the home team's lead is below the middle");
// up is the visitors: `close` and `big` are their leads. One scale until a lead passes 20: the same lead sits at the same height in every such game. Past it the picture stretches, and nothing is cut off
const ys = (p: Pt[], height: number) => [.../<path d="(M[^"]+)" fill="none"/.exec(gameLine(p, { ...opts, height }))![1].matchAll(/V([\d.]+)/g)].map((m) => +m[1]), close: Pt[] = [[0, 0], [600, -5], [1200, -2]], big = (v: number): Pt[] => [...close, [1800, -v / 2], [2400, -v]];
for (const height of [58, 132]) {
  const pad = height > 90 ? 10 : 3, mid = height / 2, top = (p: Pt[]) => Math.min(...ys(p, height));
  ok(Math.abs(mid - top(close) - (5 / 20) * (mid - pad)) < 0.11 && ys(big(18), height).includes(top(close)), `a 5-point lead is a quarter of the way up at ${height}px, also beside an 18-point one`);
  { const h = ys(big(45), height), zero = end(gameLine(big(45), { ...opts, height })).mid; ok(top(big(45)) === pad && h.some((v) => Math.abs(v - (zero + pad) / 2) < 0.11), "a 45-point lead is drawn in full: 45 at the edge, and half of it halfway up"); }
  ok(Math.max(...ys(big(-45), height)) === height - pad, "the same for the home team");
}
for (const c of ["#fdb927", "#ffffff", "#c4ced4", "#000000"]) ok(onWhite(readable(c)) >= 3, `${c} reads on white`);
ok(readable("#1d428a") === "#1d428a", "a color that already reads is left alone");
ok(inks({ short: "Nets", color: "#000000" }, { short: "Pelicans", color: "#0a2240", alt: "#b4975a" }).away !== "#0a2240", "look-alike teams: the visitor wears its second color");
ok(inks({ short: "Wizards", color: "#e31837" }, { short: "Blazers", color: "#e03a3e" }).away === "#0c1220" && inks({ short: "Spurs", color: "#000000" }, { short: "Nets", color: "#000000", alt: "#111111" }).away === "#7a8496", "look-alikes with no usable second color still differ");
ok(inks({ short: "Hawks", color: "#c8102e" }, { short: "Hornets", color: "#008ca8", alt: "#1d1060" }).away === readable("#008ca8"), "teams that differ keep their own color");
ok(gameLine([[0, 0]], { ...opts, height: 58 }) === "", "a game with no baskets draws nothing");
ok(/class="now"/.test(gameLine(pts, { ...opts, height: 240, live: true })) && !/class="now"/.test(gameLine(pts, { ...opts, height: 240 })), "only a live game has the moving dot");
ok(!/<script/.test(gameLine(pts, { ...opts, height: 58, label: "<script>" })), "words are escaped");
ok(lineLabel([[0, 0], [10, 3], [20, -2]], "Hawks", "Hornets") === "Hornets by 2. Hawks led by as many as 3. Hornets led by as many as 2.", "the line in words");
ok(lineLabel([[0, 0], [10, 3]], "Hawks", "Hornets") === "Hawks by 3. Hawks led by as many as 3. Hornets never led.", "a team that never led");
// the 30 teams as ESPN colors them (Dec 30 2026), in all 870 matchups
const T = "2 Celtics 008348 ffffff,22 Blazers e03a3e 000000,26 Jazz 4e008e 79a3dc,21 Suns 29127a e56020,14 Heat 98002e 000000,5 Cavaliers 860038 bc945c,20 76ers 1d428a e01234,27 Wizards e31837 002b5c,29 Grizzlies 5d76a9 12173f,23 Kings 5a2d81 6a7a82,24 Spurs 000000 c4ced4,4 Bulls ce1141 000000,11 Pacers 0c2340 ffd520,25 Thunder 007ac1 ef3b24,17 Nets 000000 ffffff,13 Lakers 552583 fdb927,10 Rockets ce0e2d 000000,6 Mavericks 0064b1 bbc4ca,19 Magic 0150b5 9ca0a3,8 Pistons 1d428a c8102e,30 Hornets 008ca8 1d1060,16 Timberwolves 266092 79bc43,3 Pelicans 0a2240 b4975a,28 Raptors d91244 000000,7 Nuggets 0e2240 fec524,15 Bucks 00471b eee1c6,1 Hawks c8102e fdb927,12 Clippers 12173f c8102e,9 Warriors fdb927 1d428a,18 Knicks 1d428a f58426"
  .split(",").map((x) => x.split(" ")).map(([id, short, c, a]) => ({ id, short, color: `#${c}`, alt: `#${a}` })), pic = (t: (typeof T)[number]) => readable(POSTER_COLORS[t.id][0]), wrong: string[] = []; let moved = 0;
for (const home of T) for (const away of T) if (home !== away) {
  const k = inksOf({ home, away }), first = inks(home, away), took = (line: string, me: typeof home, them: typeof home) => apart(line, pic(them)) < 90 && apart(line, pic(them)) < apart(line, pic(me));
  if (apart(k.home, k.away) < 90 || took(k.home, home, away) || took(k.away, away, home) || onWhite(k.home) < 3 || onWhite(k.away) < 3) wrong.push(`${away.short} at ${home.short}`); moved += +(k.home !== first.home || k.away !== first.away);
}
ok(T.length === 30 && !wrong.length, `no team's line is the color of the other team's pictures: ${wrong.join(", ")}`);
ok(moved < 90, `most matchups keep both teams' own colors (${moved} of 870 change)`);
const bulls = T.find((t) => t.id === "4")!, hawks = T.find((t) => t.id === "1")!; ok(inksOf({ home: hawks, away: bulls }).home === pic(hawks) && inksOf({ home: hawks, away: bulls }).away === bulls.color, "Bulls at Hawks: a red line for the Bulls, green for the Hawks");
console.log(`${n - fails}/${n} passed`); if (fails) process.exit(1);
