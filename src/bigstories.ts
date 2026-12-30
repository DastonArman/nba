/**
 * The one list of NBA stories (tables stories, story_items, story_names) and the one rule for how big a story is.
 * No model runs here. The kind of story and who it is about set the size: on the first morning only 0 to 3 of our other sources have covered even the biggest ones (counted on December 2026 stories), so coverage comes too late.
 * Filled from Hoops Rumors, Front Office Sports (lawsuits, shoe deals), and from our own game reports for big performances and blowouts. For a post, it reads the headline of a single-story post, and the first sentence of a roundup: Nike dropping Kevin Durant was only ever the top of a "Rockets Notes".
 * Off-court stories from shows and newsletters are added by src/offnews.ts, marked `first_reporter` = 'shows': a new article never joins or rewrites one, because signing a man says nothing about his baby.
 */
import type { Changed, Env } from "./ingest";
import { personKey, ratingsFrom } from "./answerpack";
import { TRADE } from "./briefdata";
import { HOOPS_SOURCE } from "./kbhoops";
import { FOS_SOURCE } from "./kbfos";
import { getSetting } from "./jobs";
import { nameIndex } from "./namelist";
import { nameNorm, type NameIndex } from "./names";
import { seasonOf } from "./live";
import { readReport, type GameReport } from "./gamereport";

export type Kind = "firing" | "trade" | "extension" | "ruling" | "expansion" | "injury" | "signing" | "game" | "other";
export type Standing = "confirmed" | "reported" | "talk";
export interface BigStory { id: number; title: string; what: string | null; size: number; standing: Standing; kind: Kind; court: "on" | "off"; claim: string | null; basis: string | null; firstAt: string; updatedAt: string; itemIds: number[]; /** The game to link to, when the story is one. */ eventId: string | null; names: string[]; /** false = a rumor. Daston, Dec 27 2026: a rumor is worth showing only when experts he rates are talking about it. */ happened: boolean; /** The people he rates Gold or Expert who talked about it on the shows; for a deal or a rumor, only those rated on insider, off-court or trade news who gave a take of their own. */ experts: string[] }
/** At this size a story is front-page news. */
export const BIG = 60;

/* ---------- how big ---------- */
/** 2 = a star, 1 = plays a real part, 0 = everyone else. */
export type Weight = 0 | 1 | 2;
export const weightOf = (points: number, assists: number, minutes: number): Weight => (points >= 20 || points + assists >= 24 ? 2 : points >= 12 || minutes >= 26 ? 1 : 0);
const BOSS = /\b(coach|general manager|gm|president)\b/i;
const TALK = /\b(rumou?rs?|could|might|interest(ed)?|potential|target(s|ing)?|top choice|wants?|not getting|can't be|if he|if they|discuss\w*|talks?|evaluating|barrier|market|eyeing|linked to|suitors?|pursu\w+)\b/i;
/** News with no kind of its own that is still about playing. */
const PLAYING = /\b(debut|starting (lineup|five|job)|streak|(player|rookie|coach)s? of the (week|month)|all-star|faces|scores?|triple-double|milestone|bench role)\b/i;
/** Whether something happened, or somebody might do something. */
export const happened = (s: string): boolean => !TALK.test(s) || judge(s).kind === "injury";
const SUIT = /\b(sue[sd]?|suing|lawsuits?|countersu\w+)\b/i;
/** The kind of story a sentence tells, and its size before counting who it is about. The first match wins. */
export function judge(s: string): { kind: Kind; base: number; lift: [number, number, number] } {
  const is = (re: RegExp) => re.test(s), talk = is(TALK);
  if (is(/\b(fire[sd]?|firing|dismiss(es|ed)?|part(s|ed)? ways|step(s|ped|ping) down|resign(s|ed)?)\b/i) && is(BOSS)) return { kind: "firing", base: talk ? 35 : 72, lift: [0, 0, 0] };
  if (is(/\b(suspend(s|ed)?|suspension|banned|guilty|circumvent\w*|indicted|arrested|charged)\b/i)) return { kind: "ruling", base: 62, lift: [0, 5, 15] };
  if (is(/\bfined?\b/i)) return { kind: "ruling", base: 20, lift: [0, 0, 5] };
  if (is(/\b(expansion|relocat\w+)\b/i)) return { kind: "expansion", base: !talk && is(/\b(approv\w+|award\w*|vote[sd]?|unanimous\w*)\b/i) ? 70 : 30, lift: [0, 0, 0] };
  if (is(SUIT)) return { kind: "ruling", base: talk ? 30 : 60, lift: [0, 5, 15] };
  // a shoe or endorsement deal, before contracts: "signs extension with Nike" is not a contract extension
  if (is(/\b(nike|adidas|anta|jordan brand|under armour|puma|new balance|converse|reebok|skechers|li-ning|sneakers?|shoes?|endorsement)\b/i) && is(/\b(deals?|sign(s|ed|ing)?|joins?|leav(es|ing)|partnership|contract|extension|terminat\w+|drop(s|ped)?|cut(s|ting)? ties|part(s|ed)? ways)\b/i)) {
    if (talk) return { kind: "other", base: 10, lift: [0, 5, 15] };
    return is(/\b(leav(es|ing)|terminat\w+|drop(s|ped)?|ties|ways)\b/i) ? { kind: "other", base: 30, lift: [0, 15, 45] } : { kind: "other", base: 20, lift: [0, 12, 42] }; // losing a deal is bigger than signing one
  }
  if (!talk && is(/\b(exits?|leaves?|divest\w*|ends? (his )?(support|sponsorship|investment))\b.*\b(league|venture|business|company|investment)\b/i)) return { kind: "other", base: 30, lift: [0, 15, 32] }; // a star walking away from a business
  if (is(/\bextension\b/i) && is(/\b(agree\w*|sign(s|ed)?|finaliz\w+)\b/i)) return { kind: "extension", base: 35, lift: [0, 15, 35] };
  if (!talk && (is(/\b(acquir(e|es|ed|ing)|trad(ed|ing)\b.*\bto|to trade|dealt to|(three|four|five|3|4|5)-team (trade|deal))\b/i) || is(/\bTrade [A-Z].* To\b/) || is(/\b(ship(s|ped|ping)?|sen(ds?|t|ding))\b.*\bto\b.*\bfor (a |the )?(package|haul|picks?|first-round)\b/i))) return { kind: "trade", base: 45, lift: [0, 18, 40] };
  if (is(/\b(away from|part ways|future .*in question|terminat\w+|request\w* (a )?trade|demand\w* (a )?trade|sent home|retir(e|es|ing|ement))\b/i)) return { kind: "other", base: 30, lift: [0, 25, 45] };
  if (is(/\b(season-ending|torn|tears?|ruptured?|(out|miss) (for )?(the )?(rest|remainder) of|out through)\b/i)) return { kind: "injury", base: 35, lift: [0, 25, 45] };
  if (is(/\b(out (at least|indefinitely|multiple)|extended absence|surgery|fractured?|(to|will|expected to) miss|weeks?|months?)\b/i) && is(/\b(out|miss\w*|absence|surgery|injur\w+|fractured?|return|sprain\w*|strain\w*|tendin\w+|knee|ankle|hamstring|calf|hand|wrist|foot|back|shoulder)\b/i)) return { kind: "injury", base: 20, lift: [0, 20, is(/\b(another|one|1) (more )?week\b|\bdays\b/i) ? 30 : 45] };
  if (is(/\b(injur\w+|sprain\w*|strain\w*|mri|reevaluated|re-evaluated|returns? from|return(ing)? to (action|play|the (court|lineup))|(expected|aiming|cleared|set) to return|nearing (a )?returns?|season debut|doubtful|questionable|ruled out)\b/i)) return { kind: "injury", base: 10, lift: [0, 12, 30] };
  if (!talk && is(/\b(sign(s|ed)?|waive[sd]?|two-way|10-day|buyout|claim(s|ed)?)\b/i)) return { kind: "signing", base: 12, lift: [0, 13, 45] };
  return { kind: "other", base: talk ? 5 : 10, lift: [0, 8, 20] };
}
export const sizeOf = (s: string, who: Weight): number => { const j = judge(s); return Math.min(100, j.base + j.lift[who]); };

/* ---------- reading one post ---------- */
export const plain = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
/** Posts that collect several stories, and posts that aren't stories. */
const ROUNDUP = /\b(notes|rumors|latest|and-ones)\b[^:]*:/i;
/** A roundup often opens by looking back at old news, and an old injury reads like a new one. */
const LOOKS_BACK = /^(speaking|after|although|though|returning|when|while|within|with|as|at a time)\b|\btrade (that|sending)\b|\blast (week|month|season|summer)\b|\b(days|weeks|months) (ago|after|to face)\b|\bearlier (this|in the) (week|month|season|year)\b|\b(after|since|when)\b[^,]*\b(acquir(ed|ing)|traded|dealt)\b/i;
const NEW_INJURY = /\b(will miss|(is|be|are) out (for|at least|indefinitely)|season-ending|torn|ruptured)\b/i;
/** The reporter of a story is not who it is about. */
const credit = (s: string) => s.replace(/^[^,]*?\b(reports?|reported|writes|wrote)\b[^,]*? that /, "").replace(/,? \b(according to|per|reports|writes|tweets|tells)\b (?=[A-Z]|the |multiple |league |a ).*$/, "");
const NOT_NEWS = /landing spots?|\bmonitoring\b|(trade|buyout) candidates|potential destinations|glossary|live chat|^more (notes|on)\b|players who|^hoops rumors|community shootaround|poll:/i;
export function sentences(s: string): string[] { return plain(s).split(/(?<!\b(?:Jr|Sr|St|No|Dr|Mr|vs|[A-Z]))[.!?]"? (?=[A-Z"'])/); }
export function headline(title: string, body: string): { text: string; roundup: boolean } | null {
  const t = plain(title); if (NOT_NEWS.test(t)) return null;
  if (!ROUNDUP.test(t)) return { text: t, roundup: false };
  const first = sentences(body)[0]; return first ? { text: first.replace(/[.]$/, ""), roundup: true } : null;
}
/** Everyone named in full, and every team, in the order they come. Only confirmed names: a last name alone is never guessed at. */
export function namesIn(text: string, ix: NameIndex): string[] {
  const w = plain(text).replace(/'s\b|s'(?= )/g, (m) => (m === "s'" ? "s" : "")).split(/[\s,;:()"/]+/).map((x) => x.replace(/^[.'-]+|['!?]+$/g, "")).filter(Boolean), out: string[] = [];
  for (let i = 0; i < w.length; i++) for (let n = Math.min(4, w.length - i); n > 0; n--) {
    if (!/^[A-Z0-9]/.test(w[i]) || !/^[A-Z0-9]/.test(w[i + n - 1])) continue;
    const norm = nameNorm(w.slice(i, i + n).join(" ").replace(/\.$/, "")), exact = (ix.byNorm.get(norm) ?? []).filter((p) => p.active || p.kind === "team"), key = ix.spell.get(norm) ?? (exact.length === 1 ? exact[0].key : null), p = key ? ix.byKey.get(key) : null;
    if (!p || (p.kind !== "team" && (p.kind !== "person" || (n === 1 && !ix.spell.has(norm))))) continue;
    if (!out.includes(p.key)) out.push(p.key); i += n - 1; break;
  }
  return out;
}
export interface Post { id: number; title: string; body: string; at: string }
export interface Found { title: string; what: string; kind: Kind; court: "on" | "off"; size: number; happened: boolean; at: string; item: number; roundup: boolean; main: string[]; also: string[] }
export function storyFrom(p: Post, ix: NameIndex, weight: (key: string) => Weight): Found | null {
  const h = headline(p.title, p.body); if (!h) return null;
  const isPerson = (k: string) => ix.byKey.get(k)!.kind === "person", named = namesIn(credit(h.text), ix), j = judge(h.text);
  // "DeRozan's Future In Question": the headline has only a last name, and the first sentence says whose
  if (!named.some(isPerson)) named.push(...namesIn(sentences(p.body).slice(0, 2).map(credit).join(". "), ix).filter((k) => isPerson(k) && nameNorm(h.text.replace(/'s\b/g, "")).split(/[^a-z'-]+/).includes(ix.byKey.get(k)!.last)));
  const people = named.filter(isPerson);
  // the size counts the first person named; in a trade, the best player in it
  const who = Math.max(0, ...(j.kind === "trade" ? people : people.slice(0, 1)).map(weight)) as Weight, size = sizeOf(h.text, who);
  if (h.roundup && (size < BIG || LOOKS_BACK.test(h.text) || (j.kind === "injury" && !NEW_INJURY.test(h.text)) || (j.kind === "other" && TALK.test(h.text)))) return null; // most roundups open on a small note
  const main = people.length ? people : named.slice(0, 2);
  if (!main.length && j.kind !== "expansion") return null;
  const also = [...new Set([...named, ...people.flatMap((k) => ix.byKey.get(k)!.team ?? [])])].filter((k) => !main.includes(k));
  return { title: h.text, what: opening(p.body), kind: j.kind, court: j.kind === "injury" || (j.kind === "other" && PLAYING.test(h.text)) ? "on" : "off", size, happened: happened(h.text), at: p.at, item: p.id, roundup: h.roundup, main, also };
}

/* ---------- the same story again ---------- */
const DAYS = 5 * 86400_000;
/** The longer words of a text, without the names in `who` and words any headline has. */
const topic = (s: string, who: string): string[] => nameNorm(plain(s).replace(/'s\b/g, "")).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !who.includes(w) && !/^(with|after|over|that|this|from|says|said|will|have|been|about|year|game|season|team|their|expected|return)$/.test(w));
/** A follow-up belongs to a story when it is the same person (or, with nobody named, the same team), a kind that can follow from it, and within five days of its last update.
 *  A ruling on a team also joins the one on its player. Two stories of no particular kind must share a subject too: LeBron leaving a league's backers and LeBron facing his son are two stories. */
export function sameStory(a: { kind: string; title: string; what: string | null; main: string[]; also: string[]; updated: string }, f: Found): boolean {
  if (Math.abs(Date.parse(f.at) - Date.parse(a.updated)) > DAYS) return false;
  if (f.kind === "expansion" && a.kind === "expansion") return true;
  const g = (k: string) => (k === "injury" || k === "ruling" || k === "trade" || k === "extension" || k === "game" ? k : "rest");
  if (g(a.kind) !== g(f.kind) || SUIT.test(a.title) !== SUIT.test(f.title)) return false;
  // one trade told from its other side ("Warriors Trade Draymond Green"): the first player named differs, but each telling names him and the same two teams
  if (f.kind === "trade" && a.main[0] !== f.main[0]) { const all = [...a.main, ...a.also], told = (who: string, s: string) => ` ${nameNorm(plain(s))} `.includes(` ${who} `); return (all.includes(f.main[0]) || told(f.main[0], `${a.title}. ${a.what ?? ""}`) || told(a.main[0], `${f.title}. ${f.what}`)) && f.also.filter((k) => all.includes(k)).length > 1; }
  if (a.main[0] !== f.main[0]) return a.kind === "ruling" && (a.also.includes(f.main[0]) || f.also.includes(a.main[0])) && topic(f.title, "").some((w) => topic(a.title, [...a.main, ...a.also].join(" ")).includes(w));
  if (a.kind !== "other" || f.kind !== "other") return true;
  const who = f.main[0], has = (title: string, all: string) => { const w = new Set(topic(all, who)); return topic(title, who).some((x) => w.has(x)); };
  return has(f.title, `${a.title} ${a.what ?? ""}`) || has(a.title, `${f.title} ${f.what}`);
}

const DECIDED: Kind[] = ["signing", "trade", "firing", "extension"], BACK = /\b(returns?|returning|cleared|activated|season debut)\b/i, STILL_OUT = /\b(out|miss\w*|surgery|another|not|won't|no|without|weeks?|months?)\b/i;
/**
 * The newest headline ends what the saved one left open, so it takes over whatever its size: a waiver after "sides may part ways", a return after "out two more weeks".
 * Dec 28 2026: Denver had waived DeRozan and the top of the News page still said they might part ways, because a waiver counts for less than a star away from his team.
 */
export function settles(a: { kind: string; title: string; happened?: number | boolean }, f: Pick<Found, "kind" | "title" | "happened" | "roundup">): boolean {
  if (f.roundup || !f.happened) return false;
  if (f.kind === "injury") return a.kind === "injury" && BACK.test(f.title) && !STILL_OUT.test(f.title);
  return DECIDED.includes(f.kind) && (a.kind === "other" || !a.happened);
}

/* ---------- saving and reading ---------- */
async function weights(env: Env, ix: NameIndex, now: Date): Promise<(key: string) => Weight> {
  if (!env.STATS_DB) throw new Error("stats database is not connected"); // without it every star would count as nobody
  const y = +seasonOf(now).slice(0, 4), s = (k: number) => `${y - k}-${String((y - k + 1) % 100).padStart(2, "0")}`; // three seasons, so a star who missed a year still counts as one
  const r = await env.STATS_DB.prepare("SELECT entity_id id, vals FROM stat_latest WHERE source = 'pbpstats' AND dataset = 'totals' AND phase = 'regular' AND split = 'player' AND entity_kind = 'player' AND season IN (?, ?, ?)").bind(s(0), s(1), s(2)).all<{ id: number; vals: string }>();
  const best = new Map<number, Weight>();
  for (const x of r.results) { const v = JSON.parse(x.vals), g = v.GamesPlayed ?? 0; if (g >= 5) best.set(x.id, Math.max(best.get(x.id) ?? 0, weightOf((v.Points ?? 0) / g, (v.Assists ?? 0) / g, (v.Minutes ?? 0) / g)) as Weight); }
  const ids = new Map((await env.DB.prepare("SELECT key, stats_id FROM names WHERE kind = 'person' AND stats_id IS NOT NULL").all<{ key: string; stats_id: number }>()).results.map((x) => [x.key, x.stats_id]));
  return (key) => best.get(ids.get(key) ?? -1) ?? 0;
}
async function save(env: Env, f: Found): Promise<void> {
  const all = (await env.DB.prepare("SELECT s.id, s.kind, s.title, s.what, s.size, s.happened, s.updated_at updated, (SELECT json_group_array(who) FROM story_names WHERE story_id = s.id AND main = 0) also, (SELECT json_group_array(who) FROM (SELECT who FROM story_names WHERE story_id = s.id AND main = 1 ORDER BY rowid)) main FROM stories s WHERE s.standing <> 'talk' AND s.first_reporter IS NULL AND s.updated_at >= ? ORDER BY s.updated_at DESC")
    .bind(new Date(Date.parse(f.at) - DAYS).toISOString()).all<any>()).results.filter((s) => sameStory({ ...s, main: JSON.parse(s.main), also: JSON.parse(s.also) }, f));
  const near = all.filter((s) => settles(s, f)).sort((a, b) => b.size - a.size)[0] ?? all[0]; // the end of a story goes to the biggest one it ends, anything else to the newest
  let id: number;
  if (near) {
    id = near.id;
    // the biggest version names the story, and between equals the newest headline; a small follow-up only moves its date, unless it settles the story
    const ends = f.at >= near.updated && settles(near, f), size = ends && f.kind !== "injury" ? Math.max(f.size, near.size) : f.size; // how a big story ended is as big as the story
    if (ends || f.size > near.size || (f.size === near.size && !f.roundup && f.at >= near.updated)) await env.DB.prepare("UPDATE stories SET title = ?, what = ?, kind = ?, court = ?, size = ?, happened = ? WHERE id = ?").bind(f.title, f.what, f.kind, f.court, size, +f.happened, id).run();
    await env.DB.prepare("UPDATE stories SET first_at = min(first_at, ?), updated_at = max(updated_at, ?) WHERE id = ?").bind(f.at, f.at, id).run(); // a second source can be read later and still be the older one
  } else id = (await env.DB.prepare("INSERT INTO stories (title, what, basis, standing, court, kind, size, happened, first_at, updated_at) VALUES (?, ?, 'reporter', 'reported', ?, ?, ?, ?, ?, ?) RETURNING id").bind(f.title, f.what, f.court, f.kind, f.size, +f.happened, f.at, f.at).first<{ id: number }>())!.id;
  const name = env.DB.prepare("INSERT OR IGNORE INTO story_names (story_id, who, main) VALUES (?, ?, ?)");
  await env.DB.batch([env.DB.prepare("INSERT OR IGNORE INTO story_items (story_id, item_id) VALUES (?, ?)").bind(id, f.item), ...f.main.map((k) => name.bind(id, k, near ? 0 : 1)), ...f.also.map((k) => name.bind(id, k, 0))]);
}
/** A game worth a front page, from its saved report. Of the 466 games from Oct 20 to Dec 26 2026, 21 had a performance like these and 2 a 50-point margin: about two stories a week. "Against his usual" is a different question, for the night's best performances. */
export interface Feat { title: string; what: string; size: number; who: string[]; also: string[] }
export function featsIn(g: GameReport, ix: NameIndex): Feat[] {
  const out: Feat[] = [], team = (s: "home" | "away") => namesIn(g[s].name, ix)[0], [w, l] = g.home.score! > g.away.score! ? (["home", "away"] as const) : (["away", "home"] as const);
  const score = `${g[w].short} ${g[w].score}, ${g[l].short} ${g[l].score}`, teams = [team(w), team(l)].filter(Boolean);
  for (const p of g.players) {
    const triple = p.pts >= 40 && p.reb >= 10 && p.ast >= 10;
    const did = triple ? `has a ${p.pts}-point triple-double` : p.pts >= 40 && (p.ast >= 15 || p.reb >= 20) ? `has ${p.pts} points and ${p.ast >= 15 ? `${p.ast} assists` : `${p.reb} rebounds`}` : p.pts >= 45 ? `scores ${p.pts} points` : p.tpm >= 10 ? `makes ${p.tpm} threes` : p.ast >= 20 ? `has ${p.ast} assists` : p.reb >= 25 ? `has ${p.reb} rebounds` : "";
    const key = did ? namesIn(p.full, ix)[0] : null; if (!key) continue;
    out.push({ title: `${p.full} ${did} against the ${g[p.side === "home" ? "away" : "home"].short}`, what: `${p.pts} points, ${p.reb} rebounds, ${p.ast} assists. ${score}.`, size: p.pts >= 50 || triple ? 75 : 65, who: [key], also: teams });
  }
  const by = Math.abs(g.home.score! - g.away.score!);
  if (by >= 50 && teams.length === 2) out.push({ title: `${g[w].short} beat the ${g[l].short} by ${by}`, what: `${score}.`, size: 62, who: teams, also: [] });
  return out;
}
/** Reads the game reports saved since the last run, a few at a time. A corrected box score updates its story, or removes it. */
export async function gameStoriesTick(env: Env, now = new Date()): Promise<{ read: number; saved: number }> {
  const last = Number((await getSetting(env, "stories_report")) ?? 0), since = new Date(+now - 10 * 86400_000).toISOString().slice(0, 10);
  let games = (await env.DB.prepare("SELECT event_id id, saved_at at FROM game_reports WHERE status = 'ok' AND night >= ? AND saved_at > ? AND saved_at < ? ORDER BY saved_at, event_id LIMIT 11").bind(since, last, Math.floor(+now / 1000) - 60).all<{ id: string; at: number }>()).results;
  if (!games.length) return { read: 0, saved: 0 };
  const end = games[games.length - 1].at; if (games.length === 11 && games[0].at !== end) games = games.filter((g) => g.at !== end); // games saved in the same second stay together, so the mark never passes one that wasn't read
  const ix = await nameIndex(env); let saved = 0;
  for (const { id } of games) {
    const g = await readReport(env, id); if (!g) continue;
    const feats = featsIn(g, ix), at = new Date(g.start).toISOString();
    const old = (await env.DB.prepare("SELECT s.id, (SELECT who FROM story_names WHERE story_id = s.id AND main = 1 ORDER BY rowid LIMIT 1) who, (SELECT count(*) FROM story_names WHERE story_id = s.id AND main = 1) n FROM stories s WHERE s.event_id = ?").bind(id).all<{ id: number; who: string; n: number }>()).results;
    const kept = new Set<number>();
    for (const f of feats) {
      const o = old.find((x) => x.who === f.who[0] && x.n === f.who.length); saved++;
      if (o) { kept.add(o.id); await env.DB.prepare("UPDATE stories SET title = ?, what = ?, size = ? WHERE id = ?").bind(f.title, f.what, f.size, o.id).run(); continue; }
      const s = (await env.DB.prepare("INSERT INTO stories (title, what, standing, court, kind, size, happened, event_id, first_at, updated_at) VALUES (?, ?, 'confirmed', 'on', 'game', ?, 1, ?, ?, ?) RETURNING id").bind(f.title, f.what, f.size, id, at, at).first<{ id: number }>())!.id;
      const name = env.DB.prepare("INSERT OR IGNORE INTO story_names (story_id, who, main) VALUES (?, ?, ?)");
      await env.DB.batch([...f.who.map((k) => name.bind(s, k, 1)), ...f.also.map((k) => name.bind(s, k, 0))]);
    }
    for (const o of old) if (!kept.has(o.id)) await env.DB.prepare("DELETE FROM stories WHERE id = ?").bind(o.id).run();
  }
  await env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('stories_report', ?)").bind(String(games[games.length - 1].at)).run();
  return { read: games.length, saved };
}
const opening = (body: string) => sentences(body).slice(0, 2).join(". ").slice(0, 600);
/** An article that was updated ("More to come..." a few minutes in) updates the story told from it, unless a newer article has taken the story over. */
export async function retell(env: Env, changed: Changed[]): Promise<void> {
  for (const c of changed) {
    const was = headline(c.was.title, c.was.body), h = headline(c.title, c.body); if (!was || !h) continue;
    await env.DB.prepare("UPDATE stories SET what = ?, title = CASE WHEN title = ? THEN ? ELSE title END WHERE what = ? AND id IN (SELECT story_id FROM story_items WHERE item_id = ?)").bind(opening(c.body), was.text, h.text, opening(c.was.body), c.id).run();
  }
}
/** Reads the posts that arrived since the last run. Running it twice on a post changes nothing. A question about news can start it too, so only one runs at a time: two would each save the same story. */
export async function bigStoriesTick(env: Env, now = new Date()): Promise<{ read: number; saved: number }> {
  const at = Math.floor(Date.now() / 1000);
  if (!(await env.DB.prepare("INSERT INTO jobs_settings (key, value) VALUES ('stories_busy', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1 WHERE CAST(value AS INTEGER) < ?2").bind(String(at), at - 50).run()).meta.changes) return { read: 0, saved: 0 };
  try { return await readPosts(env, now); } finally { await env.DB.prepare("UPDATE jobs_settings SET value = '0' WHERE key = 'stories_busy'").run(); }
}
async function readPosts(env: Env, now: Date): Promise<{ read: number; saved: number }> {
  const last = Number((await getSetting(env, "stories_item")) ?? 0);
  const posts = (await env.DB.prepare("SELECT i.id, i.title, i.body, i.published_at at FROM items i JOIN sources s ON s.id = i.source_id WHERE s.name IN (?, ?) AND i.id > ? AND NOT EXISTS (SELECT 1 FROM story_items x WHERE x.item_id = i.id) ORDER BY i.id LIMIT 200").bind(HOOPS_SOURCE, FOS_SOURCE, last).all<Post>()).results.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)); // taken by id so a backlog over 200 loses nothing, then read oldest first
  if (!posts.length) return { read: 0, saved: 0 };
  const ix = await nameIndex(env), weight = await weights(env, ix, now); let saved = 0;
  for (const p of posts) { const f = storyFrom(p, ix, weight); if (f) { await save(env, f); saved++; } }
  await env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('stories_item', ?)").bind(String(Math.max(last, ...posts.map((p) => p.id)))).run();
  return { read: posts.length, saved };
}
/** What makes someone worth hearing on a deal, from the trade news rules (read from TrueHoop and his words, Dec 27 2026; he has not approved them yet). Repeating a report, a hypothetical and a trade idea of their own don't count. */
const NEWS = ["insider", "off_court", "trade_cap"] as const;
/** Who among the people he rates talked about each story: takes about the same person or team, from a day before it broke to five days after its last update. Worked out when asked, because shows arrive hours or days later. */
async function expertsOn(env: Env, stories: { id: number; kind: string; happened: number; first_at: string; updated_at: string }[]): Promise<Map<number, string[]>> {
  const out = new Map<number, string[]>(); if (!stories.length) return out;
  const rated = ratingsFrom((await env.DB.prepare("SELECT person, strength, rating FROM source_ratings WHERE rating IN ('Gold','Expert')").all<any>()).results);
  // one query for every story: finding a name's takes reads the whole table of mentions (133,000 rows on Dec 27 2026), and once per story took the site down
  const r = (await env.DB.prepare("SELECT DISTINCT s.id, p.speaker, p.facet, p.kind, coalesce(p.act_detail, p.speech_act) act FROM stories s JOIN story_names n ON n.story_id = s.id AND n.main = 1 JOIN position_entities e ON e.who = n.who AND e.role = 'primary' JOIN positions p ON p.id = e.position_id WHERE s.id IN (SELECT value FROM json_each(?)) AND p.variant = 'main' AND p.status != 'held' AND p.centrality != 'passing' AND substr(p.said_at, 1, 10) BETWEEN date(s.first_at, '-1 day') AND date(s.updated_at, '+5 days')")
    .bind(JSON.stringify(stories.map((s) => s.id))).all<{ id: number; speaker: string; facet: string; kind: string; act: string | null }>()).results;
  stories.forEach((s) => {
    const money = !s.happened || s.kind === "trade" || s.kind === "extension" || s.kind === "signing"; // people always talk about a star, so a deal or a rumor needs a take about deals
    out.set(s.id, [...new Set(r.filter((t) => t.id === s.id).filter((t) => { const on = rated.get(personKey(t.speaker)); return on && (!money || (NEWS.some((k) => on[k]) && TRADE.test(t.facet) && t.act === "genuine" && t.kind !== "recommendation")); }).map((t) => t.speaker))]);
  });
  return out;
}
/** Stories that first appeared in the window, biggest first. Something that happened needs the size; a rumor of any size needs an expert talking about it, and is dropped without one. A private one is never returned. One that is only being talked about always has a claim and a basis: say it as a claim. */
export async function bigStories(env: Env, from: Date, to: Date, min = BIG): Promise<BigStory[]> {
  const r = await env.DB.prepare(`SELECT s.*, (SELECT json_group_array(item_id) FROM story_items WHERE story_id = s.id) items, (SELECT json_group_array(who) FROM (SELECT who FROM story_names WHERE story_id = s.id ORDER BY main DESC, rowid)) people
    FROM stories s WHERE s.private = 0 AND (s.size >= ? OR s.happened = 0) AND s.first_at >= ? AND s.first_at < ? ORDER BY s.size DESC, s.first_at DESC`).bind(min, from.toISOString(), to.toISOString()).all<any>();
  const experts = await expertsOn(env, r.results);
  return r.results.map((s) => ({ id: s.id, title: s.title, what: s.what, size: s.size, standing: s.standing, kind: s.kind, court: s.court, claim: s.claim, basis: s.basis, firstAt: s.first_at, updatedAt: s.updated_at, itemIds: JSON.parse(s.items), eventId: s.event_id ?? null, names: JSON.parse(s.people), happened: !!s.happened, experts: experts.get(s.id) ?? [] })).filter((s) => s.happened || s.experts.length);
}
