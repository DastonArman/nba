/**
 * /news: what a fan would have read on r/nba, without the junk (Daston, Dec 27 2026: "replace my browing r/nba for daily nba info").
 * His layout: biggest first, five on top, then the rest, with an on-court / off-court switch.
 * Stories and their size come from bigStories. This file decides only the order (size, minus age), and which headline and link stand for a story.
 * This morning's brief sits on top: he called the brief and the news "the same user job" (Dec 27 2026).
 * What players said (src/pquotes.ts) sits under the stories, on a morning that has any.
 * No video list: a "Most watched on YouTube" group was live for a few minutes on Dec 27 2026 and he hated it ("just like highlights and jokes"). Views reward clips, not news.
 * A visitor gets headlines and links. The opening lines of an article are shown only to someone signed in: they are another site's words.
 */
import { BRIEF_HOME_CSS, briefHome } from "./brief";
import { bigStories, headline, plain, sizeOf, type BigStory } from "./bigstories";
import type { Env } from "./ingest";
import { sourceLink } from "./kbnames";
import { todaysQuotes, type PlayerQuote } from "./pquotes";
import { caught } from "./log";
import { nick } from "./rows";
import { esc, nav, opens, page } from "./ui";

const DAY = 86400_000;
/** How far back the page looks, and how much a day costs a story: a star's surgery outranks this morning's waiver for about three days. */
const WINDOW = 3 * DAY, FADE = 10, TOP = 5, MOST = 30;
/** Below this a story is a waiver, a two-way deal, a bench signing or a role player due back: the long tail he wants filtered out. A rumor is here only because experts he rates are on it, so it stays. */
const SMALL_NEWS = 25;

export interface Article { id: number; title: string; body: string; url: string | null; at: string; source: string }
export interface NewsRow { id: number; title: string; what: string; court: "on" | "off"; rumor: boolean; at: string; size: number; rank: number; team: string | null; game: string | null; link: string | null; source: string | null; experts: string[] }

const SMALL = /^(a|an|and|as|at|but|by|for|from|in|of|on|or|per|the|to|vs|with|after|before|over|than)$/i;
/** Our sources capitalize every word. The short ones go back to lower case, as other headlines have them. */
export const calm = (s: string): string => s.split(" ").map((w, i, a) => (i && !/[:.?!]$/.test(a[i - 1]) && SMALL.test(w) ? w.toLowerCase() : w)).join(" ");
const tidy = (s: string): string => plain(s).replace(/ ?\((?:[^()]*(?:Twitter|YouTube|video|subscription)[^()]*(?:link|required)[^()]*)\)/gi, "").replace(/ \(via (?:Twitter|X)\)/g, "").replace(/\b\d{1,2}:\d\d ?[ap]m: /gi, "").trim();

/** The article that stands for a story: a real headline over the opening sentence of a roundup, then the bigger news, then the newest. */
export function lead(s: Pick<BigStory, "title">, items: Article[]): { title: string; from: Article | null } {
  const own = items.map((a) => ({ a, h: headline(a.title, a.body) })).filter((x) => x.h && !x.h.roundup).sort((x, y) => sizeOf(y.h!.text, 2) - sizeOf(x.h!.text, 2) || Date.parse(y.a.at) - Date.parse(x.a.at));
  const same = own.find((x) => x.h!.text === s.title);
  if (same) return { title: s.title, from: same.a };
  if (own.length && s.title.length > 110) return { title: own[0].h!.text, from: own[0].a };
  return { title: s.title.replace(/, (?:according to|per|sources tell) .*$/, ""), from: items.find((a) => headline(a.title, a.body)?.text === s.title) ?? items[0] ?? null };
}
/** When there was last something new: a story's own articles count, a mention in a roundup doesn't. */
export const freshAt = (s: Pick<BigStory, "firstAt">, items: Article[]): string => items.filter((a) => { const h = headline(a.title, a.body); return h && !h.roundup; }).map((a) => a.at).sort().pop() ?? s.firstAt;

/** The experts are named only on a deal or a rumor, where bigStories checks that the take was about deals. On other stories it knows only that they talked about the same player or team, so saying they talked about the story would be a guess. */
export function newsRows(stories: BigStory[], items: Map<number, Article>, teamOf: (keys: string[]) => NewsRow["team"], now: Date): NewsRow[] {
  return stories.map((s) => {
    const own = s.itemIds.map((i) => items.get(i)!).filter(Boolean), l = lead(s, own), at = freshAt(s, own), from = l.from, body = tidy(s.what ?? "");
    return { id: s.id, title: calm(l.title), what: body.startsWith(l.title) && body.length < l.title.length + 20 ? "" : body, court: s.court, rumor: !s.happened, at, size: s.size, rank: s.size - (FADE * Math.max(0, +now - Date.parse(at))) / DAY, team: teamOf(s.names), game: s.eventId, link: sourceLink(from?.url), source: from?.source ?? null, experts: !s.happened || s.kind === "trade" || s.kind === "extension" ? s.experts : [] };
  }).filter((r) => +now - Date.parse(r.at) < WINDOW && (r.rumor || r.size >= SMALL_NEWS)).sort((a, b) => b.rank - a.rank || b.id - a.id).slice(0, MOST);
}

/** Short team names as ESPN gave them in recent saved games, kept for as long as this copy of the Worker lives. */
let short: { at: number; by: Map<string, string> } | null = null;
async function shortNames(env: Env, now: Date) {
  if (short && +now - short.at < DAY && short.by.size >= 30) return short.by;
  const r = await env.DB.prepare("SELECT json_extract(facts, '$.home.name') name, json_extract(facts, '$.home.short') short FROM game_reports WHERE status = 'ok' AND night >= ? ORDER BY night").bind(new Date(+now - 14 * DAY).toISOString().slice(0, 10)).all<{ name: string; short: string }>();
  short = { at: +now, by: new Map(r.results.filter((x) => x.name).map((x) => [x.name.toLowerCase(), nick(x)])) };
  return short.by;
}

export interface News { rows: NewsRow[]; checked: number | null; quotes?: PlayerQuote[] }
async function newsData(env: Env, now: Date): Promise<News> {
  const stories = await bigStories(env, new Date(+now - 10 * DAY), now, 0), ids = [...new Set(stories.flatMap((s) => s.itemIds))], keys = [...new Set(stories.flatMap((s) => s.names))];
  const [items, people, teams, last, quotes] = await Promise.all([
    env.DB.prepare("SELECT i.id, i.title, substr(i.body, 1, 1500) body, i.url, i.published_at at, o.name source FROM items i JOIN sources o ON o.id = i.source_id WHERE i.id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<Article>(),
    env.DB.prepare("SELECT key, coalesce(team, key) team FROM names WHERE key IN (SELECT value FROM json_each(?))").bind(JSON.stringify(keys)).all<{ key: string; team: string }>(),
    shortNames(env, now),
    env.DB.prepare("SELECT value FROM kb_report WHERE key = 'hoops:last'").first<{ value: string }>(),
    todaysQuotes(env, now).catch(caught("news quotes"))]);
  const team = new Map(people.results.map((p) => [p.key, p.team]));
  return { rows: newsRows(stories, new Map(items.results.map((i) => [i.id, i])), (ks) => ks.map((k) => teams.get(team.get(k) ?? "")).find(Boolean) ?? null, now), checked: last ? JSON.parse(last.value).at : null, quotes: quotes ?? [] };
}

const SAVED = "news:page", EVERY = 5 * 60; // seconds
/** Works the page out every five minutes and saves it, so opening it reads one row and nobody's visit can load the database. */
export async function newsTick(env: Env, now = new Date()): Promise<boolean> {
  const at = Math.floor(+now / 1000), old = await env.DB.prepare("SELECT json_extract(value, '$.at') at FROM kb_report WHERE key = ?").bind(SAVED).first<{ at: number }>();
  if (old && at - old.at < EVERY - 20) return false;
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(SAVED, JSON.stringify({ at, ...(await newsData(env, now)) })).run();
  return true;
}
/** What was saved. Never works it out here: before the first save the page says it has no stories. */
export async function savedNews(env: Env): Promise<News> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(SAVED).first<{ value: string }>();
  return r ? JSON.parse(r.value) : { rows: [], checked: null };
}

/* ---------- the page ---------- */
const typo = (s: string) => esc(s).replace(/(^|[\s(])&#39;/g, "$1‘").replace(/&#39;/g, "’").replace(/(^|[\s(])&quot;/g, "$1“").replace(/&quot;/g, "”");
export function ago(at: string, now: Date): string {
  const m = Math.max(0, Math.floor((+now - Date.parse(at)) / 60_000));
  return m < 60 ? `${Math.max(1, m)} min ago` : m < 24 * 60 ? `${Math.floor(m / 60)}h ago` : new Date(at).toLocaleDateString("en-US", { weekday: "long", timeZone: "America/New_York" });
}
const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

function row(r: NewsRow, i: number, now: Date, visitor: boolean): string {
  const face = `<span class="nm"><span>${esc(r.team ?? "League")}</span><span>${ago(r.at, now)}</span>${r.rumor ? "<span>Rumor</span>" : ""}<b class="nw" hidden>New</b></span><span class="nh">${typo(r.title)}</span>`;
  const attr = `data-c="${r.court}" data-at="${Date.parse(r.at)}"`, cls = i < TOP ? "ns top" : "ns";
  if (r.game) return `<li class="${cls}" ${attr}><a class="nr" href="/game/${esc(r.game)}">${face}</a></li>`;
  const link = r.link ? `<a class="btn" target="_blank" rel="noopener" href="${esc(r.link)}">Read the article</a>` : "";
  const card = `${r.what && !visitor ? `<p>${typo(r.what)}${/[.!?]["”]?$/.test(r.what) ? "" : "."}</p>` : ""}${r.experts.length ? `<p>Talked about on the shows by ${typo(list(r.experts.slice(0, 4)))}.</p>` : ""}${r.link ? `<p class="src">From ${esc(r.source)}</p>` : ""}<div class="na">${link}<a class="btn ghost" href="/ask#ask=${encodeURIComponent(`What's the story here: ${r.title}`)}">Ask about it</a></div>`;
  return `<li class="${cls}" ${attr}>${opens("nr", face, typo(r.title), card)}</li>`;
}

/** What players said this morning (src/pquotes.ts). Each is a sentence or two with a link to its article, so a visitor sees them too. */
const said = (q: PlayerQuote[]) => (q.length ? `<section id="qs"><h2>What players said</h2><ul class="nl">${q.map((x) => `<li class="ns"><a class="nr" target="_blank" rel="noopener" href="${esc(x.url)}"><span class="qt">“${typo(x.text)}”</span><span class="qw"><b>${esc(x.who)}</b>, ${typo(x.about)}</span></a></li>`).join("")}</ul></section>` : "");

export function renderNews(d: News, now: Date, visitor: boolean, brief = ""): string {
  const late = d.checked === null || +now / 1000 - d.checked > DAY / 1000, li = d.rows.map((r, i) => row(r, i, now, visitor));
  if (li.length > TOP) li.splice(TOP, 0, `<li class="nmore"><h2>The rest</h2></li>`);
  return `<h1>News</h1>${brief}<p class="sub">Last three days. The order is our call.</p>${late ? `<p class="warn">New stories haven’t loaded for over a day, so this may be out of date.</p>` : ""}
${li.length ? `<div class="sg nsg" role="group" aria-label="Which stories"><button type="button" data-k="" aria-pressed="true"><span>All</span></button><button type="button" data-k="on" aria-pressed="false"><span>On the court</span></button><button type="button" data-k="off" aria-pressed="false"><span>Off the court</span></button></div>
<ul class="nl" id="nl">${li.join("")}</ul><p class="sub" id="none" hidden>Nothing here in the last three days.</p>` : `<p>No NBA stories in the last three days.</p>`}${said(d.quotes ?? [])}`;
}

const CSS = `.nsg{margin:16px 0 6px}.nsg button{flex:1}.nsg button span{padding:7px 4px}.nl{list-style:none;margin:0;padding:0}.ns{border-top:1px solid var(--line)}.nl .ns:first-child,.nmore+.ns,.ns.one{border-top:0}.nmore h2{margin:26px 0 2px}
.nr{all:unset;box-sizing:border-box;display:block;width:100%;padding:14px 0;cursor:pointer;white-space:normal;-webkit-tap-highlight-color:transparent}.nr:focus-visible{outline:3px solid #2f6bff}.nr:active{opacity:.55}
.nm{display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;font-size:14px;font-weight:400;color:var(--mut)}.nw{color:var(--fg)}.nh{display:block;font-size:17px;font-weight:600;line-height:1.3;letter-spacing:-.01em;margin:3px 0 0;text-wrap:pretty}.top .nh{font-size:21px;font-weight:700;line-height:1.22;letter-spacing:-.02em}.top .nr{padding:17px 0}
#sheet .src{font-size:14px;color:var(--mut)}.na{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}#qs h2{margin:30px 0 4px}.qt{display:block;font-size:19px;font-weight:600;line-height:1.34;letter-spacing:-.01em;text-wrap:pretty}.qw{display:block;font-size:15px;line-height:1.4;color:var(--mut);margin-top:6px}.qw b{color:var(--fg);font-weight:600}[hidden]{display:none!important}`;
/** The switch, and "New" on what arrived since the last visit. The first visit marks nothing: everything would be new. A reload within the hour keeps the marks. */
const JS = `{const L=document.getElementById("nl");if(L){const S=[...L.querySelectorAll(".ns")],M=L.querySelector(".nmore"),B=[...document.querySelectorAll(".nsg button")];
const show=k=>{B.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.k===k)));const on=S.filter(s=>{s.hidden=!!k&&s.dataset.c!==k;return !s.hidden});S.forEach(s=>s.classList.remove("top","one"));if(on[0])on[0].classList.add("one");on.slice(0,${TOP}).forEach(s=>s.classList.add("top"));if(M){M.hidden=on.length<=${TOP};if(on[${TOP}])on[${TOP}].before(M)}document.getElementById("none").hidden=on.length>0};
B.forEach(b=>b.onclick=()=>show(b.dataset.k));
try{const n=Date.now(),v=JSON.parse(localStorage.getItem("newsSeen")||"null");let from=v&&v.from,last=v?v.last:0;if(v&&n-last>36e5)from=last;if(from)S.forEach(s=>{if(+s.dataset.at>from)s.querySelector(".nw").hidden=false});localStorage.setItem("newsSeen",JSON.stringify({from:from||0,last:n}))}catch(e){}}}`;

export const newsHtml = (d: News, now: Date, visitor: boolean, brief = ""): Response => page("News", `${nav("news")}${renderNews(d, now, visitor, brief)}`, { css: BRIEF_HOME_CSS + CSS, script: JS });
export const newsPage = async (env: Env, visitor: boolean, now = new Date()): Promise<Response> => { const [d, brief] = await Promise.all([savedNews(env), briefHome(env, now)]); return newsHtml(d, now, visitor, brief); };
