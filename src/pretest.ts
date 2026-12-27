/**
 * Test runs of the pregame read that never touch the page (Dec 27 2026). jobs_settings `pregame_test` = {"ids":["401910193"],"arms":["evidence","haiku","second","terra"]}.
 * Each minute the job takes the next missing pair and saves it in kb_report as pregame:test:<game>:<arm>. "evidence" only builds the notes and costs nothing. The rest make paid calls, up to CAP_USD in all.
 */
import type { Env } from "./ingest";
import { aiOf } from "./spend";
import { getSetting, setSetting } from "./jobs";
import { loadGame } from "./live";
import { callHaiku, qOf, writeRead } from "./livepre";
import { buildPack, packText, READ_SCHEMA, READ_SYSTEM, type PackSide } from "./livepack";
import { costOf, readChat, WRITERS } from "./writertest";
import type { Side } from "./live";

export const CAP_USD = 0.3, ARMS = ["evidence", "haiku", "second", "terra"] as const;
export type Arm = (typeof ARMS)[number];
const keyOf = (id: string, arm: string) => `pregame:test:${id}:${arm}`;

/** What is left to run, free ones first. Bad ids and unknown arms are ignored. */
export function todo(setting: string, have: Set<string>): { id: string; arm: Arm }[] {
  let j: any; try { j = JSON.parse(setting); } catch { return []; }
  const ids: string[] = (Array.isArray(j?.ids) ? j.ids : []).map(String).filter((x: string) => /^\d{6,12}$/.test(x)).slice(0, 12), arms = ARMS.filter((a) => Array.isArray(j?.arms) && j.arms.includes(a));
  return arms.flatMap((arm) => ids.map((id) => ({ id, arm }))).filter((x) => !have.has(keyOf(x.id, x.arm)));
}

async function askTerra(env: Env, user: string): Promise<{ data: any; usd: number }> {
  const ai = aiOf(env), w = WRITERS.terra; if (!ai) throw new Error("no AI binding");
  const r = readChat(await ai.run(w.model, { messages: [{ role: "system", content: `${READ_SYSTEM}\n\nReply with the JSON only.` }, { role: "user", content: user }], max_completion_tokens: 8000, ...w.extra, response_format: { type: "json_schema", json_schema: { name: "read", strict: true, schema: READ_SCHEMA } } }, { gateway: { id: "default" } }));
  const usd = costOf("terra", r.inTok, r.outTok);
  try { return { data: JSON.parse(r.text.slice(r.text.indexOf("{"), r.text.lastIndexOf("}") + 1)), usd }; } catch { throw Object.assign(new Error(`reply is not JSON: ${r.text.slice(0, 80)}`), { usd }); }
}

export async function pretestTick(env: Env, now = new Date()): Promise<void> {
  const set = await getSetting(env, "pregame_test"); if (set === "0" || !set) return;
  const rows = (await env.DB.prepare("SELECT key, json_extract(value, '$.usd') usd FROM kb_report WHERE key LIKE 'pregame:test:%'").all<{ key: string; usd: number | null }>()).results;
  const next = todo(set, new Set(rows.map((r) => r.key)))[0]; if (!next) { await setSetting(env, "pregame_test", "0"); return; }
  const spent = rows.reduce((a, r) => a + (r.usd ?? 0), 0), key = keyOf(next.id, next.arm), save = (v: object) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(key, JSON.stringify(v)).run();
  if (next.arm !== "evidence" && spent + 0.05 > CAP_USD) { console.warn("pregame test stopped at its cap"); await setSetting(env, "pregame_test", "0"); return; }
  await save({ status: "running", at: now.toISOString(), usd: next.arm === "evidence" ? 0 : 0.05 }); // claimed before any money is spent, so two ticks never pay for the same one
  let usd = 0; const t0 = Date.now();
  try {
    if (!env.STATS_DB) throw new Error("stats database is not connected");
    const g = await loadGame(env, next.id), ps = (s: Side): PackSide => ({ espn_id: s.id, abbr: s.abbr, name: s.name, short: s.short, record: s.record }), pg = { away: ps(g.away), home: ps(g.home) };
    const pack = await buildPack(qOf(env.STATS_DB), qOf(env.DB), pg, now), text = packText(pack, pg);
    if (next.arm === "evidence") return void (await save({ status: "ok", usd: 0, text }));
    const ask = async (user: string, think = true) => { try { const r = next.arm === "terra" ? await askTerra(env, user) : await callHaiku(env, READ_SYSTEM, user, READ_SCHEMA, { think }); usd += r.usd; return r.data; } catch (e) { usd += Number((e as { usd?: number })?.usd) || 0; throw e; } };
    const { c, tries } = await writeRead(pack, pg, text, ask, async () => true, next.arm === "second");
    await save({ status: "ok", usd, ms: Date.now() - t0, tries, read: { verdict: c.verdict, season: c.season, watch: c.watch, players: c.players }, dropped: c.dropped });
  } catch (e) { await save({ status: "failed", usd, ms: Date.now() - t0, error: String((e as Error).message ?? e).slice(0, 300) }); }
}
