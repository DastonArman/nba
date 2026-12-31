/** "What to watch in the 2nd half" (src/halftime.ts) on two real halftimes of Dec 29 2026, Bulls at Hawks and Heat at Mavs: who is named, in what words, and when it leaves. No network. Run: npm run test:halftime */
import * as fs from "fs";
import { foulsSaid, halftime, watchFor } from "../src/halftime";
import { renderGame, type LiveGame } from "../src/live";
import type { GameMen } from "../src/gamemen";

let n = 0, fails = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", m, got); } };
const X = JSON.parse(fs.readFileSync("scripts/fixtures/halftime-dec29.json", "utf8")) as Record<string, { g: LiveGame; men: GameMen }>, hawks = X["401910211"]!, mavs = X["401910214"]!;
const say = (h: string) => h.replace(/<template>.*?<\/template>/gs, "|").replace(/<svg.*?<\/svg>/gs, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const put = (x: { g: LiveGame; men: GameMen }, name: string, more: object): LiveGame => { if (!x.g.players.some((p) => p.name === name)) throw new Error(name); return { ...x.g, players: x.g.players.map((p) => (p.name === name ? { ...p, ...more } : p)) }; };

{ const t = say(halftime(mavs.g, mavs.men)); ok(/^What to watch in the 2nd half Giannis has been quiet Usually 14 points by now 4 points . Klay hasn’t scored/.test(t), "Giannis, 4 points, then Klay", t); ok(!/foul/.test(t), "the Mavs lead by 26: nobody's fouls decide this one", t); }
const close = { ...mavs, g: { ...mavs.g, away: { ...mavs.g.away, score: mavs.g.home.score - 6 } } as LiveGame }, flat = (x: { g: LiveGame; men: GameMen }, name: string) => ({ ...x, g: put(x, name, { pts: 30 }) });
{ const t = say(halftime(close.g, close.men)); ok(!/Gardner/.test(t) && /Larsson is in foul trouble Usually plays 27 minutes a game 3 fouls/.test(t), "a man off the bench with 3 fouls isn't news, a regular is", t); }
{ const t = say(halftime(hawks.g, hawks.men)); ok(/Powell has been quiet Usually 11 by now. Also has 3 fouls 4 points/.test(t) && /Okongwu is in foul trouble/.test(t) && /Claxton is in foul trouble/.test(t) && t.split("Powell").length === 2, "quiet with three fouls is one row, and nobody is there twice", t); }
{ const t = say(halftime(flat(hawks, "Powell").g, hawks.men)); ok(/McCollum hasn’t scored/.test(t) && /Bulls are in foul trouble Powell and Claxton 3 fouls each/.test(t), "both teams in foul trouble, one quiet man", t); }
for (const x of [hawks, mavs]) {
  const rows = watchFor(x.g, x.men), h = halftime(x.g, x.men); ok(rows.length > 0 && rows.length <= 3, "three rows at most"); ok(!/undefined|NaN|by now by now/.test(h), "no holes"); ok((h.match(/data-sheet/g) ?? []).length === rows.length, "every row opens a card");
  const page = renderGame(x.g, "", null, "", null, "", null, x.men), at = page.indexOf("What to watch in the 2nd half"); ok(at > page.indexOf('class="gc') && at < page.indexOf('class="sp"') && at < page.indexOf('data-p="teams"'), "under the graphs, over the reasons");
  const said = foulsSaid(x.g, x.men); for (const r of x.g.why!.rows.filter((q) => q.tag === "Fouls")) ok(!said.has(r.key.split(":")[1]!) || !page.slice(page.indexOf('class="sp"')).includes(r.fact), "foul trouble is said once: " + r.say);
  ok(!renderGame({ ...x.g, period: 3, clock: "12:00" }, "", null, "", null, "", null, x.men).includes("What to watch") && !halftime({ ...x.g, clock: "0:14" }, x.men) && !halftime({ ...x.g, period: 4 }, x.men) && !halftime({ ...x.g, state: "post" }, x.men), "only at halftime");
  ok(halftime(x.g, {}) === "" || !/quiet|undefined|NaN/.test(halftime(x.g, {})), "nobody is quiet when his usual isn't known");
}
{ // one man, one row: his points go under his fouls
  const g = put(close, "Giannis", { pf: 3 }), t = say(halftime(g, mavs.men)); ok(/Giannis has been quiet Usually 14 by now. Also has 3 fouls 4 points/.test(t) && t.split("Giannis").length === 2 && foulsSaid(g, mavs.men).has(g.players.find((p) => p.name === "Giannis")!.id), "his fouls stand on his line, and the reasons know", t); }
{ const t = say(halftime(put(close, "Larsson", { pf: 4 }), mavs.men)); ok(/4 fouls/.test(t), "four fouls", t); const u = say(halftime(put(flat(hawks, "Powell"), "Claxton", { pf: 4 }), hawks.men)); ok(/3 or 4 fouls each/.test(u), "two men with different counts", u); }
{ const t = say(halftime(put(flat(hawks, "Powell"), "Giddey", { pf: 3 }), hawks.men)); ok(/Bulls are in foul trouble Powell, Giddey and 1 more|Bulls are in foul trouble Giddey, Powell and 1 more/.test(t), "a third man is counted, and named in the card", t); }
ok(!/Giannis/.test(say(halftime(put(mavs, "Giannis", { min: 5 }), mavs.men))), "a man who hardly played isn't quiet, he may be hurt"); ok(!/Giannis has been/.test(say(halftime(put(mavs, "Giannis", { pts: 10 }), mavs.men))), "10 points, usually 14: an ordinary half");
{ const rows = mavs.g.players.map((p) => ({ id: p.id, start: false, on: false, st: [[0, p.name === "Giannis" ? 600 : 1440]] as [number, number][] })); ok(!/Giannis/.test(say(halftime({ ...mavs.g, rot: { now: 1440, rows } } as LiveGame, mavs.men))), "a man who never came back in the 2nd quarter may be hurt, not quiet"); }
{ const g = { ...mavs.g, players: mavs.g.players.map((p) => ({ ...p, pf: 0, pts: 30 })) } as LiveGame; ok(halftime(g, mavs.men) === "", "no section with nothing to say"); }
console.log(`${n - fails}/${n} ok`); if (fails) process.exit(1);
