/**
 * Step 2 of a pack answer: the research. Everything the writer may use is fetched here with fixed steps per kind of question,
 * so coverage no longer depends on how many searches the model feels like running.
 *  - every stretch of the season is searched on its own, so one loud week cannot crowd out the rest
 *  - Daston's source ratings are matched to the question's topic and printed on every passage
 *  - exact mention counts are included, so the writer can never claim the library went quiet
 *  - passages carry the full thought around the quote (long windows plus the turn before a short reply)
 */
import { hurtIs, onlyTraded, whatHurts } from "./hurt";
import { formLately, formNotes, type Lately } from "./answerform";
import { heardAs } from "./answernames";
import { keyFor } from "./namelist";
import { injuryFull, injuryLine } from "./answernow";
import { plainRanks } from "./answerfacts";
import type { Plan, Topic } from "./answerplan";
import { TEAMS_FULL } from "./answerplan";
import { sentWindow } from "./kbtools";
import { cleanShow, cleanSpeaker, sourceLink, saidSummary } from "./kbnames";
import type { Chart } from "./answerchart";
import { dealMatch, dealTalk, EVENT, freshNote, type Side } from "./freshnews";
import { FROM_WEB, isOff, OFF_FTS, OFFCOURT, offRules, pickOff } from "./offcourt";
import { regularMinutes } from "../stats/src/seasonmarks";

export type Q = (sql: string, binds?: unknown[]) => Promise<any[]>;
export interface Passage { seg: number; item: number; idx: number; speaker: string | null; show: string | null; episode: string | null; date: string; link: string | null; text: string; before: string | null; tier: number; rated: string; why: string; probably: boolean; relayed: string | null; score: number; gist?: string; short?: string; early?: boolean }
export interface Subject { staff?: boolean; name: string; kind: "player" | "team"; entity: string; turns: number; episodes: number; turns14: number; episodes14: number; last: string | null; rated14: string[] }
export interface AnswerPack { plan: Plan; built: string; season_start: string; subjects: Subject[]; passages: Passage[]; notes: { title: string; text: string }[]; chars: number; dropped: number; ms: Record<string, number>; chart?: Chart | null; dropped_segs?: number[]; /** Decided on everything found, before a pick narrows it: a pick made mostly of one-line takes is not a quiet library. */ thin?: boolean; /** The conversation so far, for a reply (answerfollow.ts). */ talk?: string; /** The second round of searches: what was asked for, what it cost, how many new passages came. */ more?: { queries: string[]; usd: number; missing?: string; added: number } }
export interface Deps { qk: Q; visible: string; search: (query: string, o: { since?: string; speaker?: string; strong: boolean }) => Promise<{ seg: number; quote?: string }[]>; stats: (a: { player?: string; team?: string }) => Promise<any>; qs: Q | null; now?: Date; /** Writes more searches after reading one line of each passage found so far. */ more?: (found: string[]) => Promise<{ queries: string[]; usd: number; missing?: string }> }

/** 80,000 tokens is the ceiling (Haiku's price is 5x above 100,000). About 3.6 characters a token, so this stays near 55,000. */
/** Why a passage is here when it compares the team with and without him in so many words: the writer always gets the best few. */
export const DIRECT = "compares before and after";
/** Passages behind the last answer, when the reader asks about that answer. */
export const BEHIND = "behind the last answer";
export const PACK_CHARS = 200_000;
const DAY = 86400_000, iso = (d: Date) => d.toISOString().slice(0, 10);
/**
 * The day "this season" starts. October opens a season, as in the stats database (`currentSeasonOf`), so September is still the season that ended.
 * It was September, which put the start weeks in the future from Sept 1 to Oct 19: "this season" then found nothing. In early October, before opening night, it is Oct 1.
 */
export const seasonStart = (now: Date) => { const y = now.getUTCMonth() >= 9 ? now.getUTCFullYear() : now.getUTCFullYear() - 1, open = `${y}-10-20`; return open <= iso(now) ? open : `${y}-10-01`; };
const LABEL: Record<Topic, string> = { iq: "basketball IQ", trade_cap: "trades and cap", insider: "insider news", off_court: "off-court", analytics: "analytics", deal: "deals" };
/** What counts on a deal: who knows the cap, who hears things, who knows how the pieces play. */
const ON_DEALS = ["trade_cap", "insider", "iq"] as const;

// ---------- ratings ----------
/** "Steve Jones Jr." in the ratings is "Steve Jones" in the transcripts: compare names without suffixes or punctuation. */
export const personKey = (n: string | null) => (cleanSpeaker(n) ?? "").toLowerCase().replace(/[^a-z ]+/g, "").replace(/\s+(jr|sr|ii|iii)$/, "").trim();
export type Ratings = Map<string, Partial<Record<Topic, string>>>;
export function ratingsFrom(rows: { person: string; strength: Topic; rating: string }[]): Ratings {
  const m: Ratings = new Map();
  for (const r of rows) { if (/show-level/.test(r.person)) continue; const k = personKey(r.person); m.set(k, { ...(m.get(k) ?? {}), [r.strength]: r.rating }); }
  return m;
}
/** 3 = Gold on this topic, 2 = Expert on this topic, 1 = rated Gold or Expert on something else, 0 = everyone else. The label only ever names the level on this topic. */
export function tierOf(r: Ratings, speaker: string | null, topic: Topic): { tier: number; label: string } {
  const x = r.get(personKey(speaker)); if (!x) return { tier: 0, label: "" };
  if (topic === "deal") return ON_DEALS.map((t) => tierOf(r, speaker, t)).sort((a, b) => b.tier - a.tier)[0];
  if (x[topic] === "Gold") return { tier: 3, label: `Gold on ${LABEL[topic]}` };
  if (x[topic] === "Expert") return { tier: 2, label: `Expert on ${LABEL[topic]}` };
  return { tier: x[topic] ? 0 : Object.values(x).some((v) => v === "Gold" || v === "Expert") ? 1 : 0, label: "" };
}

// ---------- subjects ----------
export interface Named { name: string; entity: string; entities: string[]; kind: "player" | "team"; staff?: boolean }
/** Consonant sound of a first name, so transcript spellings meet: "ja'kobe" and "jacoby" are both "jkb". */
export const sound = (w: string) => w.toLowerCase().replace(/[^a-z]/g, "").replace(/ph/g, "f").replace(/[cq]/g, "k").replace(/z/g, "s").replace(/(?!^)[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1");
/** Letters to change, add or drop to turn one word into the other. */
export function letters(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
/** Lower case without accents: the library stores both "nikola jokić" and "nikola jokic". */
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[‘’]/g, "'").replace(/ı/g, "i").replace(/đ/g, "d").replace(/ł/g, "l");
const ACCENTS: [string, string][] = [..."ćc čc çc šs şs žz ģg ğg ņn ñn ńn ūu üu úu öo óo ōo ée ēe áa āa äa íi īi ıi đd łl".split(" ")].map((p) => [p[0], p[1]]);
export const FOLD_SQL = (col: string) => ACCENTS.reduce((q, [a, b]) => `REPLACE(${q},'${a}','${b}')`, col);
const nameWords = (n: string) => n.split(/\s+/).filter((w) => !/^(jr|sr|ii|iii)\.?$/.test(w));
/** Names like a pattern, most takes first. Each name is counted once and only then stripped of accents: stripping all 92,000 rows took 0.4 s a time, two or three times for each player asked about, and every other read of an answer stood in line behind it (2.4 s of a real one, Dec 29 2026). MATERIALIZED keeps SQLite from undoing that. */
const ENTITIES_SQL = `WITH e AS MATERIALIZED (SELECT entity, COUNT(*) n FROM position_entities GROUP BY entity) SELECT entity, n FROM e WHERE ${FOLD_SQL("entity")} LIKE ? AND entity NOT LIKE '% (unsure)' ORDER BY n DESC LIMIT 60`;
/** The stored spelling with the most takes, plus its other spellings ("darian peterson" for Darryn Peterson). */
export async function resolveSubject(qk: Q, name: string, kind: "player" | "team"): Promise<Named | null> {
  if (kind === "team") { const e = name.toLowerCase(); return { name, kind, entity: e, entities: [e, e.endsWith("trail blazers") ? "blazers" : e.split(" ").pop()!] }; }
  const n = fold(name).replace(/[%_]/g, "").trim(), w = nameWords(n); const known = await keyFor(qk, name); if (!known && (n.length < 3 || !w.length)) return null;
  const last = w[w.length - 1] ?? n, find = async (pat: string): Promise<{ entity: string; f: string; n: number }[]> => (await qk(ENTITIES_SQL, [pat])).map((r) => ({ entity: r.entity, f: fold(r.entity), n: r.n }));
  const direct = known ? [] : await find(`%${n}%`), whole = direct.filter((r) => ` ${r.f} `.includes(` ${n} `));
  // a full name has to match as written or by sound; a single name goes to whoever is discussed most
  let main = known ? { entity: known.key, f: fold(known.name), n: 1 } : w.length > 1 ? whole.find((r) => r.f === n) ?? whole[0] : whole[0];
  if (!main && w.length > 1) main = (await find(`% ${last}%`)).find((r) => { const x = nameWords(r.f); return x.length > 1 && x[x.length - 1] === last && sound(x[0]) === sound(w[0]); })!;
  if (!main) return null;
  const mw = nameWords(main.f), ml = mw[mw.length - 1], e = [main.entity];
  // other spellings of a confirmed person, to search the transcripts with
  if (known) for (const r of await qk("SELECT spelling FROM name_spellings WHERE key = ? AND instr(spelling, ' ')", [known.key])) e.push(r.spelling);
  if (mw.length > 1) {
    const [sameFirst, sameLast] = await Promise.all([find(`${mw[0]} %`), find(`%${ml}%`)]), all = [...sameFirst, ...sameLast];
    for (const r of known ? [] : all) { const x = nameWords(r.f); if (x.length < 2) continue; const xl = x[x.length - 1];
      // same last name and the same-sounding first name, or the same first name and a long last name off by a letter or two (never Jokic and Jovic)
      if ((xl === ml && sound(x[0]) === sound(mw[0])) || (x[0] === mw[0] && ml.length >= 7 && letters(xl, ml) <= 2)) e.push(r.entity); }
    // the bare first or last name counts when nearly every full name using it is this person
    for (const [bare, rows, pos] of [[mw[0], sameFirst, 0], [ml, sameLast, -1]] as const) { if (bare.length < 4) continue; let mine = 0, other = 0; for (const r of rows) { const x = nameWords(r.f); if (x.length < 2 || x.at(pos) !== bare) continue; if (e.includes(r.entity)) mine += r.n; else other += r.n; } if (mine > 0 && mine / (mine + other) >= 0.85) e.push(bare); }
  }
  const shown = w.length > 1 ? name : main.f.replace(/(^|[\s-])[a-z]/g, (c) => c.toUpperCase());
  return { name: shown, kind, entity: main.f, entities: [...new Set(e)] };
}
/** "trade" has to find "trading" too: a word that drops its e is searched both ways. */
export const forms = (t: string): string[] => (/[^e]e$/.test(t) && t.length > 4 ? [t, `${t.slice(0, -1)}ing`] : [t]);
const NICKS: Record<string, string> = { "cleveland cavaliers": "cavs", "dallas mavericks": "mavs", "minnesota timberwolves": "wolves", "philadelphia 76ers": "sixers", "oklahoma city thunder": "okc" };
/** The teams these players are on today, from the stats database. */
export async function teamsOfPlayers(qs: Q, names: string[]): Promise<string[]> {
  const want = names.map(fold); if (!want.length) return [];
  return [...new Set((await qs("SELECT p.name, t.name team FROM players p JOIN teams t ON t.espn_id = p.team_espn_id")).filter((r) => want.includes(fold(String(r.name)))).map((r) => String(r.team)))];
}
interface OnTeam { id: number; name: string; team: string; games: number; min: number; pts: number; /** possessions on offense */ poss: number; epm: number | null }
/** Who is on these teams today, most minutes this season first. */
export async function rosterOf(qs: Q, teams: string[], season: string): Promise<OnTeam[]> {
  const of = (source: string, dataset: string, split: string) => `(SELECT vals FROM stat_latest WHERE source = '${source}' AND dataset = '${dataset}' AND season = ?2 AND phase = 'regular' AND split = '${split}' AND entity_kind = 'player' AND entity_id = p.player_id)`; // every column of the table's key, or it reads all 350,000 rows
  const rows = await qs(`SELECT p.player_id id, p.name, t.abbr team, ${of("pbpstats", "totals", "player")} tot, ${of("dunksandthrees", "epm", "all")} epm FROM players p JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.active = 1 AND t.name IN (SELECT value FROM json_each(?1))`, [JSON.stringify(teams), season]);
  return rows.map((x) => { const v = JSON.parse(x.tot ?? "{}"), e = JSON.parse(x.epm ?? "{}").tot; return { id: Number(x.id), name: String(x.name), team: String(x.team), games: Number(v.GamesPlayed) || 0, min: Number(v.Minutes) || 0, pts: Number(v.Points) || 0, poss: Number(v.OffPoss) || 0, epm: typeof e === "number" ? e : null }; }).sort((a, b) => b.min - a.min);
}
/** Search words that mean this subject and nobody else: the full name, plus a first or last name only one well-covered person owns. */
async function mentionMatch(s: Named, wide = false): Promise<string> {
  const w = s.entity.replace(/[^a-z0-9' ]+/g, " ").trim().split(/\s+/).filter((x) => !/^(jr|sr|ii|iii)$/.test(x)), t = new Set(s.kind === "team" ? [`"${w.join(" ")}"`] : s.entities.map((e) => `"${nameWords(fold(e).replace(/[^a-z0-9' ]+/g, " ").trim()).join(" ")}"`));
  if (s.kind === "player" && s.name.toLowerCase() !== s.entity) t.add(`"${fold(s.name).replace(/[^a-z0-9' ]+/g, " ").trim()}"`);
  if (s.kind === "team") { t.add(`"${s.entity.endsWith("trail blazers") ? "blazers" : w[w.length - 1]}"`); if (NICKS[s.entity]) t.add(`"${NICKS[s.entity]}"`); }
  if (wide && s.kind === "player") for (const x of heardAs([s.name, ...s.entities])) t.add(`"${x}"`);
  return [...t].join(" OR ");
}
async function countMentions(d: Deps, s: Named, start: string, d14: string, R: Ratings, topic: Topic, wide = false): Promise<Subject> {
  const rows = await d.qk(`SELECT DISTINCT p.seg_id seg, p.item_id item, sg.speaker, substr(i.published_at,1,10) d FROM passages_fts JOIN passages p ON p.id = passages_fts.rowid JOIN segments sg ON sg.id = p.seg_id JOIN items i ON i.id = p.item_id WHERE passages_fts MATCH ? AND sg.kind != 'ad' AND ${d.visible} AND i.published_at >= ?`, [await mentionMatch(s, wide), start]);
  const eps = (xs: any[]) => new Set(xs.map((x) => x.item)).size, rec = rows.filter((r) => r.d >= d14);
  return { name: s.name, kind: s.kind, ...(s.staff ? { staff: true } : {}), entity: s.entity, turns: rows.length, episodes: eps(rows), turns14: rec.length, episodes14: eps(rec), last: rows.reduce((m: string | null, r) => (!m || r.d > m ? r.d : m), null), rated14: [...new Set(rec.filter((r) => tierOf(R, r.speaker, topic).tier >= 2).map((r) => cleanSpeaker(r.speaker)!))] };
}

// ---------- positions ----------
interface Pos { id: number; item: number; speaker: string; facet: string; polarity: string; basis: string; centrality: string; act: string; words: number; summary: string; d: string; seg: number; quote: string; role: string; entity: string; relayed: string | null; tier: number; score: number }
const POS_SQL = (vis: string) => `SELECT p.id, p.item_id item, p.speaker, p.facet, p.polarity, p.polarity_basis basis, p.centrality, p.speech_act act, p.word_count words, ${saidSummary()} summary, substr(p.said_at,1,10) d, q.segment_id seg, q.quote, pe.role, pe.entity, CASE p.holder_kind WHEN 'source' THEN COALESCE(p.holder, p.attributed_source) ELSE NULL END relayed
  FROM position_entities pe JOIN positions p ON p.id = pe.position_id JOIN items i ON i.id = p.item_id JOIN position_quotes q ON q.position_id = p.id AND q.role = 'thesis' WHERE p.variant = 'main' AND p.status != 'held' AND ${vis}`;
const BY_TOPIC: Record<Topic, RegExp> = { iq: /eval|scheme|defen|offen|rotation|coach|lineup|shoot|shot|role|outlook|perform|identity|develop|rebound|pass/i, trade_cap: /trade|contract|cap|roster|front_office|draft|value/i, insider: /injur|status|rumor|report|trade_market/i, off_court: /owner|media|league|officiat|business|lottery|schedule|tank/i, analytics: /shoot|shot|eval|perform|effic|offen|defen/i, deal: /trade|contract|cap|roster|front_office|draft|value|outlook/i };
/** The one skill a player ranking is about, or null for "best players". Without it, each candidate came with takes on anything (Dec 23 2026: a defense ranking had October words on Kessler, praised the day before). */
interface Skill { ask: RegExp; say: RegExp; like: string[] } // like = the same words for the database: the last 60 days hold over 20,000 takes, more than one load may read
const SKILLS: Skill[] = [
  { ask: /defen[cs]|defend|stopper|rim protect|shot.?block/i, say: /defen[cs]|defend|stopper|rim.protect|protect\w* the rim|shot.?block|\bblocks\b/i, like: ["defen", "stopper", "rim%protect", "protect%the rim", "shot%block", "blocks"] },
  { ask: /rebound/i, say: /rebound|the glass/i, like: ["rebound", "the glass"] },
  { ask: /passer|passing|playmak/i, say: /\bpass(?:er|es|ing)|playmak|assist/i, like: ["passe", "passing", "playmak", "assist"] },
  { ask: /shooter|shooting|three.?point|3.?point|from three|from deep/i, say: /shoot|three.?point|from (?:three|deep)|spacing/i, like: ["shoot", "three%point", "from three", "from deep", "spacing"] },
];
export function skillOf(plan: Plan): Skill | null {
  if (plan.kind !== "rank" || (plan.rank_pool && plan.rank_pool !== "players" && plan.rank_pool !== "rookies")) return null;
  const hit = SKILLS.map((k) => ({ k, n: plan.queries.filter((q) => k.ask.test(q)).length })).sort((x, y) => y.n - x.n)[0];
  return hit.n * 2 > plan.queries.length ? hit.k : null; // most of the searches are about it, not one of several angles
}
function scorePos(p: Pos, plan: Plan): number {
  const text = `${p.facet} ${p.summary} ${p.quote}`.toLowerCase();
  return p.tier * 1.5 + (p.centrality === "headline" ? 1.5 : p.centrality === "segment" ? 1 : 0) + (p.role === "primary" ? 1.5 : 0) + (p.basis === "firm" ? 0.5 : 0) + (BY_TOPIC[plan.topic].test(p.facet) ? 1 : 0)
    + Math.min(2, plan.focus.filter((f) => text.includes(f)).length) * 1.5 + Math.min(p.words, 400) / 400 - (p.act === "genuine" ? 0 : 1);
}
/** Best positions of a list with variety: one per turn, at most `per` per speaker. */
export function pickPos<T extends { seg: number; speaker: string; score: number }>(xs: T[], n: number, per: number, used: Set<number>): T[] {
  const cnt = new Map<string, number>(), out: T[] = [];
  for (const x of [...xs].sort((a, b) => b.score - a.score)) { if (out.length >= n) break; const c = cnt.get(x.speaker) ?? 0; if (used.has(x.seg) || c >= per) continue; used.add(x.seg); cnt.set(x.speaker, c + 1); out.push(x); }
  return out;
}
/** Season so far in three equal stretches, then the last 14 days on their own. */
export function stretches(start: string, now: Date): { from: string; to: string }[] {
  const a = Date.parse(start), b = now.getTime() - 14 * DAY, end = iso(new Date(now.getTime() + DAY));
  if (b - a < 21 * DAY) return b > a ? [{ from: start, to: iso(new Date(b)) }, { from: iso(new Date(b)), to: end }] : [{ from: start, to: end }];
  const c = [0, 1, 2, 3].map((k) => iso(new Date(a + ((b - a) * k) / 3)));
  return [{ from: c[0], to: c[1] }, { from: c[1], to: c[2] }, { from: c[2], to: c[3] }, { from: c[3], to: end }];
}

// ---------- injury news ----------
export const WHEN = /\b(?:\d+|one|two|three|four|five|six|seven|eight|ten|several|few|couple(?: of)?)(?:[- ]to[- ]\w+|-\d+)?(?: more)?[- ](?:days?|weeks?|months?)\b|\b(?:timetable|timeline|re-?evaluat\w*|target(?:ing|ed)?|ramp\w*|basketball activit\w*|on-court|practic\w*|setback|cleared|week-to-week|day-to-day|progress\w*|out for the (?:season|year)|no rush|not rushing|january|february|march|april|christmas|new year|all-star break)\b/gi;
const BODY = /\b(?:injur\w*|surger\w*|procedure|scope|rehab\w*|sidelined|knee|ankle|hamstring|calf|foot|achilles|groin|hip|hand|wrist|elbow|shoulder|concussion|return\w*|(?:com(?:e|es|ing)|get(?:s|ting)?|is|be) back)\b/gi;
/** How much a turn says about this player's recovery, judged only near his name, and the sentence that says it best. */
export function injuryNews(text: string, names: string[]): { score: number; quote: string } {
  const ss = text.split(/(?<=[.!?])\s+/), low = names.map((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`)), kinds = (s: string, re: RegExp) => new Set((s.match(re) ?? []).map((x) => x.toLowerCase())).size;
  let best = { score: 0, quote: "" };
  ss.forEach((s, i) => { if (!low.some((re) => re.test(fold(s)))) return; const near = ss.slice(Math.max(0, i - 1), i + 3).join(" "), w = kinds(near, WHEN), b = kinds(near, BODY), score = b ? w * 2 + Math.min(b, 3) : 0; if (score > best.score) best = { score, quote: s }; });
  return best;
}
const ASKS = /\b(?:when|how (?:long|soon|close)|back|return\w*|timetable|timeline|update)\b/i;
/** "When is he returning?" "I would guess mid to late January": the reply never says his name, so it is read together with the turn that asked (Zach Lowe, Dec 17 2026, missed at first). */
export function replyNews(text: string, next: string, names: string[]): { score: number; quote: string } | null {
  const end = text.split(/(?<=[.!?])\s+/).slice(-6), low = fold(end.join(" ")); if (!end.some((x) => /\?["”]?$/.test(x.trim()) && ASKS.test(x)) || !names.some((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(low))) return null;
  const head = next.split(/(?<=[.!?])\s+/).slice(0, 4), hit = head.find((s) => s.match(WHEN)); return hit ? { score: 6, quote: hit } : null;
}
/** The newest things said about one player's recovery, plus the few older ones that say the most (the first estimate usually sits there). */
export async function recoveryNews(d: Pick<Deps, "qk" | "visible">, s: Named, start: string, n: number): Promise<{ seg: number; quote: string; score: number; asked?: string }[]> {
  const rows = await d.qk(`SELECT p.seg_id seg, sg.text, substr(i.published_at,1,10) d, nx.id nid, nx.text ntext FROM passages_fts JOIN passages p ON p.id = passages_fts.rowid JOIN segments sg ON sg.id = p.seg_id JOIN items i ON i.id = p.item_id LEFT JOIN segments nx ON nx.item_id = sg.item_id AND nx.idx = sg.idx + 1 AND nx.kind != 'ad' WHERE passages_fts MATCH ? AND sg.kind != 'ad' AND ${d.visible} AND i.published_at >= ? ORDER BY i.published_at DESC LIMIT 500`,
    [`(${await mentionMatch(s)}) AND (injur* OR surg* OR rehab* OR return* OR sidelined OR timetable OR timeline OR evaluated OR reevaluated OR week OR weeks OR month OR months OR healthy OR cleared OR knee OR ankle OR hamstring OR calf OR foot OR "come back" OR "comes back" OR "coming back" OR "gets back" OR "get back" OR "be back")`, start]);
  const seen = new Set<number>(), names = [fold(s.name), fold(s.name).replace(/ (?:jr|sr|ii|iii)\.?$/, "").split(" ").pop()!, ...s.entities.map(fold)];
  const xs = rows.filter((r) => !seen.has(r.seg) && seen.add(r.seg)).flatMap((r): { seg: number; d: string; score: number; quote: string; asked?: string }[] => { const a = r.nid ? replyNews(String(r.text), String(r.ntext), names) : null; return [...(a ? [{ seg: Number(r.nid), d: String(r.d), ...a, asked: String(r.text).slice(-300) }] : []), { seg: Number(r.seg), d: String(r.d), ...injuryNews(String(r.text), names) }]; }).filter((x) => x.score >= 3);
  const fresh = xs.slice(0, Math.ceil(n * 0.7)), older = xs.slice(fresh.length).sort((a, b) => b.score - a.score).slice(0, n - fresh.length);
  return [...fresh, ...older].map((x, i) => ({ seg: x.seg, quote: x.quote, score: 9 - i * 0.05, asked: x.asked }));
}

// ---------- the build ----------
interface Want { seg: number; quote?: string; why: string; score: number; relayed?: string | null }
export async function buildAnswerPack(plan: Plan, d: Deps): Promise<AnswerPack> {
  const now = d.now ?? new Date(), start = seasonStart(now), d14 = iso(new Date(now.getTime() - 14 * DAY)), ms: Record<string, number> = {};
  const tick = async <T,>(k: string, p: Promise<T>): Promise<T> => { const t = Date.now(); try { return await p; } finally { ms[k] = Date.now() - t; } };
  const R = ratingsFrom(await d.qk("SELECT person, strength, rating FROM source_ratings"));
  const wants: Want[] = [], briefs: Pos[] = [], onTopic = new Set<number>(), byName = new Set<number>(), used = new Set<number>(), notes: AnswerPack["notes"] = [];
  const add = (ps: Pos[], why: string, bonus = 0) => { for (const p of ps) wants.push({ seg: p.seg, quote: p.quote, why, score: p.score + bonus, relayed: p.relayed }); };
  const load = async (sql: string, binds: unknown[]): Promise<Pos[]> => (await d.qk(sql, binds)).map((r) => { const t = tierOf(R, r.speaker, plan.topic).tier, p = { ...r, tier: t, score: 0 } as Pos; p.score = scorePos(p, plan); return p; });

  for (const seg of plan.keep ?? []) { used.add(seg); byName.add(seg); wants.push({ seg, why: BEHIND, score: 6 }); }
  const named = (await Promise.all([...plan.players.map((n) => resolveSubject(d.qk, n, "player")), ...(plan.staff ?? []).map((n) => resolveSubject(d.qk, n, "player").then((x) => x && { ...x, staff: true })), ...plan.teams.map((n) => resolveSubject(d.qk, n, "team"))])).filter((x): x is Named => !!x).slice(0, plan.fresh ? 7 : 4);
  const since = plan.days ? iso(new Date(now.getTime() - plan.days * DAY)) : plan.kind === "didhe" ? (plan.people.length ? "2000-01-01" : iso(new Date(Date.parse(start) - 45 * DAY))) : start; // one person: everything he ever said; "has anyone": this season and the weeks before it, or last spring's views pass for a change of mind
  const leagueWide = plan.kind === "rank" || (plan.kind === "catchup" && !named.length);

  // "Top 10 Raptors", "top 5 players on the Bulls" (both his, Dec 23 and 27 2026): the candidates are that team's players. They used to be the league's: 40 of 94 passages were on Giannis, Luka and other teams' stars
  const ofTeam = plan.kind === "rank" && plan.rank_pool !== "teams" && plan.rank_pool !== "topics" && named.length > 0 && named.every((s) => s.kind === "team") && !!d.qs;
  const roster = ofTeam ? rosterOf(d.qs!, named.map((s) => s.name), `${start.slice(0, 4)}-${String((+start.slice(0, 4) + 1) % 100).padStart(2, "0")}`).catch((e) => { console.warn("no roster for a team ranking", String(e).slice(0, 200)); return [] as OnTeam[]; }) : Promise.resolve([] as OnTeam[]);
  const before = iso(new Date(Date.parse(start) - 45 * DAY)), movers = plan.change ? named.filter((s) => s.kind === "player" && !s.staff) : [], sides = plan.change ? named.filter((s) => s.kind === "team") : [];
  // searches: the strong rerank only on the first query, cheap order on the rest
  const person = plan.kind === "didhe" ? plan.people[0] : undefined;
  const found: { seg: number; quote?: string }[][] = plan.queries.map(() => []), firstRound = plan.queries.map((q, i) => d.search(q, { since, speaker: person, strong: i === 0 }).catch(() => []).then((hits) => { found[i] = hits; }));
  const searches = tick("search", Promise.all(firstRound)), quickOnes = Promise.all(d.more && firstRound.length > 1 ? firstRound.slice(1) : firstRound);
  const counts = tick("counts", Promise.all(named.map((s) => countMentions(d, s, start, d14, R, plan.topic, plan.wide))));

  // News that just broke: the report itself, whoever already talked about a deal like it, and whoever has since. They go first, so nothing else takes their place.
  const deal = plan.fresh ? tick("deal", (async () => {
    const f = plan.fresh!, sides: Side[] = named.filter((s) => !s.staff).map((s) => { const w = nameWords(s.entity); return { player: s.kind === "player", said: s.kind === "team" ? [s.entity.endsWith("trail blazers") ? "blazers" : w[w.length - 1], ...(NICKS[s.entity] ? [NICKS[s.entity]] : [])] : [...new Set([...s.entities.map(fold), w[w.length - 1]])] }; });
    if (f.item) for (const x of await d.qk("SELECT id FROM segments WHERE item_id = ? ORDER BY idx LIMIT 2", [f.item])) { used.add(x.id); byName.add(x.id); wants.push({ seg: x.id, why: EVENT, score: 14 }); }
    if (!sides.some((s) => s.player) || sides.length < 2) return;
    const rows = await d.qk(`SELECT p.seg_id seg, p.text, sg.speaker, substr(i.published_at,1,10) d FROM passages_fts JOIN passages p ON p.id = passages_fts.rowid JOIN segments sg ON sg.id = p.seg_id JOIN items i ON i.id = p.item_id WHERE passages_fts MATCH ? AND sg.kind != 'ad' AND ${d.visible} AND i.published_at >= ? AND i.id != ? ORDER BY i.published_at DESC LIMIT 1200`, [dealMatch(sides), iso(new Date(Date.parse(f.at) - 60 * DAY)), f.item ?? 0]);
    for (const x of dealTalk(rows.map((r) => ({ ...r, tier: tierOf(R, r.speaker, plan.topic).tier })), sides, iso(new Date(Date.parse(f.at))))) { if (used.has(x.seg)) continue; used.add(x.seg); byName.add(x.seg); wants.push(x); }
  })()) : Promise.resolve();
  const few: Named[] = []; // players the notes barely cover: 23 of 82 passages on Matisse Thybulle reached the writer (Dec 25 2026)
  const perSubject = tick("positions", (async () => {
    await deal;
    for (const s of leagueWide ? [] : named) {
      const all = await load(`${POS_SQL(d.visible)} AND pe.entity IN (SELECT value FROM json_each(?)) AND p.said_at >= ? ${person ? "AND lower(p.speaker) LIKE ?" : ""} ORDER BY p.said_at DESC LIMIT 1500`, [JSON.stringify(s.entities), since, ...(person ? [`%${person.toLowerCase().replace(/[%_]/g, "")}%`] : [])]);
      if (plan.byPlayer && s.kind === "player" && !s.staff && new Set(all.filter((p) => p.role !== "context").map((p) => p.seg)).size < 80) few.push(s);
      // A take is filed under whoever it is mainly about, so a team question missed what was said about its players: 1,005 Rockets takes were filed only under a player, against 920 under the team, and "how have the Rockets changed" reached 17% of them (Dec 29 2026)
      const men: Pos[] = [];
      if (plan.reach && s.kind === "team" && d.qs && plan.kind !== "injury" && plan.kind !== "didhe") {
        const squad = (await rosterOf(d.qs, [s.name], `${start.slice(0, 4)}-${String((+start.slice(0, 4) + 1) % 100).padStart(2, "0")}`).catch((e) => { console.warn("no roster for a team question", String(e).slice(0, 200)); return [] as OnTeam[]; })).slice(0, 9); // by minutes: the ones a team's story is about
        const keys = !squad.length ? [] : (await d.qk("SELECT key FROM names WHERE kind = 'person' AND stats_id IN (SELECT value FROM json_each(?))", [JSON.stringify(squad.map((m) => m.id))])).map((x) => String(x.key));
        if (keys.length) { const have = new Set(all.map((p) => p.id)), theirs = await load(`${POS_SQL(d.visible)} AND pe.role = 'primary' AND p.centrality IN ('headline','segment') AND pe.entity IN (SELECT value FROM json_each(?)) AND p.said_at >= ? ORDER BY p.said_at DESC LIMIT 1500`, [JSON.stringify(keys), since]); for (const p of theirs) if (!have.has(p.id)) { have.add(p.id); const x = { ...p, score: p.score - 0.75 }; all.push(x); men.push(x); } } // a little under a take on the team itself
      }
      briefs.push(...all); // one person too: the best-scored takes can leave out his newest (sealed test, Dec 23 2026)
      if (plan.kind === "injury") {
        const hurt = s.kind === "team" && d.qs ? (await d.qs("SELECT p.name FROM injury_latest i JOIN players p ON p.player_id = i.player_id JOIN teams t ON t.espn_id = p.team_espn_id WHERE t.name = ? ORDER BY (i.status = 'Out') DESC, i.reported_at DESC LIMIT 6", [s.name])).map((r) => String(r.name)) : [];
        const who = hurt.length ? (await Promise.all(hurt.map((h) => resolveSubject(d.qk, h, "player")))).filter((x): x is Named => !!x) : [s];
        for (const [x, news] of await Promise.all(who.map(async (x) => [x, await recoveryNews(d, x, start, hurt.length ? 6 : 26)] as const))) for (const w of news) if (!used.has(w.seg)) { used.add(w.seg); wants.push({ ...w, why: `${x.name}, recovery` }); }
        add(pickPos(all.filter((p) => /injur|health/i.test(`${p.facet} ${p.summary}`)), 8, 2, used), "on the injury", 0);
        continue;
      }
      const scale = named.length > 1 && !s.staff ? 0.6 : 1, n = (k: number) => Math.max(2, Math.round(k * scale));
      if (plan.kind === "didhe") {
        if (person) { const own = all.filter((p) => p.role === "primary" && p.act === "genuine"), last = new Set<number>(); for (const p of own) if (last.size < 4) last.add(p.seg); add(own.filter((p, i) => last.has(p.seg) && own.findIndex((x) => x.seg === p.seg) === i), `${person}, newest on ${s.name}`, 3); for (const x of last) used.add(x); }
        add(pickPos(all, n(person ? 20 : 10), person ? 99 : 2, used), person ? `${person} on ${s.name}` : `on ${s.name}`, 1);
        if (!person) for (const c of changedMinds(all).slice(0, 6)) { for (const p of c) if (!used.has(p.seg)) { used.add(p.seg); add([p], `${cleanSpeaker(p.speaker)}, earliest and latest view`, 2); } }
        if (!person) {
          const views = viewsOverTime(all, iso(new Date(Date.parse(start) - 45 * DAY)));
          if (views.length) notes.push({ title: `Each person's first and latest view of ${s.name} this season, best trusted first. Many did not change: compare the two lines before you say someone did`, text: views.map(([a, b]) => `${cleanSpeaker(a.speaker)}: ${a.d}: ${a.summary} || ${b.d}: ${b.summary}`).join("\n") });
        }
        continue;
      }
      const st = plan.days ? [{ from: since, to: "9999" }] : stretches(start, now);
      st.forEach((b, i) => { const lastOne = i === st.length - 1; add(pickPos(all.filter((p) => p.d >= b.from && p.d < b.to), n(lastOne ? 12 : plan.kind === "checkin" || plan.kind === "catchup" ? 6 : 4), 2, used), lastOne ? "last two weeks" : `stretch from ${b.from}`, lastOne ? 1.5 : 0.5); });
      // the best counterpoint: rated voices who lean the other way from the majority of the last six weeks
      const d45 = iso(new Date(now.getTime() - 45 * DAY)), rec = all.filter((p) => p.d >= d45 && p.role === "primary"), pos = rec.filter((p) => p.polarity === "positive").length, neg = rec.filter((p) => p.polarity === "negative").length;
      const other = pos >= neg ? "negative" : "positive";
      add(pickPos(rec.filter((p) => p.polarity === other), 4, 1, used), "counterpoint", 1);
      // their own places: sharing the team's 30, a take on a player rarely won one (87 of about 680 turns gathered on the first real question, Dec 29 2026)
      if (men.length) add(pickPos(men.filter((p) => p.tier >= 2), n(10), 2, used), `on ${s.name} players`, 1);
    }
  })());

  // "What has Nate Duncan learned this year" (his question, Dec 26 2026): one person and no subject. Four searches found 30 passages, many of them small talk, and none of the times he said he was wrong.
  const own = plan.own && person && !named.length ? tick("own", (async () => {
    const from = plan.days ? since : before, who = `%${person.toLowerCase().replace(/[%_]/g, "")}%`, sql = `${POS_SQL(d.visible)} AND lower(p.speaker) LIKE ? AND p.said_at >= ? AND p.speech_act = 'genuine' AND pe.role = 'primary'`;
    const [big, may] = await Promise.all([load(`${sql} AND p.centrality IN ('headline','segment') ORDER BY (p.centrality = 'headline') DESC, p.said_at DESC LIMIT 2500`, [who, from]), load(`${sql} AND (${MOVED_SQL.map(() => "p.summary LIKE ?").join(" OR ")}) ORDER BY p.said_at DESC LIMIT 1500`, [who, from, ...MOVED_SQL.map((w) => `%${w}%`)])]);
    const moved = may.filter((p) => MOVED.test(p.summary) && !NOT_MOVED.test(p.summary) && !p.relayed);
    for (const [ps, n, why] of [[moved, 18, `${person} moved or was surprised`], [big, 14, `${person}'s bigger takes`]] as const) { const top = pickBriefs(fewEach(ps), used, n); for (const p of top) used.add(p.seg); add(top, why, 3); }
    briefs.push(...moved.map((p) => ({ ...p, score: p.score + 3 })), ...big);
  })()) : Promise.resolve();

  // Off-court talk, for a broad question: about him, and about his team, which a question on a player never looked up (Dec 27 2026: the Fears answer missed two reported stories the library had)
  const off = plan.offcourt && named.length && !leagueWide ? tick("off", (async () => {
    await perSubject;
    const from = iso(new Date(now.getTime() - 60 * DAY)), about = named.slice(0, 2), teams = d.qs && !about.some((s) => s.kind === "team") ? await teamsOfPlayers(d.qs, about.filter((s) => !s.staff).map((s) => s.name)) : [];
    const all: [Named, number][] = [...about.map((s): [Named, number] => [s, s.kind === "team" ? 10 : 7]), ...(await Promise.all(teams.slice(0, 2).map((t) => resolveSubject(d.qk, t, "team")))).filter((x): x is Named => !!x).map((s): [Named, number] => [s, 7])];
    for (const [s, n] of all) {
      const rows = await d.qk(`SELECT p.seg_id seg, p.text, substr(i.published_at,1,10) d FROM passages_fts JOIN passages p ON p.id = passages_fts.rowid JOIN segments sg ON sg.id = p.seg_id JOIN items i ON i.id = p.item_id WHERE passages_fts MATCH ? AND sg.kind != 'ad' AND ${d.visible} AND i.published_at >= ? ORDER BY i.published_at DESC LIMIT 1500`, [`(${await mentionMatch(s, plan.wide)}) AND ${OFF_FTS}`, from]);
      const names = s.kind === "team" ? [s.entity.endsWith("trail blazers") ? "blazers" : s.entity.split(" ").pop()!, ...(NICKS[s.entity] ? [NICKS[s.entity]] : [])] : [nameWords(s.entity).pop()!];
      // a turn already here for its basketball keeps its place and gains the label, so it is never dropped by the pick
      for (const x of pickOff(rows as any, names, n, d14)) { const w = wants.find((y) => y.seg === x.seg); if (w) { w.why = OFFCOURT; w.score = Math.max(w.score, x.score); w.quote = x.quote; } else { used.add(x.seg); byName.add(x.seg); wants.push({ seg: x.seg, quote: x.quote, why: OFFCOURT, score: x.score }); } }
    }
  })()) : Promise.resolve();

  // "the best players over the last few weeks": the games decide who is looked at, with who experts praise (his pick "Add box scores", Dec 29 2026). A ranking on one skill stays with the takes: a box score says little about defense.
  const lately: Promise<Lately | null> = plan.kind === "rank" && plan.days && plan.rank_by !== "worst" && (plan.rank_pool === "players" || !plan.rank_pool) && !ofTeam && !skillOf(plan) && d.qs
    ? formLately(d.qk, d.qs, `${start.slice(0, 4)}-${String((+start.slice(0, 4) + 1) % 100).padStart(2, "0")}`, since).catch((e) => { console.warn("no box scores for a list of the best lately", String(e).slice(0, 200)); return null; }) : Promise.resolve(null);
  const pool = leagueWide ? tick("pool", (async () => {
    const team = await roster, ids = new Map(team.map((x, i) => [x.id, i])), keys = !team.length ? [] : (await d.qk("SELECT key, stats_id id FROM names WHERE kind = 'person' AND stats_id IN (SELECT value FROM json_each(?))", [JSON.stringify([...ids.keys()])])).map((x) => ({ key: String(x.key), i: ids.get(Number(x.id)) ?? 99 })).sort((a, b) => a.i - b.i);
    const on = keys.length ? " AND pe.entity IN (SELECT value FROM json_each(?))" : "", who = keys.length ? [JSON.stringify(keys.map((k) => k.key))] : [];
    const from = plan.days || keys.length ? since : plan.kind === "catchup" ? iso(new Date(now.getTime() - 30 * DAY)) : iso(new Date(now.getTime() - 60 * DAY));
    const rp = plan.rank_pool, facet = rp === "contracts" ? "p.facet LIKE '%contract%'" : rp === "injuries" ? "p.facet LIKE '%injur%'" : keys.length ? "1" : rp === "rookies" ? "(p.facet LIKE '%award%' OR p.facet LIKE '%rookie%' OR p.facet = 'player_eval')" : plan.kind === "rank" ? "(p.facet LIKE '%award%' OR p.facet LIKE '%eval%' OR p.facet LIKE '%rank%' OR p.facet LIKE '%outlook%' OR p.facet LIKE '%value%')" : "p.centrality IN ('headline','segment')", skill = skillOf(plan);
    let rows = await load(`${POS_SQL(d.visible)} AND pe.role = 'primary' AND p.said_at >= ? AND ${skill && rp !== "rookies" ? `(${skill.like.map((l) => `p.facet || ' ' || p.summary LIKE '%${l}%'`).join(" OR ")})` : facet}${on} ORDER BY (p.centrality = 'headline') DESC, p.said_at DESC LIMIT 9000`, [from, ...who]);
    for (const p of rows) p.entity = fold(p.entity);
    const teams = new Set(TEAMS_FULL.map((t) => t.toLowerCase()));
    if (plan.kind === "rank" && rp !== "teams" && rp !== "topics") rows = rows.filter((p) => !teams.has(p.entity));
    if (rp === "teams") rows = rows.filter((p) => teams.has(p.entity));
    if (rp === "rookies" && d.qs) { const season = `${start.slice(0, 4)}-${String((+start.slice(0, 4) + 1) % 100).padStart(2, "0")}`; const vets = new Set((await d.qs("SELECT DISTINCT lower(p.name) n FROM players p JOIN stat_latest l ON l.entity_id = p.player_id AND l.entity_kind = 'player' AND l.source = 'pbpstats' AND l.season < ?", [season])).map((r) => fold(r.n))); rows = rows.filter((p) => !vets.has(p.entity) && (/rookie/i.test(p.facet + p.summary + p.quote) || rows.some((x) => x.entity === p.entity && /rookie/i.test(x.summary)))); }
    const onSkill = skill ? rows.filter((p) => skill.say.test(`${p.facet} ${p.summary}`)) : [], bySkill = new Set(onSkill.map((p) => p.entity)).size >= 6; // too few takes on it: rank on everything, as before
    if (bySkill) rows = onSkill;
    else if (skill && rp !== "rookies") rows = (await load(`${POS_SQL(d.visible)} AND pe.role = 'primary' AND p.said_at >= ? AND ${facet}${on} ORDER BY (p.centrality = 'headline') DESC, p.said_at DESC LIMIT 9000`, [from, ...who])).map((p) => ({ ...p, entity: fold(p.entity) })).filter((p) => !teams.has(p.entity));
    const g = new Map<string, { e: string; eps: Set<number>; sp: Set<string>; pos: Set<string>; neg: Set<string>; rated: Set<string>; ps: Pos[]; s: number }>();
    const want = plan.rank_by === "worst" ? "negative" : "positive";
    for (const p of rows) {
      const x = g.get(p.entity) ?? { e: p.entity, eps: new Set(), sp: new Set(), pos: new Set(), neg: new Set(), rated: new Set(), ps: [], s: 0 }; g.set(p.entity, x);
      x.eps.add(p.item); x.sp.add(p.speaker); x.ps.push(p); if (p.polarity === "positive") x.pos.add(p.speaker); if (p.polarity === "negative") x.neg.add(p.speaker); if (p.tier >= 2) x.rated.add(cleanSpeaker(p.speaker)!);
    }
    for (const x of g.values()) x.s = plan.kind === "rank" && rp !== "injuries" ? [...(want === "positive" ? x.pos : x.neg)].reduce((a, sp) => a + 1 + tierOf(R, sp, plan.topic).tier, 0) - 0.5 * (want === "positive" ? x.neg : x.pos).size : x.eps.size + 2 * x.rated.size;
    let top = [...g.values()].sort((a, b) => b.s - a.s).slice(0, plan.kind === "rank" ? 24 : 16);
    // praise finds pleasant surprises, not the best players, so a best-players list always covers the league leaders first
    if (keys.length) { const lead = keys.slice(0, 10).map((k) => g.get(fold(k.key))).filter((x) => x != null); top = [...lead, ...top.filter((x) => !lead.includes(x))]; } // whoever plays the most is always looked at, praised or not
    else if (plan.kind === "rank" && want === "positive" && (rp === "players" || !rp) && !bySkill) {
      const form = await lately, said = (l: { name: string }[]) => l.map((r) => g.get(nameWords(fold(r.name)).join(" "))).filter((x) => x != null);
      // with a window: the eight best by their games, four risers, then the season's leaders and who is praised. Without one, the season's leaders as before
      const lead = [...new Set([...(form ? [...said(form.best).slice(0, 8), ...said(form.risers).slice(0, 4)] : []), ...said(await epm(d).catch(() => [])).slice(0, form ? 8 : 14)])];
      top = [...lead, ...top.filter((x) => !lead.includes(x))].slice(0, 24);
    }
    const name = (e: string) => e.replace(/\b[a-z]/g, (c) => c.toUpperCase());
    notes.push({ title: `Who the library talks about since ${from}`, text: top.map((x) => `${name(x.e)}: ${x.eps.size} episodes; ${x.pos.size} speakers positive, ${x.neg.size} negative${x.rated.size ? `; rated voices: ${[...x.rated].slice(0, 6).join(", ")}` : ""}`).join("\n") });
    top.slice(0, 20).forEach((x, i) => { const lean = plan.kind === "rank" && rp !== "injuries" ? x.ps.filter((p) => p.polarity === want) : x.ps; const got = pickPos(lean.length ? lean : x.ps, i < 14 ? 2 : 1, 1, used); add(got, name(x.e), 3 - i * 0.1); if (bySkill) { const newest = x.ps.filter((p) => p.tier >= 2 && !used.has(p.seg)).sort((a, b) => b.d.localeCompare(a.d))[0]; if (newest && !got.some((p) => p.d >= newest.d)) { used.add(newest.seg); add([newest], `${name(x.e)}, newest`, 3.5 - i * 0.1); } } const opp = pickPos(x.ps.filter((p) => p.polarity !== want && p.tier >= 2), i < 8 && plan.kind === "rank" ? 1 : 0, 1, used); add(opp, `${name(x.e)}, other side`); });
  })()) : Promise.resolve();

  // Every one-line note in the library that uses the question's own subject words (Dec 25 2026). Before this, a take was found only through a player or team, or as one of forty search hits:
  // a question on zone defense, the apron or a general manager never reached most of what was said. Coaches and executives are matched by last name too, since a take on them is often filed under the team.
  const topical = plan.deep && (plan.terms?.length || plan.staff?.length || (plan.byPlayer && plan.players.length) || plan.change) ? tick("topic", (async () => {
    await perSubject; await pool; // they pick first, so this only adds what they left out
    let terms = [...new Set((plan.terms ?? []).map((t) => (t.length > 6 ? t.replace(/(?:ing|s)$/, "") : t)))]; const people = named.filter((s) => s.staff).flatMap((s) => [nameWords(s.entity).pop()!, ...(plan.wide ? heardAs([s.name, ...s.entities]).filter((x) => x.length > 4) : [])]), like = (n: number) => Array(n).fill("lower(p.summary) LIKE ?").join(" OR "), ents = named.flatMap((s) => s.entities);
    // "zone" next to "defense" and "spacing": the common words buried the rare one that the question is about (8 of 21 zone takes found). A word far more common than the rarest one is dropped.
    if (terms.length > 1) {
      const [c] = await d.qk(`SELECT ${terms.map((_, i) => `SUM(lower(p.summary) LIKE ?) c${i}`).join(", ")} FROM positions p WHERE p.variant = 'main' AND p.said_at >= ?${ents.length ? " AND p.id IN (SELECT position_id FROM position_entities WHERE entity IN (SELECT value FROM json_each(?)))" : ""}`, [...terms.map((t) => `%${t}%`), since, ...(ents.length ? [JSON.stringify(ents)] : [])]);
      const n = terms.map((_, i) => Number(c?.[`c${i}`] ?? 0)), low = Math.max(15, Math.min(...n.filter((x) => x > 0), Infinity)); if (Number.isFinite(low)) terms = terms.filter((_, i) => n[i] <= low * 8);
    }
    if (plan.wide) terms = [...new Set(terms.flatMap(forms))];
    const conds = [...(terms.length ? [`((${like(terms.length)})${ents.length ? " AND p.id IN (SELECT position_id FROM position_entities WHERE entity IN (SELECT value FROM json_each(?)))" : ""})`] : []), ...(people.length ? [`(${like(people.length)})`] : [])];
    const rows = !conds.length ? [] : await load(`${POS_SQL(d.visible)} AND p.said_at >= ? AND (${conds.join(" OR ")}) ORDER BY p.said_at DESC LIMIT 3000`, [since, ...terms.map((t) => `%${t}%`), ...(terms.length && ents.length ? [JSON.stringify(ents)] : []), ...people.map((t) => `%${t}%`)]);
    const word = [...terms, ...people].map((t) => new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i")), hits = rows.map((p) => ({ ...p, n: word.filter((re) => re.test(p.summary)).length })).filter((p) => p.n).map((p) => ({ ...p, score: p.score + p.n }));
    const best = pickBriefs(hits, used, 24); for (const p of best) used.add(p.seg);
    add(best, "on the question's subject", 1); briefs.push(...hits.map((p) => ({ ...p, score: p.score + 3 }))); for (const p of hits) onTopic.add(p.seg);
    // Plenty of good talk never became a one-line note: 7 of 12 key passages on JJ Redick had none. So the spoken words are searched as well, by the coach's name and by the subject words said about whoever is asked about.
    const noted = new Set([...hits, ...briefs].map((p) => p.seg)), said = async (match: string, find: RegExp[], n: number, why: string, from = since, about = false, direct?: RegExp) => {
      const got = new Map<number, Pos>(), hot = new Set<number>();
      for (const r of await d.qk(`SELECT p.seg_id seg, p.item_id item, p.text, sg.speaker, substr(i.published_at,1,10) d FROM passages_fts JOIN passages p ON p.id = passages_fts.rowid JOIN segments sg ON sg.id = p.seg_id JOIN items i ON i.id = p.item_id WHERE passages_fts MATCH ? AND sg.kind != 'ad' AND ${d.visible} AND i.published_at >= ? ORDER BY passages_fts.rank LIMIT 500`, [match, from])) {
        const text = String(r.text).replace(/\s+/g, " "), ss = text.split(/(?<=[.!?])\s+/), hit = direct ? ss.findIndex((x) => direct.test(fold(x))) : -1, at = hit >= 0 ? hit : ss.findIndex((x) => find.some((re) => re.test(fold(x)))); if (at < 0 || text.length < 200 || noted.has(r.seg)) continue;
        const t = tierOf(R, r.speaker, plan.topic).tier, times = ss.filter((x) => find.some((re) => re.test(fold(x)))).length, score = t * 1.5 + Math.min(times, 4) * 0.8 + Math.min(text.length, 1200) / 400 + (hit >= 0 ? 6 : 0); if (hit >= 0) hot.add(r.seg);
        if ((got.get(r.seg)?.score ?? -1) < score) got.set(r.seg, { seg: r.seg, item: r.item, speaker: r.speaker, d: r.d, quote: ss[at].slice(0, 200), summary: ss.slice(at, at + 3).join(" ").slice(0, 260), role: "primary", relayed: null, tier: t, score } as Pos);
      }
      const all = [...got.values()], top = pickBriefs(all, used, n); for (const p of top) used.add(p.seg); add(top.filter((p) => !hot.has(p.seg)), why, 1.5); add(top.filter((p) => hot.has(p.seg)), DIRECT, 1.5); briefs.push(...all.map((p) => ({ ...p, score: p.score + 3 })));
      if (about) for (const p of all) byName.add(p.seg);
    };
    const words = (xs: string[]) => xs.map((x) => new RegExp(`\\b${fold(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)), fts = (t: string) => `"${fold(t).replace(/[^a-z0-9' ]+/g, " ").trim()}" *`;
    for (const s of named.filter((x) => x.staff)) await said(await mentionMatch(s, plan.wide), words([nameWords(s.entity).pop()!, ...(plan.wide ? heardAs([s.name, ...s.entities]) : [])]), 20, `said about ${s.name}`, plan.wide ? iso(new Date(Date.parse(since) - 45 * DAY)) : since, plan.wide); // a coach's habits were often laid out in the September previews
    for (const s of few) await said(await mentionMatch(s, plan.wide), words([nameWords(s.entity).pop()!, ...heardAs([s.name, ...s.entities])]), 16, `said about ${s.name}`, since, true);
    if (plan.change && named.length) { // what was said about the change itself, from September on: the player and the team together, next to a word that compares
      const either = async (xs: Named[]) => (await Promise.all(xs.map((s) => mentionMatch(s, true)))).join(" OR "), who = [movers, sides].filter((x) => x.length), all = (await Promise.all((who.length ? who : [named]).map(either))).map((x) => `(${x})`).join(" AND ");
      // the comparing word has to sit close to the name in one sentence, or any long talk that says "last year" somewhere gets in
      const said1 = [...new Set((movers.length ? movers : named).flatMap((s) => (s.kind === "team" ? [s.entity.split(" ").pop()!] : [...nameWords(s.entity), ...heardAs([s.name, ...s.entities])])))].filter((x) => x.length > 3).map((x) => fold(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), cw = !movers.length ? "last year|last season|year ago|year over year" : "without|better|worse|last year|last season|leaving|left|lose|loses|losing|lost|gone|replac\\w*|used to|departure";
      const near = [new RegExp(`\\b(?:${cw})\\b.{0,60}\\b(?:${said1})\\b|\\b(?:${said1})\\b.{0,60}\\b(?:${cw})\\b`)];
      await said(`${all} AND ("without" OR "last year" OR "last season" OR "better" OR "worse" OR "leaving" OR "lose" OR "losing" OR "lost" OR "gone" OR "replace" OR "replaced" OR "replacing" OR "used to")`, near, 14, "before and after", before, true, movers.length ? new RegExp(`\\b(?:without|lose|loses|losing|lost|loss of|leaving|last year|last season)\\b.{0,30}\\b(?:${said1})\\b|\\b(?:${said1})\\b.{0,30}\\b(?:leaving|gone|left|last year|last season)\\b|\\b(?:better|worse)\\b.{0,90}\\b(?:with|without)\\b.{0,20}\\b(?:${said1})\\b`) : near[0]);
    }
    if (terms.length) { const who = (await Promise.all(named.map((s) => mentionMatch(s, plan.wide)))).join(" OR "); await said(`(${terms.map(fts).join(" OR ")})${who ? ` AND (${who})` : ""}`, words(terms), 14, "said on the question's subject"); }
  })()) : Promise.resolve();

  const stats = tick("stats", statNotes(plan, named, leagueWide, d, notes, roster, lately));
  const [, subjects] = await Promise.all([quickOnes, counts, perSubject, pool, stats, topical, own, off]);

  // The second round: the first searches were written before anything was read. It is written while the first search is still being ranked by the slow model (2 s, at times 8): what it reads is one line of each of the 60 best finds, and those ten hits are the only ones it may miss
  const second = d.more ? (async () => {
    const byScore = [...wants, ...found.flatMap((hits, qi) => hits.filter((h) => !wants.some((x) => x.seg === h.seg)).map((h, i) => ({ seg: h.seg, quote: h.quote, why: `search: ${plan.queries[qi]}`, score: 5.5 - i * 0.35 })))].sort((a, b) => b.score - a.score);
    const sum = new Map(briefs.map((p) => [p.seg, `${cleanSpeaker(p.speaker)}, ${p.d}: ${p.summary}`])), lines = byScore.map((w) => sum.get(w.seg) ?? (w.quote && w.why.startsWith("search") ? `(found by search) ${w.quote}` : "")).filter(Boolean);
    const m = await tick("more", d.more!([...new Set(lines)]).catch(() => ({ queries: [] as string[], usd: 0 })));
    return { m, hits: m.queries.length ? await tick("search2", Promise.all(m.queries.map((q) => d.search(q, { since, speaker: person, strong: false }).catch(() => [])))) : [] };
  })() : null;
  await searches;
  found.forEach((hits, qi) => hits.forEach((h, i) => { const w = wants.find((x) => x.seg === h.seg); if (w) w.score += 2; else { used.add(h.seg); wants.push({ seg: h.seg, quote: h.quote, why: `search: ${plan.queries[qi]}`, score: 5.5 - i * 0.35 }); } }));

  let more: AnswerPack["more"];
  if (second) {
    const { m, hits: again } = await second; let added = 0;
    again.forEach((hits, qi) => hits.forEach((h, i) => { const w = wants.find((x) => x.seg === h.seg); if (w) w.score += 2; else { added++; used.add(h.seg); wants.push({ seg: h.seg, quote: h.quote, why: `search: ${m.queries[qi]}`, score: 6 - i * 0.35 }); } })); // a little over the first round's: these were asked for by name
    more = { ...m, added };
  }

  const passages = await tick("text", passagesFor(d, wants, R, plan, since, byName));
  passages.sort((a, b) => b.score - a.score);
  let chars = 0, dropped = 0; const kept: Passage[] = [], dropped_segs: number[] = [];
  for (const p of passages) { const c = p.text.length + (p.before?.length ?? 0) + 160; if (chars + c > PACK_CHARS) { dropped++; dropped_segs.push(p.seg); continue; } chars += c; kept.push(p); }
  kept.sort((a, b) => a.date.localeCompare(b.date) || a.item - b.item || a.idx - b.idx);
  // raw speech rarely names who it is about: put the stored summary next to it (Dec 22: most mistakes left were the writer pinning a line on the wrong player)
  const short = await tick("short", inShort(d, kept.map((p) => p.seg))).catch(() => new Map<number, string>());
  for (const p of kept) { const x = short.get(p.seg); if (x) { p.short = x; chars += x.length + 24; } }
  // everything else said, one line each: what the ten best passages leave out is mostly here (round 2: 7 of 7 must-know points missed on a "who changed their mind" question)
  const have = new Set(kept.map((p) => p.seg)), most = plan.kind === "injury" ? 0 : plan.deep ? (plan.wide ? 260 : 200) : plan.kind === "didhe" ? 140 : plan.kind === "why" ? 120 : 80, about = pickBriefs(briefs.filter((p) => byName.has(p.seg)), have, 100), // talk about the very person asked about never loses its place to general talk about the team
    first = [...about, ...pickBriefs(briefs.filter((p) => onTopic.has(p.seg)), new Set([...have, ...about.map((p) => p.seg)]), Math.min(most, 140))], brief = [...first, ...pickBriefs(briefs, new Set([...have, ...first.map((p) => p.seg)]), most - first.length)], lines = await tick("briefs", passagesFor(d, brief.map((p) => ({ seg: p.seg, quote: p.quote, why: "one line", score: 0, relayed: p.relayed })), R, plan, since, byName)).catch(() => [] as Passage[]);
  for (const x of lines.sort((a, b) => a.date.localeCompare(b.date) || a.item - b.item || a.idx - b.idx)) { const p = brief.find((y) => y.seg === x.seg)!; kept.push({ ...x, text: p.quote, before: null, gist: p.summary }); chars += p.summary.length + 90; }
  for (const p of kept) if (p.date < start) p.early = true; // an October pick or preview is not a finding
  return { plan, built: now.toISOString(), season_start: start, subjects, passages: kept, notes, chars, dropped, dropped_segs, ms, ...(more ? { more } : {}) };
}

/** What each passage says and who it is about, from the extracted positions: at most four per passage, the main ones first. */
export async function inShort(d: Pick<Deps, "qk">, segs: number[]): Promise<Map<number, string>> {
  const rows = segs.length ? await d.qk(`SELECT q.segment_id seg, ${saidSummary("po")} s, (SELECT group_concat(e.entity, ', ') FROM position_entities e WHERE e.position_id = po.id AND e.role = 'primary') e FROM position_quotes q JOIN positions po ON po.id = q.position_id WHERE q.role = 'thesis' AND po.status != 'held' AND po.variant = 'main' AND q.segment_id IN (SELECT value FROM json_each(?)) GROUP BY q.segment_id, po.id ORDER BY q.segment_id, CASE po.centrality WHEN 'headline' THEN 0 WHEN 'segment' THEN 1 ELSE 2 END, po.id`, [JSON.stringify(segs)]) : [];
  const by = new Map<number, string[]>();
  for (const r of rows) { const a = by.get(Number(r.seg)) ?? []; if (a.length < 4) a.push(`${r.s}${r.e ? ` (about ${r.e})` : ""}`); by.set(Number(r.seg), a); }
  return new Map([...by].map(([k, a]) => [k, a.join(" | ")]));
}

/** One take per turn, the same share from each half-month so a loud week can't crowd out the rest, the best rated voices first. */
export function pickBriefs<T extends { seg: number; d: string; score: number; role: string }>(all: T[], have: Set<number>, n: number): T[] {
  const by = new Map<string, T[]>(), seen = new Set(have), out: T[] = [];
  for (const p of [...all].sort((a, b) => b.score - a.score)) { if (p.role === "context" || seen.has(p.seg)) continue; seen.add(p.seg); const k = `${p.d.slice(0, 7)}${+p.d.slice(8, 10) > 15}`; by.set(k, [...(by.get(k) ?? []), p]); }
  const groups = [...by.values()].sort((a, b) => b[0].d.localeCompare(a[0].d));
  for (let i = 0; out.length < n && groups.some((g) => g[i]); i++) for (const g of groups) if (g[i] && out.length < n) out.push(g[i]);
  return out;
}

/** A summary that says the speaker himself moved, was wrong or was caught out: "admits he was wrong", "than he expected". Not "is expected to return", and not a view that merely differs from others. */
export const MOVED = /\badmits?\b|\bwas wrong\b|\bchanged? (?:his|her|their) (?:mind|view|opinion)|\bunder-?estimat|\bover-?estimat|\b(?:is|was) (?:\w+ )?(?:surprised|shocked|stunned)\b|\b(?:he|she|had|having) (?:had )?expected |\b(?:had|having) thought |\bthan (?:he|she) (?:had |would have )?(?:expected|thought)|\bmore convinced\b|\b(?:has|have) come around\b|\bdoubted\b|\b(?:was|been) (?:very )?skeptical\b|\bno longer (?:thinks|believes|sees)\b|\bused to (?:think|believe|doubt)\b/i;
const NOT_MOVED = /\b(?:not|isn't|wasn't|un)\s?surprised\b|\bwould (?:not )?be (?:\w+ )?(?:surprised|shocked)\b/i;
const MOVED_SQL = ["admit", "was wrong", "chang", "underestimat", "overestimat", "surprised", "shocked", "stunned", "expected", "thought", "more convinced", "come around", "no longer", "used to", "doubted", "skeptical"];
/** At most two takes on one player or team, so a favorite subject can't fill the list. */
const fewEach = (ps: Pos[], n = 2) => { const c = new Map<string, number>(); return [...ps].sort((a, b) => b.score - a.score).filter((p) => { const k = c.get(p.entity) ?? 0; c.set(p.entity, k + 1); return k < n; }); };

/** Speakers whose first and latest firm views lean opposite ways, as [first, latest] pairs, best rated first. */
export function changedMinds(all: Pos[]): [Pos, Pos][] {
  const by = new Map<string, Pos[]>();
  for (const p of all) if (p.role === "primary" && p.basis === "firm" && p.act === "genuine" && (p.polarity === "positive" || p.polarity === "negative")) by.set(p.speaker, [...(by.get(p.speaker) ?? []), p]);
  const out: [Pos, Pos][] = [];
  for (const xs of by.values()) { xs.sort((a, b) => a.d.localeCompare(b.d)); const f = xs[0], l = xs[xs.length - 1]; if (xs.length >= 2 && f.polarity !== l.polarity && Date.parse(l.d) - Date.parse(f.d) >= 10 * DAY) out.push([f, l]); }
  return out.sort((a, b) => b[1].tier - a[1].tier);
}

/** First and latest own view of each person since a date, at least two weeks apart, whatever way they lean: a doubter who softened never flips from negative to positive in the index. */
export function viewsOverTime(all: Pos[], from: string, n = 14): [Pos, Pos][] {
  const by = new Map<string, Pos[]>();
  for (const p of all) if (p.role === "primary" && p.act === "genuine" && p.d >= from && personKey(p.speaker)) { const k = personKey(p.speaker); by.set(k, [...(by.get(k) ?? []), p]); }
  const out: [Pos, Pos][] = [], heavy = (p: Pos) => (p.centrality === "headline" ? 2 : p.centrality === "segment" ? 1 : 0);
  for (const xs of by.values()) {
    const days = [...new Set(xs.map((p) => p.d))].sort(), a = days[0], b = days[days.length - 1]; if (Date.parse(b) - Date.parse(a) < 14 * DAY) continue;
    const main = (d: string) => xs.filter((p) => p.d === d).sort((x, y) => heavy(y) - heavy(x) || y.score - x.score)[0]; // the widest view of that day, not a side remark
    out.push([main(a), main(b)]);
  }
  return out.sort((x, y) => y[1].tier - x[1].tier || by.get(personKey(y[1].speaker))!.length - by.get(personKey(x[1].speaker))!.length).slice(0, n);
}

/** The library's dates are UTC and the reader's are Eastern: an episode posted after 7 PM looked like it came from tomorrow. */
const todayET = (now: Date) => now.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
async function passagesFor(d: Deps, wants: Want[], R: Ratings, plan: Plan, since: string, early = new Set<number>()): Promise<Passage[]> {
  if (!wants.length) return [];
  const by = new Map<number, any>();
  for (let i = 0; i < wants.length; i += 80) for (const r of await d.qk(`SELECT sg.id, sg.item_id, sg.idx, sg.text, sg.speaker, sg.probably, sg.start_s, i.title, i.url, substr(i.published_at,1,10) d, s.name show,
      (SELECT COALESCE(x.speaker,'Unknown') || ': ' || substr(x.text, -400) FROM segments x WHERE x.item_id = sg.item_id AND x.idx < sg.idx AND x.kind != 'ad' ORDER BY x.idx DESC LIMIT 1) prev
      FROM segments sg JOIN items i ON i.id = sg.item_id JOIN sources s ON s.id = i.source_id WHERE sg.id IN (SELECT value FROM json_each(?)) AND ${d.visible}`, [JSON.stringify(wants.slice(i, i + 80).map((w) => w.seg))])) by.set(r.id, r);
  const wide = plan.kind === "didhe", ask = wide || plan.kind === "injury", out: Passage[] = [];
  for (const w of wants) {
    const r = by.get(w.seg); if (!r || (r.d < since && !early.has(w.seg))) continue; // meaning search can bring back last season
    const t = tierOf(R, r.speaker, plan.topic), day = todayET(d.now ?? new Date()), text = sentWindow(String(r.text), w.quote ?? "", wide ? 3600 : 2400, wide ? 1600 : 1000);
    out.push({ seg: r.id, item: r.item_id, idx: r.idx, speaker: cleanSpeaker(r.speaker), show: cleanShow(r.show), episode: r.title, date: r.d > day ? day : r.d, link: sourceLink(r.url, r.start_s), text,
      before: r.prev && (ask || r.text.length < 500) ? r.prev : null, tier: t.tier, rated: t.label, why: w.why, probably: !!r.probably, relayed: w.relayed ?? null, score: w.score });
  }
  return out;
}

/** The league's best by EPM with regular minutes, the same rule as Best players on the Stats tab: the source also rates a man who has played 52 (Leonard stood eighth, Dec 29 2026). */
export const epm = async (d: Pick<Deps, "qs">): Promise<any[]> => {
  if (!d.qs) return [];
  const [rows, played] = await Promise.all([
    d.qs("SELECT l.entity_id pid, p.name, t.abbr, json_extract(l.vals,'$.tot') v FROM stat_latest l JOIN players p ON p.player_id = l.entity_id LEFT JOIN teams t ON t.espn_id = p.team_espn_id WHERE l.source = 'dunksandthrees' AND l.dataset = 'epm' AND l.entity_kind = 'player' AND l.season = (SELECT MAX(season) FROM stat_latest WHERE source = 'dunksandthrees') AND json_extract(l.vals,'$.p_mp_48') >= 20 ORDER BY v DESC LIMIT 60"),
    d.qs("SELECT entity_id pid, json_extract(vals,'$.Minutes') min, json_extract(vals,'$.GamesPlayed') gp FROM stat_latest WHERE source = 'pbpstats' AND dataset = 'totals' AND phase = 'regular' AND split = 'player' AND entity_kind = 'player' AND season = (SELECT MAX(season) FROM stat_latest WHERE source = 'dunksandthrees')"),
  ]);
  const floor = regularMinutes(played.map((r) => Number(r.gp) || 0)), min = new Map(played.map((r) => [r.pid, Number(r.min) || 0]));
  return rows.filter((r) => !played.length || (min.get(r.pid) ?? 0) >= floor).slice(0, 25);
};
const ROTATION_HURT = `SELECT p.name, t.abbr, i.status, i.short_comment c, i.reported_at ra, substr(i.last_seen,1,10) d FROM injury_latest i JOIN players p ON p.player_id = i.player_id LEFT JOIN teams t ON t.espn_id = p.team_espn_id
  JOIN stat_latest l ON l.entity_id = p.player_id AND l.source = 'dunksandthrees' AND l.dataset = 'epm' AND l.entity_kind = 'player' AND l.season = (SELECT MAX(season) FROM stat_latest WHERE source = 'dunksandthrees')
  WHERE json_extract(l.vals,'$.p_mp_48') >= 18 ORDER BY json_extract(l.vals,'$.tot') DESC LIMIT 60`;
const TEAM_TOTALS = "SELECT t.name, l.vals, s.source_as_of d FROM stat_latest l JOIN teams t ON t.team_id = l.entity_id LEFT JOIN snapshots s ON s.snapshot_id = l.snapshot_id WHERE l.source = 'pbpstats' AND l.dataset = 'team_totals' AND l.phase = 'regular' AND l.split = 'team' AND l.entity_kind = 'team' AND l.season = (SELECT MAX(season) FROM stat_latest WHERE source = 'pbpstats' AND dataset = 'team_totals')";
/** Where every team stands today. Without it a team ranking leaned on takes a month old (sealed test, Dec 23 2026). */
export function teamTable(rows: { name: string; vals: string; d?: string | null }[]): { title: string; text: string } | null {
  const all = rows.map((r) => { const v = JSON.parse(r.vals), off = (100 * v.Points) / v.OffPoss, def = (100 * v.OpponentPoints) / v.DefPoss; return { name: r.name, off, def, net: off - def }; }).filter((x) => Number.isFinite(x.net));
  if (all.length < 25) return null;
  const list = (k: "off" | "def" | "net", up: boolean) => [...all].sort((a, b) => (up ? b[k] - a[k] : a[k] - b[k])).map((x, i) => `${i + 1}. ${x.name} ${k === "net" && x[k] > 0 ? "+" : ""}${x[k].toFixed(1)}`).join("; ");
  return { title: `Every team this season, points per 100 possessions (PBPStats${rows[0].d ? `, as of ${rows[0].d}` : ""}). These are current: an older take about a team's rank is history`, text: `Defense, points allowed, best first: ${list("def", false)}\nOffense, points scored, best first: ${list("off", true)}\nPoint margin, best first: ${list("net", true)}` };
}
/** The injury news of the last days, best players first. "What did I miss" left out a star's surgery and another's new injury (sealed test, Dec 23 2026). */
export function hurtLately(rows: { name: string; abbr: string; status: string; c: string | null; ra: string | null }[], now: Date, days: number): { title: string; text: string } | null {
  const from = iso(new Date(now.getTime() - days * DAY)), out = rows.filter((r) => r.status === "Out" && r.ra && String(r.ra).slice(0, 10) >= from && !/\b(?:out|ruled out) for \w+day's game/i.test(r.c ?? "")).slice(0, 12); // one missed game is not news
  return out.length ? { title: `Injury news on regular players since ${from}, best players first (ESPN). A long absence for a star belongs in any catch-up. A line may name a game already played: write it as missed`, text: out.map((r) => `${r.name} (${r.abbr}): ${injuryLine(String(r.c ?? "").slice(0, 200), now, r.ra)}`).join("\n") } : null;
}
/** Which end is good. Without it "#23" in turnovers can read as few or as many. */
export const TEAM_RANKS = ". Each number comes with its rank among the 30 teams, and #1 is always the best: fewest turnovers, most turnovers forced, lowest opponent shooting. For pace, #1 is the fastest";
/** ESPN lists a man who was just traded as day-to-day (Davis, Dec 29 2026), and an answer then called him hurt. */
const TRADED = "not hurt. ESPN lists him only because he was just traded, so he may miss a game until the deal is done. Never call him injured or day-to-day";
async function statNotes(plan: Plan, named: Named[], leagueWide: boolean, d: Deps, notes: AnswerPack["notes"], roster: Promise<OnTeam[]>, lately: Promise<Lately | null> = Promise.resolve(null)): Promise<void> {
  const trim = (o: any) => JSON.stringify(o, (k, v) => (k === "url" || k === "chart" ? undefined : v)).replace(/[{}"[\]]/g, " ").replace(/\s+/g, " ").slice(0, 5000);
  if (!leagueWide) for (const s of named.filter((x) => !x.staff).slice(0, plan.fresh ? 7 : 3)) { try { const r = await d.stats(s.kind === "team" ? { team: s.name } : { player: s.name }); if (r && !r.error) notes.push({ title: `Stats for ${s.name}${s.kind === "team" ? TEAM_RANKS : ""}`, text: plainRanks(trim(r)) }); } catch { /* stats are optional */ } }
  if (!d.qs) return;
  try {
    const team = await roster;
    if (team.length) notes.push({ title: "Everyone on the team today, most minutes first. A list of its players now holds only these. EPM is one all-in-one model, context only", text: team.map((x) => `${x.name} (${x.team}): ${x.games ? `${x.games} games, ${Math.round(x.min / x.games)} minutes a game${x.poss ? `, ${Math.round((75 * x.pts) / x.poss)} points per 75 possessions` : ""}${x.epm == null ? "" : `, EPM ${x.epm > 0 ? "+" : ""}${x.epm.toFixed(1)}`}` : "has not played this season"}`).join("\n") });
    const form = await lately; if (form) notes.push(...formNotes(form));
    if (!team.length && leagueWide && plan.rank_pool !== "contracts" && plan.rank_pool !== "rookies" && plan.rank_pool !== "topics") {
      const ep = await epm(d);
      if (ep.length) notes.push({ title: "EPM leaders (Dunks & Threes, one all-in-one model, context only)", text: ep.map((r, i) => `${i + 1}. ${r.name} (${r.abbr}) ${r.v > 0 ? "+" : ""}${Math.round(r.v)}`).join("; ") });
    }
    if (!team.length && leagueWide && (plan.rank_pool === "players" || plan.rank_pool === "rookies")) { // a December 10 take on a player hurt December 20 is out of date
      const out = await d.qs(ROTATION_HURT);
      if (out.length) notes.push({ title: `Regular players on the ESPN injury report, ${out[0].d}. Anyone here you write about: say so. A line may name a game already played: write it as missed, never as the next game`, text: out.map((r) => `${r.name} (${r.abbr}) ${r.status}: ${injuryLine(String(r.c ?? "").slice(0, 200), d.now ?? new Date(), r.ra)}`).join("\n") });
    }
    if (leagueWide && plan.rank_pool === "teams") { const t = teamTable(await d.qs(TEAM_TOTALS).catch(() => [])); if (t) notes.push(t); }
    if (leagueWide && plan.kind === "catchup" && plan.rank_pool !== "injuries") { const t = hurtLately(await d.qs(ROTATION_HURT).catch(() => []), d.now ?? new Date(), plan.days || 14); if (t) notes.push(t); }
    const teams = named.filter((s) => s.kind === "team").map((s) => s.name);
    // is he hurt right now? An answer that misses that is out of date (his worst kind of bad answer)
    const ps = named.filter((s) => s.kind === "player" && !s.staff).map((s) => fold(s.name));
    if (ps.length) {
      const hurt = (await d.qs("SELECT p.player_id id, p.name, i.status, i.short_comment c, i.long_comment lc, i.reported_at ra, substr(i.last_seen,1,10) d FROM injury_latest i JOIN players p ON p.player_id = i.player_id")).filter((r) => ps.includes(fold(r.name)));
      const clear = named.filter((s) => s.kind === "player" && !s.staff && !hurt.some((r) => fold(r.name) === fold(s.name))).map((s) => s.name); // with Green listed and Davis not, nothing said Davis was healthy, and the answer had him day-to-day
      notes.push({ title: "ESPN injury report on the players asked about. A line may name a game already played: write it as missed, never as the next game", text: hurt.length ? hurt.map((r) => onlyTraded(r.c, r.lc) ? `${r.name}: ${TRADED}` : `${r.name}: ${r.status}, ${!whatHurts(r.c) && hurtIs(r.c, r.lc) ? `${hurtIs(r.c, r.lc)}. ` : ""}${injuryFull(String(r.c ?? "").slice(0, 300), r.lc, d.now ?? new Date(), r.ra)} (still ESPN's latest on ${r.d})`).concat(clear.length ? [`Not on the injury report: ${clear.join(", ")}. Never call them hurt or day-to-day.`] : []).join("\n") : "Not on the injury report." });
      if (plan.kind === "injury" && hurt.length) {
        const past = await d.qs("SELECT player_id id, short_comment c, reported_at ra FROM injury_history WHERE kind = 'set' AND reported_at IS NOT NULL AND player_id IN (SELECT value FROM json_each(?)) ORDER BY reported_at DESC LIMIT 24", [JSON.stringify(hurt.map((r) => r.id))]).catch(() => []);
        if (past.length > hurt.length) notes.push({ title: "Earlier ESPN reports on him, newest first", text: [...new Set(past.map((h) => `${hurt.find((r) => r.id === h.id)?.name}: ${injuryLine(h.c, d.now ?? new Date(), h.ra)}`))].join("\n") });
      }
    }
    if (teams.length || plan.rank_pool === "injuries") {
      const inj = await d.qs(`SELECT p.name, t.abbr, t.name team, i.status, i.short_comment c, i.long_comment lc, i.reported_at ra, substr(i.last_seen,1,10) d FROM injury_latest i JOIN players p ON p.player_id = i.player_id LEFT JOIN teams t ON t.espn_id = p.team_espn_id ${teams.length ? "WHERE t.name IN (SELECT value FROM json_each(?))" : ""} ORDER BY t.abbr LIMIT 90`, teams.length ? [JSON.stringify(teams)] : []);
      if (inj.length) notes.push({ title: `ESPN injury report, ${inj[0].d}. A line may name a game already played: write it as missed, never as the next game`, text: inj.map((r) => onlyTraded(r.c, r.lc) ? `${r.name}: ${TRADED}` : `${r.name} (${r.abbr}) ${r.status}: ${(plan.kind === "injury" ? injuryFull : (a: string, _: unknown, b: Date, c: string) => injuryLine(a, b, c))(String(r.c ?? "").slice(0, 200), r.lc, d.now ?? new Date(), r.ra)}`).join("\n") });
    }
  } catch { /* stats are optional */ }
}

/** So little was said that the answer has to rest on the stats (Daston, Dec 22 2026: say so, then use stats). Code decides, never the writer. */
export const isThin = (p: AnswerPack) => p.thin ?? (full(p).length < 6 && (!p.plan.deep || p.passages.length < 15));
const full = (p: AnswerPack) => p.passages.filter((x) => !x.gist);
/** The text block that leads the evidence: what day it is, what was covered, the numbers. */
export function packHeader(p: AnswerPack): string {
  const L = [`Research for this question. Season started ${p.season_start}. ${full(p).length} passages come first, oldest first, from ${full(p)[0]?.date ?? "n/a"} to ${full(p)[full(p).length - 1]?.date ?? "n/a"}.${full(p).length < p.passages.length ? ` Then ${p.passages.length - full(p).length} more takes in one line each: use them to see what you would otherwise miss and who moved. They are summaries, so paraphrase them and never put them in quotation marks.` : ""}${p.passages.some((x) => x.short) ? " Under a passage, 'In short' says what was meant and who it is about; only the exact words after it can be quoted." : ""}`];
  for (const s of p.subjects) L.push(`${s.name}: mentioned ${s.turns} times in ${s.episodes} episodes this season, ${s.turns14} times in ${s.episodes14} episodes in the last 14 days (latest ${s.last ?? "none"}).${s.rated14.length ? ` Gold or Expert voices in the last 14 days: ${s.rated14.join(", ")}.` : ""}`);
  if (p.plan.change) L.push("This question compares before and after. Put first what compares the two directly: last season against this one, the team with him against without him, and what people said about the change when it happened. Give both sides of every number you use. Then say what else changed, so one move does not get all the credit or blame.");
  if (p.plan.own && p.plan.people.length && !p.subjects.length) L.push("This is an open question about one person's whole season, so cover his range, newest first, under a few short headings. If it asks what he learned or changed his mind on, a lesson is a place where he moved: he says he was wrong, was surprised, or grew more or less sure. For each, give what he thought before, what he thinks now, and what moved him, with dates. An opinion he always held is not a lesson: leave it out.");
  if (isThin(p)) L.push("The shows have said very little about this. Right after the verdict write one plain sentence: 'Your shows have barely covered this, so this leans on the stats.' Then answer from the stats below.");
  const week = new Date(Date.parse(p.built) - 7 * DAY).toISOString().slice(0, 10), fresh = p.passages.map((x, i) => [i + 1, x] as const).filter(([, x]) => !x.gist && x.date >= week).sort((a, b) => b[1].tier - a[1].tier || b[1].date.localeCompare(a[1].date)).slice(0, 14).map(([i]) => i).sort((a, b) => a - b);
  if (fresh.length && fresh.length < p.passages.length) L.push(`The last seven days: ${fresh.map((i) => `[${i}]`).join(" ")}. Read these twice. Where one of them disagrees with an older passage, the older one is history.`);
  const off = p.plan.offcourt ? p.passages.flatMap((x, i) => (isOff(x.why) ? [i + 1] : [])) : [];
  if (off.length) L.push(offRules(off, off.filter((n) => p.passages[n - 1].why === FROM_WEB), !!p.plan.sharper));
  if (p.plan.fresh) L.push(freshNote(p.plan.fresh, p.passages, (Date.parse(p.built) - Date.parse(p.plan.fresh.at)) / 3600_000));
  for (const n of p.notes) L.push(`## ${n.title}\n${n.text}`);
  return L.join("\n\n");
}
export const passageTitle = (p: Passage) => `${p.speaker ?? "Unknown speaker"}${p.probably ? " (probably)" : ""}${p.rated ? ` [${p.rated}]` : ""}, ${p.show ?? ""}, ${p.date}${p.early ? " (before this season started)" : ""}, "${p.episode ?? ""}"${p.relayed ? ` [relaying ${p.relayed}]` : ""}`;
/** One line for a brief take, title and text for a full passage. */
export const passageBlock = (p: Passage, i: number) => (p.gist ? `[${i + 1}] ${passageTitle({ ...p, episode: null }).replace(/, ""/, "")}: ${p.gist}` : `[${i + 1}] ${passageTitle(p)}\n${p.short ? `In short: ${p.short}\nExact words: ` : ""}${passageText(p)}`);
export const passageText = (p: Passage) => (p.before ? `(just before, ${p.before.replace(/\s+/g, " ")})\n` : "") + p.text;
