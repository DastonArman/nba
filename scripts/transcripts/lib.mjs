// Pure helpers (no network) so they can be unit-tested.
const dec = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'");
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? dec(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).trim() : null; };

/** Podcast RSS -> episodes newer than `since` (Date). */
export function parseFeed(xml, since) {
  const out = [];
  for (const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/g)) {
    const x = m[0];
    const date = new Date(tag(x, "pubDate") ?? "");
    const audio = x.match(/<enclosure[^>]*\burl="([^"]+)"/)?.[1];
    const guid = tag(x, "guid") ?? audio;
    if (isNaN(date) || !audio || date < since) continue;
    out.push({ guid, title: tag(x, "title") ?? "(untitled)", date: date.toISOString(), audio: dec(audio), link: tag(x, "link") });
  }
  return out;
}

/** YouTube channel Atom feed -> videos newer than `since`. */
export function parseYtFeed(xml, since) {
  const out = [];
  for (const m of xml.matchAll(/<entry>[\s\S]*?<\/entry>/g)) {
    const x = m[0];
    const id = tag(x, "yt:videoId"), date = new Date(tag(x, "published") ?? "");
    if (!id || isNaN(date) || date < since) continue;
    out.push({ id, title: tag(x, "title") ?? "(untitled)", date: date.toISOString() });
  }
  return out;
}

const ts = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return (h ? `${h}:${String(m).padStart(2, "0")}` : `${m}`) + `:${String(s % 60).padStart(2, "0")}`; };

/** Timed segments [{startMs, text}] -> paragraphs of ~600 chars, each prefixed "[mm:ss] ". */
export function toParagraphs(segs, target = 600) {
  const paras = []; let cur = "", start = 0;
  for (const s of segs) {
    const t = dec(s.text).replace(/\s+/g, " ").trim();
    if (!t || /^\[(music|applause|laughter)\]$/i.test(t)) continue;
    if (!cur) start = s.startMs;
    cur += (cur ? " " : "") + t;
    if (cur.length >= target && /[.?!]$/.test(t)) { paras.push(`[${ts(start)}] ${cur}`); cur = ""; }
  }
  if (cur) paras.push(`[${ts(start)}] ${cur}`);
  return paras.join("\n\n");
}

/** YouTube json3 caption payload -> segments. */
export function json3ToSegs(j) {
  return (j.events ?? []).filter((e) => e.segs).map((e) => ({ startMs: e.tStartMs ?? 0, text: e.segs.map((s) => s.utf8).join("") }));
}
