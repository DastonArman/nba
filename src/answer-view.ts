import type { Answer, Evidence } from "./ask";
import { esc, fmtDate } from "./ui";

const cite = (n: number) => `<a class="c" href="#e${n}" aria-label="Source ${n}">${n}</a>`;

function evidenceHtml(e: Evidence, who: boolean): string {
  const x = e.excerpt;
  const by = [who && e.who ? esc(e.who) : "", e.relaying ? `relaying ${esc(e.relaying)}` : ""].filter(Boolean);
  return `<div class="ev" id="e${e.id}"><blockquote>“${esc(e.quote)}”</blockquote>
<div class="m"><span class="n">${e.id}</span>${by.length ? by.join(", ") + " · " : ""}${fmtDate(x.published_at)} · <a href="/item/${x.item_id}">${esc(x.title)}</a>${x.url ? ` · <a href="${esc(x.url)}">original</a>` : ""}</div></div>`;
}

/** Groups evidence by speaker+show (show alone when the speaker is unknown), strongest group first. */
export function groupEvidence(items: Evidence[]) {
  const map = new Map<string, { who: string; source: string; items: Evidence[] }>();
  for (const e of items) {
    const key = `${e.who}|${e.excerpt.source}`;
    if (!map.has(key)) map.set(key, { who: e.who, source: e.excerpt.source, items: [] });
    map.get(key)!.items.push(e);
  }
  const g = [...map.values()];
  for (const x of g) x.items.sort((a, b) => b.strength - a.strength || b.excerpt.published_at.localeCompare(a.excerpt.published_at));
  g.sort((a, b) => b.items[0].strength - a.items[0].strength || b.items.length - a.items.length);
  return g;
}

export function answerHtml(a: Answer, snap: { n: number; m: string | null }): string {
  let body = "";
  if (a.status === "ok") {
    const cited = new Set(a.summary.flatMap((p) => p.cites));
    const strong = a.evidence.filter((e) => e.strength >= 2 || cited.has(e.id));
    const shown = strong.length ? strong : a.evidence;
    const weak = a.evidence.filter((e) => !shown.includes(e));
    body += `<ul class="sum">${a.summary.map((p) => `<li${p.split ? ' class="split"' : ""}>${esc(p.text)}${p.cites.map(cite).join("")}</li>`).join("")}</ul>`;
    body += groupEvidence(shown).map((g) => {
      const head = g.who ? `${esc(g.who)} <span>${esc(g.source)}</span>` : esc(g.source);
      return `<div class="grp"><h3>${head}</h3>${g.items.map((e) => evidenceHtml(e, false)).join("")}</div>`;
    }).join("");
    if (weak.length) body += `<details><summary>${weak.length} weaker mention${weak.length === 1 ? "" : "s"}</summary>${weak.map((e) => evidenceHtml(e, true)).join("")}</details>`;
  } else if (a.status === "error") {
    body = `<div class="none warn">Couldn't answer: ${esc(a.error)}</div>`;
  } else {
    body = `<div class="none"><b>Not in your library.</b><div class="meta">${a.retrieved ? `Found ${a.retrieved} loosely related excerpts, but none supported a quotable answer.` : "No excerpts matched."} Nothing outside your library is used.</div></div>`;
  }
  return body + `<p class="foot">${a.retrieved} excerpts searched${a.dropped ? `, ${a.dropped} unverifiable item${a.dropped === 1 ? "" : "s"} dropped` : ""} · every quote checked word for word · library as of ${esc((snap.m ?? "never").slice(0, 10))} (${snap.n} items) · ${esc(a.model)}</p>`;
}
