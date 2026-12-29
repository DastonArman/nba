/**
 * What a story on the News page says: a headline that is the news itself, and a line on why it matters (his pick "Sorted", Dec 29 2026).
 * Our sources' headlines often hold the news back ("Hawks Announce Injury Updates On Johnson, Wiggins, Gueye"), and none says what follows from it.
 * A model writes both once per story from the saved articles and the injury report, and again only when the story changes. Every number and name has to be in what it read;
 * a line that fails is dropped and the source's own headline stands. It also says which story is the biggest and which only repeats another.
 * About $1 to $1.50 a month (told to him on the card), stopped at CAP. Off: `jobs_settings` `news_lines` = `off`.
 */
import { fold } from "./answerpack";
import { plain } from "./bigstories";
import { ask, et, Spent, str } from "./brief";
import { strangers } from "./briefoff";
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { once } from "./once";
import { aiOf } from "./spend";
import { costOf } from "./writers";

export interface Line { head: string; why: string; /** the story it only repeats */ same: number | null }
/** What the writer reads about one story. `sig` changes when the story does. */
export interface Told { id: number; sig: string; title: string; rumor: boolean; text: string }
export const CAP = 1.5;
const MAX_OUT = 3000, AT_ONCE = 6, WORST = costOf("terra", 9_000, MAX_OUT), TRIES = 2;

export const SYSTEM = `You write the NBA news page for a fan who opens it once a day and has one minute. For each story you get what was reported about it.

For each story under WRITE THESE:
- head: the news itself, as you would text it to a friend, under 11 words. "Jalen Johnson is practicing again", never "Hawks announce injury updates". With a result in, give the result, not the test. Name the player or the team, and say what a thing is: "win Player of the Week", never "win weekly awards". A full sentence with its verb ("is out", not "out"), without a period at the end.
- why: one or two short sentences, under 36 words together, on what the head leaves out: the key detail, then what follows from it (who gets the minutes, where he could go, what the team can or can't do now). Don't repeat the head. "" when the reports hold nothing worth adding.
- same: the id of another story here if this one only repeats part of its news, otherwise null.

lead: the id of the one story, from both lists, that a fan would tell a friend first. A star's new injury, its result, a big trade or a star leaving beats an award, a routine update on a player already out, and anything off the court.

Rules
- Use only what is given. Never add a fact, a name, a number or a cause from memory, and never work out a number yourself.
- A story marked rumor is worded as a claim ("may", "reportedly"). Something only sources say gets "reportedly" once if a fan would want to know it isn't official; an announced fact gets none.
- Start each sentence with a name from the story or a plain word such as He, The, They, If or With.
- Never say who reported it.
- Never say today, tonight, tomorrow or yesterday, and never give a team's win-loss record or a player's season averages in an injury story: the page is read for three days.
- Plain words, whole sentences in the why. No hype, no dashes between clauses, no cap jargon. Money as "$15 million". First names only where fans use them.

Answer with JSON only:
{"stories":[{"id":0,"head":"","why":"","same":null}],"lead":0}`;

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const nums = (s: string): string[] => { const t = fold(s).replace(/(\d),(?=\d{3}\b)/g, "$1"); return [...[...t.matchAll(/\d+(?:\.\d+)?/g)].map((m) => String(+m[0])), ...[...t.matchAll(/[a-z]+/g)].flatMap((m) => (WORDS.indexOf(m[0]) > 1 ? [String(WORDS.indexOf(m[0]))] : []))]; };
/** Words that can open a sentence without being in the story. Anything else there could be a player nobody mentioned. */
const OPENS = new Set("a an the he his him she her they their them it its this that these those there now no not nobody any anyone if but and so or with without at in on for from by to of after before until till while once since because when where who what as more most less only just even still both all each every one two three expect look next then his that's he's they're it's he'll they'll".split(" "));
const opener = (text: string, from: string): string | undefined => { const src = ` ${fold(from).replace(/[^a-z0-9]+/g, " ")} `; return [...text.matchAll(/(?:^|[.!?]\s+)(\p{L}[\p{L}'’-]*)/gu)].map((m) => m[1]).find((w) => { const k = fold(w).replace(/’/g, "'"); return !OPENS.has(k) && !src.includes(` ${k.replace(/'s?$/, "").replace(/[^a-z0-9]+/g, " ").trim()} `); }); };
const SOON = /\b(today|tonight|tomorrow|yesterday)\b/i, SAID = /\b(according to|per [A-Z]\w+|sources (?:say|tell|told))\b|\breports? that\b/;
/** Why a line can't be used, or null. */
export function wrong(text: string, from: string, most: number): string | null {
  const have = new Set(nums(from)), n = nums(text).find((x) => !have.has(x)); if (n) return `the number ${n} is not in the story`;
  const who = strangers(text, ["N"], { N: { text: from } as any })[0] ?? opener(text, from); if (who) return `"${who}" is not in the story`;
  if (SOON.test(text)) return "names a day that will be wrong tomorrow"; if (SAID.test(text)) return "says who reported it";
  return text.split(/\s+/).length > most ? "is too long" : null;
}
/** The answer, line by line: a bad why is dropped alone, a bad head takes the line with it. */
export function readLines(j: any, told: Told[], known: number[]): { lines: Map<number, Line>; lead: number | null; notes: string[] } {
  const lines = new Map<number, Line>(), notes: string[] = [], ids = new Set([...told.map((t) => t.id), ...known]);
  for (const x of Array.isArray(j?.stories) ? j.stories : []) {
    const t = told.find((s) => s.id === Number(x?.id)); if (!t) continue;
    const head = str(x.head).replace(/\.$/, ""), why = str(x.why), from = `${t.title}. ${t.text}`, bad = head ? wrong(head, from, 14) : "no headline", poor = why ? wrong(why, from, 46) : null;
    if (bad) { notes.push(`${t.id} head: ${bad}`); continue; } if (poor) notes.push(`${t.id} why: ${poor}`);
    lines.set(t.id, { head, why: poor ? "" : why, same: ids.has(Number(x.same)) && Number(x.same) !== t.id && x.same ? Number(x.same) : null });
  }
  return { lines, lead: ids.has(Number(j?.lead)) && j.lead ? Number(j.lead) : null, notes };
}
export const promptFor = (told: Told[], known: { id: number; head: string }[], day: string): string =>
  `Date: ${day}\n\n# WRITE THESE\n${told.map((t) => `## ${t.id}${t.rumor ? " (rumor)" : ""}: ${t.title}\n${t.text}`).join("\n\n")}${known.length ? `\n\n# ALREADY ON THE PAGE\n${known.map((k) => `${k.id}: ${k.head}`).join("\n")}` : ""}`;

/* ---------- storage ---------- */
const DDL = ["CREATE TABLE IF NOT EXISTS news_lines (story_id INTEGER PRIMARY KEY, sig TEXT NOT NULL, at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, head TEXT, why TEXT, same INTEGER, note TEXT)", "CREATE TABLE IF NOT EXISTS news_spend (month TEXT PRIMARY KEY, usd REAL NOT NULL DEFAULT 0)"];
const ready = (env: Env) => once(env.DB, "news_lines", () => env.DB.batch(DDL.map((q) => env.DB.prepare(q))));
interface Saved { story_id: number; sig: string; tries: number; head: string | null; why: string | null; same: number | null }
/** The lines written for these stories as they stand now, and which still need one. */
export async function linesFor(env: Env, now: { id: number; sig: string }[]): Promise<{ lines: Map<number, Line>; missing: number[] }> {
  await ready(env); const rows = (await env.DB.prepare("SELECT story_id, sig, tries, head, why, same FROM news_lines WHERE story_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(now.map((x) => x.id))).all<Saved>()).results;
  const of = new Map(rows.map((r) => [r.story_id, r])), lines = new Map<number, Line>(), missing: number[] = [];
  for (const x of now) { const r = of.get(x.id), fits = r?.sig === x.sig; if (fits && r!.head) lines.set(x.id, { head: r!.head, why: r!.why ?? "", same: r!.same }); else if (!fits || r!.tries < TRIES) missing.push(x.id); }
  return { lines, missing };
}
/** Writes up to AT_ONCE stories in one call. The most it can cost is booked against the month first; null when nothing was written. */
export async function writeLines(env: Env, told: Told[], known: { id: number; head: string }[], now: Date): Promise<{ lead: number | null } | null> {
  if (!told.length || !aiOf(env) || (await getSetting(env, "news_lines")) === "off") return null;
  told = told.slice(0, AT_ONCE); const day = et(now).day, month = day.slice(0, 7), at = Math.floor(+now / 1000);
  await env.DB.prepare("INSERT OR IGNORE INTO news_spend (month) VALUES (?)").bind(month).run();
  if (!(await env.DB.prepare("UPDATE news_spend SET usd = usd + ?1 WHERE month = ?2 AND usd + ?1 <= ?3").bind(WORST, month, CAP).run()).meta.changes) return null;
  // each try is counted before the call, so a story that breaks it can't be paid for every five minutes
  await env.DB.batch(told.map((t) => env.DB.prepare("INSERT INTO news_lines (story_id, sig, at, tries) VALUES (?1, ?2, ?3, 1) ON CONFLICT (story_id) DO UPDATE SET tries = CASE WHEN sig = ?2 THEN tries + 1 ELSE 1 END, head = NULL, why = NULL, same = NULL, note = NULL, sig = ?2, at = ?3").bind(t.id, t.sig, at)));
  const spent = new Spent();
  try {
    const got = readLines(await ask(env, SYSTEM, promptFor(told, known, day), spent, MAX_OUT, WORST), told, known.map((k) => k.id));
    if (got.notes.length) console.warn("news lines dropped:", got.notes.join(" | "));
    const save = told.flatMap((t) => { const l = got.lines.get(t.id), note = got.notes.filter((x) => x.startsWith(`${t.id} `)).join(" | ") || null; return [env.DB.prepare("UPDATE news_lines SET head = ?, why = ?, same = ?, note = ? WHERE story_id = ? AND sig = ?").bind(l?.head ?? null, l?.why ?? null, l?.same ?? null, note, t.id, t.sig)]; });
    await env.DB.batch(save); return { lead: got.lead };
  } finally { await env.DB.prepare("UPDATE news_spend SET usd = MAX(0, usd - ? + ?) WHERE month = ?").bind(WORST, spent.usd, month).run(); }
}
/** One story's articles, its newest injury note and nothing else, cut to what fits. */
export const textOf = (articles: { title: string; body: string }[], note: string | null, room = 3200): string => `${note ? `Newest injury report: ${plain(note)}\n` : ""}${articles.slice(0, 2).map((a, i) => `"${plain(a.title)}": ${plain(a.body).slice(0, i ? 1000 : room - 1000)}`).join("\n")}`;
