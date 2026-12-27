import { ingestItems, type Env, type InItem } from "./ingest";
import { parseFeed } from "./kbhoops";
import { nameIndex } from "./namelist";
import type { NameIndex } from "./names";
import { namesIn, sentences } from "./bigstories";

/**
 * Front Office Sports (sports business: lawsuits, shoe deals, TV money) via its public RSS feed. Added Dec 27 2026 on Daston's card.
 * robots.txt (checked Dec 27) allows it. One request every 3h. The feed holds its newest 50 articles in full, about five days' worth (Dec 27).
 * It covers every sport, so only NBA articles are kept. They become searchable text like Hoops Rumors, and src/bigstories.ts sizes them.
 */
export const FOS_FEED = "https://frontofficesports.com/feed/";
export const FOS_SOURCE = "Front Office Sports";
const EVERY_S = 3 * 3600;
const OTHER = /\b(NFL|NHL|MLB|MLS|NWSL|WNBA|NCAA|CFP|PGA|LIV|TGL|UFC|WWE|F1|NASCAR|college|Super Bowl|World Cup|World Series|Stanley Cup|Olympics?)\b/i;

/** The headline or the first two sentences say NBA; or the headline names an NBA team or a current player, the article doesn't open on another sport, and it says NBA somewhere or names a second team or player and no other sport (the Kings and the "Bucs" exist elsewhere too). */
export function isNba(p: Pick<InItem, "title" | "body">, ix: NameIndex): boolean {
  const opening = `${p.title}. ${sentences(p.body ?? "").slice(0, 2).join(". ")}`;
  if (/\bNBA\b/.test(p.title)) return true;
  if (OTHER.test(p.title)) return false;
  if (/\bNBA\b/.test(opening)) return true;
  if (OTHER.test(opening)) return false;
  const teams = new Set([...ix.byKey.values()].map((n) => n.team)); // teams with a current player: the list also holds the Yankees and the Aces
  const ours = (text: string) => namesIn(text, ix).filter((k) => teams.has(k) || ix.byKey.get(k)!.team != null);
  if (!ours(p.title).length) return false;
  const body = p.body ?? "";
  return /\bNBA\b/.test(body) || (!OTHER.test(body) && ours(`${p.title}. ${body}`).length > 1);
}

export async function fosTick(env: Env, fetcher: typeof fetch = fetch, nowS = Math.floor(Date.now() / 1000)) {
  const last = Number((await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = 'fos_last'").first<{ value: string }>())?.value ?? 0);
  if (nowS - last < EVERY_S) return { skipped: true };
  const r = await fetcher(FOS_FEED, { headers: { "user-agent": "nba-kb/1.0 (personal RSS reader)" } });
  if (!r.ok) throw new Error(`front office sports feed HTTP ${r.status}`);
  const { items, skippedTeasers } = parseFeed(await r.text(), { source: FOS_SOURCE, id: "fos", via: "fos-rss", minBody: 600 });
  if (!items.length) throw new Error("front office sports feed had no full articles"); // it always holds dozens
  const ix = await nameIndex(env), nba = items.filter((p) => isNba(p, ix));
  const res = await ingestItems(env, nba);
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('fos_last', ?)").bind(String(nowS)),
    env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('fos:last', ?)").bind(JSON.stringify({ at: nowS, seen: items.length, nba: nba.length, skippedTeasers, ...res })),
  ]);
  return res;
}
