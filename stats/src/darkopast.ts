/**
 * DARKO's rating of a player at the end of every past season, for the line over his career (Daston, Dec 29 2026: trend lines "especially if we could get historical EPM"; past EPM may not be shown on a page like his).
 * Read from the season table on his own page at darko.app, once a season for each player. Never from its dated pages (?asof=): its robots.txt keeps automatic readers off those.
 * This season's number is not read here: it is in stat_latest, renewed every day by src/darko.ts.
 */
export type Dpm = [dpm: number, off: number, def: number];
export const darkoPage = (nbaId: string) => `https://darko.app/player/${nbaId}`;
const words = (html: string) => html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").replace(/&minus;|&#8722;|&#x2212;|−|–/g, "-").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
const number = (s: string | undefined): number | null => { const m = /^([+-]?) ?(\d{0,2}\.\d+)$/.exec(s ?? ""); return m ? (m[1] === "-" ? -1 : 1) * +m[2] : null; };

/** Every season before `season` on his page. Throws when the page isn't laid out as expected, so a changed page never turns into wrong numbers: the three columns are found by name, and offense plus defense must make the whole. */
export function parseSeasons(html: string, season: string): Record<string, Dpm> {
  for (const [table] of html.matchAll(/<table[\s\S]*?<\/table>/g)) {
    const rows = [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([r]) => [...r.matchAll(/<t[hd]\b[\s\S]*?<\/t[hd]>/g)].map(([c]) => words(c)));
    const head = rows.find((r) => r.some((c) => /^Season\b/.test(c)) && r.some((c) => /^DPM\b/.test(c))); if (!head) continue;
    const at = ["Season", "DPM", "Off", "Def"].map((n) => head.findIndex((c) => new RegExp(`^${n}\\b`).test(c))); if (at.some((i) => i < 0)) continue;
    const out: Record<string, Dpm> = {};
    for (const r of rows) {
      const y = /^(\d{4}-\d\d)\b/.exec(r[at[0]] ?? "")?.[1]; if (!y || y >= season) continue;
      const v = at.slice(1).map((i) => number(r[i])); if (v.some((x) => x == null)) continue; // a season he sat out has dashes
      const [d, o, e] = v as Dpm; if (Math.abs(d) > 20 || Math.abs(o + e - d) > 0.03) throw new Error(`darko: ${y} doesn't add up (${d}, ${o}, ${e})`);
      if (out[y]) throw new Error(`darko: ${y} is listed twice`); out[y] = [d, o, e];
    }
    return out;
  }
  throw new Error("darko: season table not found");
}

const TABLE = "CREATE TABLE IF NOT EXISTS darko_past (player_id INTEGER PRIMARY KEY, read_in TEXT NOT NULL, read_at TEXT NOT NULL, data TEXT, note TEXT)"; // as in migrations/0014_darko_past.sql
/** Players on a team now who played before this season and weren't read yet, those with the most games first. Slowly: about 450 pages, once a season. One that failed waits a day, and three failures with nothing read stop the day's work. */
export async function fillDarkoPast(env: { DB: D1Database }, getText: (u: string) => Promise<string>, season: string, max = 30, gapMs = 1500, now = new Date()) {
  const db = env.DB, at = now.toISOString(), since = new Date(now.getTime() - 86400_000).toISOString(); await db.prepare(TABLE).run();
  const day = await db.prepare("SELECT SUM(note IS NULL) ok, SUM(note IS NOT NULL) bad FROM darko_past WHERE read_at >= ?").bind(since).first<{ ok: number; bad: number }>(); let ok = day?.ok ?? 0, bad = day?.bad ?? 0;
  const men = (await db.prepare(`SELECT p.player_id pid, p.nba_id nba FROM players p LEFT JOIN darko_past d ON d.player_id = p.player_id LEFT JOIN season_marks m ON m.player_id = p.player_id AND m.season = ?1
    WHERE p.team_espn_id IS NOT NULL AND p.nba_id IS NOT NULL AND EXISTS (SELECT 1 FROM season_marks x WHERE x.player_id = p.player_id AND x.season < ?1)
      AND (d.player_id IS NULL OR (d.note IS NULL AND d.read_in <> ?1) OR (d.note IS NOT NULL AND d.read_at < ?2)) ORDER BY json_extract(m.data, '$.gp') DESC, p.player_id LIMIT ?3`).bind(season, since, max).all<{ pid: number; nba: string }>()).results;
  let read = 0; const failed: string[] = [];
  for (const [i, p] of men.entries()) {
    if (!ok && bad >= 3) break; if (i && gapMs) await new Promise((r) => setTimeout(r, gapMs));
    try { const s = parseSeasons(await getText(darkoPage(p.nba)), season); await db.prepare("INSERT OR REPLACE INTO darko_past (player_id, read_in, read_at, data, note) VALUES (?,?,?,?,NULL)").bind(p.pid, season, at, JSON.stringify(s)).run(); read++; ok++; }
    catch (e: any) { const note = String(e.message).slice(0, 200); failed.push(`${p.pid}: ${note}`); bad++; await db.prepare("INSERT INTO darko_past (player_id, read_in, read_at, note) VALUES (?,?,?,?) ON CONFLICT(player_id) DO UPDATE SET read_at = excluded.read_at, note = excluded.note").bind(p.pid, season, at, note).run(); }
  }
  if (failed.length) console.warn("reading DARKO's past seasons failed:", failed.slice(0, 3)); return { read, failed };
}
