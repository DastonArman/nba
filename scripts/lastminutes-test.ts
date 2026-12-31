/** "What to watch in the last minutes" (src/lastminutes.ts) on two real finishes of Dec 29 2026, Bulls at Hawks with 4:22 left and Clippers at Pacers with 45.8 seconds left: who is named, in what words, and when it is there. No network. Run: npm run test:lastminutes
 * Counted on 60 games of December 2026: 14 to 17 were within 5 points at any of the last minutes. A team's top man had 6 points or more since the 4th began in 11 of 28 cases with 5 minutes left, 20 of 28 with 3 minutes left and 32 of 34 with a minute left, so the part often starts empty and fills up. */
import * as fs from "fs";
import { lastFouls, lastMinutes, lastPart, since4 } from "../src/lastminutes";
import { nowOf } from "../src/gamenow";
import { renderGame, type LiveGame } from "../src/live";
import type { GameMen } from "../src/gamemen";

let n = 0, fails = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { fails++; console.log("FAIL", m, got); } };
type X = { g: LiveGame; men: GameMen }; const all = Object.values(JSON.parse(fs.readFileSync("scripts/fixtures/lastminutes-dec29.json", "utf8")) as Record<string, X>), hawks = all.find((x) => x.g.id === "401910211")!, pacers = all.find((x) => x.g.id === "401910213")!;
const say = (h: string) => h.replace(/<template>.*?<\/template>/gs, "|").replace(/<svg.*?<\/svg>/gs, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const put = (x: X, name: string, more: object, late?: object): LiveGame => { const p = x.g.players.find((q) => q.name === name); if (!p) throw new Error(name); return { ...x.g, players: x.g.players.map((q) => (q === p ? { ...q, ...more } : q)), late: { ...x.g.late, ...(late ? { [p.id]: { ...x.g.late![p.id]!, ...late } } : {}) } }; };

{ const t = say(lastPart(hawks.g, hawks.men)); ok(/^What to watch in the last minutes Hield is hot Bulls, 3 of 4 shooting 10 pts in 4th \| Alexander-Walker is hot Hawks, 2 of 3 shooting 7 pts in 4th \|$/.test(t), "the top scorer of each team since the 4th began", t); }
{ const t = say(lastPart(pacers.g, pacers.men)); ok(/Nesmith is hot Pacers, 4 of 6 shooting 9 pts in 4th/.test(t) && /Baba Miller is hot/.test(t) && /Siakam could foul out Pacers, has 26 points 5 fouls/.test(t), "and Siakam with 5 fouls", t); ok(lastFouls(pacers.g, pacers.men).length === 1, "the reasons are told whose fouls were said"); }
{ const g = put(pacers, "Nesmith", { pf: 5 }), t = say(lastPart(g, pacers.men)); ok(/Nesmith is hot Pacers, but has 5 fouls 9 pts in 4th/.test(t) && t.split("Nesmith").length === 2 && lastFouls(g, pacers.men).length === 2, "a scorer's fouls stand on his line, and his points still say they are the 4th's", t); }
{ const t = say(lastPart(put(pacers, "Nesmith", { pf: 6 }), pacers.men)); ok(!/Nesmith/.test(t), "a man who has fouled out isn't one to watch", t); }
{ const t = say(lastPart(put(hawks, "Hield", {}, { fgm: 2, fga: 9 }), hawks.men)); ok(!/Hield/.test(t) && /Alexander-Walker/.test(t), "10 points on 2 of 9 isn't hot", t); }
{ const t = say(lastPart(put(hawks, "Hield", {}, { pts: 7, fgm: 0, fga: 0 }), hawks.men)); ok(/Hield is hot Bulls, all from free throws 7 pts in 4th/.test(t), "all from the line", t); }
for (const x of [hawks, pacers]) {
  const h = lastPart(x.g, x.men), page = renderGame(x.g, "", null, "", null, "", null, x.men), at = page.indexOf("What to watch in the last minutes"); ok(at > page.indexOf('class="gc') && at < page.indexOf('class="sp"'), "under the graphs, over the reasons"); ok(!/undefined|NaN/.test(h), "no holes");
  const l = lastMinutes(x.g, x.men); ok(l.scorers.every((p) => x.g.late![p.id]!.pts <= p.pts), "no more points in the 4th than in the game");
  for (const m of [6, 8]) ok(!!lastPart({ ...x.g, home: { ...x.g.home, score: x.g.away.score + m }, why: { ...x.g.why!, diff: x.g.why!.diff } }, x.men) === (nowOf({ ...x.g, home: { ...x.g.home, score: x.g.away.score + m } }, x.g.why!.diff, null).hot === 2), `there exactly when home says close late, ${m} apart`);
  ok(!lastPart({ ...x.g, home: { ...x.g.home, score: x.g.away.score + 14 } }, x.men) && !lastPart({ ...x.g, state: "post" }, x.men) && !lastPart({ ...x.g, period: 3 }, x.men) && !lastPart({ ...x.g, late: undefined }, x.men), "gone when it isn't close, isn't late or is over");
  ok(/since 3rd/.test(lastPart({ ...x.g, period: 5, clock: "3:00" }, x.men)), "in overtime it still counts from the 4th");
}
{ const e = (period: number, k: string, pts: number, made = true) => ({ period, k, pts, made, who: "1" }) as never, s = since4([e(3, "three", 3), e(4, "three", 3), e(4, "rim", 0, false), e(5, "ft", 1), e(4, "to", 0)]); ok(s["1"]!.pts === 4 && s["1"]!.fgm === 1 && s["1"]!.fga === 2, "only the 4th and overtime count", JSON.stringify(s)); }
console.log(`${n - fails}/${n} ok`); if (fails) process.exit(1);
