/**
 * /item/ID: one episode or article in full, for someone signed in who wants to read what was said around a quote.
 * An hour of talk is about 50 phone screens, so it opens with its topics; a tap jumps to one. `#s123` jumps to one turn (its id in `segments`) and marks it.
 */
import type { Env } from "./ingest";
import { cleanSpeaker, sourceLink } from "./kbnames";
import { plain } from "./bigstories";
import { back, emptyPage, esc, fmtDate, goRows, nav, page } from "./ui";

export interface Turn { id: number; start_s: number | null; speaker: string | null; probably: number; text: string }
export interface Topic { title: string; start_seg: number }
export interface Item { title: string; author: string | null; source: string; url: string | null; published_at: string; body: string }

const clock = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(Math.floor(s % 60)).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
/** A newsletter arrives as marked-up text: "** Heading", rows of dashes, "* " points. */
const tidy = (t: string) => t.split("\n").map((l) => l.trim()).filter((l) => l && !/^[-=_*]{4,}$/.test(l)).map((l) => l.replace(/^(?:\*\*|#{1,4}) +/, "").replace(/\*\*/g, "").replace(/^[*-] +/, "• "));
/** One long turn as paragraphs a phone can hold: about 70 words, cut only after a sentence. */
export function paras(text: string): string[] {
  const out: string[] = [];
  for (const line of tidy(text)) {
    let p = "";
    for (const s of line.split(/(?<=[.!?]["”']?) (?=[A-Z"“'])/)) { p += (p ? " " : "") + s; if (p.split(" ").length >= 70) { out.push(p); p = ""; } }
    if (p) out.push(p);
  }
  return out;
}

export function renderItem(it: Item, all: Turn[], topics: Topic[]): string {
  const turns = all.filter((t) => cleanSpeaker(t.speaker) || t.text.split(" ").length > 3 || topics.some((x) => x.start_seg === t.id)); // "Um..." from nobody is noise
  const title = plain(it.title).replace(/'/g, "’"), link = sourceLink(it.url), talk = turns.some((t) => t.start_s != null), seen = new Set(turns.map((t) => t.id));
  const parts = topics.filter((t) => seen.has(t.start_seg) && !/^(?:whole|rest of the) episode/i.test(t.title)).filter((t, i, a) => a.findIndex((x) => x.start_seg === t.start_seg) === i), at = new Map(parts.map((t, i) => [t.start_seg, i]));
  const start = new Map(turns.map((t) => [t.id, t.start_s])), when = (id: number) => { const s = start.get(id); return s == null ? "" : clock(s); };
  let last: string | null = null;
  const body = turns.map((t) => {
    const i = at.get(t.id), head = i === undefined ? "" : `<h2 id="t${i}">${esc(parts[i].title)}</h2>`; if (head) last = null;
    // a writer's name on every paragraph of his own article says nothing
    const name = talk ? (cleanSpeaker(t.speaker) ? `${t.probably ? "Probably " : ""}${cleanSpeaker(t.speaker)}` : "Someone we can’t name") : "", say = name && name !== last ? `<h3>${esc(name)}${t.start_s != null ? ` <span>${clock(t.start_s)}</span>` : ""}</h3>` : ""; if (name) last = name;
    return `${head}<div class="turn" id="s${t.id}">${say}${paras(t.text).map((p) => `<p>${esc(p)}</p>`).join("")}</div>`;
  }).join("") || paras(it.body).map((p) => `<p>${esc(p)}</p>`).join("");
  const by = [it.author && it.author !== it.source ? it.author : "", it.source, fmtDate(it.published_at)].filter(Boolean).map((x) => esc(x)).join(" · ");
  return `${nav("none")}${back("/", "Games")}<h1>${esc(title)}</h1><p class="meta">${by}</p>${link ? `<p><a class="btn ghost" target="_blank" rel="noopener" href="${esc(link)}">${talk ? "Open the show" : "Open the original"}</a></p>` : ""}
${parts.length > 1 ? `<nav class="toc" aria-label="Topics">${parts.map((t, i) => `<a href="#t${i}"><span>${esc(t.title)}</span><i>${when(t.start_seg)}</i></a>`).join("")}</nav>` : ""}<div class="read">${body}</div>
${parts.length > 1 ? `<div class="upw"><a class="up" href="#" aria-label="Back to the topics">Topics</a></div>` : ""}`;
}
export const ITEM_CSS = `.toc{margin:18px 0 0;border-top:1px solid var(--line)}.toc a{display:flex;justify-content:space-between;gap:14px;align-items:center;min-height:48px;padding:8px 0;border-bottom:1px solid var(--line);text-decoration:none;font-weight:600}.toc i{font-style:normal;font-weight:400;color:var(--mut);font-size:14px;font-variant-numeric:tabular-nums}
.read{margin-top:26px}.read h2,.turn{scroll-margin-top:calc(16px + env(safe-area-inset-top))}.read h3 span{font-weight:400;font-size:14px;color:var(--mut);margin-left:4px}.read p{font-size:18px;line-height:1.5;color:#262f3e;margin:0 0 12px}.turn:target{background:var(--pale);margin:0 -10px;padding:2px 10px;border-radius:12px}
/* the words fade out under the button, so it never sits on a line being read */
.upw{position:fixed;left:0;right:0;bottom:calc(var(--dock) + env(safe-area-inset-bottom));display:flex;justify-content:flex-end;padding:28px 18px 12px;background:linear-gradient(rgba(255,255,255,0),#fff 70%);pointer-events:none}.up{pointer-events:auto;min-height:44px;padding:11px 18px;border-radius:22px;background:var(--fg);color:#fff;font-weight:600;font-size:16px;text-decoration:none}.read{padding-bottom:64px}`;

export async function itemPage(env: Env, id: number): Promise<Response> {
  const [it, turns, topics] = await Promise.all([
    env.DB.prepare("SELECT i.title, i.author, i.url, i.published_at, i.body, s.name source FROM items i JOIN sources s ON s.id = i.source_id WHERE i.id = ?").bind(id).first<Item>(),
    env.DB.prepare("SELECT id, start_s, speaker, probably, text FROM segments WHERE item_id = ? AND kind != 'ad' ORDER BY idx").bind(id).all<Turn>(),
    env.DB.prepare("SELECT title, start_seg FROM topic_blocks WHERE item_id = ? ORDER BY idx").bind(id).all<Topic>()]);
  if (!it) return emptyPage("Not found", `${nav("none")}<h1>There’s no such episode or article</h1>${goRows(["/", "Tonight’s games"], ["/ask", "Ask a question"])}`);
  return page(plain(it.title).replace(/'/g, "’"), renderItem(it, turns.results, topics.results), { css: ITEM_CSS });
}
