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
export function toParagraphObjs(segs, target = 600) {
  const out = []; let cur = "", start = 0;
  for (const s of segs) {
    const t = dec(s.text).replace(/\s+/g, " ").trim();
    if (!t || /^\[(music|applause|laughter)\]$/i.test(t)) continue;
    if (!cur) start = s.start ?? s.startMs / 1000;
    cur += (cur ? " " : "") + t;
    if (cur.length >= target && /[.?!]$/.test(t)) { out.push({ start, text: cur }); cur = ""; }
  }
  if (cur) out.push({ start, text: cur });
  return out;
}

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

// ---- NBA name/term correction (post-process Whisper output) ----
const fold = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let rowMin = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); rowMin = Math.min(rowMin, cur[j]); }
    if (rowMin > max) return max + 1; prev = cur;
  }
  return prev[b.length];
}

/** Returns {text, changes:[[from,to]]}. Conservative: explicit aliases first, then two-word player names within edit distance <=2 (>=85% similar) that are unambiguous. */
export function makeCorrector(names, aliases = {}) {
  const full = names.map((n) => ({ n, f: fold(n) }));
  const byLen = new Map(); for (const e of full) { const k = e.f.length; (byLen.get(k) ?? byLen.set(k, []).get(k)).push(e); }
  const exact = new Set(full.map((e) => e.f));
  const aliasList = Object.entries(aliases).sort((a, b) => b[0].length - a[0].length);
  return function correct(text) {
    const changes = [];
    for (const [from, to] of aliasList) {
      const re = new RegExp(`\\b${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
      text = text.replace(re, (m) => { if (m !== to) changes.push([m, to]); return to; });
    }
    // two capitalised words in a row: try to match a known full name
    text = text.replace(/\b([A-Z][a-z'’-]+) ([A-Z][a-z'’-]+(?:-[A-Z][a-z]+)?)\b/g, (m, a, b) => {
      const f = fold(m);
      if (exact.has(f) || f.length < 9) return m;
      const max = f.length >= 14 ? 2 : 1;
      let best = null, bestD = max + 1, tie = false;
      for (let L = f.length - max; L <= f.length + max; L++) for (const e of byLen.get(L) ?? []) {
        const d = lev(f, e.f, max); if (d < bestD) { best = e; bestD = d; tie = false; } else if (d === bestD && best && e.n !== best.n) tie = true;
      }
      if (!best || tie || bestD > max) return m;
      // require the last name to match closely so "Derek White" stays safe from random neighbors
      const lastOk = lev(fold(b), fold(best.n.split(" ").slice(-1)[0]), 1) <= 1;
      if (!lastOk) return m;
      changes.push([m, best.n]); return best.n;
    });
    return { text, changes };
  };
}

/** Whisper initial_prompt (it only uses ~224 tokens): terms, plus any known names mentioned in the episode title/description. */
export function buildPrompt(names, vocab, hintText = "", max = 600) {
  const hint = fold(hintText);
  const mentioned = names.filter((n) => n.length > 5 && hint.includes(fold(n)) ).slice(0, 25);
  const stars = ["Victor Wembanyama", "Nikola Jokić", "Luka Dončić", "Giannis Antetokounmpo", "Shai Gilgeous-Alexander", "Kristaps Porziņģis", "Kentavious Caldwell-Pope"];
  return ("NBA podcast. Names and terms: " + [...new Set([...mentioned, ...stars, ...vocab.terms])].join(", ") + ".").slice(0, max);
}

/** mlx_whisper can write bare NaN/Infinity as a segment value, which JSON.parse rejects. Only value positions are touched; text is left alone. */
export function parseWhisperJson(raw) {
  return JSON.parse(raw.replace(/("[a-z_]+":\s*)(?:NaN|-?Infinity)(?=\s*[,}\]])/g, "$1null"));
}
