/** Display labels: transcript speaker/show strings can carry labeler noise ("Daily Dunks (news read)", "Coach Daniel (Daniel Li)", "(audio)"). */
export function cleanSpeaker(v: string | null): string | null {
  if (!v) return v;
  if (/news read/i.test(v)) return "News read";
  const m = v.match(/^(.+?)\s*\((.+)\)$/);
  return m ? m[2].trim() : v.replace(/[()]/g, "").trim();
}
export const cleanShow = (v: string | null) => (v ? v.replace(/\s*\((?:audio|video)\)\s*$/i, "").replace(/\s*\(.+\)$/, "").trim() : v);
/** A podcast feed, not an episode page. Feeds never leave the server: a paid show's feed address carries the subscriber's private key (Dunc'd On Prime), and a browser can't play one anyway. */
export const isFeed = (url: string): boolean => { try { const u = new URL(url); return !/^https?:$/.test(u.protocol) || /^(?:feeds?|rss)\./i.test(u.hostname) || /\.(?:rss|xml)$|\/(?:feed|rss)\/?$/i.test(u.pathname) || /(?:^|\.)supportingcast\.fm$/i.test(u.hostname); } catch { return true; } };
/** The only way an item's stored address becomes a link someone (or a model) can see. */
export const sourceLink = (url: string | null | undefined, start?: number | null): string | null => (!url || isFeed(url) ? null : start != null ? `${url}${url.includes("?") ? "&" : "?"}t=${Math.floor(start)}` : url);
/** Also run on saved answers when they are shown: older ones were stored with feed links. */
export const cleanSrc = <T extends { speaker: string | null; show: string | null; link?: string | null }>(s: T): T => ({ ...s, speaker: cleanSpeaker(s.speaker), show: cleanShow(s.show), ...(s.link ? { link: sourceLink(s.link) } : {}) });
/**
 * A take's summary, to select from `positions` (alias p unless said). It was written before some guests were identified, so 688 of them opened with
 * "Guest A says" beside a speaker whose name we know (found Dec 28 2026). Only a label the line opens with is the speaker himself; one further in can be someone else.
 */
export const saidSummary = (p = "p") => `CASE WHEN ${p}.summary GLOB 'Guest [A-Z][ '',]*' AND ${p}.speaker NOT GLOB 'Guest [A-Z]' THEN replace(${p}.summary, substr(${p}.summary, 1, 7), ${p}.speaker) ELSE ${p}.summary END`;
