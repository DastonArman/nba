/**
 * Next stars (/stats/next, src/youngpage.ts): everyone 23 or under and every rookie, followed all season. Daston's yes and his picks 1 to 18, Dec 31 2026. The young who changed most lately on top, the top 25 under it.
 *
 * WHO COUNTS: 23 or under on February 1 of the season ("23 or under on Feb 1"), or no earlier season in our database ("I also wanna include rookies even if they over 23 like Yaxel haha"). Being a star already takes nobody off.
 *
 * WHO RISES (`risersOf`): points a game over the last `WINDOW` days against the rest of the season, up or down by `REAL`, with `GAMES` games on each side and regular minutes. As many as there are, drops too (his pick over one story).
 * Luck, measured Dec 31 2026 on 64 of them (odd against even games, about 30 each): 2.0 points, 1.9 minutes, .55 assists, 7 TS%. So points need 4 and minutes 5.7 before either is named, and TS% can't show a rise within a season.
 * A man leads with what explains it: minutes first, then shots, then points. The big spot goes to someone new each morning (`leadOf`): four-week numbers hardly move overnight.
 *
 * THE ORDER (`orderOf`): who will be best one day, "numbers and experts". Once a week a model reads what rated experts said about each man in the last six weeks and says how good they think he can become, on a fixed scale (`SCALE`), beside the page's words.
 * Code does the ordering: that ceiling counts for `EXPERTS`, his EPM for his age for the rest.
 * Both weights TESTED Dec 31 2026 as far as the past allows (nba-kb/award-odds/retest/ in the project files, DARKO in place of EPM): on three published top-25 lists of 2020 and 2021 against what the men became, numbers alone agree .44, experts alone .55, this mix .57, and the data can't tell 0.5 from 0.9.
 * A year of age is worth 0.4 to 0.7 points against a man's best at 24 to 28; 0.8 here orders men as well as 0.5 does. The model's reading of the takes can't be tested on the past. A man nobody has talked about isn't ranked. A man who has hardly played keeps his place, and his line says so.
 * Every number, name and speaker in the words is checked against the takes; a line that fails keeps last week's. About $0.50 a month from the automatic budget, two tries a week at most. Off: `jobs_settings` `young_words` = `off`.
 * Saved in `kb_report`: `young:latest` (every morning, and when someone changes teams) and `young:order` (weekly, with the older orders, so a move can be told).
 */
import { fold, personKey, ratingsFrom, tierOf } from "./answerpack";
import { ask, Spent, str } from "./brief";
import { strangers } from "./briefoff";
import { windowsOf, type Window } from "./gamelog";
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { cleanSpeaker, saidSummary } from "./kbnames";
import { nightOf as night, seasonOf } from "./live";
import { teamNick } from "./rows";
import { aiOf } from "./spend";
import { costOf } from "./writers";

const KEY = "young:latest", ORDER = "young:order";
/** Raise when a rule or what is saved changes. */
export const YOUNG_V = 1;
/** Raise when what the writer is told changes: the order and words are then written again the same day, about three cents. */
export const WORDS_V = 2;
export const TOP = 25, FULL = 10, WINDOW = 28;
const GAMES = 6, REAL = 4, MINUTES = 5.7, SHOTS = 4, ASSISTS = 2, A_LOT = 0.4, EXPERTS = 0.7, WEEK = 7, POOL = 60, TAKES = 12, FROM_ONE = 4, MAX_OUT = 12_000, WORST = costOf("terra", 20_000, MAX_OUT), TRIES = 2, KEEP = 35;

export interface Man { pid: number; espn: string; name: string; team: string; nick: string; age: number; rookie: boolean; /** games this season */ gp: number; regular: boolean; epm: number | null }
export type Stat = "min" | "fga" | "pts";
export interface Move { pid: number; stat: Stat; now: number; was: number; /** points a game, the change that put him here */ pts: [now: number, was: number]; ast: [now: number, was: number] | null }
export interface Words { /** a sentence or two, for the top ten */ text: string; /** a few words, for the rest */ short: string; /** who said it */ by: string[] }
export interface Order { v: number; /** `WORDS_V` when written */ w?: number; day: string; season: string; list: number[]; words: Record<string, Words>; /** the month the takes are from: "December" */ month: string; past: { day: string; list: number[] }[] }
export interface Young { v: number; sig: string; day: string; season: string; men: Man[]; up: Move[]; down: Move[]; /** the risers who have had the big spot, newest last */ led: number[]; list: number[]; words: Record<string, Words>; month: string; /** places about a month ago, for the ones who moved */ moved: Record<string, number> }

/* ---------- who rises ---------- */
const by = (m: Move) => m.pts[0] - m.pts[1];
export function risersOf(men: Man[], windows: Map<string, Window>): { up: Move[]; down: Move[] } {
  const all = men.filter((m) => m.regular).flatMap((m): Move[] => {
    const w = windows.get(m.espn); if (!w || w.now.gp < GAMES || w.was.gp < GAMES) return []; const d = (k: Stat | "ast") => w.now[k] - w.was[k], pts = d("pts"); if (Math.abs(pts) < REAL) return [];
    const same = (k: Stat, least: number) => Math.abs(d(k)) >= least && d(k) > 0 === pts > 0, stat: Stat = same("min", MINUTES) ? "min" : same("fga", SHOTS) ? "fga" : "pts", r = Math.round;
    return [{ pid: m.pid, stat, now: r(w.now[stat]), was: r(w.was[stat]), pts: [w.now.pts, w.was.pts], ast: Math.abs(d("ast")) >= ASSISTS && d("ast") > 0 === pts > 0 ? [r(w.now.ast), r(w.was.ast)] : null }];
  });
  return { up: all.filter((m) => by(m) > 0).sort((a, b) => by(b) - by(a)), down: all.filter((m) => by(m) < 0).sort((a, b) => by(a) - by(b)) };
}
/** "scores a lot more": a lot is `A_LOT` of what it was. */
export const did = (m: Move): string => { const up = by(m) > 0, lot = Math.abs(m.now - m.was) >= A_LOT * m.was ? "a lot " : "", way = up ? "more" : "less"; return m.stat === "fga" ? `takes ${lot}${up ? "more" : "fewer"} shots` : `${m.stat === "min" ? "plays" : "scores"} ${lot}${way}`; };
/** Who stands large this morning: the biggest riser who hasn't yet, or whose turn is longest ago. */
export const leadOf = (up: Move[], led: number[]): number | null => (up.length ? [...up].sort((a, b) => led.lastIndexOf(a.pid) - led.lastIndexOf(b.pid) || by(b) - by(a))[0].pid : null);

/* ---------- the order ---------- */
export const SCALE = "100 the best player in the world, 90 first-team All-NBA, 80 All-NBA, 70 an All-Star most years, 60 an All-Star once or twice, 50 a good starter on a good team, 40 a starter, 30 a bench player";
/** EPM on the same scale, with the years he still has: a 19-year-old's number is worth more than a 23-year-old's. Two points of EPM or two and a half years are ten steps. */
export const numberOf = (epm: number, age: number): number => Math.max(20, Math.min(100, 50 + 5 * epm + 4 * (22 - age)));
export function orderOf(men: Man[], ceiling: Map<number, number>): number[] {
  // a man with too few games for an EPM gets the typical gap between the two, so sitting out neither helps nor hurts him
  const both = men.filter((m) => m.epm !== null && ceiling.has(m.pid)), gap = both.length ? both.reduce((t, m) => t + numberOf(m.epm!, m.age) - ceiling.get(m.pid)!, 0) / both.length : 0;
  const score = (m: Man) => { const c = ceiling.get(m.pid)!; return EXPERTS * c + (1 - EXPERTS) * (m.epm === null ? c + gap : numberOf(m.epm, m.age)); };
  return men.filter((m) => ceiling.has(m.pid)).sort((a, b) => score(b) - score(a) || b.pid - a.pid).slice(0, TOP).map((m) => m.pid);
}

/* ---------- experts' words ---------- */
export interface Take { id: number; pid: number; speaker: string; day: string; text: string }
export const SYSTEM = `You help rank young NBA players by how good they will be one day. For each player you get what trusted analysts said about him in the last weeks. Every take has an id.

For each player give:
- ceiling: how good these analysts think he can become, as one number on this scale: ${SCALE}. Use any whole number between. When an analyst says where he ranks among young players, that counts most. Weigh takes on his future over takes on one game. Judge only from the takes, never from your own memory. A rank in a take is among the players on that analyst's own list, which may hold veterans or only young players. null when no take says anything about how good he is or can be.
- text: one or two short sentences, under 28 words together, on what they agree on and then the main worry if there is one. A fan should learn why he is ranked where he is.
- short: the same in two to six words, starting with a capital, no period, the way a friend would say it: "Already a top rim protector", "Elite defender who can't shoot", "Top shooter, not yet a creator", "Quick, smart, shaky jump shot", "Real scorer, poor defender", "Could be an elite defender". A comma stands between a good side and a bad one. Never a list of nouns run together ("Elite defense limited shooting") and never "with questions", "concerns", "limits" or "potential".
- used: the ids of the one or two takes the text rests on, from two different analysts when you can.

Rules for text and short
- Only what the takes say. Never add a fact, a number, a name or a cause. No season averages, no records, no game scores.
- Never name the analysts or say that experts think it: their names stand under the text.
- Plain words a casual fan knows. Whole sentences in text. "He" is fine, his own name isn't needed.
- short has to make sense by itself to someone who has never heard of him: what he is good or bad at. Nothing that sounds like injury news ("shot in doubt").
- Say what the weakness is: "His jump shot still needs work", not "his jump shot makes him a risk" or "he has weaknesses". Say "the second-best player on a good team", not "a second star" or "a number two".
- An award or an All-NBA season he already has was last season: write "last season" with it.
- A transcript can misspell a name; a take that is plainly about another man counts for nothing.
- No dashes between words of a sentence. Words that need a hyphen keep it: All-Star, All-NBA, two-way, pull-up, three-point.
- No hype, no slang such as "bag", "motor" or "upside". Say "his twos" or "at the rim", never "inside the arc".

Answer with JSON only:
{"players":[{"id":0,"ceiling":0,"text":"","short":"","used":[0]}]}`;
export const promptFor = (men: Man[], takes: Take[]): string => men.map((m) => `## ${m.pid}: ${m.name}, ${m.age}, ${m.nick}${m.rookie ? ", rookie" : ""}\n${takes.filter((t) => t.pid === m.pid).map((t) => `[${t.id}] ${t.speaker}, ${t.day}: ${t.text}`).join("\n")}`).join("\n\n");
const STIFF = /\b(questions?|concerns?|limits|potential|promise|uncertain)\b/i;
/** "No dashes" makes a writer drop hyphens too: "All Star", "pull up shot". */
export const hyphens = (s: string): string => s.replace(/\b(All) (Star|NBA|Defense|Defensive|Rookie)/g, "$1-$2").replace(/\b(two|three) (way|point)\b/gi, "$1-$2").replace(/\b(pull) (up) (?=(?:jump |three|two)?-?(?:shot|shoot|jumper|point))/gi, "$1-$2 ");
const DASH = /[–—]|\s-\s/, count = (s: string) => s.split(/\s+/).filter(Boolean).length;
/** Why words can't be used, or null. `others`: last names of players who aren't in what it read. */
export function wrongWords(text: string, from: string, most: number, others: Set<string>): string | null {
  if (DASH.test(text)) return "has a dash"; if (count(text) > most) return "is too long"; if (/\b(expert|analyst)s?\b/i.test(text)) return "names the experts";
  const n = (text.match(/\d+(?:\.\d+)?/g) ?? []).find((x) => !((from.match(/\d+(?:\.\d+)?/g) ?? []) as string[]).includes(x)); if (n) return `the number ${n} is not in the takes`;
  const who = strangers(text, ["N"], { N: { text: `${from} All-Star All-NBA All-Defense` } as any })[0] ?? (text.match(/\p{Lu}[\p{L}'’-]+/gu) ?? []).find((w) => others.has(fold(w).replace(/['’]s$/, ""))); return who ? `"${who}" is not in the takes` : null;
}
export function readWords(j: any, men: Man[], takes: Take[], names: string[] = men.map((m) => m.name)): { ceiling: Map<number, number>; words: Map<number, Words>; notes: string[] } {
  const ceiling = new Map<number, number>(), words = new Map<number, Words>(), notes: string[] = [];
  for (const x of Array.isArray(j?.players) ? j.players : []) {
    const m = men.find((q) => q.pid === Number(x?.id)); if (!m) continue; const mine = takes.filter((t) => t.pid === m.pid), c = x.ceiling;
    if (typeof c === "number" && c >= 0 && c <= 100 && mine.length) ceiling.set(m.pid, c);
    const used = mine.filter((t) => Array.isArray(x.used) && x.used.map(Number).includes(t.id)), text = hyphens(str(x.text)), short = hyphens(str(x.short)).replace(/\.$/, ""), from = `${m.name} ${m.nick}. ${mine.map((t) => t.text).join(" ")}`, src = fold(from), others = new Set(names.map((n) => fold(n).replace(/ (jr\.?|sr\.?|i{2,3}|iv)$/, "").split(" ").pop()!).filter((n) => n.length > 3 && !src.includes(n)));
    const bad = !text || !short ? "no words" : !used.length ? "rests on no take" : wrongWords(text, from, 34, others) ?? wrongWords(short, from, 7, others) ?? (STIFF.test(short) ? `"${short}" is stiff` : null); if (bad) { notes.push(`${m.name}: ${bad}`); continue; }
    words.set(m.pid, { text: /[.!?]$/.test(text) ? text : `${text}.`, short, by: [...new Set(used.map((t) => t.speaker))].slice(0, 2) });
  }
  return { ceiling, words, notes };
}

/* ---------- the two databases ---------- */
const save = (env: Env, key: string, d: unknown) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(key, JSON.stringify(d)).run();
const read = async <T>(env: Env, key: string): Promise<T | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(key).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };
const DAY = 86400_000, nightOf = (now: Date) => { const n = night(now); return `${n.slice(0, 4)}-${n.slice(4, 6)}-${n.slice(6)}`; }, dayBefore = (day: string, n: number) => new Date(Date.parse(day) - n * DAY).toISOString().slice(0, 10);
export const ageOn = (born: string, day: string): number => +day.slice(0, 4) - +born.slice(0, 4) - (day.slice(5) < born.slice(5, 10) ? 1 : 0);
/** Everyone who counts, as the rosters are now. */
export async function youngMen(env: Env, now: Date): Promise<Man[]> {
  const season = seasonOf(now), cut = `${+season.slice(0, 4) - 23}-02-01`, today = nightOf(now); // turned 24 by February 1 = born on that day 24 years before, or earlier
  const r = (await env.STATS_DB!.prepare(`SELECT p.player_id pid, p.espn_id espn, p.name, p.birth_date born, p.team_espn_id team, t.name club, json_extract(m.data,'$.gp') gp, json_extract(m.data,'$.regular') regular, json_extract(m.data,'$.epm.tot.v') epm, EXISTS (SELECT 1 FROM season_marks b WHERE b.player_id = p.player_id AND b.season < ?1) old
    FROM players p JOIN teams t ON t.espn_id = p.team_espn_id JOIN season_marks m ON m.player_id = p.player_id AND m.season = ?1 WHERE p.active = 1 AND p.espn_id IS NOT NULL AND p.birth_date IS NOT NULL ORDER BY p.player_id`).bind(season).all<{ pid: number; espn: string; name: string; born: string; team: string; club: string; gp: number; regular: number; epm: number | null; old: number }>()).results;
  return r.filter((p) => p.born > cut || !p.old).map((p) => ({ pid: p.pid, espn: String(p.espn), name: p.name, team: String(p.team), nick: teamNick(p.club), age: ageOn(p.born, today), rookie: !p.old, gp: p.gp ?? 0, regular: p.regular === 1, epm: p.epm }));
}
/** What experts he has rated said about how good each of them is or will be: takes about his future first, then the higher rated, then the newest. */
export async function takesOn(env: Env, men: Man[], now: Date): Promise<Take[]> {
  const since = dayBefore(nightOf(now), 42), [rows, rates] = await Promise.all([env.DB.prepare(`SELECT p.id, n.stats_id pid, p.speaker, substr(p.said_at,1,10) day, ${saidSummary()} text FROM names n JOIN position_entities e ON e.who = n.key JOIN positions p ON p.id = e.position_id
      WHERE n.kind = 'person' AND n.stats_id IN (SELECT value FROM json_each(?)) AND e.role = 'primary' AND p.variant = 'main' AND p.status = 'ok' AND p.speech_act = 'genuine' AND p.holder_kind = 'speaker' AND p.attribution = 'verified' AND p.kind IN ('evaluation','prediction') AND p.centrality != 'passing' AND p.said_at >= ?`).bind(JSON.stringify(men.map((m) => m.pid)), since).all<{ id: number; pid: number; speaker: string; day: string; text: string }>(),
    env.DB.prepare("SELECT person, strength, rating FROM source_ratings").all<any>()]), R = ratingsFrom(rates.results), left = new Map<string, number>(), out: Take[] = [];
  const far = (t: string) => (/\b(rank(s|ed|ing)?|tier|ceiling|upside|potential|one day|future|all-nba|all-star|prospect|become|top[- ](five|ten|\d+))\b/i.test(t) ? 1 : 0);
  const all = rows.results.map((x) => ({ x, tier: tierOf(R, x.speaker, "iq").tier })).filter((q) => q.tier > 0).sort((a, b) => far(b.x.text) - far(a.x.text) || b.tier - a.tier || (a.x.day < b.x.day ? 1 : a.x.day > b.x.day ? -1 : b.x.id - a.x.id));
  for (const { x } of all) { const one = `${x.pid}|${personKey(x.speaker)}`, n = left.get(String(x.pid)) ?? 0, k = left.get(one) ?? 0; if (n >= TAKES || k >= FROM_ONE) continue; left.set(String(x.pid), n + 1); left.set(one, k + 1); out.push({ id: x.id, pid: x.pid, speaker: cleanSpeaker(x.speaker) ?? x.speaker, day: x.day, text: x.text }); }
  return out;
}

/** Once a week, before the page wakes: the experts' words and the order. */
async function weekly(env: Env, men: Man[], now: Date): Promise<Order | null> {
  const day = nightOf(now), had = await read<Order>(env, ORDER), fresh = had && had.v === YOUNG_V && had.season === seasonOf(now) ? had : null;
  if (fresh && fresh.w === WORDS_V && Date.parse(day) - Date.parse(fresh.day) < WEEK * DAY) return fresh;
  if (!aiOf(env) || (await getSetting(env, "young_words")) === "off") return fresh;
  const all = await takesOn(env, men, now), n = new Map<number, number>(); for (const t of all) n.set(t.pid, (n.get(t.pid) ?? 0) + 1);
  const who = men.filter((m) => (n.get(m.pid) ?? 0) >= 2).sort((a, b) => n.get(b.pid)! - n.get(a.pid)! || (b.epm ?? -9) - (a.epm ?? -9)).slice(0, POOL), ids = new Set(who.map((m) => m.pid)), takes = all.filter((t) => ids.has(t.pid)); if (who.length < TOP) return fresh;
  // counted before the call, so an answer that breaks it can't be paid for every ten minutes
  const T = "young:tries", tried = await read<{ day: string; n: number }>(env, T), left = tried && Date.parse(day) - Date.parse(tried.day) < WEEK * DAY ? tried : { day, n: 0 }; if (left.n >= TRIES) return fresh; await save(env, T, { ...left, n: left.n + 1 });
  const half = Math.ceil(who.length / 2), parts = [who.slice(0, half), who.slice(half)], said = await Promise.all(parts.map((p) => ask(env, SYSTEM, promptFor(p, takes), new Spent(), MAX_OUT, WORST))); // in halves: one long answer would run past the two minutes a call may take, and the scale is the same for both
  const got = readWords({ players: said.flatMap((x) => x?.players ?? []) }, who, takes, men.map((m) => m.name)); if (got.notes.length) console.warn("next stars words dropped:", got.notes.join(" | "));
  const list = orderOf(who, got.ceiling); if (list.length < TOP) throw new Error(`next stars: only ${list.length} ranked`);
  const next = nextOrder(fresh, { day, season: seasonOf(now), list, words: got.words }); await save(env, ORDER, next); await env.DB.prepare("DELETE FROM kb_report WHERE key = ?").bind(T).run(); return next;
}
/** The new order with what is kept of the old one: last week's words where this week's failed, and the older lists. */
export function nextOrder(had: Order | null, x: { day: string; season: string; list: number[]; words: Map<number, Words> }): Order {
  const words = Object.fromEntries(x.list.flatMap((p) => { const w = x.words.get(p) ?? had?.words[p]; return w ? [[String(p), w]] : []; }));
  return { v: YOUNG_V, w: WORDS_V, day: x.day, season: x.season, list: x.list, words, month: new Date(`${x.day}T12:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }), past: [...(had ? [...had.past, ...(had.day < x.day ? [{ day: had.day, list: had.list }] : [])] : [])].filter((p) => p.day >= dayBefore(x.day, KEEP + WEEK)) };
}
/** Where they stood about a month ago, only for the ones who have moved two places or more since. */
export function movedOf(o: Order, day: string): Record<string, number> {
  const then = [...o.past].reverse().find((p) => p.day <= dayBefore(day, 27)); if (!then) return {};
  return Object.fromEntries(o.list.flatMap((p, i) => { const j = then.list.indexOf(p); return j >= 0 && Math.abs(j - i) >= 2 ? [[String(p), j + 1]] : []; }));
}

/** Cron: every morning from 6 AM in New York, and within ten minutes of anyone here changing teams. */
export async function youngTick(env: Env, now = new Date()): Promise<"" | "built"> {
  if (!env.STATS_DB || now.getUTCMinutes() % 10 !== 6) return ""; const day = nightOf(now), season = seasonOf(now), [men, had] = await Promise.all([youngMen(env, now), read<Young>(env, KEY)]); if (!men.length) return "";
  const sig = `${YOUNG_V}.${WORDS_V}:${day}:${men.reduce((h, m) => (Math.imul(h, 31) + m.pid * 101 + +m.team) | 0, 7)}`; if (had?.sig === sig) return "";
  let order: Order | null; try { order = await weekly(env, men, now); } catch (e) { console.warn("next stars weekly:", String(e).slice(0, 300)); order = await read<Order>(env, ORDER); if (order && order.season !== season) order = null; }
  const { up, down } = risersOf(men, await windowsOf(async (q, b = []) => (await env.DB.prepare(q).bind(...b).all()).results as any[], season, dayBefore(day, WINDOW))), old = had?.season === season ? had.led : [], lead = had?.day === day && up.some((m) => m.pid === old[old.length - 1]) ? null : leadOf(up, old), led = lead === null ? old : [...old, lead].slice(-40);
  const on = new Set(men.map((m) => m.pid)), list = (order?.list ?? []).filter((p) => on.has(p)), here = new Set([...list, ...up.map((m) => m.pid), ...down.map((m) => m.pid)]);
  await save(env, KEY, { v: YOUNG_V, sig, day, season, men: men.filter((m) => here.has(m.pid)), up, down, led, list, words: order?.words ?? {}, month: order?.month ?? "", moved: order ? movedOf(order, day) : {} } satisfies Young); return "built";
}
export async function readYoung(env: Env, now = new Date()): Promise<Young | null> { const d = await read<Young>(env, KEY); return d && d.v === YOUNG_V && d.season === seasonOf(now) && (d.up.length || d.list.length) ? { ...d, words: Object.fromEntries(Object.entries(d.words).map(([p, w]) => [p, { ...w, text: hyphens(w.text), short: hyphens(w.short) }])) } : null; } // words kept from an older week get their hyphens too
