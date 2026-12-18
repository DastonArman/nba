import type { Env } from "./ingest";

/** Text-only items (newsletters, RSS posts) have no audio turns. To make them searchable they get paragraph-sized segments
 *  with the author as speaker; the passage job then cuts and embeds them like any turn. They are marked done under tranche -8
 *  so intake never extracts them (no positions, unreviewed by the quality gates) and the monitors ignore them. */
const dec = (s: string) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ");

/** Paragraphs merged to about 1,200 characters, none above 3,000. */
export function textSegments(body: string): string[] {
  const paras = dec(body).replace(/\r/g, "").split(/\n\s*\n|\n/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = []; let cur = "";
  for (const p of paras) {
    if (cur && cur.length + p.length > 1200) { out.push(cur); cur = ""; }
    cur = cur ? cur + "\n" + p : p;
    while (cur.length > 3000) { let cut = cur.lastIndexOf(" ", 2400); if (cut < 1500) cut = 2400; out.push(cur.slice(0, cut)); cur = cur.slice(cut).trim(); }
  }
  if (cur) out.push(cur);
  return out;
}

/** Newsletters sent under a brand name are written by one person; positions need a real holder, not "TrueHoop". */
const NEWSLETTER_AUTHORS: Record<string, string> = { "Dunc'd On Prime": "Nate Duncan", "TrueHoop": "Henry Abbott" };
/** Event notices and other promos carry no takes; they stay searchable but are never extracted. */
export const isPromoPost = (title: string) => /going live|^\s*🗓/i.test(title);
export const newsletterAuthor = (a: string) => NEWSLETTER_AUTHORS[a] ?? a;

/** `extract` false (default) marks the item done under tranche -8 so intake skips it; true leaves it for intake (single-narrator eligibility). */
export async function addTextSegments(env: Env, itemId: number, author: string, body: string, extract = false): Promise<number> {
  const segs = textSegments(body);
  if (!segs.length) return 0;
  const stmts = segs.map((t, i) => env.DB.prepare(
    "INSERT INTO segments (item_id, idx, start_s, speaker, probably, conf, kind, text) VALUES (?,?,NULL,?,0,NULL,'analysis',?)",
  ).bind(itemId, i, author, t));
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  if (!extract) await env.DB.prepare("INSERT OR IGNORE INTO kb_done_items (item_id, tranche, done_at) VALUES (?, -8, ?)").bind(itemId, Math.floor(Date.now() / 1000)).run();
  return segs.length;
}
