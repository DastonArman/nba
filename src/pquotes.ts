/**
 * "What players said" on the News page: 1 to 5 quotes from the past day, or none on a dull one (Daston, Dec 27 2026: "id be oka with 1-5 player quotes a day based on what is interesting").
 * The quotes are ones the site already saves: postgame and away from games (game_quotes in the stats database, stats/src/quotes.ts) and inside the Hoops Rumors and Front Office Sports articles.
 * A model picks and says what each one is about. The code then takes the words from the saved text itself, so a quote can't be reworded, and checks who said it and every number and name around it.
 * A quote is short, belongs to a player on a roster, and links to the article it came from, so a visitor sees it too.
 */
import type { Env } from "./ingest";
import { plain } from "../stats/src/quotes";
import { normName } from "../stats/src/norm";
import { ask, et, Spent, str } from "./brief";
import { strangers } from "./briefoff";
import { gameLine } from "./gamenotes";
import type { GameReport } from "./gamereport";
import { getSetting } from "./jobs";
import { sourceLink } from "./kbnames";
import { costOf } from "./writers";

export interface PlayerQuote { text: string; who: string; about: string; url: string; source: string }
/** One place a quote was said: the words as saved, cut where our own saving joined two parts, and what the article says around them. */
export interface Said { id: string; who: string | null; parts: string[]; title: string; around: string; game: string | null; line: string | null; url: string; source: string }
export interface Asked { said: Said[]; stories: string[]; players: Map<string, string>; /** each player's team, by his name */ teams?: Map<string, string>; /** what the page showed in the last few days */ shown?: PlayerQuote[] }

const MOST = 5, MAX_WORDS = 32, MAX_ABOUT = 18, NOTES = 70_000, MAX_OUT = 5000, DAY_MS = 86400_000;
const START = 6 * 60 + 50, END = 11 * 60, RETRY_S = 600;
/** Dollars a month. Estimate about $1 (his card, Dec 27 2026: "About $1 a month"), plus 30%. */
const CAP_USD = 1.3, WORST = costOf("terra", 24_000, MAX_OUT);
const count = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export const SYSTEM = `You pick what NBA players said in the past day for a fan who has followed the league closely for 15 years. The fan reads a few quotes over coffee and wants to think "huh, he really said that".

You get numbered pieces (Q1, Q2...). They are grouped by article. Each has the exact words, and what the article says around them. You also get the big stories of the last few days.

Pick up to ${MOST}, the most interesting first. Fewer is better than one dull one: 2 or 3 is a normal day, and an empty list is right on a dull day.

What earns a place. The player
- admits something: fear, pain, doubt, a mistake, that he has slipped;
- takes a side, calls someone out, or puts the blame somewhere, himself included;
- reacts to one of the big stories, or to a teammate, a rival or a former team, with real feeling or a joke;
- says something only he could say.
A star, or a player at the center of a story, beats a bench player when the quotes are equally good.

What stays out
- Anything any player could say after any game: effort, energy, trust, "play harder", "one game at a time", "find a way", "great team win".
- Polite praise of a teammate or an opponent, thanks, and plain talk of tactics.
- Coaches, agents and executives. Players only.
- A second quote from one player, or about the same point.
- Words from weeks ago that an article only repeats.
- Anything already shown, and anything else a player said in that same interview or on that same subject. He can come back when something new has happened.

The words
- quote: copy them exactly from the piece, one run of whole sentences, never joined across a "/" or across "he said". At most ${MAX_WORDS} words: the one or two sentences that carry it, and they must make sense alone: never start with a "They" or "He" that the sentence before explains.
- Keep the player's own caveat. If leaving out the next sentence would make him sound harsher or surer than he was, take it too or pick another quote.
- who: the player's full name.
- about: what a reader needs to understand it, in under ${MAX_ABOUT - 2} words, starting with a small "on" or "after", names capitalized as usual. Best is what he was talking about, when the title or the text tells you ("on being booed in Boston"). Only if they don't, the game ("after 30 points in a loss to the Hawks"). Use only what the piece, its game or a big story says; copy numbers exactly. Never repeat what the quote says, never explain or praise it. If "it" or "he" in the quote means someone, say who. Name teams by nickname. When he looks back on something from weeks ago, start with what just happened, so it doesn't read as old news: "after his first game in eight months, on skipping introductions in October".
- used: the piece, and the big story if you took a fact from it, such as ["Q4","S2"].

Answer with JSON only: {"picks":[{"used":["Q1"],"who":"","quote":"","about":""}]}`;

const parts = (t: string) => t.split(/\s*…\s*/).map((x) => x.trim()).filter((x) => count(x) >= 3);
/** Every paragraph of an article that holds someone's words, with up to two before it: the first often says what just happened, the second what he is looking back on. */
export function fromArticle(a: { title: string; body: string }): { parts: string[]; around: string }[] {
  const P = a.body.split(/\n+/).map(plain).filter(Boolean);
  const before = (i: number) => { const b = P.slice(Math.max(0, i - 2), i); return b.slice(b.map((x) => /“/.test(x)).lastIndexOf(true) + 1).map((x) => `${x.slice(-350)} `).join(""); };
  return P.flatMap((p, i) => { const q = [...p.matchAll(/“([^”]+)”/g)].flatMap((m) => parts(m[1])); return q.some((x) => count(x) >= 5) ? [{ parts: q, around: `${before(i)}${p.slice(0, 1500)}` }] : []; });
}

type Post = { url: string; title: string; source: string; event_id: string | null; quotes: string };
export async function gather(env: Env, from: Date, to: Date, stories: string[], shown: PlayerQuote[] = []): Promise<Asked> {
  const S = env.STATS_DB; if (!S) throw new Error("no stats database");
  // posts are read a few times a day, so what counts is when we got them: a post that comes in after this morning's run is there tomorrow
  const [posts, names, arts] = await Promise.all([
    S.prepare("SELECT url, title, source, event_id, quotes FROM game_quotes WHERE quotes IS NOT NULL AND published >= ? AND fetched_at >= ? AND fetched_at < ? ORDER BY published").bind(new Date(+from - DAY_MS).toISOString(), from.toISOString(), to.toISOString()).all<Post>(),
    S.prepare("SELECT p.name, t.name team FROM players p LEFT JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.active = 1 AND p.team_espn_id IS NOT NULL").all<{ name: string; team: string | null }>(),
    env.DB.prepare("SELECT i.title, i.body, i.url, o.name source FROM items i JOIN sources o ON o.id = i.source_id WHERE o.name IN ('Hoops Rumors', 'Front Office Sports') AND i.published_at >= ? AND i.published_at < ? AND i.body IS NOT NULL ORDER BY i.published_at").bind(from.toISOString(), to.toISOString()).all<{ title: string; body: string; url: string | null; source: string }>()]);
  const players = new Map(names.results.map((p) => [normName(p.name), p.name])), ids = [...new Set(posts.results.map((p) => p.event_id).filter(Boolean))];
  const games = new Map((await env.DB.prepare("SELECT event_id id, facts FROM game_reports WHERE status = 'ok' AND event_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<{ id: string; facts: string }>()).results.map((r) => [r.id, JSON.parse(r.facts) as GameReport]));
  const said: Said[] = [], seen = new Set<string>(), add = (s: Omit<Said, "id">) => { const p = s.parts.filter((x) => !seen.has(normName(x))); p.forEach((x) => seen.add(normName(x))); if (p.length) said.push({ ...s, parts: p, id: `Q${said.length + 1}` }); };
  for (const a of arts.results) { const url = sourceLink(a.url); if (url) for (const x of fromArticle(a)) add({ who: null, ...x, title: plain(a.title), game: null, line: null, url, source: a.source }); }
  for (const p of posts.results) for (const q of JSON.parse(p.quotes) as { speaker: string | null; role: string | null; text: string; lead: string }[]) {
    const who = q.speaker && players.get(normName(q.speaker)); if (!who || q.role !== "player") continue;
    const g = p.event_id ? games.get(p.event_id) : undefined, me = g?.players.find((x) => normName(x.full) === normName(who)), all = parts(q.text);
    if (q.text.length >= 700) all.pop(); // the saved text was cut there
    add({ who, parts: all, title: p.title, around: q.lead, game: g ? gameLine({ ...g, why: null }) : null, line: g && me ? after(g, me) : null, url: p.url, source: p.source });
  }
  return { said, stories, players, teams: new Map(names.results.map((p) => [p.name, p.team ?? ""])), shown };
}
/** The game, said by the code: used when the model's own words fail the check. */
function after(g: GameReport, p: GameReport["players"][number]): string {
  const us = g[p.side], them = g[p.side === "home" ? "away" : "home"];
  return `after ${p.pts} point${p.pts === 1 ? "" : "s"} in a ${us.score > them.score ? "win over" : "loss to"} the ${them.short}`;
}
export function prompt(a: Asked): string {
  let left = NOTES, on = ""; const L: string[] = [];
  for (const s of a.said) {
    const head = s.url === on ? "" : `\n## ${s.title}${s.game ? `\nGame: ${s.game}` : ""}\n`, t = `${head}${s.id}${s.who ? ` ${s.who}${s.line ? ` (${s.line})` : ""}` : ""}: ${s.who ? `${s.parts.map((x) => `“${x}”`).join(" / ")}${s.around ? `\n  Around it: ${s.around}` : ""}` : s.around}`; // an article's paragraph already holds the quote
    if ((left -= t.length) < 0) break; L.push(t); on = s.url;
  }
  return `# BIG STORIES\n${a.stories.map((t, i) => `S${i + 1} ${t}`).join("\n") || "none"}\n\n# ALREADY SHOWN\n${(a.shown ?? []).map((x) => `${x.who}, ${x.about}: “${x.text}”`).join("\n") || "none"}\n\n# WHAT WAS SAID\n${L.join("\n")}`;
}

/* ---------- checks ---------- */
const flat = (s: string) => s.replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"');
/** The words as they were saved, or null: one unbroken run, from the start of a sentence to the end of one. */
export function exact(quote: string, from: string[]): string | null {
  const q = flat(quote).trim().replace(/^"|"$/g, "").replace(/\s+/g, " ").replace(/[.,]?'?$/, ""); if (count(q) < 4 || count(q) > MAX_WORDS) return null;
  for (const p of from) {
    const t = flat(p), at = t.indexOf(q); if (at < 0) continue;
    let end = at + q.length; while (/[.,!?'"]/.test(t[end] ?? "")) end++;
    const opens = at === 0 || /[.!?]['"]?\s$/.test(t.slice(0, at)), closes = /^,?$/.test(t.slice(end)) || /[.!?]['"]?$/.test(t.slice(0, end));
    if (at > 0 && /^(?:They|He|She|Them|These|Those)\b/.test(t.slice(at))) continue; // the sentence before says who
    const out = p.slice(at, end).trim().replace(/,(['’"”]?)$/, ".$1");
    if (opens && closes && /^['"‘“]?[\p{Lu}\d]/u.test(out)) return /[.!?…]['’"”]?$/.test(out) ? out : `${out}.`;
  }
  return null;
}
const NUM = "zero one two three four five six seven eight nine ten eleven twelve".split(" "), ORDS = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
/** Numbers in a line that its sources don't hold, as digits or as a word. */
export function newNumbers(text: string, source: string): string[] {
  const src = ` ${source.toLowerCase().replace(/[^a-z0-9.]+/g, " ")} `, has = (w: string) => src.includes(` ${w} `) || src.includes(` ${w}. `);
  return (text.toLowerCase().replace(/\b76ers\b/g, "").match(/\d+(?:\.\d+)?(?:st|nd|rd|th)?|[a-z]+/g) ?? []).filter((w) => {
    const n = NUM.indexOf(w), o = Math.max(ORDS.indexOf(w), /^(?:1st|2nd|3rd|\dth)$/.test(w) ? +w[0] : -1); if (!/^\d/.test(w) && n < 2 && o < 2) return false; // "one" and "first" are ordinary words
    return !(has(w) || (n >= 0 && has(String(n))) || (o > 0 && (has(["", "1st", "2nd", "3rd"][o] ?? `${o}th`) || has(ORDS[o]))) || (/^\d+$/.test(w) && NUM[+w] && has(NUM[+w])));
  });
}
/** Six words in a row that both hold: the same interview, told by another site or cut at another sentence. */
export function sameTalk(a: string, b: string): boolean {
  const w = normName(a).split(" "), all = ` ${normName(b)} `;
  return w.some((_, i) => i + 6 <= w.length && all.includes(` ${w.slice(i, i + 6).join(" ")} `));
}
const ALSO: [RegExp, string][] = [[/76ers/, "Sixers"], [/Timberwolves/, "Wolves"], [/Cavaliers/, "Cavs"], [/Mavericks/, "Mavs"]];
/** His team, as a source: a note about a Knick often never says "Knicks". */
const teamWords = (a: Asked, who: string) => { const t = a.teams?.get(who) ?? ""; return `${t} ${ALSO.filter(([re]) => re.test(t)).map((x) => x[1]).join(" ")}`; };
export interface Checked { picks: PlayerQuote[]; notes: string[] }
export function check(j: any, a: Asked): Checked {
  const notes: string[] = [], picks: PlayerQuote[] = [];
  for (const p of Array.isArray(j?.picks) ? j.picks : []) {
    const used: string[] = Array.isArray(p?.used) ? p.used.map(String) : [], s = a.said.find((x) => used.includes(x.id)), drop = (why: string) => notes.push(`${str(p?.who)} "${str(p?.quote).slice(0, 60)}": ${why}`);
    if (!s) { drop("cites no piece"); continue; }
    const text = exact(str(p.quote), s.parts); if (!text) { drop("not the saved words, or cut mid-sentence, or too long"); continue; }
    const who = a.players.get(normName(str(p.who))); if (!who) { drop("not a player on a roster"); continue; }
    if (s.who ? s.who !== who : !new RegExp(`(?<![\\p{L}])${normName(who).split(" ").filter((x) => !/^(?:jr|sr|ii|iii|iv)$/.test(x)).pop()}(?![\\p{L}])`, "u").test(normName(`${s.title} ${s.around}`))) { drop(`said by ${s.who ?? "someone else"}`); continue; }
    if (picks.some((x) => x.who === who)) { drop("a second quote from the same player"); continue; }
    if (a.shown?.some((x) => x.who === who && sameTalk(x.text, `${s.parts.join(" ")} ${s.around}`))) { drop("from an interview already shown"); continue; }
    const refs = Object.fromEntries([...a.stories.map((t, i) => [`S${i + 1}`, { text: t }] as const), [s.id, { text: `${who} ${teamWords(a, who)} ${s.parts.join(" ")} ${s.title} ${s.around} ${s.game ?? ""} ${s.line ?? ""}`.replace(/\bL\.A\./g, "L.A. Los Angeles") }]]);
    const cites = used.filter((u) => refs[u]), src = cites.map((u) => refs[u].text).join(" ");
    let about = str(p.about).replace(/[.\s]+$/, "").replace(/^(On|After)\b/, (m) => m.toLowerCase());
    const bad = [...(/^(?:on|after) /.test(about) ? [] : ["does not start with on or after"]), ...(count(about) > MAX_ABOUT ? ["is too long"] : []), ...strangers(about, cites, refs).map((w) => `"${w}" is not in its sources`), ...newNumbers(about, src).map((w) => `"${w}" is not in its sources`)];
    if (bad.length) { drop(`context "${about}" ${bad.join(", ")}`); if (!s.line) continue; about = s.line; }
    picks.push({ text, who, about, url: s.url, source: s.source });
  }
  return { picks: picks.slice(0, MOST), notes };
}

/* ---------- storage and the morning run ---------- */
export const DDL = "CREATE TABLE IF NOT EXISTS quote_days (day TEXT PRIMARY KEY, status TEXT NOT NULL, at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, usd REAL NOT NULL DEFAULT 0, cutoff TEXT, picks TEXT, note TEXT)";
/** Cron hook, 6:50 to 11 AM ET. Off unless jobs_settings player_quotes = on. One paid call a day, one more if it fails. */
export async function quotesTick(env: Env, stories: () => Promise<string[]>, now = new Date()): Promise<void> {
  const { day, min } = et(now); if (min < START || min >= END || min % 5) return;
  if ((await getSetting(env, "player_quotes")) !== "on") return;
  const have = await env.DB.prepare("SELECT status FROM quote_days WHERE day = ?").bind(day).first<{ status: string }>(); if (have?.status === "ok" || have?.status === "empty") return;
  const last = await env.DB.prepare("SELECT cutoff FROM quote_days WHERE day < ? AND status IN ('ok','empty') ORDER BY day DESC LIMIT 1").bind(day).first<{ cutoff: string }>();
  const from = new Date(Math.min(+now - DAY_MS, Math.max(+now - 2 * DAY_MS, Date.parse(last?.cutoff ?? "") || Infinity))), t = Math.floor(+now / 1000);
  const shown = (await env.DB.prepare("SELECT picks FROM quote_days WHERE day < ? AND day >= ? AND picks IS NOT NULL").bind(day, et(new Date(+now - 7 * DAY_MS)).day).all<{ picks: string }>()).results.flatMap((r) => JSON.parse(r.picks) as PlayerQuote[]);
  const asked = await gather(env, from, now, await stories(), shown);
  await env.DB.prepare("INSERT OR IGNORE INTO quote_days (day, status, at) VALUES (?, 'new', 0)").bind(day).run();
  if (!asked.said.length) { await env.DB.prepare("UPDATE quote_days SET status = 'empty', at = ?, cutoff = ? WHERE day = ? AND status IN ('new','failed')").bind(t, now.toISOString(), day).run(); return; }
  const got = await env.DB.prepare(`UPDATE quote_days SET status = 'running', at = ?1, attempts = attempts + 1, usd = usd + ?2, cutoff = ?5 WHERE day = ?3 AND attempts < 2 AND status IN ('new','failed','running') AND at <= ?1 - ${RETRY_S}
    AND (SELECT COALESCE(SUM(usd),0) FROM quote_days WHERE day >= ?4) + ?2 <= ${CAP_USD}`).bind(t, WORST, day, `${day.slice(0, 7)}-01`, now.toISOString()).run();
  if (!got.meta.changes) return;
  const spent = new Spent(), save = (status: string, picks: PlayerQuote[], note: string | null) => env.DB.prepare("UPDATE quote_days SET usd = MAX(0, usd - ? + ?), status = ?, picks = ?, note = ? WHERE day = ?").bind(WORST, spent.usd, status, JSON.stringify(picks), note, day).run();
  try {
    const r = check(await ask(env, SYSTEM, prompt(asked), spent, MAX_OUT, WORST), asked), note = r.notes.join(" | ").slice(0, 1500) || null;
    if (!r.picks.length && note) throw new Error(`every pick failed the check: ${note}`);
    await save(r.picks.length ? "ok" : "empty", r.picks, note);
  } catch (e) { console.error("player quotes failed:", e); await save("failed", [], String((e as Error).message ?? e).slice(0, 1500)); }
}
/** This morning's quotes, or yesterday's until this morning's are in. A dull morning shows none. */
export async function todaysQuotes(env: Env, now = new Date()): Promise<PlayerQuote[]> {
  if ((await getSetting(env, "player_quotes")) !== "on") return [];
  const r = await env.DB.prepare("SELECT picks FROM quote_days WHERE day >= ? AND status IN ('ok','empty') ORDER BY day DESC LIMIT 1").bind(et(new Date(+now - DAY_MS)).day).first<{ picks: string | null }>();
  return r?.picks ? JSON.parse(r.picks) : [];
}
