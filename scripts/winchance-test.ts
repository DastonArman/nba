/** Each team's chance to win before tip (src/winchance.ts): the number, when it stays silent, and where it is shown. No network. Run: npm run test:winchance */
import * as fs from "fs";
import { gunzipSync } from "node:zlib";
import { parseSummary, renderGame, type LiveGame } from "../src/live";
import { below, chanceOf, chanceRow } from "../src/winchance";
let n = 0, bad = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { bad++; console.log("FAIL", m, got); } };
const T = (home = "15-16", away = "16-16") => ({ home: { record: home }, away: { record: away } });

ok([[0, 0.5], [1, 0.841345], [-1, 0.158655], [1.96, 0.975002]].every(([x, p]) => Math.abs(below(x) - p) < 1e-6), "the normal curve");
// Dec 27 to 29 2026, margins as saved before tip
ok([[7.54, 70], [12.29, 81], [1.64, 55], [-5.21, 35], [21.38, 94], [0, 50]].every(([m, h]) => chanceOf(m, T())!.home === h), "real saved margins", [7.54, 12.29, 1.64, -5.21, 21.38, 0].map((m) => chanceOf(m, T())!.home));
for (let m = -60; m <= 60; m += 0.37) { const c = chanceOf(m, T())!, d = chanceOf(-m, T())!; ok(c.home + c.away === 100 && c.home >= 1 && c.home <= 99 && Math.abs(c.home - d.away) <= 1, `adds up to 100, never certain, the same from both sides (${m})`, c); }
ok(chanceOf(5, T("5-4")) === null && chanceOf(5, T("6-4", "0-10")) !== null && chanceOf(5, T("")) === null, "silent until both teams have 10 games");
ok(chanceOf(null, T()) === null && chanceOf(undefined, T()) === null && chanceRow(null) === "", "no margin saved: nothing, not a coin flip");

const live = parseSummary(JSON.parse(gunzipSync(fs.readFileSync("scripts/fixtures/live-401909097.json.gz")).toString()).g, new Map()), pre = { ...live, state: "pre", players: [], teams: null, why: null, luck: null } as LiveGame;
const over = chanceRow(chanceOf(-5.21, T())), page = (head: string, o = over) => renderGame(pre, { head, over: o, sheet: "", game: "", teams: "", players: "" });
ok(/<b>65%<\/b><span>Chance to win.*?<b>35%<\/b>/s.test(over), "visitor on the left, home on the right", over);
ok(page("Houston should win.").includes("Chance to win") && page("").includes("Chance to win"), "on the page before tip, also while the read is still being written");
ok(!page("Houston should win.", "").includes("Chance to win") && !renderGame(live).includes("Chance to win"), "gone when there is none, and once the game is on");
ok(!/5\.2|margin/i.test(over), "the expected margin is never printed");
console.log(bad ? `${bad} of ${n} FAILED` : `${n}/${n} passed`); process.exit(bad ? 1 : 0);
