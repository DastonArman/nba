/**
 * The short version of an answer someone shares: a tidy question, the answer in a few words, what up to three experts said, and who stands beside it. The preview in a chat and the top of the page both read it
 * (Daston's picks, Dec 29 2026: "Question on picture" and "Poster, whole answer").
 * Made once per answer, in the background, when the share button gets its link, so it is ready before the link is texted. One small call, about a cent, paid by whoever asked: home's budget or the visitors'.
 * The rules and the check are those of the site's own daily question (src/friendfill.ts). Whatever the check refuses is left out: then the page is the question and the whole answer.
 */
import { ask, Spent, str } from "./brief";
import { KEY, type FriendAnswer } from "./friendask";
import { cast, faceFor } from "./answertop";
import { askText, experts, MAX_OUT, readShort, type Src, SYSTEM, WORST, wrong } from "./friendfill";
import { isHome } from "./house";
import type { Env } from "./ingest";
import { once } from "./once";
import { readRun, type SharedRun } from "./share";
import { isSpendStop, payer } from "./spend";

export interface ShareCard extends Pick<FriendAnswer, "q" | "a" | "takes" | "note" | "pid" | "team"> { /** the short version is in: false while it is being made, or when there is none */ done: boolean }
const TRIES = 3, AGAIN = 60, WAIT = 9000, STEP = 400;
const ready = (env: Env) => once(env.DB, "share_cards", () => env.DB.prepare("CREATE TABLE IF NOT EXISTS share_cards (run INTEGER PRIMARY KEY, card TEXT, done INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL)").run());

/** The question as typed, with a capital to start. Of several, the first alone: what follows is often who wondered about it, which is nobody else's business. */
const asTyped = (q: string) => { const l = q.replace(/\s+/g, " ").trim(), s = /^.{12,}?\?(?= )/.exec(l)?.[0] ?? l; return s.charAt(0).toUpperCase() + s.slice(1); };
export const noCard = (r: Pick<SharedRun, "question" | "asked">): ShareCard => ({ q: asTyped(r.asked || r.question), a: "", takes: [], note: "", pid: null, team: "", done: false });

export const SHARE_SYSTEM = SYSTEM.replace("Give:\n", `Give:
- q: the question as a headline, at most 9 words, with a question mark: spelling and capitals fixed, the same names and the same meaning. Capitals as in a sentence ("What is wrong with Jokić?"), not on every word. Leave out who is asking and how they want it answered. If it holds several questions, the main one.
`).replace(`{"a":""`, `{"q":"","a":""`) + `
More rules
- a stands alone under q: say who or what it is about ("Still elite, but his scoring has slipped", "Yes, but it has cost the Knicks depth"), never a clause nobody can place ("Limit preserves flexibility").
- A take is here only when someone who reads q and that take, and nothing else, sees that it answers q. When q is about a player or a team as a whole, a view of a strength, a weakness or what comes next counts ("Likes his passing, but stardom uncertain", "Still misses open teammates"). A remark about one game, one matchup or something beside the question does not. Look for them: most answers name experts with a view. Give two or three such takes, or [] when there are not two. When the list of experts is "none", takes is [].`;
/** The model's reply as a card, or why it can't be used. A tidied question with a name or a number from neither the question nor the answer is dropped for the one that was typed. */
export function readCard(j: any, base: ShareCard, answer: string, sources: Src[], names: Set<string>): ShareCard | string {
  const got = readShort(j, base.q, answer, sources, names, 0); if (typeof got === "string") return got;
  const q = str(j?.q); return { ...base, ...got, ...(got.takes.length < 2 ? { takes: [], note: "" } : {}), q: q.endsWith("?") && !wrong(q, `${base.q} ${answer}`, names, 11) ? asTyped(q) : base.q, done: true };
}

/** Makes it if nobody has. Nothing is kept for an answer that is gone: a friend may delete their account while this runs (`erase` in src/people.ts). Never throws: it runs after the answer went out, and the page stands without it. `tries` is counted before anything is paid for. */
export async function makeCard(env: Env, id: number, uid: string, write: typeof ask = ask, now = new Date()): Promise<boolean> {
  try {
    await ready(env); const at = Math.floor(+now / 1000);
    const c = await env.DB.prepare("INSERT INTO share_cards (run, at) SELECT ?1, ?2 WHERE EXISTS (SELECT 1 FROM chat_runs WHERE id = ?1) ON CONFLICT(run) DO UPDATE SET tries = tries + 1, at = ?2 WHERE done = 0 AND tries < ?3 AND at < ?2 - ?4").bind(id, at, TRIES, AGAIN).run(); if (!c.meta.changes) return false;
    const save = (card: ShareCard) => env.DB.prepare("UPDATE share_cards SET card = ?1, done = ?2 WHERE run = ?3 AND EXISTS (SELECT 1 FROM chat_runs WHERE id = ?3)").bind(JSON.stringify(card), +card.done, id).run();
    const mine = await friendCard(env, id); if (mine) { await save(mine); return true; }
    const r = await readRun(env, id); if (!r?.answer || !env.STATS_DB) return false;
    const answer = r.answer.replace(/⟦[\d,]+⟧/g, ""), sources = JSON.parse(r.sources ?? "[]") as Src[], { men, teams, names } = await cast(env, now), typed = noCard(r), base = { ...typed, ...faceFor(typed.q, answer, men, teams) };
    await save(base); // the player and his color need no model
    const got = readCard(await write(payer(env, isHome(uid) ? "home" : "visitor"), SHARE_SYSTEM, askText(typed.q, experts(answer, sources), answer), new Spent(), MAX_OUT, WORST), base, answer, sources, names);
    if (typeof got === "string") { console.warn("a shared answer has no short version:", got); return false; }
    await save(got); return true;
  } catch (e) { (isSpendStop(e) ? console.warn : console.error)("short version of a shared answer:", e); return false; }
}
/** The site's own daily question already has one. */
async function friendCard(env: Env, id: number): Promise<ShareCard | null> {
  const f = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(), x = f && (JSON.parse(f.value) as FriendAnswer[]).find((l) => l.run === id);
  return x ? { q: x.q, a: x.a, takes: x.takes, note: x.note, pid: x.pid, team: x.team, done: true } : null;
}
/** The card of an answer that is being opened. One still being made is waited for: a phone reads the preview once, seconds after the tap. */
export async function cardOf(env: Env, r: SharedRun, now = () => Date.now(), wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))): Promise<ShareCard> {
  await ready(env); const from = now();
  for (;;) {
    const x = await env.DB.prepare("SELECT card, done, at FROM share_cards WHERE run = ?").bind(r.id).first<{ card: string | null; done: number; at: number }>();
    if (!x) { // that list is short: kept here, a link to one of its answers looks the same months later
      const f = await friendCard(env, r.id); if (f) await env.DB.prepare("INSERT OR IGNORE INTO share_cards (run, card, done, at) VALUES (?, ?, 1, ?)").bind(r.id, JSON.stringify(f), Math.floor(now() / 1000)).run(); return f ?? noCard(r);
    }
    if (x.done || now() - x.at * 1000 > 25_000 || now() - from > WAIT) return x.card ? (JSON.parse(x.card) as ShareCard) : noCard(r);
    await wait(STEP);
  }
}
