import type { Env } from "./ingest";
import { getSetting, setSetting } from "./jobs";

/** ASR spelling glossary. Whisper/Parakeet mangle player names ("Wembe", "Wimby", "Wembenyama"); the answer layer then quotes the mangled spelling.
 *  Rules are whole-word and case-preserving. Add new variants here, then set jobs_settings glossary_sweep=1 to re-sweep stored text (every change is logged in glossary_log and reversible). */
const rule = (words: string[], to: string): [RegExp, string] => [new RegExp(`\\b(?:${words.join("|")})\\b`, "gi"), to];
export const GLOSSARY: [RegExp, string][] = [
  // full name first (longer forms), so nickname rules never see a half-fixed word
  rule(["Wembenyama", "Wembany", "Wembeny", "Wimbyama", "Wimbanyama", "Wimbenyama", "Wembedyama", "Wimbaniama", "Wimbignan", "Wembeleama", "Wimbanyam", "Wembeama", "Wimbunyama", "Wembiama", "Wemby[- ]?Yama", "Wembe-?Yama", "Wimbayama", "Wimbeny", "Wimbany"], "Wembanyama"),
  rule(["Wembe", "Wimby", "Wemmy"], "Wemby"),
  rule(["Yaxl", "Yaxle", "Yaxal", "Yaksel", "Yaxell"], "Yaxel"),
];
/** Prefilters for the sweep (SQLite LIKE is case-insensitive for ASCII). */
export const GLOSSARY_LIKES = ["%wembe%", "%wimb%", "%wemmy%", "%wembany%", "%wembi%", "%wembeleama%", "%wemby-yama%", "%wemby yama%", "%yaxl%", "%yaxal%", "%yaksel%", "%yaxell%"];

const keepCase = (m: string, to: string) => (m[0] === m[0].toLowerCase() && m[0] !== m[0].toUpperCase() ? to[0].toLowerCase() + to.slice(1) : to);
export function applyGlossary(text: string): { text: string; changes: [string, string][] } {
  const changes: [string, string][] = [];
  for (const [re, to] of GLOSSARY) text = text.replace(re, (m) => { const r = keepCase(m, to); if (r !== m) changes.push([m, r]); return r; });
  return { text, changes };
}
/** Known mangled spellings still present in a text (answers, quotes). */
export function glossaryHits(text: string): string[] {
  const out = new Set<string>();
  for (const [re, to] of GLOSSARY) for (const m of text.matchAll(re)) if (keepCase(m[0], to) !== m[0]) out.add(m[0]);
  return [...out];
}

const TABLES: { t: string; col: string; fts?: string }[] = [
  { t: "segments", col: "text", fts: "segments_fts" }, { t: "passages", col: "text", fts: "passages_fts" },
  { t: "position_quotes", col: "quote" }, { t: "positions", col: "summary" }, { t: "topic_blocks", col: "outline" }, { t: "episode_digests", col: "summary" },
];
const DDL = "CREATE TABLE IF NOT EXISTS glossary_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, tbl TEXT NOT NULL, rid INTEGER NOT NULL, col TEXT NOT NULL, old TEXT NOT NULL, new TEXT NOT NULL)";

/** Cron step. While glossary_sweep=1: fix up to 60 rows per tick, table by table (cursor per table), logging old text; sets glossary_sweep=0 when done. */
export async function glossaryTick(env: Env): Promise<void> {
  if ((await getSetting(env, "glossary_sweep")) !== "1") return;
  await env.DB.prepare(DDL).run();
  for (const { t, col, fts } of TABLES) {
    const ck = `glossary_cursor:${t}`, cursor = Number(await getSetting(env, ck)) || 0;
    if (cursor < 0) continue; // finished
    const like = GLOSSARY_LIKES.map(() => `lower(${col}) LIKE ?`).join(" OR ");
    const rows = (await env.DB.prepare(`SELECT rowid id, ${col} v FROM ${t} WHERE rowid > ? AND (${like}) ORDER BY rowid LIMIT 60`).bind(cursor, ...GLOSSARY_LIKES).all<{ id: number; v: string }>()).results;
    if (!rows.length) { await setSetting(env, ck, "-1"); continue; }
    const stmts: D1PreparedStatement[] = [];
    for (const r of rows) {
      const fx = applyGlossary(String(r.v)); if (!fx.changes.length) continue;
      stmts.push(env.DB.prepare("INSERT INTO glossary_log (at, tbl, rid, col, old, new) VALUES (?,?,?,?,?,?)").bind(Math.floor(Date.now() / 1000), t, r.id, col, r.v, fx.text));
      stmts.push(env.DB.prepare(`UPDATE ${t} SET ${col} = ? WHERE rowid = ?`).bind(fx.text, r.id));
      if (fts) { stmts.push(env.DB.prepare(`INSERT INTO ${fts}(${fts}, rowid, text) VALUES ('delete', ?, ?)`).bind(r.id, r.v)); stmts.push(env.DB.prepare(`INSERT INTO ${fts}(rowid, text) VALUES (?, ?)`).bind(r.id, fx.text)); }
    }
    for (let i = 0; i < stmts.length; i += 40) await env.DB.batch(stmts.slice(i, i + 40));
    await setSetting(env, ck, String(rows[rows.length - 1].id));
    return; // one table slice per tick
  }
  await setSetting(env, "glossary_sweep", "0");
}
/** Rows still holding a mangled spelling, per table (for the nightly digest). */
export async function glossaryRemaining(env: Env): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const { t, col } of TABLES) {
    const like = GLOSSARY_LIKES.map(() => `lower(${col}) LIKE ?`).join(" OR ");
    const rows = (await env.DB.prepare(`SELECT ${col} v FROM ${t} WHERE ${like} LIMIT 400`).bind(...GLOSSARY_LIKES).all<{ v: string }>().catch(() => ({ results: [] as { v: string }[] }))).results;
    out[t] = rows.filter((r) => glossaryHits(String(r.v)).length).length;
  }
  return out;
}
