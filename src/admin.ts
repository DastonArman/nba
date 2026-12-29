import { homeSql } from "./house";
import { NOT_IN_LIBRARY } from "./contract";
import type { Env } from "./ingest";
import { potRows, pots } from "./spend";
import { esc, fmtDate, nav, page } from "./ui";

interface Row { name: string; kind: string; items: number; newest: string | null; synced: string | null; queued: number }
const STALE_HOURS = 72;

export async function adminPage(env: Env): Promise<Response> {
  const rows = (await env.DB.prepare(
    `SELECT s.name, s.kind, COUNT(i.id) items, MAX(i.published_at) newest, MAX(i.ingested_at) synced,
       (SELECT COUNT(*) FROM whisper_jobs w WHERE w.source = s.name AND ${NOT_IN_LIBRARY}) queued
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
  const body = rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="v">${via(r.kind)}</td><td class="n">${r.items}</td><td class="d">${fmtDate(r.newest).replace(/, \d{4}$/, "")}</td><td class="n">${r.queued || "-"}</td><td>${state(r)}</td></tr>`).join("");
  const usd = (n: number) => `$${n.toFixed(2)}`;
  const money = potRows(await pots(env)).map((p) => `<tr><td>${p.name}</td><td class="n">${usd(p.today)} of $${p.day}</td><td class="n">${usd(p.spent)} of $${p.month}</td><td>${p.month === 0 ? "Closed" : p.refused ? `<span class="dot w"></span>Turned away ${p.refused} today` : `<span class="dot"></span>OK`}</td></tr>`).join("");
  const get = async (k: string) => (await env.DB.prepare("SELECT value FROM jobs_settings WHERE key = ?").bind(k).first<{ value: string }>())?.value;
  const open = (await get("visitors")) === "on", paused = (await get("visitor_asking")) === "paused", asks = (await env.DB.prepare(`SELECT COUNT(*) n, COUNT(DISTINCT user_id) who FROM chat_runs WHERE NOT ${homeSql("user_id")} AND user_id != 'v:site' AND at > unixepoch() - 86400`).first<{ n: number; who: number }>().catch(() => null)) ?? { n: 0, who: 0 };
  const visitors = open ? `<p>${paused ? "Questions are paused. The pages are open." : "Open: anyone can read and ask."} ${asks.n} question${asks.n === 1 ? "" : "s"} from ${asks.who} visitor${asks.who === 1 ? "" : "s"} in the last 24 hours.</p><form method="post" action="/admin/visitors"><input type="hidden" name="asking" value="${paused ? "on" : "paused"}"><button class="ghost">${paused ? "Let visitors ask again" : "Pause visitor questions"}</button></form>` : `<p>Closed: only you and Deanna can open the site.</p>`;
  return page("Admin", `${nav("none")}<h1>Admin</h1><div class="sub">${total} items from ${rows.filter((r) => r.items).length} sources. Read-only. <a href="/admin/parts">How polished is each part</a></div>
<h2>Spending</h2><div class="scroll"><table><tr><th>Budget</th><th class="n">Today</th><th class="n">This month</th><th>State</th></tr>${money}</table></div>
<p class="meta">Every paid call stops at these limits. Days and months are New York time.</p>
<h2>Visitors</h2>${visitors}
<h2>Ingest status</h2><div class="scroll"><table><tr><th>Source</th><th class="v">Via</th><th class="n">Items</th><th>Newest</th><th class="n">Missing</th><th>State</th></tr>${body}</table></div>
<p class="meta">A source is flagged after ${STALE_HOURS} hours with nothing new. Ratings and notes arrive with the people table.</p>`, { css: "th{overflow-wrap:normal}td.d,td.n,th.n{white-space:nowrap}@media(max-width:520px){.v{display:none}}" });
}
