/**
 * The NBA videos people watched most on YouTube in the last three days, so Daston hears about the drama Deanna sees there (his card, Dec 27 2026).
 * A title is what an uploader claims: show it as talk, link to the video, and never use it as a fact or in a story's size.
 * YouTube's rules (developer policies, read Dec 27 2026): keep nothing past 30 days, name YouTube as the source, don't mix its results with others in one list.
 * Free: 3 of the 100 searches a day the key allows. Without the key it does nothing.
 */
import type { Env } from "./ingest";
import { getSetting } from "./jobs";
import { nameIndex } from "./namelist";
import { namesIn } from "./bigstories";
import type { NameIndex } from "./names";
import { etDay } from "./spend";
import { ytGet } from "./youtube";

export interface Video { id: string; title: string; channel: string; views: number; publishedAt: string; who: string[] }
/** Shorts take every top spot in a plain search, so the longer videos (4 to 20 minutes) get searches of their own. */
const SEARCHES: Record<string, string>[] = [{ q: "NBA" }, { q: "NBA", videoDuration: "medium" }, { q: "NBA drama", videoDuration: "medium" }], MIN_VIEWS = 50_000, WINDOW = 3 * 86400_000, KEEP = 29 * 86400_000;
/** Games and their clips are covered by our own game reports, and other sports and video games aren't NBA talk. */
const NOT_TALK = /highlights?\b|full game|recap|\blive\b.*\bvs\b|top \d+ plays|2k\d*\b|\bwnba\b|of all time|every year|\bnfl\b|\bcollege\b|box break|trading cards?|parlay|\bpicks\b.*\b(bets?|today)\b|\bprize ?picks\b/i;
const text = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();

/** Kept only when it names a player, coach or team we know: a big NBA video about nobody in particular isn't news. */
export function videosFrom(list: any, ix: NameIndex): Video[] {
  const out: Video[] = [];
  for (const v of list?.items ?? []) {
    const title = text(v.snippet?.title ?? ""), channel = text(v.snippet?.channelTitle ?? ""), views = Number(v.statistics?.viewCount ?? 0);
    if (!title || views < MIN_VIEWS || channel === "NBA" || NOT_TALK.test(title)) continue;
    const who = namesIn(title.replace(/#(\w+)/g, " "), ix); if (who.length) out.push({ id: v.id, title, channel, views, publishedAt: v.snippet.publishedAt, who });
  }
  return out.sort((a, b) => b.views - a.views);
}
/** Once a day, from 5 AM ET so it is ready for the morning brief. */
export async function ytTick(env: Env, now = new Date(), fetcher: typeof fetch = fetch): Promise<{ saved: number } | null> {
  if (!env.YOUTUBE_API_KEY) return null;
  const day = etDay(now), hour = +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", hourCycle: "h23" }).format(now);
  const last = await getSetting(env, "yt_day"); // "0" when never run: then it goes at once, so clearing the setting runs it by hand
  if (last === day || (hour < 5 && last !== "0")) return null;
  await env.DB.prepare("DELETE FROM yt_videos WHERE fetched_at < ?").bind(new Date(+now - KEEP).toISOString()).run(); // first, so a failed search never keeps rows too long
  // marked before searching: a bad key or a changed API fails once a day, not every minute
  await env.DB.prepare("INSERT OR REPLACE INTO jobs_settings (key, value) VALUES ('yt_day', ?)").bind(day).run();
  const ids = new Set<string>(), after = new Date(+now - WINDOW).toISOString().replace(/\.\d+/, "");
  for (const s of SEARCHES) for (const x of (await ytGet(env, "search", { part: "id", type: "video", ...s, order: "viewCount", publishedAfter: after, regionCode: "US", relevanceLanguage: "en", maxResults: "50" }, fetcher)).items ?? []) if (x.id?.videoId) ids.add(x.id.videoId);
  const all = [...ids], ix = await nameIndex(env), found: Video[] = [];
  for (let i = 0; i < all.length; i += 50) found.push(...videosFrom(await ytGet(env, "videos", { part: "snippet,statistics", id: all.slice(i, i + 50).join(",") }, fetcher), ix));
  const at = now.toISOString();
  for (const v of found) await env.DB.batch([
    env.DB.prepare("INSERT INTO yt_videos (video_id, title, channel, views, published_at, fetched_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(video_id) DO UPDATE SET title = excluded.title, views = excluded.views, fetched_at = excluded.fetched_at").bind(v.id, v.title, v.channel, v.views, v.publishedAt, at),
    env.DB.prepare("DELETE FROM yt_names WHERE video_id = ?").bind(v.id), ...v.who.map((k) => env.DB.prepare("INSERT INTO yt_names (video_id, who) VALUES (?, ?)").bind(v.id, k))]);
  return { saved: found.length };
}
/** The most watched since a time, or about one person or team. Show them in their own group, marked as YouTube's, linked with `videoLink`. */
export async function mostWatched(env: Env, since: Date, q: { who?: string; limit?: number } = {}): Promise<Video[]> {
  const r = await env.DB.prepare(`SELECT v.*, (SELECT json_group_array(who) FROM yt_names WHERE video_id = v.video_id) who FROM yt_videos v WHERE v.published_at >= ?1 AND (?2 IS NULL OR EXISTS (SELECT 1 FROM yt_names n WHERE n.video_id = v.video_id AND n.who = ?2)) ORDER BY v.views DESC LIMIT ?3`)
    .bind(since.toISOString(), q.who ?? null, q.limit ?? 10).all<any>();
  return r.results.map((v) => ({ id: v.video_id, title: v.title, channel: v.channel, views: v.views, publishedAt: v.published_at, who: JSON.parse(v.who) }));
}
export const videoLink = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
