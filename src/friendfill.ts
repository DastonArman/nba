/**
 * The one question a day the site asks itself, so a friend with no account finds something current on Ask (his pick "The site asks one daily", Dec 29 2026: "about 9 cents each, up to $3 a month from
 * the visitors' $15 budget"; a question a person typed is never used). Answered by the same code as anyone's, held to a visitor's short quotes, then shown by src/friendask.ts.
 * The question, by rule: a trade that just broke, or else what experts say about the team or star most of the people he rates talked about lately. Why a game was lost is no use here: Dec 29 2026 that answer named no expert, so it couldn't be shown.
 * A small call then says the answer in a few words and what each expert said; code drops whatever isn't in the answer.
 * Off unless `jobs_settings` `ask_friends` is `check` (answers are made and saved, and no page shows them, so they can be read first) or `on`.
 */
import { fold, personKey, ratingsFrom, type Ratings } from "./answerpack";
import { askFacts, EVERYONE, type AskName } from "./askstart";
import { ask, et, Spent, str } from "./brief";
import { strangers } from "./briefoff";
import { runChat } from "./chat";
import { KEY, type FriendAnswer } from "./friendask";
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { teamTags } from "./news";
import { hasPoster } from "./playerart";
import { shortNames } from "./shortnames";
import { payer } from "./spend";
import { todaysStars } from "./stars";
import { costOf } from "./writers";

/** Who asks. Not a cookie anyone can hold: those are 32 letters and digits. */
export const SITE = "v:site";
/** Dollars a month, told to him on the card, and what must still be free before a question starts. */
export const CAP = 3, ROOM = 0.25;
const HOUR = 11, TRIES = 2, AGAIN = 20 * 60_000, KEPT = 12;
export const MAX_OUT = 1500, WORST = costOf("terra", 5_000, MAX_OUT);
const DEAL = /^What should I make of/, sameAs = (q: string) => fold(q).replace(/[^a-z0-9]+/g, " ").trim();
const TALK_DAYS = 10, AGAIN_DAYS = 14, LEAST_RATED = 3;
export interface Talk { name: string; kind: string; speaker: string }
/** Who the people he rates talked about most, as questions, most talked about first. Teams on even days and players on odd ones, so a week isn't all one kind. */
export function talkAsks(rows: Talk[], rated: Ratings, names: AskName[], day: string): string[] {
  const by = new Map<string, { n: AskName; who: Set<string>; good: Set<string> }>();
  for (const r of rows) {
    const w = fold(r.name).replace(/[.’']/g, "").replace(/-/g, " ").split(" ").filter((x) => !/^(?:jr|sr|ii|iii|iv)$/.test(x)), team = r.kind === "team";
    const n = names.find((x) => !x.p === team && (team ? x.w.split(" ").includes(w[w.length - 1]) : w.every((y) => x.w.split(" ").includes(y)))); if (!n) continue;
    const t = by.get(n.n) ?? { n, who: new Set<string>(), good: new Set<string>() }, k = personKey(r.speaker), iq = rated.get(k)?.iq; t.who.add(k); if (iq === "Gold" || iq === "Expert") t.good.add(k); by.set(n.n, t);
  }
  const men = +day.slice(8) % 2;
  return [...by.values()].filter((t) => t.good.size >= LEAST_RATED).sort((a, b) => +(!!b.n.p === !!men) - +(!!a.n.p === !!men) || b.good.size - a.good.size || b.who.size - a.who.size).map((t) => (t.n.p ? EVERYONE.man : EVERYONE.team)[2].replace("{n}", t.n.n));
}
/** Today's trade question if there is one, then the talk, skipping what was asked lately. */
export const nextAsk = (ex: string[], talk: string[], had: string[]): string | null => { const h = new Set(had.map(sameAs)); return [...ex.filter((q) => DEAL.test(q)), ...talk].find((q) => !h.has(sameAs(q))) ?? null; };
async function lately(env: Env, names: AskName[], day: string, now: Date): Promise<string[]> {
  const [rows, rates] = await Promise.all([env.DB.prepare(`SELECT DISTINCT n.name, n.kind, p.speaker FROM position_entities e JOIN positions p ON p.id = e.position_id JOIN items i ON i.id = p.item_id JOIN names n ON n.key = e.who
      WHERE e.role = 'primary' AND n.kind IN ('team','person') AND p.variant = 'main' AND p.status != 'held' AND i.ep_status = 'live' AND p.speech_act = 'genuine' AND p.holder_kind = 'speaker' AND p.attribution = 'verified' AND p.centrality != 'passing' AND p.said_at >= ?`).bind(new Date(+now - TALK_DAYS * 86400_000).toISOString().slice(0, 10)).all<Talk>(),
    env.DB.prepare("SELECT person, strength, rating FROM source_ratings WHERE strength = 'iq'").all()]);
  return talkAsks(rows.results, ratingsFrom(rates.results as never), names, day);
}

export interface Man { pid: number; name: string; team: string; short: string; power: number }
const has = (text: string, w: string) => new RegExp(`(?<![\\p{L}\\d])${fold(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "u").test(text);
/** Who stands beside it: the man in the question, then the best man of the first team in it, then the team the answer keeps coming back to ("Is Dolan cheap?" is the Knicks, not the man they let go), then the first drawn man it names in full. */
export function faceFor(q: string, answer: string, men: Man[], teams: { id: string; nick: string }[]): { pid: number | null; team: string } {
  const drawn = men.filter((m) => hasPoster(m.pid)).sort((a, b) => b.power - a.power), f = fold(q), him = drawn.find((m) => has(f, m.short) || has(f, m.name)); if (him) return { pid: him.pid, team: him.team };
  const t = teams.map((x) => ({ x, at: f.indexOf(fold(x.nick)) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0]?.x; if (t) return { pid: drawn.find((m) => m.team === t.id && m.power > 0)?.pid ?? null, team: t.id };
  const a = fold(answer), times = (w: string) => a.split(fold(w)).length - 1, first = drawn.map((m) => ({ m, at: a.indexOf(fold(m.name)) })).filter((x) => x.at >= 0).sort((x, y) => x.at - y.at)[0]?.m;
  const top = teams.map((x) => ({ x, n: times(x.nick) })).sort((x, y) => y.n - x.n)[0]; if (top && top.n >= 3 && top.n > (first ? times(first.name) : 0)) return { pid: drawn.find((m) => m.team === top.x.id && m.power > 0)?.pid ?? null, team: top.x.id };
  return { pid: first?.pid ?? null, team: first?.team ?? "" };
}

export const SYSTEM = `You shorten a finished answer about the NBA for a poster. You get the question, the answer, and the experts it may name.

Give:
- a: the answer to the question in 2 to 7 words, as a friend would say it out loud. "Analysts are split" is right when they are. No period.
- takes: up to three experts from the list whose own view the answer gives, the clearest first. For each, name as in the list, and says: that view on the question in 2 to 7 words, starting with a verb or a plain word ("Would keep Draymond", "Better, but not a title team"). Views that differ beat views that repeat.

Rules
- Only what the answer says. Never add a fact, a name or a number. Never turn "he said" into "he will say".
- Keep the direction and the doubt: a view with a "but" keeps it.
- Leave out an expert who is only mentioned for a fact, a report or a grade.
- Plain words a casual fan knows. No dashes, no "today" or "tonight".

JSON only: {"a":"","takes":[{"name":"","says":""}]}`;

/** What the small call reads. */
export const askText = (q: string, who: string[], answer: string) => `Question: ${q}\nExperts: ${who.join(", ") || "none"}\n\n${answer.slice(0, 7000)}`;
export interface Src { speaker?: string | null; date?: string | null }
/** One person's name: "Tim Legler", not "Guest A", "ESPN trade grades writer" or two people at once. */
const person = (s: string) => /^\p{Lu}[\p{L}.'’-]+(?: (?:\p{Lu}[\p{L}.'’-]*|de|van|der|del)){1,3}$/u.test(s) && !/\b(?:guest|host|speaker|unknown|caller|writer|staff|column)\b/i.test(s);
/** The experts a saved answer both cites and names. */
export const experts = (answer: string, sources: Src[]): string[] => { const a = fold(answer); return [...new Set(sources.map((s) => str(s.speaker)))].filter((n) => person(n) && has(a, n.replace(/ (?:Jr|Sr)\.?$/, "").split(" ").slice(-1)[0])); };
const words = (s: string) => s.split(/\s+/).length, digits = (s: string) => s.match(/\d+(?:\.\d+)?/g) ?? [];
/** Why a short line can't be used, or null. A line that opens with a name nobody mentioned is caught by `names`, since any first word is a capital. */
export function wrong(s: string, from: string, names: Set<string>, most = 9): string | null {
  if (!s || words(s) > most) return "empty or too long"; if (/\b(today|tonight|tomorrow|yesterday)\b/i.test(s)) return "names a day";
  const src = new Set(digits(from)), n = digits(s).find((x) => !src.has(x)); if (n) return `the number ${n} is not in the answer`;
  const first = fold(s.split(/\s+/)[0]).replace(/['’]s$/, "").replace(/[^a-z]/g, ""); if (names.has(first) && !has(fold(from), first)) return `"${first}" is not in the answer`;
  const who = strangers(s, ["A"], { A: { text: from } as never })[0]; return who ? `"${who}" is not in the answer` : null;
}
/** The short version, checked. A reason instead when there is no usable verdict, or fewer than `least` experts: then the answer isn't one to show a stranger first. */
export function readShort(j: any, q: string, answer: string, sources: Src[], names: Set<string>, least = 2): Pick<FriendAnswer, "a" | "takes" | "note"> | string {
  const from = `${q} ${answer}`, a = str(j?.a).replace(/\.$/, ""), bad = wrong(a, from, names); if (bad) return `verdict: ${bad}`;
  const may = experts(answer, sources), takes = (Array.isArray(j?.takes) ? j.takes : []).map((t: any) => ({ name: str(t?.name), says: str(t?.says).replace(/\.$/, "") })).filter((t: { name: string; says: string }, i: number, l: { name: string }[]) => may.includes(t.name) && l.findIndex((x) => x.name === t.name) === i && !wrong(t.says, from, names)).slice(0, 3);
  return takes.length < least ? "fewer than two experts" : { a, takes, note: !takes.length ? "" : noteOf(sources.filter((s) => takes.some((t: { name: string }) => t.name === str(s.speaker))), answer) };
}
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
/** When they said it, so a take from before a trade is never read as a reaction to it. */
export function noteOf(l: Src[], answer = ""): string {
  const told = new Set(l.filter((s) => { const [, m, d] = str(s.date).slice(0, 10).split("-"); return m && new RegExp(`\\b${MONTHS[+m - 1]}[a-z]*\\.? ${+d}\\b`).test(answer); })), dated = new Set([...told].map((s) => str(s.speaker))); // for a speaker the answer gives days for, those days only, not every show it read
  const d = l.filter((s) => told.has(s) || !dated.has(str(s.speaker))).map((s) => str(s.date).slice(0, 10)).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x)).sort(); if (!d.length) return "From their shows";
  const say = (x: string, short = false) => new Date(`${x}T12:00:00Z`).toLocaleDateString("en-US", { ...(short ? {} : { month: "short" as const }), day: "numeric", timeZone: "UTC" }), [a, b] = [d[0], d[d.length - 1]];
  return `From their shows, ${say(a)}${a === b ? "" : ` to ${say(b, a.slice(0, 7) === b.slice(0, 7))}`}`;
}

/** Everyone and every team an answer can be about, and the words that are names. */
export async function cast(env: Env, now: Date): Promise<{ men: Man[]; teams: { id: string; nick: string }[]; names: Set<string> }> {
  const [all, stars, tags] = await Promise.all([env.STATS_DB!.prepare("SELECT player_id pid, name, team_espn_id team FROM players WHERE active = 1 AND team_espn_id IS NOT NULL").all<{ pid: number; name: string; team: string }>(), todaysStars(env, now), teamTags(env, now)]);
  const short = shortNames(all.results.map((p) => p.name)), power = new Map(Object.values(stars?.teams ?? {}).flat().map((x) => [x.pid, x.power])), men = all.results.map((p) => ({ ...p, team: String(p.team), short: short.get(p.name) ?? p.name, power: power.get(p.pid) ?? 0 }));
  const names = new Set([...men.flatMap((m) => fold(m.name).split(/[^a-z]+/)), ...[...tags.values()].map((t) => fold(t.nick))].filter((x) => x.length > 2 && !PLAIN_WORDS.has(x)));
  return { men, teams: [...tags.values()], names };
}

/* ---------- once a day ---------- */
interface Day { day: string; tries: number; at: number; month: string; /** small calls this month: the questions themselves are summed from their runs */ usd: number }
const STATE = "ask:friends:day";
/** Cron: from 11 AM in New York, when the morning's shows are in. A second one, with another question, only if the first gave nothing to show. */
export async function friendTick(env: Env, now = new Date(), run: typeof runChat = runChat, write: typeof ask = ask): Promise<boolean> {
  if (!env.STATS_DB || !["on", "check"].includes(String(await getSetting(env, "ask_friends")))) return false;
  const { day } = et(now), hour = +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", hourCycle: "h23" }).format(now); if (hour < HOUR) return false;
  const read = async <T>(k: string) => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(k).first<{ value: string }>(); return r ? (JSON.parse(r.value) as T) : null; }, save = (k: string, v: unknown) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(k, JSON.stringify(v)).run();
  const l = (await read<FriendAnswer[]>(KEY)) ?? []; if (l.length > 1 && l.some((x) => x.day === day)) return false; // the very first day asks two: one alone isn't shown
  const s = await read<Day>(STATE), month = day.slice(0, 7), today = s?.day === day ? s : null; if (today && (today.tries >= TRIES || +now - today.at < AGAIN)) return false;
  const small = s?.month === month ? s.usd : 0, spent = (await env.DB.prepare("SELECT COALESCE(SUM(usd), 0) usd FROM chat_runs WHERE user_id = ? AND at >= ?").bind(SITE, Math.floor(Date.parse(`${month}-01T05:00:00Z`) / 1000)).first<{ usd: number }>())?.usd ?? 0; if (small + spent + ROOM > CAP) return false;
  const start = await askFacts(env, now), had = (await env.DB.prepare("SELECT question FROM chat_runs WHERE user_id = ? AND at > ?").bind(SITE, Math.floor(+now / 1000) - AGAIN_DAYS * 86400).all<{ question: string }>()).results.map((x) => x.question), q = start && nextAsk(start.ex, await lately(env, start.names, day, now), had); if (!q) return false;
  // counted before anything is paid for, so a day that breaks it is never tried every minute
  const state: Day = { day, tries: (today?.tries ?? 0) + 1, at: +now, month, usd: small }; await save(STATE, state);
  let id = 0; await run(env, { id: SITE, name: "Lion", team: "" }, { question: q, lens: "none" }, (o) => { if (o.t === "start") id = Number(o.id); });
  const r = id ? await env.DB.prepare("SELECT answer_plain a, sources s FROM chat_runs WHERE id = ? AND status = 'ok'").bind(id).first<{ a: string | null; s: string | null }>() : null; if (!r?.a) { console.warn("the day's question had no answer:", q); return false; }
  const src = JSON.parse(r.s ?? "[]") as Src[], who = experts(r.a, src); if (who.length < 2) { console.warn("the day's answer names fewer than two experts:", q); return false; }
  const { men, teams, names } = await cast(env, now);
  const cost = new Spent(); let got: ReturnType<typeof readShort>;
  try { got = readShort(await write(payer(env, "visitor"), SYSTEM, askText(q, who, r.a), cost, MAX_OUT, WORST), q, r.a, src, names); } finally { await save(STATE, { ...state, usd: small + cost.usd }); }
  if (typeof got === "string") { console.warn("the day's answer wasn't shown:", got); return false; }
  await save(KEY, [{ run: id, day, q, ...got, ...faceFor(q, r.a, men, teams) } satisfies FriendAnswer, ...l].slice(0, KEPT)); return true;
}
/** Names of players that also open an ordinary line. */
const PLAIN_WORDS = new Set("will only good best strong green love smart young small rich keep hard more grant mark price ball case long early".split(" "));
