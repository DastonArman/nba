/**
 * The season awards: who is favored for each of the seven, and how that has moved since before the season. Deanna's wish, asked for by Daston Dec 29 2026: "current rankings/predictions for all end of season awards and their implied
 * probabilities so she can track over time". The job: see who is winning each award, and tap one to see how it got there.
 * The list is seven posters (his pick "2 Posters", Dec 30 2026, over headlines and over faces sized by chance), after he and Deanna found one row each "a big table of text": the favorite on his team's color, his chance and a verdict. The why and the rivals are a tap away.
 * No October comparison in the list ("I don't need to show Oct comparison as default on main view", Dec 29 2026). The verdicts and sentences are src/awardsay.ts.
 *
 * The chances are US betting odds with the book's cut taken out, the same way as the title odds (`fair` in src/titleodds.ts). Not our own prediction.
 * ESPN prints DraftKings' price for everyone in all seven races but refuses this site, so his Mac reads it once a day (again later only while an award is missing) and sends it here (scripts/mac-ops/award_odds.py, his pick "Daily, through your Mac"). $0.
 * The Odds API, our source for the title, has no awards. Kalshi and Polymarket don't allow their prices to be shown.
 * Days before the daily read are the ones somebody printed (src/awardseed.ts).
 *
 * One row a day and award in `award_odds`, as sent. What the pages show is worked out when a new day arrives and saved in `kb_report` key `awards:latest`, so a page reads one row.
 */
import { headline, SHORT, verdict, whys } from "./awardsay";
import { allNbaHtml, allStarsHtml, POSTERS_CSS, readTeams, starsOpen } from "./awardteams";
import { STRIP_WIDTHS, textWidth } from "./charts";
import { apart, readable } from "./gameline";
import type { Env } from "./ingest";
import { playerHref, coachHref } from "./links";
import { seasonOf } from "./live";
import { once } from "./once";
import { coachPid, cutout, heroColors, lineColor, POSTER_COLORS, poster, standing } from "./playerart";
import { shortNames } from "./shortnames";
import { teamNick } from "./rows";
import { SEED, SEED_SEASON } from "./awardseed";
import { fair, implied } from "./titleodds";
import { RACE_JS, TOUCH_CSS } from "./touch";
import { back, emptyPage, esc, nav, opens, page, goRows } from "./ui";
import { AWARD } from "./statnames";

/** In the order of the page. `is`: how ESPN's list names it. */
export const AWARDS: { key: string; name: string; is: RegExp }[] = [
  { key: "MVP", name: "MVP", is: /\bMVP\b|most valuable/i }, { key: "ROY", name: "Rookie of the Year", is: /rookie/i }, { key: "DPOY", name: "Defensive Player of the Year", is: /defensive player/i },
  { key: "MIP", name: "Most Improved", is: /most improved/i }, { key: "6MOY", name: "Sixth Man", is: /sixth man|6th man/i }, { key: "COY", name: "Coach of the Year", is: /coach/i }, { key: "CLUTCH", name: "Clutch Player", is: /clutch/i },
];
/** Other prizes with "MVP" in their name. */
const OTHER = /finals|conference|\bcup\b|all.?star|tournament|series/i;
export const awardHref = (key: string) => `/award/${key.toLowerCase()}`;

// ---------- a day of prices in ----------
export type Prices = Record<string, string>;
/** ESPN's page of futures, cut down to the seven awards. A race with prices that can't be right is left out. */
export function parseFutures(j: any): Map<string, Prices> {
  const out = new Map<string, Prices>();
  for (const it of Array.isArray(j?.items) ? j.items : []) {
    const name = String(it?.displayName ?? it?.name ?? ""), a = AWARDS.find((x) => x.is.test(name)); if (!a || OTHER.test(name) || out.has(a.key)) continue;
    const p: Prices = {}; for (const b of it?.futures?.[0]?.books ?? []) { const id = /\/athletes\/(\d+)/.exec(String(b?.athlete?.$ref ?? ""))?.[1]; if (id && implied(b.value) !== null) p[id] = String(b.value).trim(); }
    const sum = Object.values(p).reduce((s, v) => s + implied(v)!, 0); if (sum > 0.5 && sum < 2.2) out.set(a.key, p);
  }
  return out;
}
const DDL = "CREATE TABLE IF NOT EXISTS award_odds (day TEXT NOT NULL, award TEXT NOT NULL, season TEXT NOT NULL, at TEXT NOT NULL, source TEXT NOT NULL, odds TEXT NOT NULL, PRIMARY KEY (day, award))";
const table = (env: Env) => once(env.DB, "award_odds", () => env.DB.prepare(DDL).run());
/** Saves the day the Mac read. A text back = what was wrong with it. */
export async function saveAwards(env: Env, d: any, now = new Date()): Promise<{ day: string; awards: string[] } | string> {
  const at = new Date(String(d?.at ?? "")); if (!(+at > +now - 60 * 86400_000 && +at < +now + 3600_000)) return "no time, or one that can't be right";
  const got = parseFutures(d?.espn); if (!got.size) return "no award odds in it";
  await table(env); const day = at.toLocaleDateString("en-CA", { timeZone: "America/New_York" }), source = String(d.espn.items.find((i: any) => i?.futures?.[0]?.provider?.name)?.futures[0].provider.name ?? "A sportsbook").slice(0, 40);
  await env.DB.batch([...got].map(([award, p]) => env.DB.prepare("INSERT OR REPLACE INTO award_odds (day, award, season, at, source, odds) VALUES (?,?,?,?,?,?)").bind(day, award, seasonOf(at), at.toISOString(), source, JSON.stringify(p))));
  await awardTick(env, now, true); return { day, awards: [...got.keys()] };
}

// ---------- what the pages show ----------
/**
 * Prices as chances. A whole list says more than 100% and `fair` finds the power that brings it back. An article's few favorites don't add up to anything, so they get the usual power:
 * on six whole lists of Dec 18 2026 it was 1.11 to 1.15.
 */
export const USUAL = 1.14;
export function chances(p: Prices, whole: boolean): Map<string, number> {
  const ids = Object.keys(p), raw = ids.map((i) => implied(p[i])!), f = whole && raw.reduce((a, b) => a + b, 0) > 1 && raw.length > 1 ? fair(raw) : raw.map((x) => x ** USUAL); return new Map(ids.map((id, i) => [id, f[i]]));
}
export interface Man { id: string; pid: number | null; name: string; team: string | null; nick: string; /** a player has a page of his own, a coach has none */ page: boolean; /** [which day, chance 0 to 1] */ pts: [number, number][]; now: number | null }
export interface Race { key: string; days: string[]; men: Man[]; /** what the favorite has done this season; none in a row saved before Dec 30 2026 */ why?: string }
export interface Awards { v: number; at: string; season: string; seed: number; races: Race[] }
const KEY = "awards:latest", AWARDS_V = 1, /** once this likely, his line stays on the graph after he fades */ WAS = 0.15, FEW = 5;
export async function buildAwards(env: Env, now: Date): Promise<Awards> {
  await table(env); const season = seasonOf(now);
  const [rows, players, coaches, teams] = await Promise.all([
    env.DB.prepare("SELECT day, award, odds FROM award_odds WHERE season = ? ORDER BY day").bind(season).all<{ day: string; award: string; odds: string }>(),
    env.STATS_DB!.prepare("SELECT player_id pid, espn_id id, name, team_espn_id team FROM players WHERE espn_id IS NOT NULL").all<{ pid: number; id: string; name: string; team: string | null }>(),
    env.STATS_DB!.prepare("SELECT espn_id id, name, team_espn_id team FROM coaches ORDER BY last_seen").all<{ id: string; name: string; team: string }>(), // the last team seen wins
    env.STATS_DB!.prepare("SELECT espn_id id, name FROM teams").all<{ id: string; name: string }>()]);
  const nick = new Map(teams.results.map((t) => [String(t.id), teamNick(t.name)]));
  const player = new Map(players.results.map((p) => [String(p.id), p])), coach = new Map(coaches.results.map((c) => [String(c.id), { pid: null, ...c }]));
  const races = AWARDS.flatMap(({ key }): Race[] => {
    const by = new Map<string, Map<string, number>>(); if (season === SEED_SEASON) for (const s of SEED) if (s.award === key) by.set(s.day, chances(Object.fromEntries(s.odds.split(" ").map((x) => x.split(":"))), s.whole));
    for (const r of rows.results) if (r.award === key) by.set(r.day, chances(JSON.parse(r.odds), true));
    const days = [...by.keys()].sort(), last = by.get(days.at(-1) ?? ""); if (!last) return [];
    const men = [...new Set([...by.values()].flatMap((m) => [...m.keys()]))].flatMap((id): (Man & { top: number })[] => {
      const who = (key === "COY" ? coach : player).get(id); if (!who) return []; // somebody we can't name is counted in the sum and not shown
      const pts = days.flatMap((d, i): [number, number][] => { const c = by.get(d)!.get(id); return c === undefined ? [] : [[i, Math.round(c * 1000) / 1000]]; });
      return [{ id, pid: who.pid, name: who.name, team: who.team, nick: nick.get(String(who.team)) ?? "No team", page: key !== "COY", pts, now: last.has(id) ? Math.round(last.get(id)! * 1000) / 1000 : null, top: Math.max(...pts.map((p) => p[1])) }];
    }).sort((a, b) => (b.now ?? -1) - (a.now ?? -1) || b.top - a.top);
    if (!men.length || men[0].now === null) return [];
    return [{ key, days, men: men.filter((m, i) => (m.now !== null && (i < FEW || m.now >= 0.01)) || m.top >= WAS).map(({ top: _, ...m }) => m) }];
  });
  const why = await whys(env, races, season, now); for (const r of races) r.why = why[r.key] ?? "";
  return { v: AWARDS_V, at: now.toISOString(), season, seed: SEED.length, races };
}
const saved = async (env: Env): Promise<Awards | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };
/** Cron: once an hour, for trades, and at once when a day of prices arrives. */
export async function awardTick(env: Env, now = new Date(), force = false): Promise<boolean> {
  if (!env.STATS_DB || (!force && now.getUTCMinutes() % 10 !== 7)) return false;
  const old = force ? null : await saved(env); if (old?.v === AWARDS_V && old.seed === SEED.length && old.season === seasonOf(now) && +now - Date.parse(old.at) < 3600_000 - 60_000) return false;
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify(await buildAwards(env, now))).run(); return true;
}
/** Null when there is nothing for this season: the Stats tab then has no Awards. */
export const readAwards = async (env: Env, now = new Date()): Promise<Awards | null> => { const a = await saved(env); return a && a.v === AWARDS_V && a.season === seasonOf(now) && a.races.length ? a : null; };
/** For the watchdog: days since the Mac last sent odds, once it has. From late April the races close one by one, so nobody is told then. */
export async function awardsLate(env: Env, now = new Date()): Promise<number | null> {
  const m = Number(now.toLocaleDateString("en-CA", { timeZone: "America/New_York" }).slice(5, 7)); if (m > 4 && m < 10) return null; await table(env);
  const r = await env.DB.prepare("SELECT MAX(at) at FROM award_odds WHERE season = ?").bind(seasonOf(now)).first<{ at: string | null }>(); return r?.at ? Math.floor((+now - Date.parse(r.at)) / 86400_000) : null;
}

// ---------- the pages ----------
/** Whose picture it is: a coach has one of his own (src/playerart.ts) and no player_id. */
const faceOf = (r: Race, m: Man) => (r.key === "COY" ? coachPid(m.id) : m.pid);
const T = (d: string) => Date.parse(`${d}T12:00Z`), inUTC = (d: string, o: Intl.DateTimeFormatOptions) => new Date(T(d)).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
const day = (d: string) => inUTC(d, { month: "short", day: "numeric" }), month = (d: string) => inUTC(d, { month: "short" });
const pc = (v: number | null | undefined) => (v == null ? "–" : v < 0.01 ? "&lt;1%" : `${Math.min(99, Math.round(100 * v))}%`), plain = (v: number | null) => pc(v).replace("&lt;", "<");
const nameOf = (key: string) => AWARDS.find((a) => a.key === key)!.name, newest = (a: Awards) => a.races.map((r) => r.days.at(-1)!).sort().at(-1)!;
const say = (d: string) => `<p class="awd">Chance to win, from US betting odds, ${day(d)}.</p>`;

/** The Awards page under the Stats tab: a poster for each award, always in the same place, the MVP's across the top. A race last priced on an earlier day says which. */
export function awardList(a: Awards, /** the posters of All-NBA and the All-Stars, after the seven */ more = ""): string {
  const last = newest(a), short = shortNames(a.races.map((r) => r.men[0].name));
  return `${say(last)}<div class="pg">${a.races.map((r, i) => {
    const m = r.men[0], wide = !i, c = heroColors(m.team), size = wide ? 176 : 128, d = r.days.at(-1)!, name = esc(wide ? m.name : short.get(m.name) ?? m.name);
    return `<a class="pc${wide ? " w" : ""}" href="${awardHref(r.key)}" style="background:${c.back};color:${c.ink}"><span class="pa">${SHORT[r.key]}</span><b>${name}</b><em>${pc(m.now)}</em><span class="pw">${verdict(r)}${d === last ? "" : `<br>As of ${day(d).replace(" ", "&nbsp;")}`}</span><span class="pp">${standing(faceOf(r, m), c.jersey, size) || cutout({ pid: null }, c.jersey, size)}</span></a>`;
  }).join("")}${more}</div>`;
}
/** A color for each line: his jersey, or the color behind it when a teammate or a team much like his has that already. */
export function lineColors(men: { team: string | null }[]): string[] {
  const used: string[] = [];
  for (const m of men) { const behind = POSTER_COLORS[String(m.team ?? "")]?.[0] ?? "#5b6472", all = [lineColor(m.team), behind, "#0c7c8c", "#b3541e", "#7a3fa0", "#5b6472"].map((c) => readable(c, 4.5)); used.push(all.find((c) => used.every((u) => apart(u, c) >= 80)) ?? all[0]); }
  return used;
}
const LINES = 4, /** a chance too small to tell from the bottom of the graph */ LOW = 0.025, H = 250, GAP = 18, X0 = 38, Y0 = 10, Y1 = H - 24;
/** Who is on the graph, the color and the name of each line, and the top of the scale: the same at every width. */
function onGraph(r: Race) {
  const show = r.men.filter((m, i) => m.now !== null && (i === 0 || m.now >= LOW)).slice(0, LINES), was = r.men.filter((m) => !show.includes(m) && m.pts.length > 1 && Math.max(...m.pts.map((p) => p[1])) >= WAS), ink = lineColors(show);
  // the last name is enough beside a line, unless two men on the graph share it
  const drawn = [...show, ...was], last = (m: Man) => m.name.replace(/ (?:Jr\.?|Sr\.?|I{2,3}|IV)$/, "").split(" ").pop()!, nick = shortNames(drawn.map((m) => m.name)), label = (m: Man) => { const s = nick.get(m.name) ?? m.name; return !s.includes(" ") ? s : drawn.filter((x) => last(x) === last(m)).length > 1 ? `${m.name[0]}. ${last(m)}` : last(m); };
  return { show, was, drawn, ink, label, top: Math.max(...drawn.flatMap((m) => m.pts.map((p) => p[1]))) > 0.5 ? 1 : 0.5 };
}
/** What a finger on the graph reads (src/touch.ts): each day and where it sits from 0 to 1, and each man's chance that day in thousandths, "" when nobody printed one. */
function touched(r: Race): string {
  const { show, drawn, ink, label, top } = onGraph(r), t0 = T(r.days[0]), t1 = T(r.days.at(-1)!), p = (m: Man) => { const by = new Map(m.pts); return r.days.map((_, i) => (by.has(i) ? Math.round(1000 * by.get(i)!) : "")); };
  return esc(JSON.stringify({ days: r.days.map(day), at: r.days.map((d) => +((T(d) - t0) / (t1 - t0)).toFixed(4)), x: X0, y: [Y0, Y1], top, men: drawn.map((m, i) => ({ n: label(m), c: i < show.length ? ink[i] : "", p: p(m) })) }));
}
function draw(r: Race, W: number): string {
  const { show, was, drawn, ink, label, top } = onGraph(r);
  const x0 = X0, x1 = W - 14 - Math.max(...show.map((m) => textWidth(`${label(m)} ${plain(m.now)}`, 14, 700)), /* a man who faded is named there too while a finger is on his good days */ ...was.map((m) => textWidth(`${label(m)} ${plain(Math.max(...m.pts.map((p) => p[1])))}`, 14, 700))), y0 = Y0, y1 = Y1, t0 = T(r.days[0]), t1 = T(r.days.at(-1)!); const at = (t: number) => (t1 > t0 ? x0 + ((t - t0) / (t1 - t0)) * (x1 - x0) : x1), X = (i: number) => at(T(r.days[i])), Y = (v: number) => y1 - (v / top) * (y1 - y0);
  const ends = show.map((m, i) => ({ m, c: ink[i], y: Y(m.now!) })).sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + GAP);
  for (let i = ends.length - 1, floor = y1 - 2; i >= 0; i--, floor = ends[i + 1].y - GAP) ends[i].y = Math.min(ends[i].y, floor);
  const grid = [0, 0.5, 1].map((g) => g * top).map((g) => `<line x1="${x0}" x2="${x1.toFixed(1)}" y1="${Y(g)}" y2="${Y(g)}"/><text x="${x0 - 6}" y="${Y(g) + 5}" text-anchor="end">${Math.round(100 * g)}${g === top ? "%" : ""}</text>`).join("");
  let end = -99; const ticks = [t0, ...Array.from({ length: 12 }, (_, i) => Date.UTC(+r.days[0].slice(0, 4), +r.days[0].slice(5, 7) + i, 1, 12)).filter((t) => t > t0 && t <= t1)].map((t, i) => { const x = at(t); if (x < end + 14 || (i && x > x1 - 12)) return ""; const s = month(new Date(t).toISOString().slice(0, 10)), w = textWidth(s, 14); end = i ? x + w / 2 : x + w; return i && x - w / 2 < x0 + 34 ? "" : `<text x="${x.toFixed(1)}" y="${H - 4}"${i ? ' text-anchor="middle"' : ""}>${s}</text>`; }).join("");
  const path = (m: Man, c: string, w: number) => (m.pts.length > 1 ? `<path d="${m.pts.map(([i, v], j) => `${j ? "L" : "M"}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join("")}" stroke="${c}" stroke-width="${w}"/>` : "");
  const names = was.map((m) => { const p = m.pts.reduce((a, b) => (b[1] > a[1] ? b : a)); if (p === m.pts[0]) return ""; /* he only fell: his name would sit on the lines that start there, and he is in the list below */ const w = textWidth(label(m), 14) / 2; return `<text class="h" x="${Math.min(x1 - w, Math.max(x0 + w + 2, X(p[0]))).toFixed(1)}" y="${(Y(p[1]) - 7).toFixed(1)}" text-anchor="middle">${esc(label(m))}</text>`; }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`Chance to win since ${day(r.days[0])}. Now: ${show.map((m) => `${m.name} ${plain(m.now)}`).join(", ")}`)}">${grid}${ticks}${was.map((m) => path(m, "#c3c9d2", 2)).join("")}${names}${show.map((m, i) => path(m, ink[i], 3)).reverse().join("")}${show.map((m, i) => `<circle cx="${x1.toFixed(1)}" cy="${Y(m.now!).toFixed(1)}" r="4.5" fill="${ink[i]}"/>`).reverse().join("")}${ends.map((e) => `<text class="e" x="${(x1 + 9).toFixed(1)}" y="${(e.y + 5).toFixed(1)}" style="fill:${e.c}">${esc(label(e.m))} ${pc(e.m.now)}</text>`).join("")}</svg>`;
}
/** One award: what is going on and why, the graph, then everyone with a chance, then and now. */
export function awardHtml(a: Awards, r: Race): Response {
  const what = AWARD[r.key as keyof typeof AWARD] ?? [nameOf(r.key), ""], short = shortNames(r.men.map((m) => m.name)), first = (m: Man) => (m.pts[0]?.[0] === 0 ? m.pts[0][1] : null);
  const row = (m: Man) => { const inner = `${poster({ pid: faceOf(r, m), team: m.team }, 40, true, true)}<span class="wh"><b>${esc(short.get(m.name) ?? m.name)}</b><small>${esc(m.nick)}</small></span><i>${pc(first(m))}</i><em>${pc(m.now)}</em>`; return `<li>${m.page || r.key === "COY" ? `<a href="${r.key === "COY" ? coachHref(m.id) : playerHref(m.id)}">${inner}</a>` : `<div>${inner}</div>`}</li>`; };
  return page(nameOf(r.key), `${nav("stats")}${back("/stats/awards", "Awards")}<div data-row><h1>${opens("aq", nameOf(r.key), esc(what[0]), `<p>${esc(what[1])}</p>`)}</h1><p class="dw">${esc(headline(r))}.</p>${r.why ? `<p class="dy">${esc(r.why)}</p>` : ""}<p class="aqs">Tap the award to see what it’s for.</p></div>${say(r.days.at(-1)!)}${r.days.length > 1 ? `<div class="ac" data-race="${touched(r)}">${STRIP_WIDTHS.map((w) => draw(r, w)).join("")}</div><div class="lh"><span>${month(r.days[0])}</span><span>Now</span></div>` : ""}<ul class="aw${r.days.length > 1 ? "" : " one"}">${r.men.filter((m) => m.now !== null).map(row).join("")}</ul>`, { css: ".aq{all:unset;cursor:pointer;touch-action:manipulation}.aq:active{opacity:.55}.aq:focus-visible{outline:2px solid var(--fg);outline-offset:3px}.aqs{margin:0 0 14px;font-size:16px;line-height:1.4}" + AWARD_CSS + TOUCH_CSS + RACE_CSS, script: r.days.length > 1 ? RACE_JS : "", about: "Who is favored, and how it has moved" });
}
export async function awardPage(env: Env, key: string, now = new Date()): Promise<Response> {
  const team = key.toUpperCase(); if (team === "NBA" || team === "STARS") { const d = await readTeams(env, now); if (d && (team === "NBA" || starsOpen(d, now))) return team === "NBA" ? allNbaHtml(d) : allStarsHtml(d); }
  const a = await readAwards(env, now), r = a?.races.find((x) => x.key === key.toUpperCase());
  return a && r ? awardHtml(a, r) : emptyPage("Not found", `${nav("stats")}<h1>No odds for this award</h1>${goRows(["/stats/awards", "All awards"])}`);
}
/** The day under a finger is said in the line over the graph and on a tag, so there is room for the tag between them. Nothing glides: two names that trade places slid through each other, and a line that glided behind the finger disagreed with the numbers for a moment (his recordings, Dec 29 2026). */
const RACE_CSS = `.awd{margin-bottom:32px}.ac .held>circle,.ac .held>.e,.ac .held>.h,.ac .solo>circle,.ac .solo>.e,.ac .solo>.h{visibility:hidden}.ac .solo>path{stroke:#dfe3e9;stroke-width:2}.ac .v{font-weight:700;paint-order:stroke;stroke:#fff;stroke-width:4px;stroke-linejoin:round}.ac text.tg{fill:#fff;font-weight:600}.ac .cur{stroke:#0c1220}`;
export const AWARD_CSS = `${POSTERS_CSS}.awd{color:var(--mut);font-size:14px;margin:0 0 16px}.aw{list-style:none;margin:0;padding:0}.aw li{border-top:1px solid var(--line)}.aw a:active{opacity:.55}.dw{font-size:18px;line-height:1.35;font-weight:700;margin:0 0 4px}.dy{color:var(--mut);line-height:1.4;margin:0 0 20px}
.pg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;max-width:560px}.pc{position:relative;display:block;height:206px;border-radius:16px;overflow:hidden;padding:12px 14px;box-sizing:border-box;text-decoration:none}.pc:active{opacity:.7}.pc>*{position:relative;z-index:1;display:block}.pa{font-size:14px;line-height:1.3}.pc b{font-size:18px;line-height:1.25;font-weight:700}.pc em{font-style:normal;font-size:28px;font-weight:700;line-height:1.15;margin-top:4px;font-variant-numeric:tabular-nums}.pw{font-size:14px;line-height:1.25;width:62px}.pc .pp{position:absolute;right:-14px;bottom:-6px;z-index:0;line-height:0}
.pc.w{grid-column:1/-1}.pc.w b{font-size:22px}.pc.w em{font-size:44px}.w .pw{width:110px}.pc.w .pp{right:-4px;bottom:-9px}@media(max-width:350px){.pc{height:216px}.pc.w{height:206px}.pc .pp{right:-26px}.pc:not(.w) .pp svg{width:104px;height:104px}.pc.w .pp{right:-14px}}
.wh{flex:1;min-width:0}.wh b{display:block;font-size:18px;font-weight:600;line-height:1.3}.wh small{display:block;font-size:14px;color:var(--mut);line-height:1.35}
.ac{container-type:inline-size;max-width:560px}.ac svg{display:none;width:100%;overflow:visible}.ac text{font:400 14px Wix,system-ui,sans-serif;font-variant-numeric:tabular-nums;fill:#5b6472}.ac .h{paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}.ac .e{font-weight:700}.ac line{stroke:#e3e7ec}.ac path{fill:none;stroke-linejoin:round;stroke-linecap:round}.ac circle{stroke:#fff;stroke-width:1.5}
${STRIP_WIDTHS.map((w, i) => `@container ${i ? `(min-width:${w}px)` : ""}${i && STRIP_WIDTHS[i + 1] ? " and " : ""}${STRIP_WIDTHS[i + 1] ? `(max-width:${STRIP_WIDTHS[i + 1] - 0.01}px)` : ""}{.ac svg:nth-child(${i + 1}){display:block}}`).join("")}
.lh{display:flex;justify-content:flex-end;font-size:14px;color:var(--mut);margin:18px 0 6px}.lh span{width:56px;text-align:right}.aw li>*{display:flex;gap:12px;align-items:center;min-height:58px;text-decoration:none}.aw i,.aw em{font-style:normal;flex:none;width:56px;margin-left:-12px;text-align:right;font-size:18px;font-variant-numeric:tabular-nums}.aw i{color:var(--mut)}.aw em{font-weight:700}.aw.one i{display:none}`;
