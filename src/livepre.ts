/**
 * Pregame read: a short per-game synthesis (season so far, storylines, rotation check) written by Haiku 5.5
 * from the stats database + the library, built only the first time someone opens that game, then saved.
 * Numbers on screen come from the database directly; the model writes only the short sentences.
 */
import type { Env } from "./ingest";
import { esc } from "./ui";
import { MODELS, PRICES } from "./kbreplay";
import type { Side } from "./live";
import { buildPack, packText, checkRead, READ_SYSTEM, READ_SCHEMA, type PackSide } from "./livepack";

export interface PreRead {
  v: 2; season: { side: "away" | "home"; text: string }[]; storylines: string[];
  players: { name: string; side: "away" | "home"; text: string }[];
  takes: { speaker: string; show: string; date: string; quote: string; link: string | null }[];
  dropped: number; stats_as_of: string | null; model: string; usd: number; at: string;
}

const LIVE_READS_DDL = "CREATE TABLE IF NOT EXISTS live_reads (event_id TEXT PRIMARY KEY, at INTEGER NOT NULL, model TEXT NOT NULL, usd REAL NOT NULL DEFAULT 0, status TEXT NOT NULL, read TEXT, error TEXT)";
export const ensureLiveReads = (env: Env) => env.DB.prepare(LIVE_READS_DDL).run();
/** Month-to-date pregame-read spend, added to the website chat cap. */
export async function liveReadSpend(env: Env, since: number): Promise<number> {
  try { return (await env.DB.prepare("SELECT COALESCE(SUM(usd),0) s FROM live_reads WHERE at >= ?").bind(since).first<{ s: number }>())?.s ?? 0; } catch { return 0; }
}

const qOf = (db: D1Database) => async (sql: string, binds: unknown[] = []) => (await db.prepare(sql).bind(...binds).all<any>()).results;

export async function callHaiku(env: Env, system: string, user: string, schema: object = READ_SCHEMA, o: { model?: string; think?: boolean } = {}): Promise<{ data: any; usd: number }> {
  const model = o.model ?? MODELS.haiku;
  if (!env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY not set");
  const res = await fetch(`${env.ANTHROPIC_BASE ?? "https://api.anthropic.com"}/v1/messages`, {
    method: "POST", headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model, max_tokens: 8000, system, thinking: { type: o.think ? "adaptive" : "disabled" }, output_config: { effort: o.think ? "medium" : "low", format: { type: "json_schema", schema } }, messages: [{ role: "user", content: user }] }),
  });
  if (!res.ok) throw new Error(`messages ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j: any = await res.json();
  if (j.stop_reason === "refusal") throw new Error("model declined");
  const text = (j.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  const p = PRICES[model], u = j.usage ?? {};
  const usd = (((u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) * 1.25 + (u.cache_read_input_tokens ?? 0) * 0.1) * p.in + (u.output_tokens ?? 0) * p.out) / 1e6;
  if (j.stop_reason === "max_tokens") throw new Error(`cut off at ${u.output_tokens} output tokens`);
  if (!text.trim()) throw new Error(`empty reply (stop ${j.stop_reason}, blocks ${(j.content ?? []).map((b: any) => b.type).join(",")})`);
  return { data: JSON.parse(text), usd };
}

/**
 * Builds and stores the read. Safe to call twice: the second call sees the stored row and returns.
 * Evidence pack (src/livepack.ts) -> Haiku -> checkRead drops any line whose numbers, refs or quotes aren't in the evidence.
 */
export async function buildRead(env: Env, g: { id: string; away: Side; home: Side }, budgetOk: () => Promise<boolean>, now = new Date(), llm: typeof callHaiku = callHaiku): Promise<PreRead | null> {
  await ensureLiveReads(env);
  const have = await env.DB.prepare("SELECT status, at FROM live_reads WHERE event_id = ?").bind(g.id).first<{ status: string; at: number }>();
  if (have?.status === "ok") return null;
  if (have?.status === "building" && have.at > now.getTime() / 1000 - 120) return null;
  if (!(await budgetOk())) return null;
  const at = Math.floor(now.getTime() / 1000);
  await env.DB.prepare("INSERT OR REPLACE INTO live_reads (event_id, at, model, usd, status) VALUES (?, ?, ?, 0, 'building')").bind(g.id, at, MODELS.haiku).run();
  try {
    if (!env.STATS_DB) throw new Error("stats database is not connected");
    const ps = (s: Side): PackSide => ({ espn_id: s.id, abbr: s.abbr, name: s.name, short: s.short, record: s.record });
    const pg = { away: ps(g.away), home: ps(g.home) };
    const pack = await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, now);
    const { data, usd } = await llm(env, READ_SYSTEM, packText(pack, pg), READ_SCHEMA);
    const c = checkRead(data, pack);
    const byId = new Map(pack.items.map((i) => [i.id, i]));
    const used = new Set(c.storylines.flatMap((x) => x.refs).filter((r) => byId.get(r)?.kind === "take"));
    const read: PreRead = {
      v: 2, season: c.season.map((x) => ({ side: x.side, text: x.text })), storylines: c.storylines.map((x) => x.text),
      players: c.players.map((x) => ({ name: x.name, side: byId.get(x.ref)!.side as "away" | "home", text: x.text })),
      takes: [...used].map((r) => { const t = byId.get(r)!; return { speaker: t.speaker!, show: t.show!, date: t.date!, quote: t.quote ?? "", link: t.link ?? null }; }),
      dropped: c.dropped.length, stats_as_of: pack.stats_as_of, model: MODELS.haiku, usd, at: now.toISOString(),
    };
    await env.DB.prepare("UPDATE live_reads SET status='ok', usd=?, read=?, error=? WHERE event_id=?").bind(usd, JSON.stringify(read), c.dropped.length ? JSON.stringify(c.dropped).slice(0, 2000) : null, g.id).run();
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
  if (r?.v !== 2) return "";
  const saved = new Date(r.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
  const tag = (s: "home" | "away" | null) => (s ? esc(g[s].abbr) : "Both");
  const tbl = (label: string, rows: string) => (rows ? `<div class="rl">${label}</div><table class="rt">${rows}</table>` : "");
  const season = r.season.map((x) => `<tr><td class="k">${tag(x.side)}</td><td>${esc(x.text)}</td></tr>`).join("");
  const story = r.storylines.map((x) => `<tr><td class="k">Watch</td><td>${esc(x)}</td></tr>`).join("");
  const rot = (["away", "home"] as const).map((s) => r.players.filter((p) => p.side === s).map((p) => `<tr><td class="k">${esc(g[s].abbr)}</td><td><b>${esc(short(p.name))}</b> ${esc(p.text)}</td></tr>`).join("")).join("");
  const takes = r.takes.length ? `<details class="qs"><summary>Quotes behind this (${r.takes.length})</summary>${r.takes.map((q) => `<p class="qt">“${esc(q.quote)}”</p><div class="by">${esc(q.speaker)}, ${esc(q.show)}, ${esc(q.date)}${q.link ? ` · <a href="${esc(q.link)}" rel="noopener">source</a>` : ""}</div>`).join("")}</details>` : "";
  return `<details class="more pre"${open ? " open" : ""}><summary>Pregame read</summary><div class="inner">
${tbl("Season so far", season)}${tbl("Storylines tonight", story)}${tbl("Rotation check", rot)}${takes}
<div class="src">Numbers: PBPStats${r.stats_as_of ? `, as of ${esc(r.stats_as_of)}` : ""}; EPM: Dunks &amp; Threes; DARKO; injuries: ESPN. Takes: your library, last 3 weeks. Written by Haiku from those and checked line by line against them, saved ${esc(saved)} ET.</div></div></details>`;
}
export const READ_CSS = `.qt{margin:8px 0 0;font-size:14px}.by{font-size:13px;color:var(--mut)}
.pre .rl{font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--acc);margin:6px 0 2px;border-bottom:3px solid var(--acc);padding-bottom:4px}
.pre table.rt{font-size:14.5px;margin-bottom:10px}.pre .rt td{padding:8px 0;border-bottom:1px solid var(--line);vertical-align:top;line-height:1.4}.pre .rt tr:last-child td{border-bottom:0}
.pre .rt td.k{width:64px;padding-right:8px;font-size:11px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;padding-top:10px}
details.qs summary{cursor:pointer;font-size:13px;font-weight:700;padding:6px 0}`;

