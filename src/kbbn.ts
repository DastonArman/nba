import { happened, judge } from "./bigstories";
import { ingestItems, type Env, type InItem } from "./ingest";
import { isNba } from "./kbfos";
import { parseFeed } from "./kbhoops";
import { nameIndex } from "./namelist";
import type { NameIndex } from "./names";

/**
 * BasketNews (feuds, quotes and other talk around the league) via its public RSS feed. Added Dec 30 2026: the ex-Cavaliers' feud with Kevin Durant (Dec 24 to 29) was in none of our sources.
 * For Ask only. src/bigstories.ts and src/pquotes.ts don't read it, so the News page stays as it is: its headlines are written to be clicked ("finally admits major problem").
 * robots.txt (checked Dec 30) allows the feed; the site has no terms page. One request an hour: the feed holds its newest 10 articles in full, about six hours' worth.
 * To take it out: remove basketnewsTick from src/index.ts and delete the items of this source.
 */
export const BN_FEED = "https://basketnews.com/news/rss";
export const BN_SOURCE = "BasketNews";
export const BN_EVERY_S = 3600;
const EUROPE = /\b(EuroLeague|EuroCup|EuroBasket|FIBA|ACB|Fantasy|Zalgiris|Real Madrid|Barcelona|Olympiacos|Panathinaikos|PAO|Fenerbahce|Efes|Partizan|Crvena|Zvezda|Maccabi|Virtus|ASVEL|PAOK|Bayern|Monaco)\b/i;
/** NBA articles where something was said or done. Its many trade rumors and injury updates are left out: Hoops Rumors has the real ones, and Daston wants trade news "only if something happened" (Dec 27 2026). */
export const wanted = (p: Pick<InItem, "title" | "body">, ix: NameIndex): boolean =>
  !EUROPE.test(p.title) && !/\b(tracker|schedule|injury|status|odds|prediction|where to watch|linked)\b/i.test(p.title) && happened(p.title) && judge(p.title).kind !== "injury" && isNba(p, ix);
/** Its links carry a tracking tail, and that tail could change under an article we already have. */
export const bnItems = (xml: string) => { const f = parseFeed(xml, { source: BN_SOURCE, id: "bn", via: "basketnews-rss", minBody: 400 }), bare = (s: string) => s.replace(/[#?].*$/, ""); return { ...f, items: f.items.map((p) => ({ ...p, external_id: bare(p.external_id), url: p.url ? bare(p.url) : null })) }; };

export async function basketnewsTick(env: Env, fetcher: typeof fetch = fetch, nowS = Math.floor(Date.now() / 1000)) {
  const last = Number((await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = 'bn_last'").first<{ value: string }>())?.value ?? 0);
  if (nowS - last < BN_EVERY_S) return { skipped: true };
  const r = await fetcher(BN_FEED, { headers: { "user-agent": "nba-kb/1.0 (personal RSS reader)" } });
  if (!r.ok) throw new Error(`basketnews feed HTTP ${r.status}`);
  const { items, skippedTeasers } = bnItems(await r.text());
  if (!items.length) throw new Error("basketnews feed had no full articles");
  const ix = await nameIndex(env), kept = items.filter((p) => wanted(p, ix)), res = await ingestItems(env, kept);
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('bn_last', ?)").bind(String(nowS)),
    env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('bn:last', ?)").bind(JSON.stringify({ at: nowS, seen: items.length, kept: kept.length, skippedTeasers, ...res })),
  ]);
  return res;
}
