/** The headline on top of Games: its words in every moment, that the page writes the same ones after a tap, and that they fit the two lines they have. Run: npm run test:hometop */
import { textWidth } from "../src/charts";
import { heroHead, LINE_JS, momentLine, type Moment } from "../src/hometop";
import { LION } from "../src/lion";
let bad = 0, n = 0; const ok = (c: unknown, m: string, got: unknown = "") => { n++; if (!c) { bad++; console.error("FAIL", m, got); } };
const say = (g: number[], m: Partial<Moment> = {}, close = "") => momentLine(g, { m: 0, day: "today", p: 1, k: 0, ...m }, close).join(":"), is = (got: string, want: string) => ok(got === want, want, got);

is(say([0, 0, 4, 0, 3, 0], { m: 1 }), "Four worth watching today:watch"); is(say([0, 0, 1, 0, 3, 0], { m: 1, day: "tomorrow" }), "One worth watching tomorrow:watch"); is(say([0, 0, 0, 0, 7, 0], { m: 1, day: "Wednesday" }), "No must-watch games Wednesday:nap");
is(say([0, 0, 0, 0, 1, 0], { m: 1, p: 0 }), "One game today:"); is(say([1, 2, 1, 0, 0, 0], {}, "Bulls and Celtics"), "Bulls and Celtics are close late:watch"); is(say([2, 0, 0, 1, 0, 0]), "Two games are close late:watch");
is(say([0, 2, 1, 3, 0, 0]), "Two to watch now, one later:watch"); is(say([0, 1, 0, 3, 0, 1]), "One to watch now:watch"); is(say([0, 0, 2, 3, 0, 1]), "Two to watch later tonight:watch");
is(say([0, 0, 0, 3, 0, 1], { k: 1 }), "One surprise so far:sniff"); is(say([0, 0, 0, 3, 0, 1], { k: 2 }), "Two surprises so far:sniff"); is(say([0, 0, 0, 3, 0, 1]), "No surprises so far:nap"); is(say([0, 0, 0, 3, 1, 0], { k: -1 }), "Three games on now:"); is(say([0, 0, 0, 0, 2, 1], { k: -1 }), "Two games later tonight:");

// the page after a tap says what the server would, in every way a night can stand
const inPage = new Function(`return ${LINE_JS}`)() as typeof momentLine; let wrong = 0, seen = 0, worst = ["", 0] as [string, number];
/** Lines a headline takes at `size` in `room` pixels, breaking between words as a browser does. */
const lines = (t: string, size: number, room: number) => { let k = 1, l = ""; for (const w of t.split(" ")) { const x = l ? `${l} ${w}` : w; if (textWidth(x, size, 700) * 0.95 > room && l) { k++; l = w; } else l = x; } return k; };
const pairs = ["Bulls and Celtics", "Grizzlies and Warriors", "Cavs and 76ers"], CLUBS = "Hawks Celtics Nets Hornets Bulls Cavs Mavs Nuggets Pistons Warriors Rockets Pacers Clippers Lakers Grizzlies Heat Bucks Wolves Pelicans Knicks Thunder Magic 76ers Suns Blazers Kings Spurs Raptors Jazz Wizards".split(" ");
const fits = (t: string, cat = 55) => { for (const [size, room, more] of [[t.length > 40 ? 22 : 28, 390 - 36 - 12 - cat, 0], [22, 320 - 36 - 12 - cat, 1]]) { const w = lines(t, size, room) - more; if (w > worst[1]) worst = [`${t} at ${size}`, w]; } };
for (const x of CLUBS) for (const y of CLUBS) if (x !== y) { fits(momentLine([1, 0, 0, 0, 0, 0], { m: 0, day: "today", p: 1, k: 0 }, `${x} and ${y}`)[0]); fits(`${x} upset the ${y}`, 72.5); }
fits("Gilgeous‑Alexander had a 39‑point triple‑double", 72.5); fits("Monday, December 28"); fits("Tonight’s biggest stories", 72.5); fits("Last night’s biggest stories", 72.5); fits("Nothing unexpected tonight"); fits("No surprises on Nov 21");
for (const m of [0, 1] as const) for (const p of [0, 1] as const) for (const k of [-1, 0, 1, 15]) for (const day of ["today", "tomorrow", "Wednesday", "on Mar 10"]) for (let i = 0; i < 3 ** 5; i++) {
  const g = [0, 1, 2, 3, 4].map((x) => [0, 1, 13][Math.floor(i / 3 ** x) % 3]); if (m && (g[0] || g[1] || g[3])) continue; if (!g.some(Boolean)) continue; const f = { m, day, p, k }, all = [...g, 0], a = momentLine(all, f, pairs[i % 3]); seen++;
  if (JSON.stringify(inPage(all, f, pairs[i % 3])) !== JSON.stringify(a)) wrong++;
  fits(a[0], a[1] === "sniff" ? 72.5 : a[1] === "nap" ? 57.5 : 55);
}
ok(seen > 1000 && !wrong, `${seen} nights: the page's words are the server's`, wrong); ok(worst[1] <= 2, "two lines are enough, or three small ones on the smallest phone", worst);
ok(/--cw:55\.0px/.test(heroHead("x", "watch")) && LION.watch.w * 48 / 384 === 55 && !/svg/.test(heroHead("x")) && /--cw:0px/.test(heroHead("x")), "the line stops where she starts, and runs across without her");
console.log(bad ? `${bad} of ${n} FAILED` : `hometop: ${n} checks passed`); process.exit(bad ? 1 : 0);
