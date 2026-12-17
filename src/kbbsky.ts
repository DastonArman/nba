import { ingestItems, type Env, type InItem } from "./ingest";

/**
 * In Street Clothes (Jeff Stotts) via his public Bluesky RSS feed. Added Dec 17 2026 on Daston's card.
 * Role: injury-CONTEXT analyst (average days/games missed, comparable players). ESPN stays the status truth.
 * Free and keyless; bsky.app serves the feed on purpose. Polls at most every 6h, NBA posts only (the feed also carries MLB/NFL).
 */
export const ISC_FEED = "https://bsky.app/profile/instreetclothes.bsky.social/rss";
export const ISC_SOURCE = "In Street Clothes";
const EVERY_S = 6 * 3600;
const NBA_RE = /\bNBA\b|\bbasketball\b|\bG[- ]League\b/i;

const unxml = (s: string) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? unxml(m[1]).trim() : "";
};

/** Parse RSS 2.0 items. The feed has no <title>, so the title is the first line of the post text. */
export function parseIscFeed(xml: string): InItem[] {
  const out: InItem[] = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const b = m[0];
    const text = tag(b, "description").replace(/<[^>]+>/g, "").replace(/[ \t]+/g, " ").trim();
    const link = tag(b, "link");
    const guid = tag(b, "guid") || link;
    const d = new Date(tag(b, "pubDate"));
    if (!text || !guid || isNaN(d.getTime()) || !NBA_RE.test(text)) continue;
    const first = text.split("\n")[0].trim();
    out.push({
      source: ISC_SOURCE,
      external_id: `bsky:${guid}`,
      title: first.length > 90 ? first.slice(0, 87) + "..." : first,
      url: link || null,
      published_at: d.toISOString(),
      body: text,
      author: "Jeff Stotts",
      via: "bluesky-rss",
    });
  }
  return out;
}

export async function iscTick(env: Env, fetcher: typeof fetch = fetch, nowS = Math.floor(Date.now() / 1000)) {
  const last = Number((await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = 'isc_last'").first<{ value: string }>())?.value ?? 0);
  if (nowS - last < EVERY_S) return { skipped: true };
  const r = await fetcher(ISC_FEED, { headers: { "user-agent": "nba-kb/1.0 (personal RSS reader)" } });
  if (!r.ok) throw new Error(`isc feed HTTP ${r.status}`);
  const items = parseIscFeed(await r.text());
  const res = await ingestItems(env, items);
  await env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('isc_last', ?)").bind(String(nowS)).run();
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('isc:last', ?)").bind(JSON.stringify({ at: nowS, seen: items.length, ...res })).run();
  return res;
}
