import type { Env } from "./ingest";
import { esc } from "./ui";

// Ratings view for the admin page. Reads source_ratings (set only by Daston's approval) and person_photos.
// Photos are public-source URLs stored per person; anyone without one gets initials. Never guess an identity.
const STRENGTHS: [string, string][] = [["iq", "IQ"], ["trade_cap", "Cap"], ["insider", "Insider"], ["off_court", "Off-court"], ["analytics", "Analytics"]];
const RANK: Record<string, number> = { Gold: 0, Expert: 1, Average: 2, "Below Average": 3 };

interface R { person: string; strength: string; rating: string }
interface P { person: string; url: string; source: string }

export const RATINGS_CSS = `
.rt{display:flex;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}
.av{flex:none;width:44px;height:44px;border-radius:50%;object-fit:cover;background:var(--line);display:flex;align-items:center;justify-content:center;font:600 14px system-ui,sans-serif;color:var(--mut)}
.rt .nm{font:600 15px system-ui,sans-serif}.rt .ch{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px}
.chip{font:12px system-ui,sans-serif;padding:2px 8px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.chip.Gold{background:#e9c46a;color:#2b2200;border-color:#e9c46a;font-weight:600}.chip.Expert{background:#cfe3d4;color:#12301c;border-color:#cfe3d4}
.chip.Below{background:#f0c9c0;color:#4a1409;border-color:#f0c9c0}`;

const initials = (n: string) => n.replace(/\(.*?\)/g, "").trim().split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

export async function ratingsSection(env: Env): Promise<string> {
  const rows = (await env.DB.prepare(`SELECT person, strength, rating FROM source_ratings`).all<R>().catch(() => ({ results: [] as R[] }))).results;
  const photos = (await env.DB.prepare(`SELECT person, url, source FROM person_photos`).all<P>().catch(() => ({ results: [] as P[] }))).results;
  const photo = new Map(photos.map((p) => [p.person, p]));
  const by = new Map<string, Map<string, string>>();
  for (const r of rows) (by.get(r.person) ?? by.set(r.person, new Map()).get(r.person)!).set(r.strength, r.rating);
  const people = [...by.entries()].map(([name, m]) => ({ name, m, best: Math.min(...[...m.values()].map((v) => RANK[v] ?? 2)), golds: [...m.values()].filter((v) => v === "Gold").length }));
  people.sort((a, b) => a.best - b.best || b.golds - a.golds || a.name.localeCompare(b.name));
  const card = (p: (typeof people)[number]) => {
    const ph = photo.get(p.name);
    const av = ph ? `<img class="av" src="${esc(ph.url)}" alt="" loading="lazy" referrerpolicy="no-referrer" title="${esc(ph.source)}" onerror="this.outerHTML='<div class=&quot;av&quot;>${esc(initials(p.name))}</div>'">` : `<div class="av">${esc(initials(p.name))}</div>`;
    const chips = STRENGTHS.filter(([k]) => p.m.has(k)).sort((a, b) => RANK[p.m.get(a[0])!]! - RANK[p.m.get(b[0])!]!)
      .map(([k, label]) => { const v = p.m.get(k)!; return `<span class="chip ${v.split(" ")[0]}">${label}: ${v}</span>`; }).join("");
    return `<div class="rt">${av}<div><div class="nm">${esc(p.name)}</div><div class="ch">${chips}</div></div></div>`;
  };
  return `<style>${RATINGS_CSS}</style><h2>Source ratings</h2><div class="sub">${people.length} people rated. Strengths not shown are Average. Photos from public author, bio and profile pages; initials where none found.</div>${people.map(card).join("")}`;
}
