import type { Env } from "./ingest";
import { enqueue, type Handler } from "./jobs";
import { notOnboarded } from "./kbintake";
import { pauseIntake } from "./kbwatch";

/**
 * Daily monitors (locked plan, Stage 1 on). Read-only checks over D1 that write one report row (kb_report mon:<date>, mon:latest);
 * a write-integrity or hidden-show break also pauses intake (the plan's "halt intake"). No model calls, $0.
 * Runs at 13:00 UTC (8 AM ET) every day by re-enqueueing itself. While it has an open alert the watchdog runs it again (`again`), so a problem
 * that was fixed at 9 AM is not still reported at night; mon:<date> keeps what the morning found. Alerts are listed in the report's `alerts` array.
 */
const NEW_PATH_TRANCHE = 7; // Stage 0 tranche 7 and everything from tranche 10 on were extracted by the current pipeline
const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);

export async function runMonitors(env: Env, again = false): Promise<{ date: string; alerts: string[]; checks: Record<string, unknown> }> {
  const one = async <T = any>(sql: string, ...b: unknown[]) => (await env.DB.prepare(sql).bind(...b).first<T>()) as T;
  const t = Math.floor(Date.now() / 1000), checks: Record<string, unknown> = {}, alerts: string[] = [];
  const done = "SELECT item_id FROM kb_done_items WHERE tranche = ?1 OR tranche >= 10";

  // availability / freshness: live episodes with turns but no passages, no digest, or passages not yet in the meaning index
  const f = await one<any>(`SELECT
      (SELECT COUNT(*) FROM items i WHERE i.ep_status = 'live' AND EXISTS (SELECT 1 FROM segments g WHERE g.item_id = i.id AND g.kind != 'ad') AND NOT EXISTS (SELECT 1 FROM passages p WHERE p.item_id = i.id)) no_passages,
      (SELECT COUNT(*) FROM items i WHERE i.ep_status = 'live' AND i.id IN (${done}) AND NOT EXISTS (SELECT 1 FROM episode_digests d WHERE d.item_id = i.id) AND NOT EXISTS (SELECT 1 FROM kb_gate_log l WHERE l.item_id = i.id AND l.stage = 'p3' AND l.reason = 'digest rejected')) no_digest,
      (SELECT COUNT(*) FROM items i WHERE i.ep_status = 'live' AND i.id IN (${done}) AND NOT EXISTS (SELECT 1 FROM episode_digests d WHERE d.item_id = i.id) AND EXISTS (SELECT 1 FROM kb_gate_log l WHERE l.item_id = i.id AND l.stage = 'p3' AND l.reason = 'digest rejected')) digest_rejected_by_gate,
      (SELECT COUNT(*) FROM passages p JOIN items i ON i.id = p.item_id WHERE i.ep_status = 'live' AND p.embedded = 0) passages_unembedded,
      (SELECT COUNT(*) FROM topic_blocks b JOIN items i ON i.id = b.item_id WHERE i.ep_status = 'live' AND NOT EXISTS (SELECT 1 FROM kb_embedded e WHERE e.vec_id = 'b' || b.id)) blocks_unembedded`, NEW_PATH_TRANCHE);
  checks.freshness = f;
  if (f.no_passages > 0 || f.no_digest > 0) alerts.push(`missing episodes: ${f.no_passages} live without passages, ${f.no_digest} extracted without digest and without a gate rejection (re-enqueue)`);
  if (f.passages_unembedded > 500 || f.blocks_unembedded > 200) alerts.push(`embedding backlog: ${f.passages_unembedded} passages, ${f.blocks_unembedded} blocks`);

  // correctness / write integrity on the current pipeline's episodes: no quote-less position, no quote pointing at another speaker or a missing turn
  const w = await one<any>(`SELECT
      (SELECT COUNT(*) FROM positions p WHERE p.variant = 'main' AND p.status != 'held' AND p.item_id IN (${done}) AND NOT EXISTS (SELECT 1 FROM position_quotes q WHERE q.position_id = p.id)) quote_less,
      (SELECT COUNT(DISTINCT q.position_id) FROM position_quotes q JOIN positions p ON p.id = q.position_id JOIN segments s ON s.id = q.segment_id WHERE p.item_id IN (${done}) AND s.item_id != p.item_id) cross_episode_quotes,
      (SELECT COUNT(DISTINCT q.position_id) FROM position_quotes q JOIN positions p ON p.id = q.position_id JOIN segments s ON s.id = q.segment_id WHERE p.item_id IN (${done}) AND p.variant = 'main' AND s.speaker IS NOT NULL AND lower(replace(s.speaker, '’', '''')) != lower(replace(p.speaker, '’', ''''))) wrong_speaker_quotes`, NEW_PATH_TRANCHE);
  checks.write = w;
  if (w.quote_less || w.cross_episode_quotes || w.wrong_speaker_quotes) alerts.push(`write integrity: ${w.quote_less} quote-less, ${w.cross_episode_quotes} cross-episode quotes, ${w.wrong_speaker_quotes} wrong-speaker quotes (halt intake)`);

  // hidden shows must stay out of readers
  const marks = JSON.stringify(await notOnboarded(env));
  const leak = await one<any>("SELECT COUNT(*) n FROM items i JOIN sources s ON s.id = i.source_id WHERE i.ep_status = 'live' AND s.name IN (SELECT value FROM json_each(?))", marks);
  checks.hidden_show_live_eps = leak.n;
  if (leak.n) alerts.push(`${leak.n} live episodes of shows that are not onboarded (halt intake)`);

  // judge
  const j = await one<any>("SELECT COUNT(*) judged, SUM(status = 'held') held FROM positions WHERE variant = 'main' AND judge_version IS NOT NULL");
  const jp = await one<any>("SELECT value FROM jobs_settings WHERE key = 'judge_paused'");
  checks.judge = { judged: j.judged, held: j.held ?? 0, paused: jp?.value === "1" ? "paused by decision (Dec 13)" : "running" };
  if (jp?.value !== "1" && j.judged >= 100 && (!j.held || j.held / j.judged > 0.05)) alerts.push(`judge held rate ${(100 * (j.held ?? 0) / j.judged).toFixed(1)}% over ${j.judged}`);

  // ad leak into positions
  const ad = await one<any>("SELECT COUNT(*) n FROM positions p JOIN items i ON i.id = p.item_id WHERE i.ep_status = 'live' AND p.variant = 'main' AND p.status != 'held' AND (lower(p.summary) LIKE '%promo code%' OR lower(p.summary) LIKE '%brought to you by%' OR lower(p.summary) LIKE '%use code %')");
  checks.ad_leak = ad.n; if (ad.n) alerts.push(`${ad.n} positions look like ad copy`);

  // per-episode speaker coverage for episodes ingested in the last 48 h (Mac-side gates hold these; this is a second look)
  const unk = (await env.DB.prepare(`SELECT i.id, ROUND(100.0 * SUM(CASE WHEN g.speaker IS NULL THEN length(g.text) ELSE 0 END) / MAX(1, SUM(length(g.text))), 1) pct FROM items i JOIN segments g ON g.item_id = i.id AND g.kind != 'ad' WHERE i.ep_status = 'live' AND i.ingested_at >= datetime('now', '-48 hours') GROUP BY i.id HAVING pct > 8`).all<any>()).results;
  // Over 15% is a guest nobody named. The three it flagged at 8 to 9% on Dec 27 2026 were read line by line and were right as they were: fans asking questions, old news clips, a producer cutting in.
  checks.unknown_over_8pct_last48h = unk; const lost = unk.filter((u: any) => u.pct > 15).map((u: any) => u.id); if (lost.length) alerts.push(`${lost.length} new episodes with a guest nobody named (over 15% of the talk): ${lost.slice(0, 6).join(", ")}`);

  // a guest saved as "Guest A" has a voice of their own and still no name: 25 episodes and about 320 takes stood like that until Dec 29 2026, because only blank labels were counted. A few turns are clips in a digest.
  const guests = (await env.DB.prepare(`SELECT i.id, ROUND(100.0 * SUM(CASE WHEN g.speaker GLOB 'Guest [A-Z]' THEN length(g.text) ELSE 0 END) / MAX(1, SUM(length(g.text))), 1) pct FROM items i JOIN segments g ON g.item_id = i.id AND g.kind != 'ad' WHERE i.ep_status = 'live' AND i.ingested_at >= datetime('now', '-48 hours') GROUP BY i.id HAVING SUM(g.speaker GLOB 'Guest [A-Z]') >= 8 AND pct > 10`).all<any>()).results;
  checks.guests_without_name_last48h = guests; if (guests.length) alerts.push(`${guests.length} new episodes with a guest saved as "Guest A": ${guests.slice(0, 6).map((u: any) => u.id).join(", ")} (the host usually says who it is in the first two turns)`);

  // ingest recency (cannot tell whether the Mac is on; only whether new episodes arrived)
  const last = await one<any>("SELECT MAX(ingested_at) m, ROUND((julianday('now') - julianday(MAX(ingested_at))) * 24, 1) hrs FROM items WHERE ep_status = 'live'");
  checks.hours_since_last_ingest = last.hrs; if (last.hrs > 26) alerts.push(`no new episode ingested for ${last.hrs} h (ask the Mac thread; do not assume it is offline)`);

  // spend
  const set = async (k: string) => +((await one<any>("SELECT value FROM jobs_settings WHERE key = ?", k))?.value ?? 0);
  const d = new Date(t * 1000), monthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000;
  const sp = async (from: number) => +((await one<any>("SELECT COALESCE(SUM(usd), 0) s FROM spend_ledger WHERE kind = 'actual' AND ts >= ?", from)).s);
  const month = await sp(monthStart), cap = await set("monthly_cap_usd"), today = await sp(t - (t % 86400)), dcap = await set("daily_cap_usd");
  checks.spend = { month_usd: +month.toFixed(2), monthly_cap: cap, today_usd: +today.toFixed(2), daily_cap: dcap };
  if (cap && month > 0.85 * cap) alerts.push(`spend ${month.toFixed(2)} is over 85% of the ${cap} monthly cap (throttle)`);

  if (w.quote_less || w.cross_episode_quotes || w.wrong_speaker_quotes || leak.n) await pauseIntake(env, `integrity: monitors ${day(t)} found ${w.quote_less} quote-less, ${w.cross_episode_quotes} cross-episode, ${w.wrong_speaker_quotes} wrong-speaker, ${leak.n} hidden-show live`);
  const rep = { date: day(t), at: new Date(t * 1000).toISOString(), alerts, checks };
  await env.DB.batch([
    ...(again ? [] : [env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind("mon:" + day(t), JSON.stringify(rep))]),
    env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('mon:latest', ?)").bind(JSON.stringify(rep)),
  ]);
  return rep;
}

/** Next 13:00 UTC strictly after now. */
const nextRun = (t: number) => { const d = new Date(t * 1000); d.setUTCHours(13, 0, 0, 0); let n = Math.floor(d.getTime() / 1000); if (n <= t + 600) n += 86400; return n; };

export const MONITOR_HANDLER: Handler = {
  estimate: () => 0,
  async run(env) {
    const rep = await runMonitors(env), t = Math.floor(Date.now() / 1000), n = nextRun(t);
    await enqueue(env, "kb_monitor", "main", day(n), {}, { run_after: n });
    return { result: { date: rep.date, alerts: rep.alerts.length }, usd: 0 };
  },
};
