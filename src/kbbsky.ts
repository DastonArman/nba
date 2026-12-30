import { BN_EVERY_S } from "./kbbn";
import { HOOPS_EVERY_S } from "./kbhoops";
import { ingestItems, type Env, type InItem } from "./ingest";

/**
 * In Street Clothes (Jeff Stotts) via his public Bluesky RSS feed. Added Dec 17 2026 on Daston's card.
 * Role: injury-CONTEXT analyst (average days/games missed, comparable players). ESPN stays the status truth.
 * Free and keyless; bsky.app serves the feed on purpose. Polls at most every 6h, NBA posts only (the feed also carries MLB/NFL).
 */
export const ISC_FEED = "https://bsky.app/profile/instreetclothes.bsky.social/rss";
export const ISC_SOURCE = "In Street Clothes";
const EVERY_S = 6 * 3600;
const RETRY_S = 15 * 60;

/** A feed poll failed: record why (the watchdog alerts when a feed has not worked for a day) and try again in 15 minutes, not every minute. */
export async function feedFailed(env: Env, feed: "isc" | "hoops" | "fos" | "bn" | "bsky", e: unknown, nowS = Math.floor(Date.now() / 1000)): Promise<void> {
  console.warn(`feed ${feed} did not load:`, e); // retried in 15 minutes; the watchdog alerts after a day
  const every = feed === "hoops" ? HOOPS_EVERY_S : feed === "fos" ? 3 * 3600 : feed === "bn" ? BN_EVERY_S : EVERY_S;
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES (?, ?)").bind(`${feed}_last`, String(nowS - every + RETRY_S)),
    env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(`${feed}:error`, JSON.stringify({ at: nowS, error: String((e as Error)?.message ?? e).slice(0, 300) })),
  ]);
}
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

/**
 * Rated analysts + chosen-show accounts on Bluesky (added Dec 18 2026, Daston's card). Public AppView API, keyless.
 * Only the account's own top-level posts: no reposts, no replies. NBA filter on all but all-NBA accounts.
 * Source name "Bluesky: <name>" and author = the person, so ratings (source_ratings.person) apply to the quotes.
 */
export interface BskyAccount { handle: string; name: string; allNba?: boolean; via?: string }
export const BSKY_ACCOUNTS: BskyAccount[] = [
  { handle: "nateduncannba.bsky.social", name: "Nate Duncan" },
  { handle: "derekbodner.bsky.social", name: "Derek Bodner" },
  { handle: "blakemurphy.bsky.social", name: "Blake Murphy" },
  { handle: "chrisherrington.bsky.social", name: "Chris Herrington" },
  { handle: "caitlinmaycooper.bsky.social", name: "Caitlin Cooper" },
  { handle: "howardbeck.bsky.social", name: "Howard Beck" },
  { handle: "nekiasnba.bsky.social", name: "Nekias Duncan" },
  { handle: "yossigozlan.bsky.social", name: "Yossi Gozlan" },
  { handle: "danfavale.bsky.social", name: "Dan Favale" },
  { handle: "hardwoodknocksnba.bsky.social", name: "Hardwood Knocks", allNba: true },
  // News breakers: factual reporting only (signings, trades, injuries), not analysis. via "insider-news" tags the source kind.
  // Checked Dec 18: Scotto active. Haynes (quiet since May 2025) and the Shams accounts (quiet since Feb 2025, unverified) skipped; Shams arrives via Hoops Rumors.
  { handle: "mikeascotto.bsky.social", name: "Michael Scotto", allNba: true, via: "insider-news" },
  // Hoops Rumors (@hoopsrumors) posts empty-text link cards only; cover it through its RSS feed instead.
];
const BSKY_API = "https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed";
const MIN_CHARS = 25;

interface FeedRow { post: { uri: string; author: { handle: string }; record?: { text?: string; createdAt?: string; reply?: unknown } }; reason?: unknown }

export function parseBskyFeed(rows: FeedRow[], acct: BskyAccount): InItem[] {
  const out: InItem[] = [];
  for (const r of rows) {
    const p = r.post;
    if (r.reason || p.author.handle !== acct.handle || p.record?.reply) continue; // reposts, pins by others, replies
    const text = (p.record?.text ?? "").replace(/[ \t]+/g, " ").trim();
    const d = new Date(p.record?.createdAt ?? "");
    if (text.length < MIN_CHARS || isNaN(d.getTime())) continue;
    if (!acct.allNba && !NBA_RE.test(text) && !TEAM_RE.test(text)) continue;
    const rkey = p.uri.split("/").pop();
    const first = text.split("\n")[0].trim();
    out.push({
      source: `Bluesky: ${acct.name}`,
      external_id: `bsky:${p.uri}`,
      title: first.length > 90 ? first.slice(0, 87) + "..." : first,
      url: `https://bsky.app/profile/${acct.handle}/post/${rkey}`,
      published_at: d.toISOString(),
      body: text,
      author: acct.name,
      via: acct.via ?? "bluesky",
    });
  }
  return out;
}
const TEAM_RE = /\b(Rockets|Warriors|Lakers|Celtics|Knicks|Nets|Sixers|76ers|Spurs|Wemby|Thunder|Nuggets|Jokic|Cavs|Cavaliers|Heat|Bucks|Suns|Mavs|Mavericks|Pistons|Raptors|Clippers|Kings|Pacers|Magic|Hawks|Hornets|Wizards|Bulls|Grizzlies|Pelicans|Jazz|Blazers|Timberwolves|Wolves|playoffs?|draft|free agen\w+|salary cap|luxury tax|apron)\b/i;

export async function bskyTick(env: Env, fetcher: typeof fetch = fetch, nowS = Math.floor(Date.now() / 1000)) {
  const last = Number((await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = 'bsky_last'").first<{ value: string }>())?.value ?? 0);
  if (nowS - last < EVERY_S) return { skipped: true };
  const total = { added: 0, duplicate: 0, skipped: 0 };
  const errors: string[] = [];
  for (const a of BSKY_ACCOUNTS) {
    try {
      const r = await fetcher(`${BSKY_API}?actor=${a.handle}&filter=posts_no_replies&limit=50`, { headers: { "user-agent": "nba-kb/1.0 (personal reader)" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = (await r.json()) as { feed?: FeedRow[] };
      const res = await ingestItems(env, parseBskyFeed(j.feed ?? [], a));
      total.added += res.added; total.duplicate += res.duplicate; total.skipped += res.skipped;
    } catch (e) { errors.push(`${a.handle}: ${(e as Error).message}`); }
  }
  if (errors.length === BSKY_ACCOUNTS.length) throw new Error(`every account failed, first: ${errors[0]}`);
  await env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('bsky_last', ?)").bind(String(nowS)).run();
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('bsky:last', ?)").bind(JSON.stringify({ at: nowS, ...total, errors })).run();
  return { ...total, errors };
}
