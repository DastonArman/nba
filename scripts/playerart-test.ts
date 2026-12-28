/** The players' posters (src/playerart.ts): every picture opens, colors follow the team, no picture means nothing at all. Run: npm run test:playerart */
import { ART } from "../src/playerart.data";
import { artFile, artPath, hasPoster, poster, POSTER_COLORS } from "../src/playerart";
let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const light = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

(async () => {
  const ids = Object.keys(ART).map(Number); ok(ids.length >= 65, "a poster for every star of Dec 28 2026", ids.length);
  for (const id of ids) {
    const r = artFile(artPath(id)), b = r && new Uint8Array(await r.arrayBuffer());
    ok(b && String.fromCharCode(...b.slice(0, 4), ...b.slice(8, 12)) === "RIFFWEBP" && b.length < 25_000, `picture ${id} opens and is small`, b?.length);
    ok(/^M[\d. LMZ-]+Z$/.test(ART[id][0]), `${id} has a jersey`);
  }
  ok(Object.keys(POSTER_COLORS).sort().join() === Array.from({ length: 30 }, (_, i) => String(i + 1)).sort().join(), "all 30 teams have colors");
  for (const [t, [back, jersey]] of Object.entries(POSTER_COLORS)) {
    const [a, b] = [light(back), light(jersey)].sort((x, y) => y - x);
    ok(light(back) > 0.13, `black hair shows on team ${t}'s color`, light(back)); ok((a + 0.05) / (b + 0.05) > 1.25, `team ${t}'s jersey shows on its color`, (a + 0.05) / (b + 0.05));
  }
  const cle = poster({ pid: 94, team: 5 }, 92), mia = poster({ pid: 94, team: "14" }, 92);
  ok(cle.includes(POSTER_COLORS[5][1]) && mia.includes(POSTER_COLORS[14][1]) && !mia.includes(POSTER_COLORS[5][1]) && cle.includes(artPath(94)) && mia.includes(artPath(94)), "after a trade the same picture has the new team's colors");
  ok(!Object.values(POSTER_COLORS).some(([b]) => poster({ pid: 94, team: null }, 92).includes(b)), "someone without a team has no team's color");
  ok(poster({ pid: 999999, team: 5 }, 92) === "" && poster({ pid: null, team: 5 }, 92) === "" && !hasPoster(undefined) && !hasPoster("toString" as any), "no picture, nothing at all");
  ok(artFile("/f/player-999999-1.webp") === null && artFile("/f/player-94-0.webp") === null && artFile("/f/player-94-1.webp/x") === null, "only the real files are served");
  console.log(fails ? `${fails} of ${n} failed` : `playerart: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
