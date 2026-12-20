/**
 * Pregame read: a short per-game synthesis (season so far, storylines, rotation check) written by Haiku 5.5
 * from the stats database + the library, built only the first time someone opens that game, then saved.
 * Numbers on screen come from the database directly; the model writes only the short sentences.
 */
import type { Env } from "./ingest";
import { esc } from "./ui";
import { getEvidence } from "./kbevidence";
import { queryTeam } from "../stats/src/teamquery";
import { MODELS, PRICES } from "./kbreplay";
import { trimQuote, seasonOf, type Side } from "./live";

export interface RotRow { espn_id: string; name: string; side: "home" | "away"; gp: number; mpg: number; ppg: number; rpg: number; apg: number; ts: number | null; epm: number | null; dpm: number | null }
export interface Quote { speaker: string; show: string; published: string; text: string; link: string | null }
export interface PreRead {
  season: { away: string; home: string }; storylines: string[]; notes: Record<string, string>;
  rotation: RotRow[]; quotes: Quote[]; teams: { away: TeamLine | null; home: TeamLine | null };
  stats_as_of: string | null; model: string; usd: number; at: string;
}
interface TeamLine { net: string; net_rank: number | null; off_rank: number | null; def_rank: number | null; games: number }

const LIVE_READS_DDL = "CREATE TABLE IF NOT EXISTS live_reads (event_id TEXT PRIMARY KEY, at INTEGER NOT NULL, model TEXT NOT NULL, usd REAL NOT NULL DEFAULT 0, status TEXT NOT NULL, read TEXT, error TEXT)";
export const ensureLiveReads = (env: Env) => env.DB.prepare(LIVE_READS_DDL).run();
/** Month-to-date pregame-read spend, added to the website chat cap. */
export async function liveReadSpend(env: Env, since: number): Promise<number> {
  try { return (await env.DB.prepare("SELECT COALESCE(SUM(usd),0) s FROM live_reads WHERE at >= ?").bind(since).first<{ s: number }>())?.s ?? 0; } catch { return 0; }
}

/** Top players by total minutes on each team's ESPN roster, with PBPStats per-game numbers plus EPM/DARKO when stored. */
export async function rotation(db: D1Database, teamEspnId: string, side: "home" | "away", season: string, n = 7): Promise<{ rows: RotRow[]; asOf: string | null }> {
  const rows = (await db.prepare(`SELECT p.player_id, p.espn_id, p.name, l.vals, s.source_as_of,
      (SELECT vals FROM stat_latest WHERE source='dunksandthrees' AND dataset='epm' AND season=l.season AND phase='regular' AND entity_kind='player' AND entity_id=p.player_id) epm,
      (SELECT vals FROM stat_latest WHERE source='darko' AND dataset='dpm' AND season=l.season AND phase='regular' AND entity_kind='player' AND entity_id=p.player_id) dpm
    FROM players p JOIN stat_latest l ON l.entity_id = p.player_id AND l.entity_kind='player' AND l.source='pbpstats' AND l.dataset='totals' AND l.phase='regular' AND l.split='player' AND l.season = ?
    JOIN snapshots s ON s.snapshot_id = l.snapshot_id WHERE p.team_espn_id = ?`).bind(season, teamEspnId).all<{ espn_id: string; name: string; vals: string; source_as_of: string; epm: string | null; dpm: string | null }>()).results;
  let asOf: string | null = null;
  const out = rows.map((r) => {
    const v = JSON.parse(r.vals) as Record<string, number>, gp = v.GamesPlayed || 0;
    const fga = (v.FG2A ?? 0) + (v.FG3A ?? 0), tsa = fga + 0.44 * (v.FTA ?? 0);
    if (!asOf || r.source_as_of > asOf) asOf = r.source_as_of;
    return { espn_id: String(r.espn_id), name: r.name, side, gp, min: v.Minutes ?? 0, mpg: gp ? Math.round((v.Minutes ?? 0) / gp) : 0, ppg: gp ? (v.Points ?? 0) / gp : 0, rpg: gp ? (v.Rebounds ?? 0) / gp : 0, apg: gp ? (v.Assists ?? 0) / gp : 0,
      ts: tsa >= 30 ? Math.round((100 * (v.Points ?? 0)) / (2 * tsa)) : null,
      epm: r.epm ? (JSON.parse(r.epm).tot ?? null) : null, dpm: r.dpm ? (JSON.parse(r.dpm).dpm ?? null) : null };
  }).filter((r) => r.gp >= 3).sort((a, b) => b.min - a.min).slice(0, n).map(({ min: _m, ...r }) => r);
  return { rows: out, asOf };
}

async function teamLine(db: D1Database, abbr: string, season: string): Promise<TeamLine | null> {
  const t: any = await queryTeam(db, { team: abbr, season, topOnOff: 0 }).catch(() => null);
  if (!t?.ok) return null;
  const rank = (label: string) => { const r = t.ratings.find((x: any) => x.label === label); return r?.pct_rank == null ? null : Math.round(r.pct_rank); };
  return { net: t.ratings[0].display, net_rank: rank("Net rating"), off_rank: rank("Offensive rating"), def_rank: rank("Defensive rating"), games: t.games };
}

const SCHEMA = {
  type: "object", additionalProperties: false, required: ["season_away", "season_home", "storylines", "notes"],
  properties: {
    season_away: { type: "string" }, season_home: { type: "string" },
    storylines: { type: "array", items: { type: "string" } },
    notes: { type: "array", items: { type: "object", additionalProperties: false, required: ["player", "note"], properties: { player: { type: "string" }, note: { type: "string" } } } },
  },
};
const SYSTEM = `You write a short pregame read for one NBA game for a fan checking his phone. Use ONLY the data given: team numbers, rotation numbers, injuries and library passages. Never add stats, injuries, trades or roster facts from memory, and never say a player is on a team unless the data lists him there.
Output JSON:
- season_away, season_home: one sentence each (max 22 words) on how that team's season has gone, from its record and ratings. Use percentile ranks in words ("top-10 defense" only if the rank supports it: rank 67+ of 100 is top third).
- storylines: 2 or 3 items, max 25 words each, the most interesting things going into tonight. When a storyline uses a library passage, name the speaker, show and date in plain words ("Lowe, Zach Lowe Show, Dec 17"). Report what was said; do not stretch it. Keep the speaker's caveat.
- notes: one note per rotation player listed, max 12 words, on how his season is going, from his numbers (and a passage if one is about him). Name the model when citing EPM or DARKO.
Whole numbers. No hype, no filler, no emojis.`;

const r0 = (x: number) => Math.round(x);
function promptOf(g: { away: Side; home: Side }, teams: PreRead["teams"], rot: RotRow[], inj: { side: string; name: string; status: string }[], quotes: Quote[], asOf: string | null): string {
  const tl = (s: "away" | "home") => { const t = teams[s], sd = g[s]; return `${sd.name} (${sd.abbr}), record ${sd.record || "n/a"}${t ? `, net rating ${t.net} (percentile ${t.net_rank ?? "n/a"}), offense percentile ${t.off_rank ?? "n/a"}, defense percentile ${t.def_rank ?? "n/a"}, ${t.games} games (PBPStats)` : ""}`; };
  const pl = (s: "away" | "home") => rot.filter((r) => r.side === s).map((r) => `- ${r.name}: ${r.gp} games, ${r.mpg} min, ${r0(r.ppg)} pts, ${r0(r.rpg)} reb, ${r0(r.apg)} ast, TS ${r.ts ?? "n/a"}%${r.epm != null ? `, EPM ${r.epm.toFixed(1)}` : ""}${r.dpm != null ? `, DARKO DPM ${r.dpm.toFixed(1)}` : ""}`).join("\n");
  return `Away: ${tl("away")}\nHome: ${tl("home")}\nStats as of ${asOf ?? "n/a"}.\n\n${g.away.abbr} rotation (by minutes):\n${pl("away")}\n\n${g.home.abbr} rotation:\n${pl("home")}\n\nInjury report (ESPN): ${inj.length ? inj.map((i) => `${i.name} (${i.side === "home" ? g.home.abbr : g.away.abbr}) ${i.status}`).join("; ") : "none listed"}\n\nLibrary passages, last 14 days:\n${quotes.length ? quotes.map((q, i) => `[${i + 1}] ${q.speaker}, ${q.show}, ${q.published}: "${q.text}"`).join("\n") : "none"}`;
}

export async function callHaiku(env: Env, system: string, user: string): Promise<{ data: any; usd: number }> {
  if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY not set");
  const res = await fetch(`${env.ANTHROPIC_BASE ?? "https://api.anthropic.com"}/v1/messages`, {
    method: "POST", headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODELS.haiku, max_tokens: 4000, system, output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } }, messages: [{ role: "user", content: user }] }),
  });
  if (!res.ok) throw new Error(`messages ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j: any = await res.json();
  if (j.stop_reason === "refusal") throw new Error("model declined");
  const text = (j.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  const p = PRICES[MODELS.haiku], u = j.usage ?? {};
  const usd = (((u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 1.25 + (u.cache_read_input_tokens ?? 0) * 0.1) * p.in + (u.output_tokens ?? 0) * p.out) / 1e6;
  return { data: JSON.parse(text), usd };
}

/** Builds and stores the read. Safe to call twice: the second call sees the stored row and returns. */
export async function buildRead(env: Env, g: { id: string; away: Side; home: Side; injuries: { side: "home" | "away"; name: string; status: string }[] }, budgetOk: () => Promise<boolean>, now = new Date(), llm = callHaiku): Promise<PreRead | null> {
  await ensureLiveReads(env);
  const have = await env.DB.prepare("SELECT status FROM live_reads WHERE event_id = ?").bind(g.id).first<{ status: string }>();
  if (have?.status === "ok") return null;
  if (have?.status === "building" && (await env.DB.prepare("SELECT at FROM live_reads WHERE event_id = ?").bind(g.id).first<{ at: number }>())!.at > now.getTime() / 1000 - 120) return null;
  if (!(await budgetOk())) return null;
  const at = Math.floor(now.getTime() / 1000);
  await env.DB.prepare("INSERT OR REPLACE INTO live_reads (event_id, at, model, usd, status) VALUES (?, ?, ?, 0, 'building')").bind(g.id, at, MODELS.haiku).run();
  try {
    const season = seasonOf(now), db = env.STATS_DB;
    if (!db) throw new Error("stats database is not connected");
    const [ra, rh, ta, th] = await Promise.all([rotation(db, g.away.id, "away", season), rotation(db, g.home.id, "home", season), teamLine(db, g.away.abbr, season), teamLine(db, g.home.abbr, season)]);
    const since = new Date(now.getTime() - 14 * 86400_000).toISOString().slice(0, 10);
    const quotes: Quote[] = [], seen = new Set<number>();
    for (const s of [g.away, g.home]) {
      const r: any = await getEvidence(env, { query: s.name, since, limit: 4 }).catch(() => null);
      for (const h of (r?.hits ?? []).slice(0, 3)) {
        if (seen.has(h.segment_id) || !h.speaker) continue;
        seen.add(h.segment_id);
        quotes.push({ speaker: String(h.speaker), show: String(h.show), published: String(h.published ?? ""), text: trimQuote(String(h.text), 400), link: h.link ?? null });
      }
    }
    const rot = [...ra.rows, ...rh.rows], asOf = [ra.asOf, rh.asOf].filter(Boolean).sort().pop() ?? null;
    const teams = { away: ta, home: th };
    const { data, usd } = await llm(env, SYSTEM, promptOf(g, teams, rot, g.injuries, quotes, asOf));
    const notes: Record<string, string> = {};
    for (const n of data.notes ?? []) if (rot.some((r) => r.name === n.player)) notes[n.player] = String(n.note).slice(0, 120);
    const read: PreRead = { season: { away: String(data.season_away ?? ""), home: String(data.season_home ?? "") }, storylines: (data.storylines ?? []).slice(0, 3).map((s: unknown) => String(s).slice(0, 240)),
      notes, rotation: rot, quotes: quotes.map((q) => ({ ...q, text: trimQuote(q.text, 260) })), teams, stats_as_of: asOf, model: MODELS.haiku, usd, at: now.toISOString() };
    await env.DB.prepare("UPDATE live_reads SET status='ok', usd=?, read=? WHERE event_id=?").bind(usd, JSON.stringify(read), g.id).run();
    return read;
  } catch (e) {
    await env.DB.prepare("UPDATE live_reads SET status='failed', error=? WHERE event_id=?").bind(String((e as Error).message ?? e).slice(0, 300), g.id).run();
    return null;
  }
}

export async function storedRead(env: Env, id: string): Promise<{ status: string; read: PreRead | null; at: number } | null> {
  await ensureLiveReads(env);
  const r = await env.DB.prepare("SELECT status, read, at FROM live_reads WHERE event_id = ?").bind(id).first<{ status: string; read: string | null; at: number }>();
  return r ? { status: r.status, read: r.read ? JSON.parse(r.read) : null, at: r.at } : null;
}

const short = (n: string) => { const p = n.split(" "); return p.length > 1 && !/^(Jr\.?|Sr\.?|II|III|IV)$/.test(p[p.length - 1]) ? p.slice(1).join(" ") : p.slice(-2).join(" "); };
export function renderRead(r: PreRead, g: { away: Side; home: Side }, open: boolean): string {
  const date = (d: string) => (d ? new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "");
  const saved = new Date(r.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
  const dot = (s: "home" | "away" | null) => `<span class="dt" style="background:${s ? g[s].color : "var(--mut)"}"></span>`;
  const rot = (["away", "home"] as const).map((s, k) => r.rotation.filter((p) => p.side === s).map((p, i) =>
    `<div class="pl${k && !i ? " sep" : ""}"><span><span class="dt" style="display:inline-block;margin:0 8px 1px 0;background:${g[s].color}"></span>${esc(short(p.name))}</span><span>${Math.round(p.ppg)} pts</span><span>${p.ts == null ? "" : p.ts + " TS"}</span></div>${r.notes[p.name] ? `<div class="nt">${esc(r.notes[p.name])}</div>` : ""}`).join("")).join("");
  const quotes = r.quotes.length ? `<details class="more"><summary>Quotes behind this (${r.quotes.length})</summary>${r.quotes.map((q) => `<p class="qt">“${esc(q.text)}”</p><div class="by">${esc(q.speaker)}, ${esc(q.show)}, ${esc(date(q.published))}${q.link ? ` · <a href="${esc(q.link)}" rel="noopener">Listen</a>` : ""}</div>`).join("")}</details>` : "";
  return `<details class="more pre"${open ? " open" : ""}><summary>Pregame read</summary>
<div class="bx"><div class="lab">Season so far</div><div class="mo">${dot("away")}<span>${esc(r.season.away)}</span></div><div class="mo">${dot("home")}<span>${esc(r.season.home)}</span></div></div>
${r.storylines.length ? `<div class="bx"><div class="lab">Storylines tonight</div>${r.storylines.map((s) => `<div class="mo">${dot(null)}<span>${esc(s)}</span></div>`).join("")}</div>` : ""}
<div class="bx"><div class="lab">Rotation check</div>${rot}</div>${quotes}
<div class="src">Numbers: PBPStats${r.stats_as_of ? `, as of ${esc(r.stats_as_of)}` : ""}. Takes: your library, last 14 days. Written by Haiku from those, saved ${esc(saved)} ET.</div></details>`;
}
export const READ_CSS = `.nt{font-size:13px;color:var(--mut);margin:-2px 0 6px}.qt{margin:8px 0 0;font-size:14px}.by{font-size:13px;color:var(--mut)}details.pre>summary{font-size:15px}details.pre .bx{margin-top:10px}`;
