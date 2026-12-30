/**
 * The off-court brief: big league news (firings, trades, rulings, expansion) as its own short page beside the on-court one. Daston's card, Dec 27 2026: two separate briefs.
 * bigStories decides what counts as big; this file writes it up from the saved reports and checks every number and name. On a day with nothing big there is no brief and no box.
 */
import type { Env } from "./ingest";
import { bigStories, type BigStory } from "./bigstories";
import { ask, BRIEF_CAP_USD, et, Spent, START, str } from "./brief";
import { lineProblems, type Problem, type Ref } from "./briefcheck";
import { leagueOf, resolve, showName, teamLine, type League } from "./briefdata";
import { fold } from "./answerpack";
import { getSetting } from "./jobs";
import { sourceLink } from "./kbnames";
import { costOf } from "./writers";

export interface OffLine { tag: string; bold: string; rest: string; court: string; used: string[] }
export interface OffDraft { headline: string; call: string; used: string[]; rows: OffLine[]; also: OffLine[] }
export interface OffSource { title: string; show: string; date: string; url: string | null }
export interface OffBrief { headline: string; call: string; rows: OffLine[]; also: OffLine[]; sources: OffSource[] }

/** Its share of the brief's monthly limit is small: short notes, short answer, at most two calls. */
const MAX_OUT = 3000, NOTES = 26_000, WORST_CALL = costOf("terra", 9_000, MAX_OUT);
export const WORST_OFF = 2 * WORST_CALL;
const MOST = 4, END = 11 * 60, RETRY_S = 600, DAY_MS = 86400_000;

const SYSTEM = `You write a one-minute brief on big NBA news off the court, for a reader who mostly cares about basketball. You are the analyst: say what happened, why, and what it leads to. Never report on who said what, and never name a reporter or an outlet.

You get up to ${MOST} stories, the biggest first. Each has its reports (N1, N2...), how sure it is, and current stats for its teams (S1, S2...).

The lead is one story: of the biggest ones, the one that changes the most for a team's basketball, now or in the next few seasons. News that touches no team for years goes under also. A story marked talk never leads.
- headline: what happened and why it matters, under 14 words. Name the team or person.
- call: one short sentence of judgment, under 14 words: what to expect next. This is the only opinion line.
- rows: 3 or 4 facts that explain it, most telling first. tag: 1 or 2 plain words, such as "Why now", "Way out", "Next". bold: the point, under 9 words. rest: one or two short sentences, under 26 words. One row says what it changes on the court: the team's play, roster, picks or options.

also: each other story, one row each, in the order given. Leave one out only if it adds nothing to the lead.
- tag: the team's nickname, or "League".
- bold: what happened, under 10 words. rest: the why or the key detail, under 28 words.
- court: what it changes on the court, in under 16 words, without starting "On the court". If nothing, write "no effect" or "nothing yet", and say when it would, if the reports do.

Rules
- Use only what the reports and stats say. Never add a fact, a name, a number or a cause from memory.
- How sure it is matters. "confirmed": state it. "reported": hedge once ("agreed to", "is expected to", "reportedly"), in the headline or the first row, then write plainly. "talk": word it as a claim ("may", "is said to"), always.
- Give the consequence a fan would not work out alone: what a team can no longer do, which of its own picks it still controls and until when, who gains or loses minutes. After a signing or a trade, go straight to fit, age, health and cost. A stat goes in only if it explains the story.
- When the reports lean one way ("a very good chance he is moved again"), the line leans that way too. The less likely outcome comes second.
- A trade or a signing: if the reports name its main risk, or a player leaving the only team he ever played for, say so.
- If one event set the news off, such as a player leaving a game, a ruling or a public demand, a row says what happened. A reader who missed it must not have to ask why now.
- When a report holds an argument for why a team is stuck, or a before and after (since a player went out, since a trade), that is usually the best row. State it plainly, and use it before a season rank.
- If the reports leave something important open, one row says what is not known yet.
- Plain words. Explain a cap rule by what it does to the team, or leave it out. No hype, no dashes between clauses.
- One or two numbers a row. Copy them exactly. Write seasons as 2029-30 and money as "$15 million".
- Never give a win-loss record, and never name a weekday: they are out of date by morning. Use the team's rank from the stats, and say what it ranks.
- Injuries here only if a story is about one.
- used: the numbers of the reports and stats each item rests on, such as ["N1","S1"].

Answer with JSON only:
{"headline":"","call":"","used":[],"rows":[{"tag":"","bold":"","rest":"","used":[]}],"also":[{"tag":"","bold":"","rest":"","court":"","used":[]}]}`;

/* ---------- what the writer reads ---------- */
export interface OffRef extends Ref { standing?: BigStory["standing"] }
export interface OffFacts { text: string; refs: Record<string, OffRef>; sources: Record<string, OffSource> }
const plain = (t: string) => t.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
const words = (s: string) => new Set((fold(s).match(/[a-z]{5,}/g) ?? []));
export async function offFacts(env: Env, L: League, stories: BigStory[]): Promise<OffFacts> {
  const refs: Record<string, OffRef> = {}, sources: Record<string, OffSource> = {}, out: string[] = [], had = new Map<number, string>(); let n = 0, s = 0;
  const sure = (st: BigStory): BigStory["standing"] => (st.happened ? st.standing : "talk");
  const room = Math.floor(NOTES / Math.max(1, stories.length + 1));
  for (const [sec, st] of stories.entries()) {
    const rows = (await env.DB.prepare(`SELECT i.id, i.title, i.url, i.published_at at, s.name show, g.text FROM items i JOIN sources s ON s.id = i.source_id JOIN segments g ON g.item_id = i.id
      WHERE i.id IN (SELECT value FROM json_each(?)) ORDER BY i.id, g.id`).bind(JSON.stringify(st.itemIds.slice(0, 4))).all<{ id: number; title: string; url: string | null; at: string; show: string; text: string }>()).results;
    for (const r of rows) r.title = plain(r.title);
    const ids = st.itemIds.filter((id, i, a) => a.indexOf(id) === i && rows.some((r) => r.id === id)).slice(0, 4), most = Math.floor((sec ? room : 2 * room) / Math.max(1, ids.length)), lines: string[] = [], key = words(st.title);
    for (const id of ids) {
      const mine = rows.filter((r) => r.id === id), all = mine.map((r) => r.text.trim()).join("\n");
      // an article opens with its news; in a roundup or an episode only the parts that name the story count
      const text = (all.length <= most ? all : words(mine[0].title).size && [...key].filter((w) => words(mine[0].title).has(w)).length >= 2 ? all : mine.map((r) => r.text.trim()).filter((t) => [...words(t)].filter((w) => key.has(w)).length >= 2).join("\n") || all).slice(0, most);
      const k = `N${++n}`; refs[k] = { text: `${mine[0].title}. ${text}`, sec, standing: sure(st) }; had.set(id, k);
      sources[k] = { title: mine[0].title, show: showName(mine[0].show), date: mine[0].at.slice(0, 10), url: sourceLink(mine[0].url) };
      lines.push(`${k} (${mine[0].at.slice(0, 10)}, "${mine[0].title}"): ${text}`);
    }
    if (!lines.length) continue;
    // only a move changes how a team plays, and the writer uses whatever it is given (a rebounding rank beside a firing)
    const stats = (!["trade", "extension", "signing"].includes(st.kind) ? [] : resolve(L, `${st.title} . ${st.names.join(" . ")}`).teams.slice(0, 2)).map((t) => { const was = Object.keys(refs).find((r) => r[0] === "S" && refs[r].text.startsWith(t.name)); if (was) return `${was} is above.`; const k = `S${++s}`; refs[k] = { text: teamLine(L, t), ranks: t.rank, sec }; return `${k} ${refs[k].text}`; });
    out.push(`# STORY ${out.length + 1} (${sure(st)}): ${st.title}\n${lines.join("\n\n")}${stats.length ? `\n\nStats\n${stats.join("\n")}` : ""}`);
  }
  return { text: out.join("\n\n\n"), refs, sources };
}

/* ---------- checks ---------- */
/** Words that open a sentence or belong to everybody. Any other capitalized word has to be in the reports the line cites. */
const COMMON = new Set("nba gm no the a an it its he she they his her their this that these those owners league team teams players coach new expect on off in at for by with after before if but and or so as to from one two three nothing jan feb mar apr may jun jul aug sep sept oct nov dec january february march april june july august september october november december".split(" "));
export const TEAMS = new Set("hawks celtics nets hornets bulls cavaliers cavs mavericks mavs nuggets pistons warriors rockets pacers clippers lakers grizzlies heat bucks timberwolves wolves pelicans knicks thunder magic 76ers sixers suns blazers kings spurs raptors jazz wizards atlanta boston brooklyn charlotte chicago cleveland dallas denver detroit houston indiana memphis miami milwaukee minnesota orlando philadelphia phoenix portland sacramento toronto utah washington oklahoma".split(" "));
export function strangers(text: string, used: string[], refs: Record<string, OffRef>): string[] {
  const src = fold(used.map((u) => refs[u]?.text ?? "").join(" ")).replace(/['’]s\b/g, ""), out: string[] = [];
  for (const m of text.matchAll(/(?<![\p{L}\d'’])\p{Lu}[\p{L}'’.-]*/gu)) {
    const w = fold(m[0]).replace(/['’]s$/, "").replace(/[.'’-]+$/, ""), opens = /(?:^|[.!?:]\s+)$/.test(text.slice(0, m.index)); if (!w || COMMON.has(w)) continue;
    const there = new RegExp(`(?<![a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z])`).test(src);
    if (!there && !(opens && !TEAMS.has(w) && !/^\s+\p{Lu}/u.test(text.slice(m.index! + m[0].length)))) out.push(m[0].replace(/[.'’-]+$/, ""));
  }
  for (const y of text.match(/\b20\d\d\b/g) ?? []) if (!src.includes(y)) out.push(y); // the number check skips years
  return [...new Set(out)];
}
const HEDGE = /\b(?:may|might|could(?! have)|expected|likely|reported(?:ly)?|said to|possible|possibly|considering|talks?|interest(?:ed)?|if|would|weighing|open to|unclear)\b/i, SAID = /\b(?:[Aa]ccording to|[Pp]er [A-Z]\w+|sources|told reporters)\b/;
const count = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const textOf = (l: OffLine) => `${/[.?!]$/.test(l.bold) ? l.bold : `${l.bold}.`} ${l.rest}`.trim();
const topUsed = (d: OffDraft) => [...new Set([...d.used, ...d.rows.flatMap((r) => r.used)])];
export function checkOff(d: OffDraft, refs: Record<string, OffRef>): Problem[] {
  const out: Problem[] = [], add = (where: string, why: string, fact = true) => out.push({ where, why, fact });
  const line = (where: string, text: string, used: string[]) => {
    lineProblems(text, used, refs).forEach((w) => add(where, w)); strangers(text, used, refs).forEach((w) => add(where, `"${w}" is not in ${used.join(", ") || "anything it cites"}`));
    const st = used.map((u) => refs[u]?.standing).filter(Boolean); if (st.length && st.every((x) => x === "talk") && !HEDGE.test(text)) add(where, "states as fact something that is only being talked about");
    if (SAID.test(text)) add(where, "reports who said it instead of stating it", false);
  };
  const talk = (u: string[]) => { const st = u.map((x) => refs[x]?.standing).filter(Boolean); return st.length > 0 && st.every((x) => x === "talk"); };
  if (talk(d.used)) add("headline", "leads with a rumor; lead with something that happened");
  line("headline", d.headline, topUsed(d)); if (count(d.headline) > 16) add("headline", "is too long", false); if (d.call) line("call", d.call, topUsed(d));
  for (const k of ["rows", "also"] as const) d[k].forEach((l, i) => { line(`${k} ${i + 1}`, textOf(l), l.used); if (l.court) line(`court ${i + 1}`, l.court, l.used); if (count(textOf(l)) > 44) add(`${k} ${i + 1}`, "is too long", false); if (k === "also" && !l.court) add(`also ${i + 1}`, "does not say what it changes on the court", false); });
  return out;
}
export function tidyOff(d: OffDraft, refs: Record<string, OffRef>): OffDraft | null {
  const bad = new Set(checkOff(d, refs).filter((p) => p.fact).map((p) => p.where)); if (bad.has("headline")) return null;
  const rows = d.rows.filter((_, i) => !bad.has(`rows ${i + 1}`)).slice(0, 4); if (rows.length < 2) return null;
  return { ...d, call: bad.has("call") ? "" : d.call, rows, also: d.also.map((l, i) => (bad.has(`court ${i + 1}`) ? { ...l, court: "" } : l)).filter((_, i) => !bad.has(`also ${i + 1}`)).slice(0, MOST - 1) };
}
export function offDraft(j: any): OffDraft {
  const used = (u: unknown) => (Array.isArray(u) ? u.map(String) : []), lines = (l: unknown): OffLine[] => (Array.isArray(l) ? l.map((x: any) => ({ tag: str(x?.tag), bold: str(x?.bold).replace(/\.$/, ""), rest: str(x?.rest), court: str(x?.court).replace(/^on the court:?\s*/i, ""), used: used(x?.used) })).filter((x) => x.bold) : []);
  return { headline: str(j?.headline), call: str(j?.call), used: used(j?.used), rows: lines(j?.rows), also: lines(j?.also) };
}
type Asker = (system: string, user: string) => Promise<any>;
export const offPrompt = (f: OffFacts) => ({ system: SYSTEM, user: f.text });
export async function writeOff(f: OffFacts, call: Asker): Promise<{ brief: OffBrief; draft: OffDraft; notes: string[] }> {
  if (!Object.keys(f.sources).length) throw new Error("no reports behind the stories");
  let d = offDraft(await call(SYSTEM, f.text)), bad = checkOff(d, f.refs);
  if (bad.length) {
    const d2 = await call(SYSTEM, `${f.text}\n\n\n# YOUR LAST DRAFT\n${JSON.stringify(d)}\n\n# FIX THESE, CHANGE NOTHING ELSE\n${bad.map((p) => `- ${p.where}: ${p.why}`).join("\n")}`).then(offDraft).catch((e) => { console.warn("off-court brief second try:", e); return null; });
    const bad2 = d2 && checkOff(d2, f.refs), facts = (l: Problem[]) => l.filter((p) => p.fact).length; if (d2?.headline && bad2 && facts(bad2) <= facts(bad)) { d = d2; bad = bad2; }
  }
  const t = tidyOff(d, f.refs); if (!t) throw new Error(`failed the check: ${bad.filter((p) => p.fact).map((p) => `${p.where}: ${p.why}`).join("; ").slice(0, 400)}`);
  const cited = new Set([...t.used, ...[...t.rows, ...t.also].flatMap((l) => l.used)]), sources = [...new Map(Object.entries(f.sources).filter(([k]) => cited.has(k)).map(([, x]) => [`${x.title}|${x.show}`, x])).values()];
  return { draft: d, notes: bad.map((p) => `${p.where}: ${p.why}`), brief: { headline: t.headline, call: t.call, rows: t.rows, also: t.also, sources } };
}

/* ---------- storage and the morning run ---------- */
export const OFF_DDL = "CREATE TABLE IF NOT EXISTS briefs_off (day TEXT PRIMARY KEY, status TEXT NOT NULL, at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, usd REAL NOT NULL DEFAULT 0, cutoff TEXT, stories TEXT, draft TEXT, brief TEXT, error TEXT)";
/**
 * What a morning's brief is about. The list dates a story by its first post, but "Bucks evaluating Horst" (Dec 20 2026) only became news when they fired him on Dec 22,
 * so a story counts from the post its headline comes from. The list joins posts up to five days apart, hence the longer look back.
 */
export async function offStories(env: Env, from: Date, to: Date, find: (env: Env, from: Date, to: Date) => Promise<BigStory[]> = bigStories): Promise<BigStory[]> {
  const near = (await find(env, new Date(from.getTime() - 10 * DAY_MS), to)).filter((s) => s.court === "off" && s.itemIds.length && Date.parse(s.updatedAt) >= from.getTime()); if (!near.length) return [];
  const posts = (await env.DB.prepare("SELECT id, title, published_at at FROM items WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(near.flatMap((s) => s.itemIds))).all<{ id: number; title: string; at: string }>()).results;
  const ran = new Map<number, number>(); for (const r of (await env.DB.prepare("SELECT stories FROM briefs_off WHERE status = 'ok' AND stories IS NOT NULL ORDER BY day DESC LIMIT 14").all<{ stories: string }>()).results) for (const s of JSON.parse(r.stories) as { id: number; size: number }[]) ran.set(s.id, Math.max(ran.get(s.id) ?? 0, s.size));
  const since = (s: BigStory) => Date.parse(posts.filter((p) => s.itemIds.includes(p.id) && fold(plain(p.title)) === fold(plain(s.title))).map((p) => p.at).sort()[0] ?? s.firstAt);
  const found = near.filter((s) => since(s) >= from.getTime() && since(s) < to.getTime() && s.size > (ran.get(s.id) ?? -1)), real = found.filter((s) => s.happened);
  // Daston, Dec 27 2026: ignore "the 99% of stuff that never turns into anything". A rumor can ride along when his experts discuss it, never make a brief by itself.
  return real.length ? [...real, ...found.filter((s) => !s.happened)].slice(0, MOST) : [];
}
/** Cron hook, in the same hours as the on-court brief. Off unless jobs_settings brief_off = on. */
export async function offTick(env: Env, now = new Date(), find = bigStories): Promise<void> {
  const { day, min } = et(now); if (min < START || min >= END || min % 5) return;
  if ((await getSetting(env, "brief_off")) !== "on") return;
  await env.DB.prepare(OFF_DDL).run();
  const have = await env.DB.prepare("SELECT status FROM briefs_off WHERE day = ?").bind(day).first<{ status: string }>(); if (have?.status === "ok" || have?.status === "empty") return;
  const last = await env.DB.prepare("SELECT cutoff FROM briefs_off WHERE day < ? AND status IN ('ok','empty') AND cutoff IS NOT NULL ORDER BY day DESC LIMIT 1").bind(day).first<{ cutoff: string }>();
  const from = new Date(Math.min(now.getTime() - DAY_MS, Math.max(now.getTime() - 2 * DAY_MS, Date.parse(last?.cutoff ?? "") || Infinity))), t = Math.floor(now.getTime() / 1000);
  // finding the stories is free, so a quiet day costs nothing and holds nothing
  const stories = await offStories(env, from, now, find);
  await env.DB.prepare("INSERT OR IGNORE INTO briefs_off (day, status, at) VALUES (?, 'new', 0)").bind(day).run();
  if (!stories.length) { await env.DB.prepare("UPDATE briefs_off SET status = 'empty', at = ?, cutoff = ?, error = NULL WHERE day = ? AND status IN ('new','failed')").bind(t, now.toISOString(), day).run(); return; }
  const month = `${day.slice(0, 7)}-01`;
  const got = await env.DB.prepare(`UPDATE briefs_off SET status = 'running', at = ?1, attempts = attempts + 1, usd = usd + ?2, cutoff = ?6, stories = ?7 WHERE day = ?3 AND attempts < 2 AND status IN ('new','failed','running') AND at <= ?1 - ${RETRY_S}
    AND (SELECT COALESCE(SUM(usd),0) FROM briefs_off WHERE day >= ?4) + (SELECT COALESCE(SUM(usd),0) FROM briefs WHERE day >= ?4) + ?2 <= ?5`).bind(t, WORST_OFF, day, month, BRIEF_CAP_USD, now.toISOString(), JSON.stringify(stories)).run();
  if (!got.meta.changes) return;
  const spent = new Spent(), save = (sql: string, ...b: unknown[]) => env.DB.prepare(`UPDATE briefs_off SET usd = MAX(0, usd - ? + ?), ${sql} WHERE day = ?`).bind(WORST_OFF, spent.usd, ...b, day).run();
  try {
    const w = await writeOff(await offFacts(env, await leagueOf(env, now), stories), (system, user) => ask(env, system, user, spent, MAX_OUT, WORST_CALL));
    await save("status = 'ok', brief = ?, draft = ?, error = ?", JSON.stringify(w.brief), JSON.stringify(w.draft), w.notes.length ? w.notes.join(" | ").slice(0, 1500) : null);
  } catch (e) { console.error("off-court brief failed:", e); await save("status = 'failed', error = ?", String((e as Error).message ?? e).slice(0, 500)); }
}
