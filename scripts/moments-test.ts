/** Which moments tell a finished game, the poster over them, and where the numbers stand on the lead graph, on eight real games of December 2026 (scripts/fixtures/moments-dec29.json: who scored what and when). Add each game told wrong. */
import * as fs from "node:fs";
import { finalOf, finalPoster, markSpots, momentRows, numInk } from "../src/finalgame";
import { onWhite } from "../src/gameline";
import { momentsOf } from "../src/moments";
let bad = 0, n = 0; const ok = (x: unknown, what: string, got: unknown = "") => { n++; if (!x) { bad++; console.log("FAIL", what, got); } }, is = (a: unknown, b: unknown, what: string) => ok(JSON.stringify(a) === JSON.stringify(b), what, `got ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);
const G = JSON.parse(fs.readFileSync("scripts/fixtures/moments-dec29.json", "utf8")) as any[], g = (id: string) => G.find((x) => x.id === id), F = (id: string) => finalOf(g(id), g(id).expected ?? undefined)!, said = (id: string) => F(id).moments.map((m) => `${m.when}: ${m.head}. ${m.line}`);
is(said("401910213"), ["3rd, 11:20: Clippers’ biggest lead. Sanders’ three made it 23", "4th, 2:53: Siakam cut it to 5. Down from 15 in under 3 minutes", "45.8 sec left: Nesmith cut it to 1. 9 of the Pacers’ last 18 points", "7.7 sec left: Oubre won it. A three on Toppin’s pass"], "the Pacers' comeback, as he picked it on the mock");
is([F("401910213").head, F("401910213").line], ["Pacers won from 23 down", "Siakam scored 26 on 11 of 16 shots"], "its poster");
is([F("401910211").head, F("401910211").line], ["Hawks won from 13 down", "Alexander-Walker scored 17 of his 28 in the 4th"], "a game without a story still has a poster");
is([F("401910214").head, F("401910214").line], ["Flagg’s 39-point triple-double", "11 rebounds and 10 assists, and the Mavs pulled away from the Heat late"], "his points are said once");
ok(said("401910214").some((x) => x.includes("Heat got within 3")) && said("401910214").some((x) => x.includes("Mavs pulled away")), "a lead that nearly went, and the end of it", said("401910214"));
ok(said("401910204").some((x) => x.includes("Wolves came back to lead. From 20 down")), "a lead that was lost whole is in the story of the game the winner won late", said("401910204"));
is(F("401910175").line, "Derrick White scored 15 and sealed it", "a quiet night on the poster says why he is there"); ok(said("401910193").some((x) => x.includes("Flagg made it a 4-point game")), "57 seconds left and up 4 is not sealed", said("401910193"));
for (const x of G) {
  const f = F(x.id), W = x.home.score > x.away.score ? "home" : "away", why = `${x.away.short} at ${x.home.short}`, at = f.moments.map((m) => m.t);
  ok(f.moments.length >= 2 && f.moments.length <= 4 && at.every((t, i) => !i || t >= at[i - 1]), `${why}: two to four, in order`, said(x.id)); ok(f.moments.some((m) => m.man === f.man.id), `${why}: the man on the poster has a moment`, said(x.id));
  ok(new Set(f.moments.map((m) => m.head)).size === f.moments.length && !/undefined|NaN|  /.test(said(x.id).join()), `${why}: nothing said twice, no holes`);
  for (const m of f.moments) { const p = x.players.find((q: any) => q.id === m.man), lead = (m.home - m.away) * (m.side === "home" ? 1 : -1); ok(p?.side === m.side, `${why}: ${m.head}: the man plays for that team`);
    const by = /(?:biggest lead|^Up (\d+))/.exec(m.head) && (+(/^Up (\d+)/.exec(m.head)?.[1] ?? /made it (\d+)$/.exec(m.line)![1])); if (by) is(by, lead, `${why}: ${m.head}: the number is the score beside it`);
    const cut = /(?:cut it to|got within) (\d+)$/.exec(m.head); if (cut) is(-cut[1], lead, `${why}: ${m.head}: the number is the score beside it`); }
  const rows = momentRows(f, x, {}), top = finalPoster(f, x, {}); ok((rows.match(/class="no"/g) ?? []).length === f.moments.length && !/undefined|NaN/.test(rows + top) && top.includes("<svg"), `${why}: rows and a picture, also for a man who isn't drawn`); ok(!/ - |–|—/.test(`${rows}${top}`.replace(/<[^>]*>/g, "")), `${why}: no dashes between words`);
  is(momentsOf({ ...x, state: "in" }), [], `${why}: none while it is on`); is(momentsOf({ ...x, made: undefined }), [], `${why}: none for a game saved before`); is(finalOf({ ...x, state: "in" }), null, `${why}: no poster while it is on`); ok(W, why);
}
{ // three late moments side by side, and one at the very edge
  const s = markSpots([{ x: 48, y: 12, up: true }, { x: 90, y: 74, up: false }, { x: 94, y: 88, up: false }, { x: 95.4, y: 98, up: false }], 170); ok(s.every((a, i) => a.top >= 12 && a.top <= 158 && s.every((b, j) => i === j || Math.hypot((a.x - b.x) * 2.84, a.top - b.top) >= 24)), "numbers never cover each other or leave the graph", s);
  const p = markSpots([{ x: 88, y: 74, up: false }, { x: 92.5, y: 88, up: false }, { x: 94, y: 98, up: false }], 170); ok(p.every((a, i) => p.every((b, j) => i === j || Math.hypot((a.x - b.x) * 2.84, Math.max(0, Math.min(b.y, b.top) - a.top, a.top - Math.max(b.y, b.top))) >= 16)), "no number stands on another one's stem", p);
}
for (const c of ["#B4975A", "#FDB927", "#0c1220", "#ED174C"]) ok(onWhite(numInk(c)) >= 4.5, `a white number can be read on ${c}`);
console.log(bad ? `${bad} of ${n} FAILED` : `${n} passed`); process.exit(bad ? 1 : 0);
