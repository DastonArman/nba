/** The players' posters (src/playerart.ts): every picture opens, colors follow the team, no picture means nothing at all. Run: npm run test:playerart */
import fs from "node:fs";
import { ART } from "../src/playerart.data";
import { FACING } from "../src/playerfacing.data";
import { gapsOf } from "../src/facegaps";
import { artPath, coachPid, hasPoster, looks, poster, POSTER_COLORS, standing } from "../src/playerart";
let fails = 0, n = 0;
const ok = (c: unknown, msg: string, more?: unknown) => { n++; if (!c) { fails++; console.log("FAIL", msg, more === undefined ? "" : JSON.stringify(more)); } };
const light = (h: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const sat = (h: string) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hi = Math.max(...c); return hi ? (hi - Math.min(...c)) / hi : 0; };

(async () => {
  const ids = Object.keys(ART).map(Number); ok(ids.length >= 65, "a poster for every star of Dec 28 2026", ids.length);
  for (const id of ids) {
    for (const [big, most] of [[false, 25_000], [true, 55_000]] as const) {
      const f = "public" + artPath(id, big), x = fs.existsSync(f) ? fs.readFileSync(f) : null;
      ok(x && x.toString("latin1", 0, 4) === "RIFF" && x.toString("latin1", 8, 12) === "WEBP" && x.length < most, `${f} is there and small`, x?.length);
    }
    ok(ART[id].every((p) => /^M[\d. LMZ-]+Z$/.test(p)), `${id} has a jersey and its trim`);
  }
  const seen = ids.filter((id) => Math.abs(FACING[id] ?? 0) !== +artPath(id).match(/-(\d+)\.webp$/)![1]); ok(!seen.length && Object.keys(FACING).length === ids.length, "which way every drawing looks is known, for the picture that is live: run scripts/playerfacing.py", seen);
  ok(looks(-425) !== null && artPath(-425, true).startsWith("/f/player-c425-big-") && poster({ pid: coachPid("425"), team: 9 }, 40).includes(POSTER_COLORS[9][1]) && !hasPoster(coachPid("999999")), "a head coach has a picture by his ESPN id, in his team's color, and one nobody drew has none");
  ok(looks(62) === "right" && looks(1) === "right" && looks(999999) === null, "left, right, or nowhere without a drawing");
  ok(Object.keys(POSTER_COLORS).sort().join() === Array.from({ length: 30 }, (_, i) => String(i + 1)).sort().join(), "all 30 teams have colors");
  for (const [t, [back, jersey]] of Object.entries(POSTER_COLORS)) {
    const [a, b] = [light(back), light(jersey)].sort((x, y) => y - x);
    ok(light(back) > 0.13, `black hair shows on team ${t}'s color`, light(back)); ok(light(back) < 0.6 || sat(back) > 0.15, `team ${t} does not stand on light gray`, back); ok((a + 0.05) / (b + 0.05) > 1.25, `team ${t}'s jersey shows on its color`, (a + 0.05) / (b + 0.05));
  }
  const cle = poster({ pid: 94, team: 5 }, 92), mia = poster({ pid: 94, team: "14" }, 92);
  ok(cle.includes(POSTER_COLORS[5][1]) && mia.includes(POSTER_COLORS[14][1]) && !mia.includes(POSTER_COLORS[5][1]) && cle.includes(artPath(94)) && mia.includes(artPath(94)), "after a trade the same picture has the new team's colors");
  ok(!Object.values(POSTER_COLORS).some(([b]) => poster({ pid: 94, team: null }, 92).includes(b)), "someone without a team has no team's color");
  const bare = poster({ pid: 999999, team: 5 }, 92);
  ok(bare === poster({ pid: null, team: "5" }, 92, true, true) && bare.includes(POSTER_COLORS[5][1]) && bare.includes(POSTER_COLORS[5][0]) && !bare.includes("/f/") && bare.length < 1100 && !hasPoster(undefined) && !hasPoster("toString" as any), "until he is drawn: his team's jersey, no file to fetch", bare.length);
  ok(standing(999999, "#111111", 262) === "", "the large one stays empty");
  const man = (pid: number, min: number, five = 0, out = 0) => ({ pid, espn: String(pid), name: "", team: "1", min, five, out });
  const g = gapsOf([man(94, 900, 5), man(-1, 120), man(-2, 700), man(-3, 90), man(-4, 10, 1), man(-5, 600, 2), man(-6, 0, 0, 1)], hasPoster);
  ok(g.missing.map((x) => x.pid).join() === "-5,-2,-4,-1,-6" && g.of === 6 && g.drawn === 1, "the list of missing faces: best fives and minutes first, a man out hurt all season too, nobody who has one, nobody who hardly plays", g);
  // public/ is open to anyone: nothing but these pictures, the cup on the Awards tile and the rule that lets a phone keep them
  const open = (fs.readdirSync("public", { recursive: true }) as string[]).filter((f) => fs.statSync("public/" + f).isFile()).map((f) => "/" + f).sort(), want = [...ids.flatMap((id) => [artPath(id), artPath(id, true)]), "/f/cup-1.webp", "/_headers"].sort();
  ok(open.join() === want.join(), "public/ holds the posters, the painted cup and nothing else", open.filter((f) => !want.includes(f)));
  ok(/\/f\/player-\*\n\s+Cache-Control: public, max-age=31536000, immutable/.test(fs.readFileSync("public/_headers", "utf8")), "a phone keeps a picture");
  console.log(fails ? `${fails} of ${n} failed` : `playerart: ${n} checks passed`); process.exit(fails ? 1 : 0);
})();
