/**
 * Tests for the house charts (src/charts.ts) on every team and all 14 team stats, real numbers through Dec 26 2026. No network. Run: npm run test:charts
 * --html <file> also writes a page with eight real cases, for scripts/layout-check.mjs. --all <file> writes all 420, to look for overlaps after a change.
 */
import * as fs from "fs";
import { leagueStrip, STRIP_CSS, STRIP_JS, STRIP_WIDTHS, textWidth, type Strip } from "../src/charts";
import { METRICS, type Metric } from "../src/briefdata";
import { fontFile, FONT_PATH } from "../src/font";
import { nav, page } from "../src/ui";

let fails = 0, n = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { fails++; console.log("FAIL", m); } };
const NAME: Record<string, string> = { ATL: "Hawks", BKN: "Nets", BOS: "Celtics", CHA: "Hornets", CHI: "Bulls", CLE: "Cavs", DAL: "Mavs", DEN: "Nuggets", DET: "Pistons", GS: "Warriors", HOU: "Rockets", IND: "Pacers", LAC: "Clippers", LAL: "Lakers", MEM: "Grizzlies", MIA: "Heat", MIL: "Bucks", MIN: "Wolves", NO: "Pelicans", NY: "Knicks", OKC: "Thunder", ORL: "Magic", PHI: "76ers", PHX: "Suns", POR: "Blazers", SA: "Spurs", SAC: "Kings", TOR: "Raptors", UTAH: "Jazz", WSH: "Wizards" };
const KEYS = "off def net threepct threerate rimrate orb drb tov otov opp3 opp3rate opprim opprimpct".split(" ") as Metric[];
const T = fs.readFileSync("scripts/fixtures/team-numbers-dec26.txt", "utf8").trim().split(";").map((r) => { const [a, ...v] = r.trim().split(","); return { a, v: Object.fromEntries(KEYS.map((k, i) => [k, +v[i]])) as Record<Metric, number> }; });
const strip = (m: Metric, me: string, color?: string): Strip => ({ rows: T.map((t) => [NAME[t.a], t.v[m]]), me: NAME[me], color, pct: METRICS[m].pct, signed: m === "net", label: METRICS[m].sub });

type Text = { x: number; y: number; a: string; html: string; w: number };
const size = (h: string, flag: boolean) => (flag ? textWidth(h, 17, 700) : [...h.matchAll(/<tspan class="b">([^<]*)<\/tspan>|<[^>]+>|([^<]+)/g)].reduce((w, m) => w + (m[1] ? textWidth(m[1], 15, 600) : m[2] ? textWidth(m[2], 14) : 0), 0));
const texts = (svg: string): Text[] => [...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"([^>]*)>(.*?)<\/text>/g)].map((m) => ({ x: +m[1], y: +m[2], a: /text-anchor="(\w+)"/.exec(m[3])?.[1] ?? "start", html: m[4], w: size(m[4], m[3].includes('class="f"')) }));
const box = (t: Text) => { const l = t.a === "end" ? t.x - t.w : t.a === "middle" ? t.x - t.w / 2 : t.x; return [l, l + t.w]; };
const svgs = (s: Strip) => leagueStrip(s).split("<svg").slice(1), plain = (h: string) => h.replace(/<[^>]+>/g, "");

ok(T.length === 30 && T.every((t) => NAME[t.a] && KEYS.every((k) => Number.isFinite(t.v[k]))), "thirty teams with all their numbers");
const bad = new Set<string>();
for (const m of KEYS) for (const t of T) svgs(strip(m, t.a)).forEach((svg, i) => {
  const W = STRIP_WIDTHS[i], L = texts(svg), at = `${m} ${t.a} at ${W}`;
  if (/NaN|undefined|Infinity/.test(svg)) bad.add(`${at}: not a number`);
  if ((svg.match(/<circle/g) ?? []).length !== 30) bad.add(`${at}: not 30 dots`);
  for (const [k, a] of L.entries()) { const [l, r] = box(a); if (l < -1 || r > W + 1) bad.add(`${at}: "${plain(a.html)}" runs off`); for (const b of L.slice(k + 1)) if (a.y === b.y && box(b)[0] < r + 4 && l < box(b)[1] + 4) bad.add(`${at}: "${plain(a.html)}" on "${plain(b.html)}"`); }
  const stem = /<path d="M([\d.]+) 24V([\d.-]+)"/.exec(svg)!, dot = svg.match(/<circle cx="([\d.]+)" cy="([\d.]+)" r="8"[^>]*data-t="([^ ]+) /)!; if (stem[1] !== dot[1] || stem[2] !== dot[2] || dot[3] !== NAME[t.a]) bad.add(`${at}: the flag points at the wrong dot`);
  const C = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map((c) => [+c[1], +c[2]]); if (C.some((a, k) => C.slice(k + 1).some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 12.8))) bad.add(`${at}: dots cover each other`);
});
ok(!bad.size, `every stat, team and size is clean: ${[...bad].slice(0, 5).join(" | ")}`);

const last = (s: Strip) => svgs(s).at(-1)!, words = (s: Strip) => texts(last(s)).map((t) => plain(t.html)), brackets = (s: Strip) => (last(s).match(/a5 5 0 0 0 5 5H/g) ?? []).length;
const den = words(strip("def", "DEN"));
ok(den.includes("Nuggets 115.0") && den.includes("106.8") && den.includes("120.3") && den.includes("avg 114"), `Denver's flag, one number at each end, the average: ${den.join(" / ")}`);
ok(den.includes("Spurs, Celtics, Wolves") && den.includes("Kings, Bucks") && brackets(strip("def", "DEN")) === 2, "names in the order of the dots, a bracket under each group");
ok(/class="b">Spurs</.test(last(strip("def", "DEN"))) && !/class="b">Celtics</.test(last(strip("def", "DEN"))), "only the most extreme team is bold");
ok(brackets(strip("off", "HOU")) === 1 && words(strip("off", "HOU")).filter((w) => /Rockets/.test(w)).length === 1, "alone at an end: no bracket and nothing repeated under it");
ok(brackets(strip("threepct", "GS")) === 1 && words(strip("threepct", "GS")).includes("Pelicans"), "one other team at an end is named without a bracket");
ok(/class="b">Pacers<.*class="b">76ers</.test(last(strip("orb", "ATL"))), "two teams tied at the end are both bold");
ok(words(strip("net", "BOS")).includes("Celtics +10.0") && words(strip("net", "BOS")).includes("−11.8") && words(strip("net", "BOS")).includes("avg 0"), "plus and minus signs around zero");
ok(words({ rows: T.map((_, i) => [`T${i}`, 5]), me: "T3", label: "x" }).every((w) => !/NaN/.test(w)), "thirty equal numbers still draw");
ok(!/<script/.test(leagueStrip({ rows: [["<script>", 1], ["B", 2], ["C", 3]], me: "B", label: "<script>" })), "names are escaped");

(async () => {
  const arg = (k: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`;
  const write = async (file: string, L: Strip[]) => fs.writeFileSync(file, (await page("Charts", `${nav("none")}${L.map((s) => `<p class="sub">${s.label}</p>${leagueStrip(s)}`).join("")}`, { css: STRIP_CSS, script: STRIP_JS }).text()).replaceAll(FONT_PATH, font));
  if (arg("--html")) await write(arg("--html")!, [strip("def", "DEN", "#0e2240"), strip("off", "HOU", "#ce0e2d"), strip("def", "MIL", "#00471b"), strip("threepct", "GS", "#fdb927"), strip("otov", "TOR", "#d91244"), strip("orb", "ATL", "#c8102e"), strip("net", "BOS", "#008348"), strip("rimrate", "UTAH")]);
  if (arg("--all")) await write(arg("--all")!, KEYS.flatMap((m) => T.map((t) => strip(m, t.a))));
  console.log(`${n - fails}/${n} passed`); process.exit(fails ? 1 : 0);
})();
