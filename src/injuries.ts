/**
 * What today's live chat gets about injuries. Its search tools never reached the ESPN injury report, so on Dec 22 2026 it answered "What is the injury outlook on
 * Anthony Edwards" from October clips while a two-day-old report sat in the database. Any search naming a hurt player now carries that report, and an injury
 * question also gets the newest things said about the recovery. The pack answer does its own version of this in answerpack.ts.
 */
import { saidSummary } from "./kbnames";
import type { Env } from "./ingest";
import { injuryFull } from "./answernow";
import { asksInjury } from "./answerplan";
import { fold, recoveryNews, resolveSubject, seasonStart, WHEN, type Named, type Q } from "./answerpack";

export interface HurtRow { name: string; team: string | null; status: string; c: string | null; lc: string | null; ra: string | null; seen: string }
/** Hurt players named in the text: the full name, or a last name only one of them has. */
export function hurtIn<T extends { name: string }>(rows: T[], text: string): T[] {
  const t = ` ${fold(text).replace(/'s\b/g, "").replace(/[^a-z0-9' -]+/g, " ")} `, last = (n: string) => fold(n).replace(/[.]/g, "").replace(/ (?:jr|sr|ii|iii|iv)$/, "").split(" ").pop()!;
  const full = rows.filter((r) => t.includes(` ${fold(r.name).replace(/[.]/g, "")} `)); if (full.length) return full.slice(0, 3);
  return rows.filter((r) => last(r.name).length > 4 && t.includes(` ${last(r.name)} `) && rows.filter((x) => last(x.name) === last(r.name)).length === 1).slice(0, 3);
}
export async function injuryExtras(qs: Q, qk: Q, visible: string, question: string, searched: string, now = new Date()): Promise<{ report: string[]; news: { segment_id: number; text: string }[] } | null> {
  const rows = await qs("SELECT p.name, t.name team, i.status, i.short_comment c, i.long_comment lc, i.reported_at ra, substr(i.last_seen,1,10) seen FROM injury_latest i JOIN players p ON p.player_id = i.player_id LEFT JOIN teams t ON t.espn_id = p.team_espn_id") as HurtRow[];
  const hurt = hurtIn(rows, `${question} ${searched}`); if (!hurt.length) return null;
  const report = hurt.map((r) => `${r.name} (${r.team ?? "no team"}): ${r.status}. ${injuryFull(r.c, r.lc, now, r.ra)} Still ESPN's latest on ${r.seen}.`), news: { segment_id: number; text: string }[] = [];
  if (asksInjury(question)) for (const r of hurt.slice(0, 2)) {
    const s = await resolveSubject(qk, r.name, "player"); if (!s) continue;
    const start = seasonStart(now), [dated, said] = await Promise.all([datedCalls(qk, visible, s, start), recoveryNews({ qk, visible }, s, start, 8)]), had = new Set(dated.map((x) => x.seg));
    const got: { seg: number; quote: string; lead: string }[] = [...dated, ...said.filter((x) => !had.has(x.seg)).map((x) => ({ seg: x.seg, quote: x.quote, lead: x.asked ? `(Replying to: "${x.asked}") ` : "" }))].slice(0, 8);
    const text = new Map((await qk("SELECT id, text FROM segments WHERE id IN (SELECT value FROM json_each(?))", [JSON.stringify(got.map((x) => x.seg))])).map((x) => [Number(x.id), String(x.text)]));
    for (const x of got) if (text.has(x.seg)) news.push({ segment_id: x.seg, text: `${x.lead}${around(text.get(x.seg)!, x.quote)}` });
  }
  return { report, news };
}
/**
 * The newest indexed takes on his injury that put a time on it. The index knows who a nickname means: "When is the Ant-Man returning?" "I would guess mid to late January"
 * (Zach Lowe, Dec 17 2026) has no "Edwards" anywhere, so the text search above cannot find it.
 */
async function datedCalls(qk: Q, visible: string, s: Named, start: string): Promise<{ seg: number; quote: string; lead: string }[]> {
  const rows = await qk(`SELECT q.segment_id seg, q.quote, ${saidSummary()} summary FROM position_entities pe JOIN positions p ON p.id = pe.position_id JOIN items i ON i.id = p.item_id JOIN position_quotes q ON q.position_id = p.id AND q.role = 'thesis'
    WHERE p.variant = 'main' AND p.status != 'held' AND ${visible} AND pe.entity IN (SELECT value FROM json_each(?)) AND p.said_at >= ? AND p.facet LIKE '%injur%' ORDER BY p.said_at DESC LIMIT 60`, [JSON.stringify(s.entities), start]);
  const seen = new Set<number>();
  return rows.filter((r) => String(r.summary).match(WHEN) && !seen.has(Number(r.seg)) && seen.add(Number(r.seg))).slice(0, 4).map((r) => ({ seg: Number(r.seg), quote: String(r.quote), lead: `(In short: ${r.summary}) ` }));
}
const around = (text: string, quote: string) => { const i = Math.max(0, text.indexOf(quote)), a = Math.max(0, i - 300); return text.slice(a ? text.indexOf(" ", a) + 1 : 0, i + quote.length + 600); };
/** Adds the report and the news to a search result. A failure or a slow read leaves the search as it was. */
export async function withInjuries(env: Env, visible: string, question: string, input: Record<string, unknown>, out: any): Promise<any> {
  if (!env.STATS_DB || !out || out.error) return out;
  const q = (db: D1Database): Q => async (sql, b = []) => (await db.prepare(sql).bind(...b).all<any>()).results;
  const x = await Promise.race([injuryExtras(q(env.STATS_DB), q(env.DB), visible, question, `${input.query ?? ""} ${input.entity ?? ""} ${input.player ?? ""}`), new Promise<null>((r) => setTimeout(() => r(null), 4000))]).catch(() => null);
  if (!x) return out;
  return { espn_injury_report: x.report, ...out, ...(x.news.length ? { hits: [...x.news, ...(Array.isArray(out.hits) ? out.hits.slice(0, 6) : [])] } : {}) };
}
