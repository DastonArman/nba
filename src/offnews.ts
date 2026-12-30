/**
 * Off-court stories in "What happened" on News: owners, feuds, players' lives, honors (Daston's card, Dec 30 2026: "Yes, up to two a day", over only the very big ones).
 * Scored against a month of top r/nba posts he recorded, most of what News missed was off the court, and shows and newsletters we save had discussed it: News read only Hoops Rumors and Front Office Sports.
 * Once a morning a model reads what those shows and newsletters said about life off the court since yesterday, and names at most two stories. A story needs a show or a newsletter behind it; a Hoops Rumors note can add facts, never a story.
 * Code picks what it reads (`offParts`) and refuses a line with a number, name or link that isn't in it (`readOff`). A story is a row in `stories` like any other, sized under a big trade or a star's injury, with its own written line in `off_news`.
 * Paid from the News lines' $1.50 a month (src/newslines.ts), at most CAP of it. Off: `jobs_settings` `off_news` = anything but `on`.
 */
import { namesIn, plain, sentences } from "./bigstories";
import { showName } from "./briefdata";
import { ask, et, Spent, str } from "./brief";
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { nameIndex } from "./namelist";
import { nameNorm, type NameIndex } from "./names";
import { CAP as NEWS_CAP, wrong, type Line } from "./newslines";
import { once } from "./once";
import { aiOf } from "./spend";
import { costOf } from "./writers";

/** One thing said: `own` = a show or newsletter, not a note from Hoops Rumors. */
export interface Part { id: string; item: number; show: string; day: string; own: boolean; text: string; score: number }
export interface OffStory { head: string; why: string; people: string[]; items: number[]; shows: number; link: string | null }
interface Src { item: number; show: string; kind: string; day: string; text: string }

const MOST = 2, DAY_MS = 86400_000, ROOM = 26_000, HIT = 700, MAX_OUT = 3000, START = 6 * 60 + 40, END = 11 * 60, RETRY_S = 600;
/** Dollars a month, inside the News lines' limit, so this can never use up what the headlines need. */
const CAP = 0.6, WORST = costOf("terra", 11_000, MAX_OUT);
export const NOTES = "Hoops Rumors";

/** What off-court talk sounds like, by kind. A passage that touches two kinds is likelier to hold a story than one word said in passing. */
const KINDS = [
  /\b(?:owners?|ownership|governors?|billionaires?)\b/i, /\b(?:hall of fame|statue|honou?red|jersey retire\w*|medal|nominees?|nominat\w+)\b/i, /\b(?:pregnan\w+|engaged|engagement|married|wedding|newborn|bab(?:y|ies)|fatherhood|congrat\w*)\b/i,
  /\b(?:died|passed away|funeral|rest in peace|death of|cancer|tragedy)\b/i, /\b(?:apolog\w+|feud\w*|beef|called (?:him|her|them) out|fired back|shot back|clapp?ed back|tiff|spat|drama)\b/i,
  /\b(?:lawsuit|sued|suing|arrest\w*|investigat\w+|alleg\w+|police|tmz)\b/i, /\b(?:viral|tweet(?:ed|s)?|deleted|instagram|social media|posted)\b/i, /\b(?:controvers\w+|backlash|scandal\w*|outrage\w*|contempt|racist|boycott\w*)\b/i,
  /\b(?:charit\w+|donat\w+|foundation|community|tickets?)\b/i, /\b(?:new yorker|new york times|the athletic|willamette week|washington post|magazine|documentary|memoir)\b/i, /\b(?:unhappy|underappreciated|disrespect\w*|frustrated|wants out|locker room)\b/i,
];
const kinds = (s: string) => KINDS.filter((re) => re.test(s)).length;
/** The part of a long turn around the off-court words, from whole sentences. */
function around(text: string): { text: string; score: number } {
  const ss = sentences(text); let best = { text: "", score: 0 };
  for (let i = 0; i < ss.length; i++) {
    if (!kinds(ss[i])) continue;
    let from = i, to = i, len = ss[i].length; while (len < HIT && (from > 0 || to < ss.length - 1)) { if (to < ss.length - 1) len += ss[++to].length; if (from > 0 && len < HIT && from > i - 2) len += ss[--from].length; else if (to >= ss.length - 1) break; }
    const t = ss.slice(from, to + 1).join(". ").slice(0, HIT * 2), score = kinds(t); if (score > best.score) best = { text: t, score };
  }
  return best;
}
/** A newsletter that opens each story with a heading ("** Tom Dundon-Herb Simon"), cut into those stories. */
export function headed(body: string): { head: string; text: string }[] {
  const p = body.split(/^\*\* (.+)\n-{5,}\s*$/m), out: { head: string; text: string }[] = [];
  for (let i = 1; i < p.length; i += 2) { const text = p[i + 1].trim(); if (text.length > 80 && !/recent episodes|https?:/i.test(p[i]) && !/^(?:https?:|COMMUNITY)/.test(text)) out.push({ head: p[i].trim(), text }); }
  return out;
}
/** What the model reads, the likeliest first until the room is full, then in the order it was said. */
export function offParts(rows: Src[], mails: { item: number; show: string; day: string; body: string }[]): Part[] {
  const all: Omit<Part, "id">[] = [], cut = new Set<number>();
  for (const m of mails) for (const h of headed(m.body)) { cut.add(m.item); all.push({ item: m.item, show: showName(m.show), day: m.day, own: true, text: `${h.head}: ${h.text.replace(/\s+/g, " ").slice(0, 900)}`, score: 3 + kinds(h.text) }); }
  for (const r of rows) {
    if (cut.has(r.item)) continue; const a = around(r.text), own = r.show !== NOTES; if (!a.score) continue;
    all.push({ item: r.item, show: showName(r.show), day: r.day, own, text: a.text, score: a.score });
  }
  let left = ROOM; const kept: typeof all = [];
  for (const p of [...all].sort((a, b) => b.score - a.score || +b.own - +a.own)) if (p.text.length + 60 <= left) { left -= p.text.length + 60; kept.push(p); }
  return all.filter((p) => kept.includes(p)).map((p, i) => ({ ...p, id: `P${i + 1}` }));
}

export const SYSTEM = `You pick off-court NBA stories for the news page of a fan who has read the top posts on r/nba every day for 15 years. The page already has trades, injuries, signings, firings, rulings and big games. You add what else people around the league are talking about.

You get numbered passages from basketball shows and newsletters of the last day or two (transcripts are typed by a machine and misspell names), notes from a news site marked NOTES, and the stories the page already has.

Pick at most ${MOST}, the biggest first. Most days have one or none, and an empty list is right on a dull day.

What earns a place: something that happened or was reported in the last few days, that a fan would tell a friend.
- owners and league business fans react to: how an owner treats his team's city, two owners at odds;
- a feud, an apology, a star or his agent saying why he left, a report on trouble inside a team;
- big moments in a player's life that he made public, such as a baby or an engagement, or a kind act;
- an honor for someone fans love, a halftime act or a broadcaster too.
Two different shows bringing up the same thing is a strong sign it belongs.

What stays out
- Anything the page already has, in any form, and anything about trades, trade ideas, contracts, cap, injuries, coaching, tactics, awards races, ratings or how someone plays.
- An old story a show only looks back on. The passage must show it is new.
- A host's opinion, joke, hypothetical or personal story. A guess about someone's private life. A rumor nobody reported. Something bad about a person that one host mentions in passing, with no report named and no other show saying it.
- Anything one show only names in a sentence while it talks about something else, unless another passage says it too.
- Plugs, sponsors, events of the show itself, college and other sports, unless an NBA figure is at the center.

For each:
- used: the passages it rests on, such as ["P3","P7"]. At least one must not be marked NOTES.
- head: the news itself, as you would text it to a friend, under 13 words, a full sentence with its verb, no period at the end. If one side says it, say who: "his agent says".
- why: one or two short sentences, under 36 words together: the telling detail the head leaves out. "" when there is none.
- people: full names of the NBA people and teams it is about, the main one first, spelled right.
- link: the address of the original report if a used passage holds it, otherwise "".

Rules
- Use only what the passages say. Never add a fact, a name or a number from memory. Keep a claim a claim: "reportedly", or who said it.
- Never write "according to" or name the show. Never say today, tonight, tomorrow or yesterday.
- Plain words, no hype, no dashes between clauses. First names only where fans use them.

Answer with JSON only: {"stories":[{"used":["P1"],"head":"","why":"","people":[""],"link":""}]}`;
export const offPrompt = (parts: Part[], has: string[], day: string): string => `Date: ${day}\n\n# THE PAGE ALREADY HAS\n${has.join("\n") || "nothing"}\n\n# PASSAGES\n${parts.map((p) => `${p.id}${p.own ? "" : " NOTES"} (${p.show}, ${p.day}): ${p.text}`).join("\n\n")}`;

const PRIVATE = /supportingcast|duncdon|discord|token|mailto|list-manage|substack\.com\/(?:redirect|app-link)/i;
const letters = (s: string) => nameNorm(s).replace(/[^a-z0-9]/g, "");
/** The right spelling of someone a transcript got half right ("Asia Wilson", "Trailblazers"): a confirmed name whose first or last part was really said. Anyone else stays a name nobody said. */
export function heard(people: string[], said: string, ix: NameIndex): string[] {
  const words = new Set(nameNorm(said).split(/[^a-z0-9]+/)), run = letters(said);
  // anyone on the list, a WNBA player or an owner too: `namesIn` knows only today's NBA
  const known = (p: string) => namesIn(p, ix).length > 0 || (ix.byNorm.get(nameNorm(p)) ?? []).some((x) => x.kind === "person");
  return people.filter((p) => known(p) && (nameNorm(p).split(" ").some((w) => w.length > 2 && (words.has(w) || words.has(`${w}s`))) || run.includes(letters(p))));
}
/** The answer, checked: the words against what it cites, the link against the same passages. */
export function readOff(j: any, parts: Part[], ix?: NameIndex): { stories: OffStory[]; notes: string[] } {
  const stories: OffStory[] = [], notes: string[] = [];
  for (const x of Array.isArray(j?.stories) ? j.stories : []) {
    const used = parts.filter((p) => Array.isArray(x?.used) && x.used.includes(p.id)), head = str(x?.head).replace(/\.$/, ""), why = str(x?.why).replace(/([^.!?"”])$/, "$1."), people = (Array.isArray(x?.people) ? x.people : []).map(str).filter(Boolean).slice(0, 4) as string[], said = used.map((p) => p.text).join(" "), from = `${said} ${ix ? heard(people, said, ix).join(" ") : ""}`, drop = (s: string) => notes.push(`"${head.slice(0, 80)}": ${s}`);
    if (!used.some((p) => p.own)) { drop("no show or newsletter behind it"); continue; }
    const bad = head ? wrong(head, from, 16) : "no headline", poor = why ? wrong(why, from, 46) : null;
    if (bad) { drop(bad); continue; } if (poor) drop(`why: ${poor}`);
    const link = str(x.link).replace(/[).,]+$/, "");
    stories.push({ head, why: poor ? "" : why, people, items: [...new Set(used.map((p) => p.item))], shows: new Set(used.filter((p) => p.own).map((p) => p.show)).size, link: /^https:\/\//.test(link) && !PRIVATE.test(link) && said.includes(link) ? link : null });
  }
  return { stories: stories.slice(0, MOST), notes };
}
/** Under a big trade, a star's injury and anything that gets its own page (60), over a signing; more shows, a little higher. */
export const offSize = (s: Pick<OffStory, "shows">): number => Math.min(56, 44 + 4 * s.shows);

/* ---------- storage and the morning run ---------- */
const DDL = ["CREATE TABLE IF NOT EXISTS off_news (story_id INTEGER PRIMARY KEY REFERENCES stories(id) ON DELETE CASCADE, day TEXT NOT NULL, head TEXT NOT NULL, why TEXT NOT NULL, link TEXT)", "CREATE TABLE IF NOT EXISTS off_days (day TEXT PRIMARY KEY, status TEXT NOT NULL, at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, usd REAL NOT NULL DEFAULT 0, cutoff TEXT, note TEXT)"];
const ready = (env: Env) => once(env.DB, "off_news", () => env.DB.batch(DDL.map((q) => env.DB.prepare(q))));
export interface OffLine extends Line { link: string | null }
/** The lines written for these stories, so src/newslines.ts doesn't write them again from an episode's opening minutes. */
export async function offLines(env: Env, ids: number[]): Promise<Map<number, OffLine>> {
  await ready(env); const r = (await env.DB.prepare("SELECT story_id, head, why, link FROM off_news WHERE story_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<{ story_id: number; head: string; why: string; link: string | null }>()).results;
  return new Map(r.map((x) => [x.story_id, { head: x.head, why: x.why, same: null, link: x.link }]));
}
const sql = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
/** What the shows, newsletters and Hoops Rumors' notes that reached us in this time said. A show can come in a day late, so arrival counts, for anything under four days old. */
export async function gatherOff(env: Env, from: Date, to: Date): Promise<Part[]> {
  const where = "o.kind NOT IN ('bluesky','insider-news','fos-rss','basketnews-rss') AND (o.name <> ?4 OR i.title LIKE '%Notes:%') AND i.ep_status = 'live' AND i.ingested_at >= ?1 AND i.ingested_at < ?2 AND i.published_at >= ?3", b = [sql(from), sql(to), new Date(+to - 4 * DAY_MS).toISOString(), NOTES];
  const [segs, mails] = await Promise.all([
    env.DB.prepare(`SELECT s.item_id item, o.name show, o.kind, substr(i.published_at, 1, 10) day, s.text FROM items i JOIN sources o ON o.id = i.source_id JOIN segments s ON s.item_id = i.id WHERE ${where} AND length(s.text) > 60 ORDER BY i.published_at, s.id`).bind(...b).all<Src>(),
    env.DB.prepare(`SELECT i.id item, o.name show, substr(i.published_at, 1, 10) day, i.body FROM items i JOIN sources o ON o.id = i.source_id WHERE ${where} AND o.kind = 'email' ORDER BY i.published_at`).bind(...b).all<{ item: number; show: string; day: string; body: string }>()]);
  return offParts(segs.results.map((x) => ({ ...x, text: plain(x.text) })), mails.results);
}
async function saveOff(env: Env, s: OffStory, day: string, now: Date): Promise<void> {
  const ix = await nameIndex(env), who = [...new Set([...s.people.flatMap((p) => namesIn(p, ix)), ...namesIn(`${s.head}. ${s.why}`, ix)])], people = who.filter((k) => ix.byKey.get(k)!.kind === "person"), main = people.length ? people : who.slice(0, 1);
  const id = (await env.DB.prepare("INSERT INTO stories (title, what, first_reporter, basis, standing, court, kind, size, happened, first_at, updated_at) VALUES (?, ?, 'shows', 'reporter', 'reported', 'off', 'other', ?, 1, ?, ?) RETURNING id").bind(s.head, s.why || null, offSize(s), now.toISOString(), now.toISOString()).first<{ id: number }>())!.id;
  const name = env.DB.prepare("INSERT OR IGNORE INTO story_names (story_id, who, main) VALUES (?, ?, ?)");
  await env.DB.batch([env.DB.prepare("INSERT INTO off_news (story_id, day, head, why, link) VALUES (?, ?, ?, ?, ?)").bind(id, day, s.head, s.why, s.link), ...s.items.map((i) => env.DB.prepare("INSERT OR IGNORE INTO story_items (story_id, item_id) VALUES (?, ?)").bind(id, i)), ...main.map((k) => name.bind(id, k, 1)), ...who.filter((k) => !main.includes(k)).map((k) => name.bind(id, k, 0))]);
}
/** Reads, asks and checks, for the time that ends at `now`. */
async function pick(env: Env, parts: Part[], day: string, now: Date, spent: Spent): Promise<ReturnType<typeof readOff>> {
  const ix = await nameIndex(env), has = (await env.DB.prepare("SELECT title FROM stories WHERE updated_at >= ? AND first_at < ? AND (size >= 20 OR court = 'off') ORDER BY id DESC LIMIT 80").bind(new Date(+now - 8 * DAY_MS).toISOString(), now.toISOString()).all<{ title: string }>()).results.map((s) => s.title.slice(0, 160));
  return readOff(await ask(env, SYSTEM, offPrompt(parts, has, day), spent, MAX_OUT, WORST), parts, ix);
}
/** Books the most a call can cost, on this part's own limit and on the News lines' limit. */
async function book(env: Env, day: string, t: number, cutoff: string | null): Promise<boolean> {
  const month = day.slice(0, 7);
  await env.DB.batch([env.DB.prepare("INSERT OR IGNORE INTO off_days (day, status, at) VALUES (?, 'new', 0)").bind(day), env.DB.prepare("CREATE TABLE IF NOT EXISTS news_spend (month TEXT PRIMARY KEY, usd REAL NOT NULL DEFAULT 0)"), env.DB.prepare("INSERT OR IGNORE INTO news_spend (month) VALUES (?)").bind(month)]);
  if (!(await env.DB.prepare("UPDATE news_spend SET usd = usd + ?1 WHERE month = ?2 AND usd + ?1 <= ?3").bind(WORST, month, NEWS_CAP).run()).meta.changes) return false;
  const mine = await env.DB.prepare(`UPDATE off_days SET status = 'running', at = ?1, attempts = attempts + 1, usd = usd + ?2, cutoff = ?5 WHERE day = ?3 AND attempts < 2 AND at <= ?1 - ${RETRY_S} AND (SELECT COALESCE(SUM(usd), 0) FROM off_days WHERE substr(day, 1, 7) = ?4) + ?2 <= ${CAP}`).bind(t, WORST, day, month, cutoff).run();
  if (!mine.meta.changes) await env.DB.prepare("UPDATE news_spend SET usd = MAX(0, usd - ?) WHERE month = ?").bind(WORST, month).run();
  return !!mine.meta.changes;
}
const settle = (env: Env, day: string, status: string, usd: number, note: string | null) => env.DB.batch([env.DB.prepare("UPDATE off_days SET status = ?, usd = MAX(0, usd - ? + ?), note = ? WHERE day = ?").bind(status, WORST, usd, note?.slice(0, 1500) || null, day), env.DB.prepare("UPDATE news_spend SET usd = MAX(0, usd - ? + ?) WHERE month = ?").bind(WORST, usd, day.slice(0, 7))]);
/** A past morning run again to judge the picks: `jobs_settings` `off_news_try` holds the days still to do ("2026-12-24 2026-12-26"), one each five minutes. The answer goes to `kb_report` key `off:try:DAY` and never to the page. */
async function tryOne(env: Env, days: string, now: Date): Promise<void> {
  const [day, ...rest] = days.split(/\s+/).filter(Boolean); await env.DB.prepare("UPDATE jobs_settings SET value = ? WHERE key = 'off_news_try'").bind(rest.join(" ")).run();
  if (!/^\d{4}-\d\d-\d\d$/.test(day ?? "")) return;
  const then = new Date(`${day}T11:40:00Z`), row = `${day} try`, spent = new Spent(), parts = await gatherOff(env, new Date(+then - 1.25 * DAY_MS), then);
  if (!parts.some((p) => p.own) || !(await book(env, row, Math.floor(+now / 1000), null))) return;
  let got: unknown; try { got = await pick(env, parts, day, then, spent); } catch (e) { got = { error: String(e) }; }
  await settle(env, row, "tried", spent.usd, null);
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(`off:try:${day}`, JSON.stringify({ usd: spent.usd, got, parts })).run();
}
/** Cron hook, 6:40 to 11 AM ET. One paid call a day, one more if it fails. */
export async function offNewsTick(env: Env, now = new Date()): Promise<void> {
  const { day, min } = et(now); if (min % 5 || !aiOf(env)) return;
  const trial = await getSetting(env, "off_news_try"); if (/^\d{4}-/.test(trial)) { await ready(env); return tryOne(env, trial, now); }
  if (min < START || min >= END || (await getSetting(env, "off_news")) !== "on") return;
  await ready(env); const have = await env.DB.prepare("SELECT status FROM off_days WHERE day = ?").bind(day).first<{ status: string }>(); if (have?.status === "ok" || have?.status === "empty") return;
  const last = await env.DB.prepare("SELECT cutoff FROM off_days WHERE day < ? AND status IN ('ok','empty') ORDER BY day DESC LIMIT 1").bind(day).first<{ cutoff: string }>();
  // an episode is saved a few hours before its text is ready, so each morning looks a little further back than the last one ended
  const from = new Date(Math.max(+now - 2 * DAY_MS, Math.min(+now - DAY_MS, Date.parse(last?.cutoff ?? "") || Infinity) - DAY_MS / 4)), parts = await gatherOff(env, from, now);
  if (!parts.some((p) => p.own)) return; // nothing has come in yet: look again in five minutes
  if (!(await book(env, day, Math.floor(+now / 1000), now.toISOString()))) return;
  const spent = new Spent(); let got: ReturnType<typeof readOff>;
  try { got = await pick(env, parts, day, now, spent); if (!got.stories.length && got.notes.length) throw new Error(`every story failed the check: ${got.notes.join(" | ")}`); }
  catch (e) { console.error("off-court news failed:", e); await settle(env, day, "failed", spent.usd, String((e as Error).message ?? e)); return; }
  await settle(env, day, got.stories.length ? "ok" : "empty", spent.usd, got.notes.join(" | ")); // before the stories: a second run must never tell them twice
  for (const s of got.stories) await saveOff(env, s, day, now);
}
