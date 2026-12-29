import { retell } from "./bigstories";
import { ingestItems, refreshItems, type Env, type InItem } from "./ingest";

/**
 * Hoops Rumors (NBA transactions and rumors wire) via its public RSS feed. Added Dec 18 2026 on Daston's card.
 * robots.txt (checked Dec 18): /feed not disallowed, Crawl-delay 1s. We poll one URL every 5 minutes, and again when a question could be about something newer (freshnews.ts).
 * It was every 3 hours until Dec 29 2026, when Daston asked about a trade 3 minutes after it was reported. Read that early an article is often a stub ("More to come..."), so one that changes in its first two days is read again.
 * Text only: becomes searchable passages like the Bluesky route, no position extraction.
 * Paywalled/teaser items (very short body or a subscribe prompt) are skipped, never stored as if complete.
 * Note: the feed only carries the newest ~10-25 items, so there is no 90-day backfill from it.
 */
export const HOOPS_FEED = "https://www.hoopsrumors.com/feed";
export const HOOPS_SOURCE = "Hoops Rumors";
export const HOOPS_EVERY_S = 5 * 60;
const MIN_BODY = 200;
const TEASER_RE = /\b(subscribe|subscribers? only|members? only|sign in to read|continue reading)\b/i;

const unxml = (s: string) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&#8217;|&apos;/g, "'").replace(/&amp;/g, "&");
const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1] : "";
};
const text = (html: string) => unxml(unxml(html).replace(/<\/p>/gi, "\n\n").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""))
  .replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();

export const parseHoopsFeed = (xml: string) => parseFeed(xml, { source: HOOPS_SOURCE, id: "hoops", via: "hoopsrumors-rss", minBody: MIN_BODY, teaser: TEASER_RE });
/** Any WordPress feed that carries whole articles. Items with a short body, or matching `teaser`, are skipped and counted. */
export function parseFeed(xml: string, from: { source: string; id: string; via: string; minBody: number; teaser?: RegExp }): { items: InItem[]; skippedTeasers: number } {
  const items: InItem[] = [];
  let skippedTeasers = 0;
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const b = m[0];
    const title = text(tag(b, "title"));
    const link = text(tag(b, "link"));
    const guid = text(tag(b, "guid")) || link;
    const d = new Date(text(tag(b, "pubDate")));
    const body = text(tag(b, "content:encoded") || tag(b, "description"))
      .replace(/The post .* appeared first on .*\.?\s*$/i, "").trim();
    if (!title || !guid || isNaN(d.getTime())) continue;
    if (body.length < from.minBody || from.teaser?.test(body)) { skippedTeasers++; continue; }
    items.push({
      source: from.source,
      external_id: `${from.id}:${guid}`,
      title,
      url: link || null,
      published_at: d.toISOString(),
      body,
      author: text(tag(b, "dc:creator")) || from.source,
      via: from.via,
    });
  }
  return { items, skippedTeasers };
}

export async function hoopsTick(env: Env, fetcher: typeof fetch = fetch, nowS = Math.floor(Date.now() / 1000), every = HOOPS_EVERY_S) {
  // claimed before the read, so the cron and a question never read it at the same time
  if (!(await env.DB.prepare("INSERT INTO jobs_settings (key, value) VALUES ('hoops_last', ?1) ON CONFLICT (key) DO UPDATE SET value = ?1 WHERE CAST(value AS INTEGER) <= ?2").bind(String(nowS), nowS - every).run()).meta.changes) return { skipped: true };
  const r = await fetcher(HOOPS_FEED, { headers: { "user-agent": "nba-kb/1.0 (personal RSS reader)" } });
  if (!r.ok) throw new Error(`hoops feed HTTP ${r.status}`);
  const { items, skippedTeasers } = parseHoopsFeed(await r.text());
  const res = await ingestItems(env, items), changed = await refreshItems(env, items, new Date(nowS * 1000));
  if (changed.length) await retell(env, changed);
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('hoops:last', ?)").bind(JSON.stringify({ at: nowS, seen: items.length, skippedTeasers, changed: changed.length, ...res })).run();
  return res;
}
