/**
 * How the new chat writes (Daston's card, Dec 22 2026): Haiku picks the passages, GPT-6.1 Terra writes from them plus the stats and checked facts.
 * On ten questions Terra made 1 mistake and Haiku 14, so nothing re-reads its draft. If Terra fails, is cut off or comes back blank, the caller falls back to the Haiku writer and its check.
 * Terra runs through Cloudflare's AI binding and is billed to his Cloudflare credits. Names of the two readers are taken out of everything sent to it.
 */
import type { Env } from "./ingest";
import { aiOf } from "./spend";
import { sentWindow } from "./kbtools";
import { getSetting } from "./jobs";
import { callHaiku } from "./livepre";
import { FROM_WEB, isOff } from "./offcourt";
import { BEHIND, DIRECT, isThin, packHeader, passageBlock, type AnswerPack } from "./answerpack";
import { byTheme, GROUPED } from "./answertheme";
import { packSystem, type StyleOver } from "./answerstyle";
import { costOf, readChat, WRITERS, type Reply } from "./writertest";

export const PICK_MAX = 25;
const pickMax = (pack: AnswerPack) => (pack.plan.deep ? 30 : PICK_MAX);
const PICK_MIN = 5, PICK_MS = 25_000, QUICK_PICK_MS = 8_000, WRITE_MS = 50_000, RETRY_BEFORE_MS = 20_000, MAX_OUT = 8000;

const PICK_SYSTEM = `You choose the evidence for an NBA answer. Another writer will write the answer and will see only the passages you choose, plus the stats and notes. You do not write the answer.

You get numbered passages from podcasts and newsletters, then stats and notes, then the question.

How to choose
1. Work out the three to six things a full answer turns on: where things stand now, the real causes, what the best analysts conclude, what could change it, and the strongest case against the likely verdict.
2. For each, choose the passages that show it best. Prefer Gold and Expert voices, and prefer recent passages over older ones about the same thing.
3. Keep a passage that disagrees with the likely verdict, and keep the older passage when the change over time is the point.
4. Skip repeats, jokes, passing mentions, and passages about someone else.
5. For a ranking or a list of players, cover each player who belongs on it. For a question about what one person thinks, cover each part of that person's view, first and latest. For a question about who changed their mind, keep both the early and the late passage of each person. For an injury, keep every passage that gives a return date, a setback or a sign of progress, and the first estimate.

Choose 20 to ${PICK_MAX} passages. If fewer than 20 are useful, choose fewer. At least 12 must be full passages, not one-line takes, when that many are useful.

Give the passage numbers, most important first.`;
const DEEP_PICK = `${PICK_SYSTEM.replace(`20 to ${PICK_MAX} passages`, "20 to 30 passages")}

Prefer a passage that explains how or why something works (a scheme, a play, a matchup, what changed) over one that only gives a verdict. When the question asks several things, keep at least two or three passages for each, even if the best one is not from a top voice.`;
/** Quick, chosen by reading instead of by score. The score says who is speaking and how central the take is, not whether it answers the question: on "why did they let Mitchell Robinson go" 14 of 196 were kept and none said why, though two in the pool did (Dec 26 2026). */
export const quickPick = (n: number) => `${PICK_SYSTEM.replace(/Choose 20 to[^\n]*\n/, `Choose ${n - 2} to ${n} passages, fewer only when fewer are useful. This is a short answer, so each one has to earn its place.\n`)}

First split the question into the separate things it asks. Each one needs at least two passages that answer it outright, even when the best one is a single line or is not from a top voice. A passage that gives the reason beats one that only describes the result. A line marked "Also says" quotes a part of that passage its summary leaves out: judge the passage by both.`;
const PICK_SCHEMA = { type: "object", additionalProperties: false, required: ["passages"], properties: { passages: { type: "array", items: { type: "integer" } } } };

/** The question, and each thing it asks when it asks several: "do players like him" got half a sentence in a four-part question (Dec 25 2026). */
export const askLine = (pack: AnswerPack, question: string) => `Question: ${question}${pack.plan.parts?.length ? `\nIt asks ${pack.plan.parts.length} things. Each one needs its own evidence and its own section:\n${pack.plan.parts.map((p, i) => `${i + 1}. ${p}`).join("\n")}` : ""}${pack.talk ? `\n\n${pack.talk}` : ""}`;
const userText = (pack: AnswerPack, question: string) => [pack.passages.map(passageBlock).join("\n\n"), packHeader(pack), askLine(pack, question)].join("\n\n");

/** The deeper answers lose nothing between finding and writing: whatever was not picked still reaches the writer, one line each (Dec 25 2026: of 31 passages found on JJ Redick, 11 reached it). */
export function withRest(pack: AnswerPack, full: AnswerPack): AnswerPack {
  const have = new Set(pack.passages.map((p) => p.seg)), rest = full.passages.filter((p) => !have.has(p.seg)).map((p) => ({ ...p, gist: p.gist ?? p.short ?? p.text.replace(/\s+/g, " ").slice(0, 220) }));
  return byTheme({ ...pack, passages: [...pack.passages, ...rest], notes: pack.notes.filter((n) => n.title !== GROUPED) });
}
const goodNums = (nums: unknown[], pack: AnswerPack) => [...new Set(nums.map(Number))].filter((n) => Number.isInteger(n) && n >= 1 && n <= pack.passages.length);
/** The pack with only the chosen passages, in their old order, regrouped so the numbers and ranges match. A pick that is nearly empty falls back to the best-scored passages. */
export function keepPicked(pack: AnswerPack, nums: unknown[]): AnswerPack {
  let at = goodNums(nums, pack).slice(0, pickMax(pack));
  if (at.length < Math.min(PICK_MIN, pack.passages.length)) at = pack.passages.map((p, i) => [p.score, i + 1]).sort((a, b) => b[0] - a[0]).slice(0, pickMax(pack)).map(([, n]) => n);
  // Haiku left out 13 of 14 passages on the Lakers with and without LeBron, September talk mostly, and they were the point of the question (Dec 25 2026)
  const direct = pack.passages.map((p, i) => [p.score, i + 1, p.why] as const).filter(([, , why]) => why === DIRECT).sort((a, b) => b[0] - a[0]).slice(0, 5).map(([, n]) => n);
  const behind = pack.passages.map((p, i) => (p.why === BEHIND && !p.gist ? i + 1 : 0)).filter(Boolean); // asked why: what the last answer stood on has to be there
  const off = pack.passages.map((p, i) => [p.score, i + 1, p.why] as const).filter(([, , why]) => isOff(why)).sort((a, b) => b[0] - a[0]), offKeep = [...off.filter(([, , why]) => why === FROM_WEB), ...off.filter(([, , why]) => why !== FROM_WEB).slice(0, 6)].map(([, n]) => n); // the picker reads for basketball: it had the Murray report on Fears and left it out (Dec 27 2026)
  const keep = new Set([...at, ...direct, ...behind, ...offKeep]);
  return byTheme({ ...pack, thin: isThin(pack), passages: pack.passages.filter((_, i) => keep.has(i + 1)), notes: pack.notes.filter((n) => n.title !== GROUPED) });
}

/** A one-line take that was picked gets its real words back, with the summary as a hint: one stored summary was wrong and the writer repeated it (sealed test, Dec 23 2026). */
export async function spoken(env: Env, pack: AnswerPack): Promise<AnswerPack> {
  const want = pack.passages.filter((p) => p.gist).map((p) => p.seg); if (!want.length) return pack;
  try {
    const got = new Map((await env.DB.prepare("SELECT id, text FROM segments WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(want)).all<{ id: number; text: string }>()).results.map((r) => [r.id, r.text]));
    return { ...pack, passages: pack.passages.map((p) => { const t = p.gist ? got.get(p.seg) : null; return t ? { ...p, text: sentWindow(String(t).includes(p.text) ? String(t) : String(t).replace(/\s+/g, " "), p.text, 1500, 700), short: p.gist!.replace(/ Also says: "[\s\S]*$/, ""), gist: undefined } : p; }) };
  } catch { return pack; } // the one-line version still works
}

const PLAIN = new Set("about after again also been before being best better could does done doing down even every from getting good have having here into just know last left like look made make many more most much need only other over really right said same says season should some still such team teams than that their them then there these they thing things think this those today very want week well were what when where which while will with without wondering would year your".split(" "));
const flat = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** The words worth finding in a passage: the question's own, plus the names and subject words of the plan. */
export const askWords = (question: string, plan: AnswerPack["plan"]): string[] => [...new Set([question, ...plan.players, ...(plan.staff ?? []), ...(plan.terms ?? []), ...plan.focus].flatMap((x) => flat(x).replace(/['’]s\b/g, "").match(/[a-z]{4,}/g) ?? []).filter((w) => !PLAIN.has(w)))];
/** The part of a turn that speaks to the question and that its one-line summary leaves out, or null. One turn can hold several takes: Lowe's was filed as a note on the Knicks' cap, and "that was an edict from James Dolan" sat in the middle of it. */
export function alsoSays(turn: string, summary: string, words: string[]): string | null {
  const have = flat(summary), miss = words.filter((w) => !have.includes(w)); if (!miss.length) return null;
  const ss = turn.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/), hits = (t: string) => { const f = flat(t); return miss.filter((w) => new RegExp(`\\b${w}`).test(f)).length; };
  let best = 1, at = -1; ss.forEach((_, i) => { const n = hits(ss.slice(i, i + 2).join(" ")); if (n > best) { best = n; at = i; } }); // two words it did not have, or it is not worth a line
  if (at < 0) return null;
  if (!hits(ss[at])) at++;
  return ss.slice(at, at + 3).join(" ").slice(0, 320);
}
/** One-line takes with what else their turn says about the question. text moves to that part, so the writer is shown it too. */
export async function withAlso(env: Env, pack: AnswerPack, question: string): Promise<AnswerPack> {
  const want = pack.passages.filter((p) => p.gist).map((p) => p.seg), words = askWords(question, pack.plan); if (!want.length || !words.length) return pack;
  try {
    const got = new Map((await env.DB.prepare("SELECT id, text FROM segments WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(want)).all<{ id: number; text: string }>()).results.map((r) => [r.id, String(r.text)]));
    return { ...pack, passages: pack.passages.map((p) => { const a = p.gist && got.has(p.seg) ? alsoSays(got.get(p.seg)!, p.gist, words) : null; return a ? { ...p, text: a, gist: `${p.gist} Also says: "${a}"` } : p; }) };
  } catch (e) { console.warn("quick pick: the fuller lines could not be read", e); return pack; } // the summaries still work
}

/** Nothing sent outside names the two readers. */
export const noReaders = (s: string) => s.replace(/for Daston and Deanna/g, "for two fans").replace(/\bDaston trusts\b/g, "the readers trust").replace(/\b(?:Daston|Deanna)\b/gi, "the reader");

const timed = <T>(p: Promise<T>, ms: number): Promise<T> => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("timed out")), ms); })]).finally(() => clearTimeout(t)); };
export const whole = (r: Reply) => r.stop === "stop" && r.text.trim().length > 40;

export interface Written { text: string; pack: AnswerPack; usd: number; inTok: number; outTok: number; pickMs: number; writeMs: number; tries: number }
/** An error carries what was already spent, so the budget stays honest. */
const failed = (why: string, usd: number) => Object.assign(new Error(why), { usd });

export const writerOf = async (env: Env): Promise<"terra" | "haiku"> => ((await getSetting(env, "pack_writer")) === "haiku" || !aiOf(env) ? "haiku" : "terra");

/** Test only (Dec 27 2026, his card: "Drop Research; test a Deep fix"). The headroom check found Deep leaves out about 16% of the must-know points, mostly ones that were in the 30 passages it wrote from. This asks the writer to list every point first and to let length follow the evidence. Used only by self-tests (chat_selftest_variant = cover), never on a real question. */
export const COVER_BLOCK = `Coverage. These rules win over any word count above.
- Before you write, list for yourself every distinct point the passages, stats and notes support for the question, and for each part of it: facts, causes, disagreements, and the named details a fan would want (who is hurt, who is a trade target, what a deal would cost, how a result happened).
- Then write so that no point a fan would be worse off without is left out. A point with a name or a number can be a short bullet, or one clause inside a bullet that already makes a related point.
- Length follows the evidence: 600 to 900 words when the evidence holds that many distinct points. Never pad, repeat, or stretch thin evidence.`;
export const withCover = (system: string, cover?: boolean) => (cover ? system + "\n\n" + COVER_BLOCK : system);
/** Second test variant (Gemini Deep Research, Dec 27 2026: "extract then write" is the technique with evidence for a writer that skips points it was given). The writer first writes a ledger of every fact with its passage number, then the answer; the ledger is cut off before anything is shown or saved. */
export const LEDGER_BLOCK = `Evidence ledger. These rules win over any word count above.
First write <evidence_ledger>: one line for every distinct fact, number, caveat, disagreement or named detail in the passages, stats and notes that bears on the question or on any part of it, each ending with its passage number in brackets, like "- Towns signed a four-year extension [12]". Do not skip a line because it seems minor: the next step decides what matters. Then write <final_answer> with the answer itself, following every rule above. Draw on the ledger so that nothing a fan would be worse off without is left out; a named detail can be one short clause inside a bullet. Never mention the ledger in the answer. Never pad or repeat.`;
export const withLedger = (system: string, on?: boolean) => (on ? system + "\n\n" + LEDGER_BLOCK : system);
/** What the reader sees: the part after <final_answer>. A reply without the tags loses only the ledger, if there is one. */
export function finalOf(text: string): string {
  const a = text.indexOf("<final_answer>");
  if (a >= 0) return text.slice(a + 14).replace(/<\/final_answer>\s*$/, "").trim();
  return text.replace(/<evidence_ledger>[\s\S]*?<\/evidence_ledger>/, "").trim();
}

/** For test runs only; the site always uses the defaults. waitMs: a slow answer is timed instead of lost. fast: OpenAI's faster tier, which costs about twice as much. */
export interface WriteOpt { waitMs?: number; fast?: boolean; /** Quick test: Terra's reasoning level, and skip the Haiku pick: take the best-scored passages instead. */ effort?: string; take?: number; /** With take: Haiku reads the lines and picks, instead of the best-scored ones. */ read?: boolean; /** Self-tests only: adds COVER_BLOCK to the writer instructions. */ cover?: boolean; /** Self-tests only: the ledger variant (LEDGER_BLOCK). */ ledger?: boolean; /** Gets the answer as it is written. restart = what was shown came from a try that failed. */ live?: { text: (d: string) => void; restart: () => void } }

/** Reads a streamed reply, passing the words on as they come. A reply that came whole is read as before. */
export async function readLive(r: unknown, text: (d: string) => void): Promise<Reply> {
  if (!(r instanceof ReadableStream)) { const x = readChat(r); if (x.text) text(x.text); return x; }
  const out: Reply = { text: "", inTok: 0, outTok: 0, stop: "none" }, rd = r.getReader(), dec = new TextDecoder(); let buf = "";
  const line = (l: string) => {
    const s = l.startsWith("data:") ? l.slice(5).trim() : ""; if (!s || s === "[DONE]") return;
    let j: any; try { j = JSON.parse(s); } catch { return; }
    if (j.error) throw new Error(`stream: ${JSON.stringify(j.error).slice(0, 160)}`);
    const c = j.choices?.[0], d = c?.delta?.content; if (d) { out.text += d; text(d); } if (c?.finish_reason) out.stop = c.finish_reason;
    if (j.usage) { out.inTok = j.usage.prompt_tokens ?? 0; out.outTok = j.usage.completion_tokens ?? 0; }
  };
  for (;;) { const { done, value } = await rd.read(); buf += done ? dec.decode() : dec.decode(value, { stream: true }); const ls = buf.split("\n"); buf = done ? "" : ls.pop()!; ls.forEach(line); if (done) break; }
  return out;
}

export async function pickAndWrite(env: Env, full: AnswerPack, question: string, today: string, team: string | null, over: StyleOver = {}, on: (step: "pick" | "write") => void = () => undefined, ask: typeof callHaiku = callHaiku, opt: WriteOpt = {}): Promise<Written> {
  const ai = aiOf(env); if (!ai) throw failed("no AI binding", 0);
  let usd = 0, pack = full; const t0 = Date.now(), waitMs = opt.waitMs ?? WRITE_MS, price = (i: number, o: number) => costOf("terra", i, o) * (opt.fast ? 2 : 1);
  if (opt.take) {
    let nums: number[] = full.passages.map((p, i) => [p.score, i + 1]).sort((a, b) => b[0] - a[0]).slice(0, opt.take).map(([, n]) => n), from = full;
    if (opt.read && full.passages.length > opt.take) {
      on("pick"); const more = await withAlso(env, full, question);
      try { const r = await timed(ask(env, quickPick(opt.take), userText(more, question), PICK_SCHEMA, { think: true }), QUICK_PICK_MS); usd += r.usd; const got = goodNums(r.data?.passages ?? [], more).slice(0, opt.take); if (got.length >= PICK_MIN) { nums = got; from = more; } }
      catch (e) { usd += Number((e as { usd?: number })?.usd) || 0; console.warn("quick pick failed, using the best-scored passages", e); }
    }
    pack = await spoken(env, keepPicked(from, nums));
  }
  else if (full.passages.length > pickMax(full)) {
    on("pick");
    try { const r = await timed(ask(env, full.plan.deep ? DEEP_PICK : PICK_SYSTEM, userText(full, question), PICK_SCHEMA, { think: true }), PICK_MS); usd += r.usd; pack = keepPicked(full, r.data?.passages ?? []); }
    catch { pack = keepPicked(full, []); }
    pack = await spoken(env, pack); if (full.plan.deep) pack = withRest(pack, full);
  }
  const pickMs = Date.now() - t0, t1 = Date.now(), w = WRITERS.terra;
  on("write");
  const input = { messages: [{ role: "system", content: noReaders(withLedger(withCover(packSystem(pack.plan.kind, today, team, over, pack.plan.deep), opt.cover), opt.ledger)) }, { role: "user", content: noReaders(userText(pack, question)) }], max_completion_tokens: MAX_OUT, ...w.extra, ...(opt.effort ? { reasoning_effort: opt.effort } : {}), ...(opt.fast ? { service_tier: "fast" } : {}), ...(opt.live ? { stream: true, stream_options: { include_usage: true } } : {}) };
  let why = "", inTok = 0, outTok = 0;
  for (let tries = 1; tries <= 2; tries++) {
    // a second try only when the first failed fast: nobody should wait through two slow ones
    if (tries > 1 && Date.now() - t1 > RETRY_BEFORE_MS) break;
    try {
      let late = false; // words that arrive after the time limit are not shown
      const call = ai.run(w.model, input, { gateway: { id: "default" } }), r = opt.live ? await timed(call.then((x) => readLive(x, (d) => { if (!late) opt.live!.text(d); })), waitMs).catch((e) => { late = true; throw e; }) : readChat(await timed(call, waitMs));
      if (opt.live && !r.inTok) { r.inTok = Math.round((input.messages[0].content.length + input.messages[1].content.length) / 4); r.outTok = Math.round(r.text.length / 3); } // no count came with the stream: a close guess keeps the budget honest
      usd += price(r.inTok, r.outTok); inTok += r.inTok; outTok += r.outTok;
      if (whole(r)) return { text: opt.ledger ? finalOf(r.text) : r.text, pack, usd, inTok, outTok, pickMs, writeMs: Date.now() - t1, tries };
      why = `stopped: ${r.stop}, ${r.text.trim().length} characters`;
      opt.live?.restart();
    } catch (e) { opt.live?.restart(); why = String(e).slice(0, 200); if (why.includes("timed out")) usd += price(15_000, 1000); } // it may still be billed
  }
  throw failed(`terra: ${why}`, usd);
}

/** How long Terra may write before Haiku starts on the same question as a backup. Terra usually takes 7 to 13 seconds; now and then 35 to 67 (Dec 22 and 23, 2026). */
export const SLOW_MS = 25_000;
/** A deep answer takes 13 to 23 s to write (Dec 25 2026), so the usual limit would often swap in the weaker backup. */
export const DEEP_SLOW_MS = 38_000;
/** What an answer Terra never got to show still costs, for the budget. */
export const TERRA_EST = 0.024;
/** Runs main; if it fails, or is still going slowMs after it said it began, backup starts too and the first good result wins. Fails only when both do. */
export async function withBackup<T>(main: (began: () => void) => Promise<T>, backup: () => Promise<T>, slowMs = SLOW_MS, onSlow: () => void = () => undefined): Promise<{ got: T; by: "main" | "backup"; both: boolean; error?: unknown }> {
  let slow: () => void = () => undefined, t: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((r) => { slow = () => r("late"); });
  const run = main(() => { t ??= setTimeout(slow, slowMs); }).then((got) => ({ got }), (error: unknown) => ({ error })).finally(() => { if (t) clearTimeout(t); });
  const first = await Promise.race([run, late]);
  if (first !== "late") return "got" in first ? { got: first.got, by: "main", both: false } : { got: await backup(), by: "backup", both: false, error: first.error };
  onSlow();
  const good = run.then((r) => { if ("got" in r) return { got: r.got, by: "main" as const, both: true }; throw r.error; });
  return Promise.any([good, backup().then((got) => ({ got, by: "backup" as const, both: true }))]);
}
