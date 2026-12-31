/**
 * The top of a finished answer: the team's color, the short answer and the player beside it (his pick "2. Poster", Dec 30 2026), and the faces in an answer that ranks players (his pick "14. Faces", the same night).
 * `faceFor` is the one rule for who stands beside an answer: here, on a shared answer (src/sharecard.ts) and in the site's daily question (src/friendfill.ts). Rules, never a model.
 * While an answer is written nothing waits for any of this: the color comes as soon as the question names a team or a player, the player once the first sentence says who it is about, and the words never stop for either (`topper`).
 * What was shown is saved in the run's trace, step `cover`. An answer from before that gets the same rule when it is opened (`dressRuns`).
 */
import { fold } from "./answerpack";
import type { Env } from "./ingest";
import { teamTags } from "./news";
import { hasPoster, heroColors, poster, POSTER_COLORS, standing } from "./playerart";
import { goFace, loadMen, namesIn } from "./nametap";
import { shortNames } from "./shortnames";
import { todaysStars } from "./stars";
import { voicePoints } from "./voiceface";

export interface Man { pid: number; name: string; team: string; short: string; power: number }
export interface Cast { men: Man[]; teams: { id: string; nick: string }[]; names: Set<string> }
/** Is it in there as a word of its own. Both without accents. */
export const has = (text: string, w: string) => new RegExp(`(?<![\\p{L}\\d])${fold(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\d])`, "u").test(text);
const unmarked = (s: string) => s.replace(/⟦[\d,]+⟧/g, ""), bare = (s: string) => unmarked(s).replace(/\*/g, "");
/** The first sentence, or all of it while it is still being written. */
const opening = (answer: string) => bare(answer).trimStart().split(/(?<=[a-z\d)][.!?])\s|\n/)[0];
/** The man in the question; then, for the first team in it, the man of that team the first sentence names, or its best; then the team the answer keeps coming back to ("Is Dolan cheap?" is the Knicks, not the man they let go); then the first drawn man it names in full. */
export function faceFor(q: string, answer: string, men: Man[], teams: { id: string; nick: string }[]): { pid: number | null; team: string } {
  const drawn = men.filter((m) => hasPoster(m.pid)).sort((a, b) => b.power - a.power), f = fold(q), him = drawn.find((m) => has(f, m.short) || has(f, m.name)); if (him) return { pid: him.pid, team: him.team };
  const best = (id: string) => drawn.find((m) => m.team === id && m.power > 0)?.pid ?? null;
  const t = teams.map((x) => ({ x, at: f.indexOf(fold(x.nick)) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at)[0]?.x; if (t) { const o = fold(opening(answer)); return { pid: drawn.find((m) => m.team === t.id && has(o, m.name))?.pid ?? best(t.id), team: t.id }; }
  const a = fold(answer), times = (w: string) => a.split(fold(w)).length - 1, first = drawn.map((m) => ({ m, at: a.indexOf(fold(m.name)) })).filter((x) => x.at >= 0).sort((x, y) => x.at - y.at)[0]?.m;
  const top = teams.map((x) => ({ x, n: times(x.nick) })).sort((x, y) => y.n - x.n)[0]; if (top && top.n >= 3 && top.n > (first ? times(first.name) : 0)) return { pid: best(top.x.id), team: top.x.id };
  return { pid: first?.pid ?? null, team: first?.team ?? "" };
}

/** Everyone and every team an answer can be about, and the words that are names. */
export async function cast(env: Env, now: Date): Promise<Cast> {
  const [all, stars, tags] = await Promise.all([env.STATS_DB!.prepare("SELECT player_id pid, name, team_espn_id team FROM players WHERE active = 1 AND team_espn_id IS NOT NULL").all<{ pid: number; name: string; team: string }>(), todaysStars(env, now), teamTags(env, now), loadMen(env)]);
  const short = shortNames(all.results.map((p) => p.name)), power = new Map(Object.values(stars?.teams ?? {}).flat().map((x) => [x.pid, x.power])), men = all.results.map((p) => ({ ...p, team: String(p.team), short: short.get(p.name) ?? p.name, power: power.get(p.pid) ?? 0 }));
  const names = new Set([...men.flatMap((m) => fold(m.name).split(/[^a-z]+/)), ...[...tags.values()].map((t) => fold(t.nick))].filter((x) => x.length > 2 && !PLAIN_WORDS.has(x)));
  return { men, teams: [...tags.values()], names };
}
/** Names of players that also open an ordinary line. */
const PLAIN_WORDS = new Set("will only good best strong green love smart young small rich keep hard more grant mark price ball case long early".split(" "));

/* ---------- on the page of an answer ---------- */
/** Saved with a run: who stands on top, and who is in its numbered list. */
export interface Dress { pid: number | null; team: string; men: [name: string, pid: number, team: string][] }
/** The same as pictures, for the browser. `faces` is there only for an answer with a numbered list of players. */
export interface Dressed { team: string; him: string; faces?: Record<string, string>; /** the players named in it, and whose page each name opens */ go?: Record<string, string>; /** the points that are one expert's view, with his face (`voicePoints`) */ voices?: Record<string, string> }
const FACE = 56, BIG = 150;
/** The bold name that opens each line of a numbered list, as written. */
const listed = (text: string) => [...unmarked(text).matchAll(/^[ \t]*\d+\.[ \t]+\*\*([^*\n]+?):?\*\*/gm)].map((m) => m[1].trim());
const manOf = (name: string, men: Man[]): Man | undefined => { const f = fold(name); return men.find((m) => fold(m.name) === f); };
const rowsOf = (text: string, men: Man[]): Dress["men"] => listed(text).flatMap((n) => { const m = manOf(n, men); return m ? [[n, m.pid, m.team] as Dress["men"][0]] : []; });
export const dressOf = (q: string, answer: string, c: Cast): Dress => ({ ...faceFor(q, bare(answer), c.men, c.teams), men: rowsOf(answer, c.men) });
const faceOf = (pid: number, team: string) => goFace(pid, poster({ pid, team }, FACE));
export const drawDress = (d: Dress): Dressed => ({ team: d.team, him: d.team ? standing(d.pid, heroColors(d.team).jersey, BIG) : "", ...(d.men.length ? { faces: Object.fromEntries(d.men.map(([n, pid, team]) => [n, faceOf(pid, team)])) } : {}) });

/**
 * For an answer that is being written: tells the page who it is about as soon as that is known, and each face just before the words that name him.
 * `see(text)` is called with everything written so far, before it goes out. Never waited for: when the names aren't loaded yet, the next piece of text finds them.
 */
export function topper(q: string, loading: Promise<Cast | null>, send: (o: { t: string; [k: string]: unknown }) => void) {
  let c: Cast | null = null, on: Pick<Dress, "pid" | "team"> = { pid: null, team: "" }, sure = false, text = "", lines = 0, told = "{}"; const men: Dress["men"] = [];
  const say = (f: typeof on) => { if (!f.team || (f.pid === on.pid && f.team === on.team)) return; on = f; const { team, him } = drawDress({ ...f, men: [] }); send({ t: "cover", d: { team, him } }); };
  const look = (whole = false) => {
    if (!c) return;
    if (!sure && (whole || /[a-z\d)][.!?]\**\s|\n/.test(unmarked(text).trimStart()))) { const f = faceFor(q, whole ? bare(text) : opening(text), c.men, c.teams); if (whole || f.pid) { sure = true; say(f); } }
    for (const [n, pid, team] of rowsOf(text, c.men)) if (!men.some((m) => m[0] === n)) { men.push([n, pid, team]); send({ t: "face", n, d: faceOf(pid, team) }); }
  };
  /** An expert's face, as soon as his point is finished. */
  const voices = (whole = false) => { const v = voicePoints(text, Object.keys(namesIn(text, q, on.pid)), whole), s = JSON.stringify(v); if (s !== told) { told = s; send({ t: "voices", d: v }); } };
  loading.then((x) => { c = x; if (!c) return; const f = faceFor(q, "", c.men, c.teams), him = c.men.find((m) => m.pid === f.pid), asked = fold(q); sure = !!him && (has(asked, him.short) || has(asked, him.name)); say(sure ? f : { pid: null, team: f.team }); look(); }).catch(() => undefined); // a team's color at once, its man when the answer says who
  return { see: (t: string) => { text = t; look(); const n = t.split("\n").length; if (n > lines) { lines = n; voices(); } }, /** the answer is finished */ end: async (t: string): Promise<Dress> => { await loading.catch(() => null); text = t; look(true); const go = namesIn(t, q, on.pid); if (Object.keys(go).length) send({ t: "names", d: go }); voices(true); return { ...on, men: rowsOf(t, c?.men ?? []) }; } };
}

/** Answers with their tops. One saved before there were any is worked out now, from today's rosters. Never fails: an answer without a top is still an answer. */
export async function dressRuns<T extends { question: string; status: string; answer: string | null; cover?: string | null }>(env: Env, runs: T[], now = new Date()): Promise<(T & { top?: Dressed })[]> {
  await loadMen(env); // the names in an answer open their pages
  const old = runs.some((r) => r.status === "ok" && !r.cover) && env.STATS_DB ? await cast(env, now).catch((e) => { console.warn("no one to stand beside an answer:", String(e).slice(0, 200)); return null; }) : null;
  return runs.map((r) => { if (r.status !== "ok") return r; const d = r.cover ? (JSON.parse(r.cover) as Dress) : old ? dressOf(r.question, r.answer ?? "", old) : null; const go = namesIn(r.answer ?? "", r.question, d?.pid ?? null); return d ? { ...r, top: { ...drawDress(d), go, voices: voicePoints(r.answer ?? "", Object.keys(go)) } } : r; });
}
/** In a SELECT from chat_runs. */
export const COVER_SQL = "CASE WHEN json_valid(trace) THEN (SELECT json_extract(value,'$.cover') FROM json_each(trace) WHERE json_extract(value,'$.step') = 'cover') END cover";

const TOP = ".card:first-child>.qh";
/** The team is written on the question's block (`data-t`), and the strip behind the clock follows it by itself, on any page and after going back. */
export const TOP_CSS = `${Object.keys(POSTER_COLORS).map((t) => { const c = heroColors(t); return `:root:has(${TOP}[data-t="${t}"]){--top:${c.back};--tink:${c.ink}}`; }).join("")}
#clock,#over{transition:background-color .4s}${TOP}{position:relative;z-index:2;background:var(--top,var(--pale));transition:background-color .4s,color .4s}${TOP}[data-t]{color:var(--tink)}${TOP}[data-t] :is(.who,.who b,.back,.shr){color:inherit}
.qh .mid{display:flex;align-items:flex-end;gap:6px;margin-top:12px}.qh .mid:has(.hl1:empty){display:none}.qh .hl1{flex:1;min-width:0;align-self:flex-start;margin:0;font-size:22px;font-weight:600;line-height:1.25;letter-spacing:-.02em;text-wrap:pretty}.qh .hl1.lo{font-size:18px;line-height:1.35;letter-spacing:-.01em}.qh .mid i{flex:none;line-height:0}/* while words arrive his place is kept, so the short answer never breaks into new lines when he steps in */.card:not(.run)>.qh .mid i:empty:not(.kept){display:none}.qh .mid i:empty{width:${BIG}px}
${TOP}[data-t]:has(.hl1:not(:empty)){border-radius:0;padding-bottom:0}${TOP}[data-t] .hl1{padding-bottom:20px}${TOP}[data-t] .mid i{min-height:${BIG}px}@media(max-width:350px){.qh .hl1{font-size:18px}.qh .hl1.lo{font-size:16px}.qh .mid i:empty{width:120px}.qh .mid .st{width:120px;height:120px}${TOP}[data-t] .mid i{min-height:120px}}`;
