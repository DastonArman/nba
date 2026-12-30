/**
 * Tests for the house charts (src/charts.ts) on every team and all 14 team stats, real numbers through Dec 26 2026. No network. Run: npm run test:charts
 * --html <file> also writes a page with eight real cases and twelve trends, for scripts/layout-check.mjs. --all <file> writes all 420, to look for overlaps after a change.
 */
import * as fs from "fs";
import { averageOf, HEAT, leagueStrip, percentColor, SHOT_CSS, shotAbout, shotChart, shotsSaid, shotSub, shotTitle, STRIP_CSS, STRIP_WIDTHS, textWidth, trendChart, TREND_CSS, type Strip, type Trend } from "../src/charts";
import { CHART_JS, TOUCH_CSS } from "../src/touch";
import { METRICS, type Metric } from "../src/briefdata";
import type { ShotMap } from "../stats/src/shotmap";
import { fontFile, FONT_PATH } from "../src/font";
import { nav, page } from "../src/ui";

let fails = 0, n = 0; const ok = (c: unknown, m: string) => { n++; if (!c) { fails++; console.log("FAIL", m); } };
{ let e = ""; try { new Function(CHART_JS); } catch (x) { e = String(x); } ok(!e, `the tap script runs: ${e}`); } // a stray bracket in it stopped every script on the Ask page (Dec 29 2026, caught before it went live)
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

// ---------- a trend ----------
const F = JSON.parse(fs.readFileSync("scripts/fixtures/season-trends-dec26.json", "utf8")) as { name: string; t: Trend }[], trend = (k: string) => F.find((f) => f.name.includes(k))!.t;
const at = (svg: string) => [...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"(?: class="(\w+)")?(?: text-anchor="(\w+)")?>([^<]*)</g)].map(([, x, y, c, a, s]) => { const z = c === "f" ? 17 : c ? 15 : 14, w = textWidth(s, z, c === "f" ? 700 : c ? 600 : 400), l = a === "end" ? +x - w : a === "middle" ? +x - w / 2 : +x; return { s, c, l, r: l + w, t: +y - z * 0.72, b: +y }; });
const drawn = (t: Trend) => trendChart(t).split("<svg").slice(1), said = (t: Trend) => at(drawn(t)[2]).map((x) => x.s), wrong = new Set<string>();
const cut = F.flatMap(({ name, t }) => [t, ...(t.seasons ? [] : [11, 15, 20].map((k) => ({ ...t, pts: t.pts.slice(0, k) })))].map((t) => ({ name: `${name} (${t.pts.length})`, t }))); // the same seasons as they looked in November too
for (const { name, t } of cut) drawn(t).forEach((svg, i) => {
  const W = STRIP_WIDTHS[i], L = at(svg), where = `${name} at ${W}`;
  if (/NaN|undefined|Infinity/.test(svg)) wrong.add(`${where}: not a number`);
  if (!t.seasons && (/class="gm" d="([^"]*)"/.exec(svg)![1].match(/M/g) ?? []).length !== t.pts.length) wrong.add(`${where}: a game is missing`);
  if (!t.seasons && !L.some((x) => x.c === "st")) wrong.add(`${where}: no starting number`);
  L.forEach((a, k) => { if (a.l < -1 || a.r > W + 1 || a.b > 224) wrong.add(`${where}: "${a.s}" runs off`); for (const b of L.slice(k + 1)) if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0) wrong.add(`${where}: "${a.s}" on "${b.s}"`); });
});
ok(F.length === 12 && !wrong.size, `every trend and size is clean: ${[...wrong].slice(0, 6).join(" | ")}`);
const det = trend("Detroit"), gia = trend("Giannis");
ok(["120", "106", "league", "avg 114", "Oct", "Nov", "Dec"].every((x) => said(det).includes(x)), `Detroit: the latest number, where the line started, the league, the months: ${said(det).join(" / ")}`);
ok(said(trend("Chicago")).includes("even") && said(trend("Chicago")).includes("−15") && said(trend("Chicago")).includes("+2"), "signs around zero, and even instead of an average");
ok(said(trend("Stephen")).includes("out 25 days") && /stroke-dasharray="2 5"/.test(trendChart(trend("Stephen"))) && !/out \d/.test(trendChart(trend("Portland"))), "a long absence is dotted and named");
ok(Math.round(averageOf(trend("Charlotte"), 0, 10)) === 29 && Math.round(averageOf({ ...det, mul: 1, pts: [{ at: "2026-10-20", n: 1, k: 1 }, { at: "2026-10-21", n: 0, k: 9 }] }, 0, 2) * 100) === 10, "ten games average by attempts, not by game");
ok(said(gia).includes("27") && said(gia).includes("’27") && !/one game/.test(trendChart(gia)), "by season: years along the bottom, no key");
ok(trendChart({ ...det, pts: det.pts.slice(0, 9) }) === "" && trendChart({ ...det, pts: det.pts.map((p) => ({ ...p, n: 110, k: 100 })) }).length > 0, "too few games draw nothing; a flat season draws");
{ const least = (t: Trend) => said(t).filter((x) => /^[−\d]+%?$/.test(x)).map((x) => +x.replace("−", "-").replace("%", "")), some = (n: (i: number) => number, o: Partial<Trend>) => least({ ...det, ref: null, signed: false, pct: false, mul: 1, dec: 1, span: 5, pts: det.pts.map((p, i) => ({ at: p.at, n: n(i) })), ...o });
  const blocks = some((i) => i % 3, {}), ft = some((i) => 80 + (i % 5) * 5, { pct: true, dec: 0, span: 50 }), net = some((i) => (i % 3) - 1, { signed: true });
  ok(blocks.length > 2 && Math.min(...blocks) === 0, "a count never has a scale below zero", blocks); ok(ft.length > 2 && Math.max(...ft) === 100 && Math.min(...ft) >= 40, "a share never has a scale past 100%", ft); ok(Math.min(...net) < 0, "a net number still goes below zero", net); }
{ const y = (s: string) => +/r="5.5"/.exec(s)!.input.match(/cy="([\d.]+)" r="5.5"/)![1], flat = { ...det, ref: null, pts: det.pts.map((p, i) => ({ at: p.at, n: 110 + (i % 2), k: 100 })) }; ok(Math.abs(y(drawn(flat)[0]) - 103) < 30, "one point up and down stays near the middle: the scale never zooms in on nothing"); }
ok(!/<script/.test(trendChart({ ...det, label: "<script>", ref: { name: "<script>", v: 114 } })), "trend names are escaped");

// ---------- a player's shots ----------
const P = JSON.parse(fs.readFileSync("scripts/fixtures/shot-maps-dec26.json", "utf8")) as { name: string; map: ShotMap }[], man = (k: string) => P.find((p) => p.name.includes(k))!.map, off = new Set<string>();
const edge = (p: number, v: number): ShotMap => ({ areas: [0, 1, 2, 3].map(() => ({ share: { n: 100, p }, pps: { n: v, p } })), hex: "0:0.9e|1:-1.2a" }); // the widest numbers, at both ends
const put = (svg: string) => [...svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"((?: [a-z-]+="[^"]*")*)>([^<]*)</g)].map(([, x, y, o, s]) => { const c = /class="([^"]*)"/.exec(o)?.[1] ?? "", a = /text-anchor="(\w+)"/.exec(o)?.[1], z = c && c !== "p" && !/\bs\b/.test(c) ? 15 : 14, w = textWidth(s, z, c === "p" ? 700 : c === "h" ? 600 : 400), l = a === "end" ? +x - w : a === "middle" ? +x - w / 2 : +x; return { s, c, l, r: l + w, t: +y - z * 0.75, b: +y + z * 0.22 }; });
/** The same players' maps with every spot in them, as the stats job saves them since Dec 29 2026. */
const SPOTS = JSON.parse(fs.readFileSync("scripts/fixtures/shot-spots-dec29.json", "utf8")) as { name: string; map: ShotMap }[];
const tables = (m: ShotMap) => shotChart(m).split('<div class="ls sh" data-row>')[1].split("<svg").slice(1);
for (const { name, map } of [...P, { name: "lowest", map: edge(0, 0.55) }, { name: "highest", map: edge(100, 1.99) }, { name: "middle", map: edge(50, 1) }]) tables(map).forEach((svg, i) => {
  const W = STRIP_WIDTHS[i], L = put(svg), where = `${name} at ${W}`;
  if (/NaN|undefined|Infinity/.test(svg)) off.add(`${where}: not a number`);
  L.forEach((a, k) => { if (a.l < -1 || a.r > W + 1) off.add(`${where}: "${a.s}" runs off`); for (const b of L.slice(k + 1)) if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0) off.add(`${where}: "${a.s}" on "${b.s}"`); });
  for (const [, x, y] of svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)) for (const a of L) if (Math.min(a.r, +x + 7) - Math.max(a.l, +x - 7) > 0 && Math.min(a.b, +y + 7) - Math.max(a.t, +y - 7) > 0) off.add(`${where}: a dot on "${a.s}"`);
});
ok(P.length === 6 && !off.size, `every player and size is clean: ${[...off].slice(0, 6).join(" | ")}`);
ok([0, 19, 20, 39, 40, 59, 60, 79, 80, 100].map((p) => HEAT.indexOf(percentColor(p))).join() === "0,0,1,1,2,2,3,3,4,4", "five colors, 20 points each");
const gi = put(tables(man("Giannis"))[2]).map((x) => x.s), gm = man("Giannis");
ok(["61%", "93rd", "1.50", "89th", "too few shots"].every((x) => gi.includes(x)), `Giannis: percentiles, plain numbers, and no rank from ten threes: ${gi.join(" / ")}`);
ok((shotChart(gm).match(/<path class="hx"/g) ?? []).length === 5 && (shotChart(gm).match(/M-?[\d.]+ -?[\d.]+L/g) ?? []).length >= gm.hex.split(/[ |]/).length, "every saved spot is drawn");
ok(shotTitle("Giannis", gm) === "Giannis takes a bigger share of his shots at the rim than 93% of players" && shotTitle("Giannis", gm, { k: "pps" }) === "Giannis at the rim: more points per shot than 89% of players", `the title says what stands out: ${shotTitle("Giannis", gm)}`);
ok(shotTitle("X", edge(100, 1.5), { k: "pps" }) === "X at the rim: more points per shot than almost every player" && /smaller share.*than almost every player$/.test(shotTitle("X", edge(0, 1), { k: "share" })), "never better than 100% of players");
ok(shotTitle("Anunoby", man("OG"), shotAbout("Anunoby's rim finishing has dropped")) === "Anunoby at the rim: fewer points per shot than 66% of players" && /^X takes .* on threes than/.test(shotTitle("X", gm, shotAbout("fewer threes this year"))) && /^Giannis takes .* on threes than 92%/.test(shotTitle("Giannis", gm, shotAbout("Is he making threes?"))), "the title is about what the page is about, or the nearest thing it has shots for");
ok(/Rim: 61% of his shots \(93rd percentile\), 1\.50 points per shot \(89th percentile\)/.test(shotsSaid(gm)) && /through Dec\u00a026,/.test(shotSub("2026-12-26")), "the same numbers in words");

// ---------- what a finger reads ----------
{ const told = (t: Trend) => { const h = trendChart(t, true), m = / data-t="([^"]*)"/.exec(h)!; return { rows: JSON.parse(m[1].replace(/&#(\d+);/g, (_, c) => String.fromCharCode(+c)).replace(/&quot;/g, '"').replace(/&amp;/g, "&")) as string[][], dots: (/class="gm" d="([^"]*)"/.exec(h)?.[1].match(/M/g) ?? h.split("</svg>")[0].match(/r="3\.5"/g) ?? []).length }; };
  ok(F.every((f) => { const x = told(f.t); return x.rows.length === x.dots && x.rows.every((r) => r[1] && !/NaN|undefined/.test(r.join())); }), "a finger has one line of words for every dot drawn");
  ok(told(det).rows[0][0].startsWith("Oct ") && told(det).rows[8][2] === "" && told(det).rows.at(-1)![2] !== "" && !/data-t/.test(trendChart(det)), "the average starts with the tenth game, and a chart with its own words above it carries none");
  ok(/^20\d\d-\d\d$/.test(told(gia).rows[0][0]), "by season: the season in full");
  for (const p of SPOTS) { const big = new Map(p.map.hex.split("|").flatMap((r) => r.split(":")[1].split(" ").map((c) => [`${r.split(":")[0]},${parseInt(c)}`, +/\.(\d+)/.exec(c)![1]]))), all = p.map.spots!.split("|").flatMap((r) => r.split(":")[1].split(" ").map((c) => [`${r.split(":")[0]},${parseInt(c)}`, +c.split(".")[1]] as const));
    ok(all.filter(([, n]) => n > 1).every(([k, n]) => big.get(k) === n) && all.filter(([, n]) => n > 1).length === big.size, `${p.name}: what a finger counts is what is drawn`); }
  ok(!/data-s=/.test(shotChart(gm)), "a map saved before the spots were kept is drawn as before"); }

(async () => {
  const arg = (k: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), font = `data:font/woff2;base64,${Buffer.from(await fontFile().arrayBuffer()).toString("base64")}`;
  const write = async (file: string, L: Strip[], more = "") => fs.writeFileSync(file, (await page("Charts", `${nav("none")}${L.map((s) => `<p class="sub">${s.label}</p>${leagueStrip(s)}`).join("")}${more}`, { css: STRIP_CSS + TREND_CSS + SHOT_CSS + TOUCH_CSS, script: `${CHART_JS}touchCharts(document)` }).text()).replaceAll(FONT_PATH, font));
  if (arg("--html")) await write(arg("--html")!, [strip("def", "DEN", "#0e2240"), strip("off", "HOU", "#ce0e2d"), strip("def", "MIL", "#00471b"), strip("threepct", "GS", "#fdb927"), strip("otov", "TOR", "#d91244"), strip("orb", "ATL", "#c8102e"), strip("net", "BOS", "#008348"), strip("rimrate", "UTAH")], F.map((f) => `<p class="sub">${f.name}</p>${trendChart(f.t, true)}`).join("") + SPOTS.map((p) => `<h2>${shotTitle(p.name, p.map)}</h2>${shotChart(p.map)}`).join(""));
  if (arg("--shots")) await write(arg("--shots")!, [], P.map((p) => `<h2>${shotTitle(p.name, p.map)}</h2><p class="sub">${shotSub("2026-12-26")}</p>${shotChart(p.map)}`).join(""));
  if (arg("--all")) await write(arg("--all")!, KEYS.flatMap((m) => T.map((t) => strip(m, t.a))));
  console.log(`${n - fails}/${n} passed`); process.exit(fails ? 1 : 0);
})();
