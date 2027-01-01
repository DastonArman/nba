/**
 * The second half of search, `/api/find`: what was talked about in the library, found by what the words mean ("load management", "should the warriors blow it up"). Names, pages and news are found on the phone at once (src/find.ts); this comes under them a moment later and never moves them.
 * It uses the numbers Ask already has for every topic and take of every show (`nba-kb-meaning`, src/kbembed.ts), so nothing new is stored, and turning the typed words into numbers stays inside what Cloudflare gives free.
 * A take counts for the topic it was said in, so a result is always a part of an episode one can open and read. Newer wins when two fit about as well. Nothing is shown when nothing fits (`ENOUGH`).
 * Signed-in people only, like the episodes it opens. Tried and left out (Jan 1 2027): finding the site's own pages this way. Four other models were no better than the one we have, and "pizza delivery" scored as high as real searches; more ways to ask in `PAGE_WORDS` do it better.
 */
import { caught } from "./log";
import { visibleCond } from "./kbchange";
import { embedQuery } from "./kbembed";
import type { Env } from "./ingest";

/** One part of an episode: what it is about, the show and day, its address on the site. */
export interface Heard { n: string; u: string; h: string }
export interface Topic { id: number; item: number; seg: number | null; title: string; outline: string; episode: string; show: string; day: string }
/** How close is close enough: measured on real searches and on words that have nothing to do with basketball (scripts/findmeaning-test.ts). */
export const ENOUGH = 0.57;
const SHOW_MOST = 4, AD = /sponsor|ad read|advert|promo|sign[- ]?off|closing remarks|housekeeping|segment transition/i;
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f.'’]/g, "");

const SMALL = new Set("should that this what when where which with from have does doing will would could they them their there about team teams player players going really been were".split(" "));
/** The words that carry a search: four letters or more, and not a word every sentence has. */
export const wordsOf = (q: string) => [...new Set(plain(q).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !SMALL.has(w)))].slice(0, 6);

/** `near`: how close each topic is by meaning. `worded`: topics that hold the very words, best first. `names`: who the phone understood was meant; a topic that never mentions them drops below those that do. */
export function rankTopics(near: Map<number, number>, worded: number[], topics: Topic[], names: string[], today: string, typed = ""): (Topic & { score: number })[] {
  const who = names.map(plain).filter(Boolean), words = wordsOf(typed), seen = new Set<number>();
  return topics.filter((t) => !AD.test(t.title)).map((t) => {
    const age = Math.max(0, (Date.parse(today) - Date.parse(t.day)) / 86400_000), text = plain(`${t.title} ${t.outline} ${t.episode}`), at = worded.indexOf(t.id);
    const met = !who.length ? 0 : who.some((n) => text.includes(n)) ? 0.05 : -0.1;
    return { ...t, score: (near.get(t.id) ?? (at >= 0 && at < 6 ? 0.56 : 0.5)) + (at < 0 ? 0 : 0.07 - 0.004 * at) + (words.length ? 0.06 * words.filter((w) => plain(t.title).includes(w)).length / words.length : 0) + met - 0.1 * (1 - Math.exp(-age / 60)) };
  }).filter((t) => t.score >= ENOUGH).sort((a, b) => b.score - a.score).filter((t) => !seen.has(t.item) && seen.add(t.item)).slice(0, SHOW_MOST);
}

/** Always joined to the topics themselves: the word index still holds a few that were deleted, and sorting one of those fails the whole search ("warriors", "trade" and "defense" did on the real site, Jan 1 2027). */
export const WORDED = "SELECT b.id FROM topic_blocks_fts JOIN topic_blocks b ON b.id = topic_blocks_fts.rowid WHERE topic_blocks_fts MATCH ? ORDER BY bm25(topic_blocks_fts) LIMIT 12";

/** What the shows said about these words, four at most. `names`: who the phone understood was meant ("Warriors"). Empty when nothing fits or a part is down: search works without it. */
export async function heardAbout(env: Env, typed: string, names: string[], now = new Date()): Promise<Heard[]> {
  const q = typed.trim().slice(0, 120), vec = (env as any).VEC, list = (x: number[]) => JSON.stringify([...new Set(x)]); if (q.length < 3) return [];
  const match = wordsOf(q).map((w) => `"${w}"`).join(" AND ");
  const [hits, worded] = await Promise.all([
    embedQuery(env, q).then((at) => (at && vec ? vec.query(at, { topK: 50, returnMetadata: "all" }) : null)).then((x: any) => (x?.matches ?? []) as { score: number; metadata?: { k: string; r: number } }[]).catch((e: unknown) => { caught("search by meaning")(e); return []; }),
    match ? env.DB.prepare(WORDED).bind(match).all<{ id: number }>().then((x) => x.results.map((y) => y.id)).catch((e: unknown) => { caught("search by words")(e); return [] as number[]; }) : [],
  ]);
  const takes = hits.filter((h) => h.metadata?.k === "p").map((h) => h.metadata!.r), near = new Map<number, number>(), put = (id: number | undefined, s: number) => { if (id && !(near.get(id)! >= s)) near.set(id, s); };
  const home = takes.length ? new Map((await env.DB.prepare("SELECT id, block_id b FROM positions WHERE id IN (SELECT value FROM json_each(?))").bind(list(takes)).all<{ id: number; b: number }>()).results.map((x) => [x.id, x.b])) : new Map<number, number>();
  for (const h of hits) { if (h.metadata?.k === "b") put(h.metadata.r, h.score); if (h.metadata?.k === "p") put(home.get(h.metadata.r), h.score); }
  const ids = [...near.keys(), ...worded]; if (!ids.length) return [];
  const topics = (await env.DB.prepare(`SELECT b.id, b.item_id item, b.start_seg seg, b.title, COALESCE(b.outline, '') outline, i.title episode, s.name show, substr(i.published_at, 1, 10) day FROM topic_blocks b JOIN items i ON i.id = b.item_id JOIN sources s ON s.id = i.source_id WHERE b.id IN (SELECT value FROM json_each(?)) AND ${await visibleCond(env, "i")}`).bind(list(ids)).all<Topic>()).results;
  const today = now.toISOString().slice(0, 10), day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", ...(Date.parse(today) - Date.parse(d) > 300 * 86400_000 && { year: "numeric" }), timeZone: "UTC" });
  return rankTopics(near, worded, topics, names, today, q).map((t) => ({ n: t.title.replace(/\s*\(\d+\)$/, "").replace(/'/g, "’"), u: `${t.show.replace(/\s*\((?:audio|YouTube)\)$/i, "").replace(/'/g, "’")}, ${day(t.day)}`, h: `/item/${t.item}${t.seg ? `#s${t.seg}` : ""}` }));
}

/** `/api/find?q=load management&n=Warriors`: `n` once for each name. */
export async function findRoute(env: Env, url: URL): Promise<Response> {
  const heard = await heardAbout(env, url.searchParams.get("q") ?? "", url.searchParams.getAll("n").slice(0, 4).map((n) => n.slice(0, 40))).catch((e: unknown) => { caught("search the shows")(e); return [] as Heard[]; });
  return Response.json({ heard }, { headers: { "cache-control": "private, max-age=300" } });
}

/** On the phone: `heard(text, names, then)` asks once the typing rests, and never answers for words that are gone. An answer is kept, so going back a letter is instant. */
export const HEARD_JS = String.raw`const heard=(()=>{const kept=new Map();let t=0,n=0;return(q,names,then)=>{q=q.trim();clearTimeout(t);const mine=++n,k=q.toLowerCase();if(q.length<4)return then([]);if(kept.has(k))return then(kept.get(k));t=setTimeout(()=>fetch("/api/find?q="+encodeURIComponent(q)+names.map(x=>"&n="+encodeURIComponent(x)).join("")).then(r=>r.ok?r.json():null).then(j=>{if(!j)return;kept.set(k,j.heard);if(mine===n)then(j.heard)}).catch(()=>{}),300)}})();`;
