import type { Env } from "./ingest";
import { potRows, pots } from "./spend";
import { esc, fmtDate, nav, page } from "./ui";

interface Row { name: string; kind: string; items: number; newest: string | null; synced: string | null; queued: number }
const STALE_HOURS = 72;

export async function adminPage(env: Env): Promise<Response> {
  const rows = (await env.DB.prepare(
    `SELECT s.name, s.kind, COUNT(i.id) items, MAX(i.published_at) newest, MAX(i.ingested_at) synced,
       (SELECT COUNT(*) FROM whisper_jobs w WHERE w.source = s.name AND w.status = 'pending') queued
     FROM sources s LEFT JOIN items i ON i.source_id = s.id GROUP BY s.id ORDER BY s.name`,
  ).all<Row>().catch(() => ({ results: [] as Row[] }))).results;
  const now = Date.now();
  const via = (k: string) => k === "email" ? "Gmail" : k === "whisper" ? "Podcast (Whisper)" : k === "youtube-captions" ? "YouTube captions" : "Transcript";
  const state = (r: Row) => {
    if (!r.synced) return `<span class="dot w"></span>Nothing yet`;
    const h = (now - new Date(r.synced.replace(" ", "T") + "Z").getTime()) / 36e5;
    return h > STALE_HOURS ? `<span class="dot w"></span>No new item in ${Math.floor(h / 24)} days` : `<span class="dot"></span>Fresh`;
  };
  const total = rows.reduce((a, r) => a + r.items, 0);
  const body = rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${via(r.kind)}</td><td class="n">${r.items}</td><td>${fmtDate(r.newest)}</td><td class="n">${r.queued || "-"}</td><td>${state(r)}</td></tr>`).join("");
  const usd = (n: number) => `$${n.toFixed(2)}`;
  const money = potRows(await pots(env)).map((p) => `<tr><td>${p.name}</td><td class="n">${usd(p.today)} of $${p.day}</td><td class="n">${usd(p.spent)} of $${p.month}</td><td>${p.month === 0 ? "Closed" : p.refused ? `<span class="dot w"></span>Turned away ${p.refused} today` : `<span class="dot"></span>OK`}</td></tr>`).join("");
  return page("Admin", `${nav("none")}<h1>Admin</h1><div class="sub">${total} items from ${rows.filter((r) => r.items).length} sources. Read-only.</div>
<h2>Spending</h2><div class="scroll"><table><tr><th>Budget</th><th class="n">Today</th><th class="n">This month</th><th>State</th></tr>${money}</table></div>
<p class="meta">Every paid call stops at these limits. Days and months are New York time.</p>
<h2>Ingest status</h2><div class="scroll"><table><tr><th>Source</th><th>Via</th><th class="n">Items</th><th>Newest</th><th class="n">Queued</th><th>State</th></tr>${body}</table></div>
<p class="meta">A source is flagged after ${STALE_HOURS} hours with nothing new. Ratings and notes arrive with the people table.</p>`);
}
