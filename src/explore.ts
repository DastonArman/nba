import { searchSegments } from "./contract";
import type { Env } from "./ingest";
import { esc, nav, page } from "./ui";

/** Explore: free, no-AI quote search with show / person / date filters. Verbatim transcript segments only. */
const RANGES: [string, string, number][] = [["7", "Last 7 days", 7], ["30", "Last 30 days", 30], ["90", "Last 90 days", 90], ["", "Any time", 0]];
const long = (iso: string) => new Date(iso.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const clock = (link: string | null) => { const m = String(link ?? "").match(/[?&]t=(\d+)/); if (!m) return ""; const x = +m[1], h = Math.floor(x / 3600), mi = Math.floor((x % 3600) / 60), s = x % 60; return `${h ? h + ":" + String(mi).padStart(2, "0") : mi}:${String(s).padStart(2, "0")}`; };

export async function explorePage(env: Env, p: URLSearchParams) {
  const q = (p.get("q") ?? "").trim().slice(0, 200), show = (p.get("show") ?? "").trim().slice(0, 80), who = (p.get("who") ?? "").trim().slice(0, 60);
  const days = RANGES.some((r) => r[0] === (p.get("days") ?? "30")) ? (p.get("days") ?? "30") : "30", cursor = p.get("cursor") ?? undefined;
  const shows = (await env.DB.prepare("SELECT s.name FROM sources s WHERE s.kind != 'email' AND EXISTS (SELECT 1 FROM items i WHERE i.source_id = s.id AND i.ep_status = 'live') ORDER BY s.name").all<{ name: string }>().catch(() => ({ results: [] as { name: string }[] }))).results;
  const people = (await env.DB.prepare("SELECT speaker FROM positions WHERE variant='main' AND status != 'held' AND said_at >= date('now','-90 days') GROUP BY speaker ORDER BY COUNT(*) DESC LIMIT 60").all<{ speaker: string }>().catch(() => ({ results: [] as { speaker: string }[] }))).results;
  let body = "";
  if (q) {
    const since = days ? new Date(Date.now() - +days * 864e5).toISOString().slice(0, 10) : undefined;
    const r: any = await searchSegments(env, { query: q, show: show || undefined, speaker: who || undefined, since, limit: 10, cursor });
    const rows: any[] = r.results ?? [];
    body = rows.length
      ? rows.map((x) => `<div class="card"><div class="meta"><b>${esc(x.speaker?.name ?? "Unknown speaker")}</b>${x.speaker?.probably ? " (probably)" : ""} · ${esc(x.show)} · ${esc(long(x.published))}</div>
<blockquote>${esc(x.text.length > 420 ? x.text.slice(0, 420).replace(/\s+\S*$/, "") + "…" : x.text)}</blockquote>
<div class="meta">${esc(x.episode)}${x.link ? ` · <a href="${esc(x.link)}" target="_blank" rel="noopener">Open${clock(x.link) ? " at " + clock(x.link) : ""}</a>` : ""}</div></div>`).join("") +
        (r.next ? `<p><a class="btn ghost" href="/explore?${new URLSearchParams({ q, show, who, days, cursor: r.next }).toString()}">More</a></p>` : "")
      : `<div class="none">No quotes match. Try fewer words, a wider date range, or Ask instead.</div>`;
  }
  const opt = (v: string, label: string, sel: boolean) => `<option value="${esc(v)}" ${sel ? "selected" : ""}>${esc(label)}</option>`;
  return page("Explore", `${nav("explore")}<h1>Explore</h1><p class="sub">Search exact quotes. No AI, no cost.</p>
<form class="x" method="get" action="/explore"><input type="text" name="q" value="${esc(q)}" placeholder="Search quotes, e.g. Amen Thompson defense" autofocus>
<div class="row"><select name="show" aria-label="Show">${opt("", "Any show", !show)}${shows.map((s) => opt(s.name, s.name, s.name === show)).join("")}</select>
<select name="who" aria-label="Person">${opt("", "Anyone", !who)}${people.map((s) => opt(s.speaker, s.speaker, s.speaker === who)).join("")}</select></div>
<div class="row"><select name="days" aria-label="Dates">${RANGES.map((r) => opt(r[0], r[1], r[0] === days)).join("")}</select><span class="sp"></span><button>Search</button></div></form>
${body}<p class="meta" style="margin-top:28px">Source: library transcripts, searched live ${esc(long(new Date().toISOString()))}. <a href="/?">Ask instead</a></p>`);
}
