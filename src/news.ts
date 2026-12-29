/**
 * /news: what a fan would have read on r/nba, without the junk (Daston, Dec 27 2026: "replace my browing r/nba for daily nba info").
 * His layout, "Side by side" (Dec 28 2026): this morning's brief read right here on top, then the news, then the brief's smaller points, then what players said.
 * On the left of a brief row stands its number; on the right of a story stands a game's line or a star's poster, when there is one (src/newspic.ts).
 * Stories and their size come from bigStories. This file decides only the order (size, minus age), and which headline and link stand for a story.
 * No video list: a "Most watched on YouTube" group was live for a few minutes on Dec 27 2026 and he hated it ("just like highlights and jokes"). Views reward clips, not news.
 * A visitor gets headlines and links. The opening lines of an article are shown only to someone signed in: they are another site's words.
 */
import { BRIEF_NEWS_CSS, briefNews } from "./brief";
import { TEAMS } from "./briefoff";
import { bigStories, headline, plain, sizeOf, type BigStory, type Kind } from "./bigstories";
import type { Env } from "./ingest";
import { teamNights } from "./gamelog";
import type { GameReport } from "./gamereport";
import { getSetting } from "./jobs";
import { sourceLink } from "./kbnames";
import { seasonOf } from "./live";
import { caught } from "./log";
import { drawPic, gamePic, playerFact, type Pic } from "./newspic";
import { linesFor, textOf, writeLines, type Line, type Told } from "./newslines";
import { backOn, pickHurt, soonest, without, type HurtNote, type HurtRow } from "./newshurt";
import { hasPoster, poster } from "./playerart";
import { normName } from "../stats/src/norm";
import { todaysQuotes, type PlayerQuote } from "./pquotes";
import { nick } from "./rows";
import { readNow } from "./teamsnow";
import { inShort, shortName } from "./shortnames";
import { esc, nav, opens, page } from "./ui";

const DAY = 86400_000;
/**
 * How far back the page looks, and how much a day costs a story. 20 a day puts this morning's MRI above Friday's bigger story, while a waiver never passes a star's surgery.
 * It was 10 until Dec 28 2026, and the top of the page stood still for three days.
 */
const WINDOW = 3 * DAY, FADE = 20, MOST = 30;
/** Only this many stories from the top get a drawing. */
const DRAWN = 8;
/** Below this a story is a waiver, a two-way deal, a bench signing or a role player due back: the long tail he wants filtered out. A rumor is here only because experts he rates are on it, so it stays. */
const SMALL_NEWS = 25;

export interface Article { id: number; title: string; body: string; url: string | null; at: string; source: string }
export interface NewsRow { id: number; title: string; what: string; court: "on" | "off"; rumor: boolean; at: string; size: number; rank: number; team: string | null; game: string | null; link: string | null; source: string | null; experts: string[]; /** the full names of the players in it, for the names fans use */ people?: string[]; pic?: Pic | null; /** one line under the headline: a record without him, minutes that fell */ fact?: string | null; /** the source's headline, when a newer injury report took its place (`overtake`) */ was?: string; kind?: Kind; /** the written headline and why it matters; without them the source's headline stands */ head?: string; why?: string }

/** Words that keep their capital even when an article never writes them mid-sentence. */
const PROPER = /^(january|february|march|april|june|july|august|september|october|november|december|(mon|tues|wednes|thurs|fri|satur|sun)day|christmas|thanksgiving|all-star|east|west|eastern|western|american|european|olympics?|achilles|all-nba|i)$/i, PLACES = /\b(golden state|new york|new orleans|san antonio|san francisco|los angeles|las vegas|oklahoma city)\b/gi;
const wordsIn = (s: string) => s.match(/[\p{L}\d][\p{L}\d'’.-]*/gu) ?? [], bare = (w: string) => w.replace(/['’]s$|['’]$|[.,:;!?]+$/g, "");
/**
 * Our sources capitalize Every Word Of A Headline. This writes it as a sentence: a word keeps its capital when it is part of a name (`names`), has a capital inside it,
 * or the article itself (`body`) writes it with one in the middle of a sentence. A headline that is already a sentence is left alone.
 */
export function calm(s: string, body = "", names: string[] = []): string {
  const all = wordsIn(s), long = all.filter((w) => w.length > 3 && /^\p{L}/u.test(w)); if (long.filter((w) => /^\p{Lu}/u.test(w)).length < long.length * 0.75) return s;
  const known = new Set(names.flatMap(wordsIn).map((w) => bare(w).toLowerCase())), up = new Map<string, number>();
  for (const m of body.matchAll(/([.!?:"“”‘]\s*|\n\s*|^)?(?<![\p{L}\d'’-])([\p{L}][\p{L}\d'’.-]*)/gu)) if (!m[1] && m.index) { const w = bare(m[2]), k = w.toLowerCase(); up.set(k, (up.get(k) ?? 0) + (/^\p{Lu}/u.test(w) ? 1 : -1)); }
  let first = true;
  return s.replace(/[\p{L}\d][\p{L}\d'’.-]*/gu, (w, at: number) => {
    const opens = first || /[:.?!]\s+["“‘']?$/.test(s.slice(0, at)); first = false;
    const b = bare(w), k = b.toLowerCase(), keep = opens || known.has(k) || TEAMS.has(k) || PROPER.test(b) || b.split("-").some((x) => /\p{Lu}/u.test(x.slice(1))) || /^\p{Lu}\./u.test(w) || (up.get(k) ?? 0) > 0;
    return keep ? w : w.toLowerCase();
  }).replace(PLACES, (p) => p.replace(/\b\p{L}/gu, (c) => c.toUpperCase()));
}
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
export function newsRows(stories: BigStory[], items: Map<number, Article>, teamOf: (keys: string[]) => NewsRow["team"], now: Date, nameOf: (key: string) => { name: string; person: boolean } | undefined = () => undefined): NewsRow[] {
  return stories.map((s) => {
    const own = s.itemIds.map((i) => items.get(i)!).filter(Boolean), l = lead(s, own), at = freshAt(s, own), from = l.from, body = tidy(s.what ?? ""), who = s.names.map(nameOf).filter((x) => !!x);
    return { id: s.id, kind: s.kind, title: calm(l.title, `${s.what ?? ""}\n${own.map((a) => plain(a.body)).join("\n")}`, who.map((x) => x.name)), people: who.filter((x) => x.person).map((x) => x.name), what: body.startsWith(l.title) && body.length < l.title.length + 20 ? "" : body, court: s.court, rumor: !s.happened, at, size: s.size, rank: s.size - (FADE * Math.max(0, +now - Date.parse(at))) / DAY, team: teamOf(s.names), game: s.eventId, link: sourceLink(from?.url), source: from?.source ?? null, experts: !s.happened || s.kind === "trade" || s.kind === "extension" ? s.experts : [] };
  }).filter((r) => +now - Date.parse(r.at) < WINDOW && (r.rumor || r.size >= SMALL_NEWS)).sort((a, b) => b.rank - a.rank || b.id - a.id).slice(0, MOST);
}

/** Each team by its full name, as ESPN gave it in recent saved games, kept for as long as this copy of the Worker lives. */
export interface TeamTag { /** ESPN's */ id: string; nick: string; abbr: string; color: string | null }
let tags: { at: number; by: Map<string, TeamTag> } | null = null;
export async function teamTags(env: Env, now: Date) {
  if (tags && +now - tags.at < DAY && tags.by.size >= 30) return tags.by;
  const r = await env.DB.prepare("SELECT json_extract(facts, '$.home') home FROM game_reports WHERE status = 'ok' AND night >= ? ORDER BY night").bind(new Date(+now - 14 * DAY).toISOString().slice(0, 10)).all<{ home: string | null }>();
  tags = { at: +now, by: new Map(r.results.flatMap((x) => { const h = JSON.parse(x.home ?? "null"); return h?.name ? [[h.name.toLowerCase(), { id: String(h.id), nick: nick(h), abbr: h.abbr, color: h.color ?? null }] as const] : []; })) };
  return tags.by;
}

/** A quote, and its speaker's poster when we have one. */
export type Quoted = PlayerQuote & { face?: { pid: number; team: string | null } };
export interface News { rows: NewsRow[]; checked: number | null; quotes?: Quoted[]; /** the last game report the drawings were made from */ drawn?: string; hurt?: HurtRow[]; /** the biggest story, by the writer; the top of the list without it */ lead?: number }
interface Known { key: string; name: string; kind: string; team: string; proof: string; /** his player_id in the stats database */ pid?: number | null }
/** The drawing or the line of numbers for one story, from saved game reports. A story's first name is who it is about. */
async function picFor(env: Env, r: NewsRow, s: BigStory, names: Map<string, Known>, teams: Map<string, TeamTag>, now: Date): Promise<{ pic?: Pic | null; fact?: string | null }> {
  if (r.game) {
    const g = await env.DB.prepare("SELECT json_extract(facts, '$.home') home, json_extract(facts, '$.away') away, json_extract(facts, '$.why.diff') diff FROM game_reports WHERE event_id = ? AND status = 'ok'").bind(r.game).first<{ home: string; away: string; diff: string | null }>();
    return { pic: g?.diff ? gamePic({ home: JSON.parse(g.home), away: JSON.parse(g.away), why: { diff: JSON.parse(g.diff) } as GameReport["why"] }, r.team) : null };
  }
  const p = names.get(s.names[0] ?? ""), t = p && teams.get(p.team), espn = p?.proof.match(/^espn:(\d+)$/)?.[1]; if (!p || p.kind !== "person" || !t || !espn || r.people?.length !== 1) return {};
  const qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results;
  return { fact: playerFact(s, r.people.length, shortName(p.name), await teamNights(qk, seasonOf(now), espn, t.abbr)) };
}
/** Posters for stories without a drawing: only who the story is about, only stars we have drawn, and each man once a page, his game's line included. */
export function facesFor(rows: { pic?: Pic | null; pid: number | null | undefined }[]): (number | null)[] {
  const seen = new Set(rows.flatMap((r) => (r.pic && r.pid != null ? [r.pid] : [])));
  return rows.map((r) => { if (r.pic || !hasPoster(r.pid) || seen.has(r.pid!)) return null; seen.add(r.pid!); return r.pid!; });
}
/** ESPN's newest note on a player, from the injury report (`injury_latest`, renewed all day). */
export interface Note { pid: number; c: string | null; lc: string | null; ra: string | null }
/**
 * An injury story is replaced by a newer injury report on the same player: at 12:40 AM on Dec 29 2026 the page still said Curry was getting an MRI, five hours after the
 * result was in our own database. Only a story about one player, because one man's report says nothing about the others.
 */
export function overtake(r: NewsRow, kind: string, n: Note | undefined): void {
  if (kind !== "injury" || r.people?.length !== 1 || !n?.c || !n.ra || !(Date.parse(n.ra) > Date.parse(r.at))) return;
  const said = plain(n.c).replace(/^The [\p{L}\d .'’]+? (?:announced|said|confirmed)(?: (?:on )?\p{Lu}\p{L}+day)? that /u, "").replace(/ \([^)]*\)/g, "").replace(/, (?:according to|per) .*$|, [^,]+ reports\.?$/, "").replace(/\.$/, "").trim();
  if (!said) return;
  Object.assign(r, { was: r.title, title: said[0].toUpperCase() + said.slice(1), what: plain(n.lc ?? ""), at: new Date(n.ra).toISOString(), link: null, source: "ESPN’s injury report" });
}
async function newsData(env: Env, now: Date, old: News | null): Promise<News & { told: Told[] }> {
  const stories = await bigStories(env, new Date(+now - 10 * DAY), now, 0), ids = [...new Set(stories.flatMap((s) => s.itemIds))], keys = [...new Set(stories.flatMap((s) => s.names))];
  const [items, people, teams, last, quotes, drawn] = await Promise.all([
    env.DB.prepare("SELECT i.id, i.title, substr(i.body, 1, 2600) body, i.url, i.published_at at, o.name source FROM items i JOIN sources o ON o.id = i.source_id WHERE i.id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<Article>(),
    env.DB.prepare("SELECT key, name, kind, coalesce(team, key) team, proof, stats_id pid FROM names WHERE key IN (SELECT value FROM json_each(?))").bind(JSON.stringify(keys)).all<Known>(),
    teamTags(env, now),
    env.DB.prepare("SELECT value FROM kb_report WHERE key = 'hoops:last'").first<{ value: string }>(),
    todaysQuotes(env, now).catch(caught("news quotes")),
    getSetting(env, "stories_report")]);
  const names = new Map(people.results.map((p) => [p.key, p])), by = new Map(stories.map((s) => [s.id, s]));
  const rows = newsRows(stories, new Map(items.results.map((i) => [i.id, i])), (ks) => ks.map((k) => teams.get(names.get(k)?.team ?? "")?.nick).find(Boolean) ?? null, now, (k) => { const n = names.get(k); return n && { name: n.name, person: n.kind === "person" }; });
  // these change only when another game is saved, so the last ones are kept until then: working one out reads every report of the season
  const same = !!old && !!drawn && old.drawn === drawn, had = new Map((same ? old.rows : []).filter((r) => r.fact !== undefined).map((r) => [`${r.id}|${r.was ?? r.title}`, { pic: r.pic?.k === "face" ? null : r.pic, fact: r.fact }]));
  for (const r of rows.slice(0, DRAWN)) { const k = `${r.id}|${r.title}`; const x = had.get(k) ?? (await picFor(env, r, by.get(r.id)!, names, teams, now).catch(caught("news drawing"))) ?? {}; r.pic = x.pic ?? null; r.fact = x.fact ?? null; }
  const pidOf = (r: NewsRow) => names.get(by.get(r.id)!.names[0] ?? "")?.pid; let hurt: HurtRow[] = [], notes: HurtNote[] = [];
  if (env.STATS_DB) {
    notes = (await env.STATS_DB.prepare("SELECT p.player_id pid, p.espn_id espn, p.name, t.abbr, p.team_espn_id team, i.status, i.short_comment c, i.long_comment lc, i.reported_at ra FROM injury_latest i JOIN players p ON p.player_id = i.player_id JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.active = 1").all<HurtNote>().catch(caught("news injuries")))?.results ?? [];
    for (const r of rows) overtake(r, r.kind ?? "", notes.find((x) => x.pid === pidOf(r)));
    const told = rows.filter((r) => r.kind === "injury").map((r) => ({ id: r.id, pids: by.get(r.id)!.names.map((k) => names.get(k)).filter((x) => x?.kind === "person" && x.pid != null).map((x) => x!.pid!) }));
    const kept = new Map((same ? old.hurt ?? [] : []).map((h) => [h.pid, h.rec])), qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results;
    for (const { n, story } of pickHurt(notes, told, await readNow(env, now), now)) {
      const rec = kept.get(n.pid) ?? without(await teamNights(qk, seasonOf(now), n.espn, n.abbr).catch(caught("news record")) ?? []);
      hurt.push({ pid: n.pid, espn: n.espn, name: n.name, team: n.team, back: backOn(n, now), rec, ...(story ? { story } : {}) });
    }
    hurt.sort((a, b) => soonest(a.back, now) - soonest(b.back, now));
  }
  const top = rows.slice(0, DRAWN), faces = facesFor(top.map((r) => ({ pic: r.pic, pid: pidOf(r) }))), want = faces.filter((x) => x !== null);
  if (want.length && env.STATS_DB) {
    // asked every time, not kept with the drawings: his colors follow a trade within minutes
    const t = await env.STATS_DB.prepare("SELECT player_id pid, team_espn_id team FROM players WHERE player_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(want)).all<{ pid: number; team: string | null }>().catch(caught("news posters"));
    if (t) top.forEach((r, i) => { const m = faces[i] !== null && t.results.find((x) => x.pid === faces[i]); if (m) r.pic = { k: "face", pid: m.pid, team: m.team }; });
  }
  const said: Quoted[] = quotes ?? [];
  if (said.length && env.STATS_DB) {
    // `who` is the name on the roster, so it is matched whole; two active players with one name get no face
    const t = await env.STATS_DB.prepare("SELECT player_id pid, team_espn_id team, name_norm n FROM players WHERE active = 1 AND name_norm IN (SELECT value FROM json_each(?))").bind(JSON.stringify(said.map((q) => normName(q.who)))).all<{ pid: number; team: string | null; n: string }>().catch(caught("news quote posters"));
    for (const q of said) { const m = t?.results.filter((x) => x.n === normName(q.who)) ?? []; if (m.length === 1) q.face = { pid: m[0].pid, team: m[0].team }; }
  }
  const told = rows.map((r): Told => { const own = by.get(r.id)!.itemIds.map((i) => items.results.find((x) => x.id === i)!).filter(Boolean).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), one = r.kind === "injury" && r.people?.length === 1 ? notes.find((x) => x.pid === pidOf(r)) : undefined;
    return { id: r.id, sig: `${r.title}|${r.game ? r.what : ""}`, title: r.title, rumor: r.rumor, text: textOf(own, one ? `${one.c ?? ""} ${one.lc ?? ""}` : null) || r.what }; });
  return { rows, checked: last ? JSON.parse(last.value).at : null, quotes: said, drawn: drawn ?? undefined, hurt, lead: old?.lead, told };
}
/** Puts the written lines on the rows. A story that only repeats another one on the page is left out, when they are about the same player or team. */
export function wordsOn(d: News, lines: Map<number, Line>): News {
  const at = new Map(d.rows.map((r) => [r.id, r])), about = (r: NewsRow) => new Set([...(r.people ?? []), r.team ?? ""].filter(Boolean));
  const rows = d.rows.filter((r) => { const o = at.get(lines.get(r.id)?.same ?? -1); return !o || lines.get(o.id)?.same === r.id && o.size < r.size || ![...about(r)].some((x) => about(o).has(x)); });
  return { ...d, rows: rows.map((r) => { const l = lines.get(r.id); return l ? { ...r, head: l.head, why: l.why } : r; }) };
}

const SAVED = "news:page", EVERY = 5 * 60; // seconds
/** Works the page out every five minutes and saves it, so opening it reads one row and nobody's visit can load the database. */
export async function newsTick(env: Env, now = new Date()): Promise<boolean> {
  const at = Math.floor(+now / 1000), row = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(SAVED).first<{ value: string }>(), old = row ? (JSON.parse(row.value) as News & { at: number }) : null;
  if (old && at - old.at < EVERY - 20) return false;
  const { told, ...d } = await newsData(env, now, old), save = async (lines: Map<number, Line>, lead?: number) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(SAVED, JSON.stringify({ at, ...d })).run().then(() => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES ('news:next', ?)").bind(JSON.stringify({ at, ...wordsOn({ ...d, lead: lead ?? d.lead }, lines) })).run()); // the written lines are read by us before they are on the page
  const has = await linesFor(env, told).catch(caught("news lines read")) ?? { lines: new Map<number, Line>(), missing: [] };
  await save(has.lines); // first with what there is: writing takes a while, and the next tick must see that this one ran
  const got = has.missing.length ? await writeLines(env, told.filter((t) => has.missing.includes(t.id)), d.rows.filter((r) => has.lines.has(r.id)).map((r) => ({ id: r.id, head: has.lines.get(r.id)!.head })), now).catch(caught("news lines")) : null;
  if (got) await save((await linesFor(env, told)).lines, got.lead ?? undefined);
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

function row(r: NewsRow, now: Date, visitor: boolean): string {
  const title = inShort(r.title, r.people ?? []), art = r.pic ? drawPic(r.pic, `n${r.id}`) : "", pic = art && `<span class="np">${art}</span>`;
  const face = `<span class="nx"><span class="nm">${esc(r.team ?? "League")}, ${ago(r.at, now)}${r.rumor ? ", rumor" : ""}</span><span class="nh">${typo(title)}</span>${r.fact ? `<span class="nf">${typo(r.fact)}</span>` : ""}</span>${pic}`;
  const attr = `data-c="${r.court}" data-at="${Date.parse(r.at)}" data-s="${r.size}"`, cls = pic ? "nr two" : "nr";
  if (r.game) return `<li class="ns" ${attr}><a class="${cls}" href="/game/${esc(r.game)}">${face}</a></li>`;
  const link = r.link ? `<a class="btn" target="_blank" rel="noopener" href="${esc(r.link)}">Read the article</a>` : "";
  const card = `${r.what && !visitor ? `<p>${typo(r.what)}${/[.!?]["”]?$/.test(r.what) ? "" : "."}</p>` : ""}${r.experts.length ? `<p>Talked about on the shows by ${typo(list(r.experts.slice(0, 4)))}.</p>` : ""}${r.link || r.was ? `<p class="src">From ${esc(r.source)}</p>` : ""}<div class="na">${link}<a class="btn ghost" href="/ask#ask=${encodeURIComponent(`What's the story here: ${r.title}`)}">Ask about it</a></div>`;
  return `<li class="ns" ${attr}>${opens(cls, face, typo(title), card)}</li>`;
}

/** What players said this morning (src/pquotes.ts). Each is a sentence or two with a link to its article, so a visitor sees them too. */
const said = (q: Quoted[]) => (q.length ? `<section id="qs"><h2 class="hs">What players said</h2><ul class="nl">${q.map((x) => `<li class="ns"><a class="nr${x.face ? " two qf" : ""}" target="_blank" rel="noopener" href="${esc(x.url)}"><span><span class="qt">“${typo(x.text)}”</span><span class="qw"><b>${esc(x.who)}</b>, ${typo(x.about)}</span></span>${x.face ? poster(x.face, 72) : ""}</a></li>`).join("")}</ul></section>` : "");

/** brief: this morning's, from src/brief.ts. With one, its headline is the page's; without one the page is called News. */
export function renderNews(d: News, now: Date, visitor: boolean, brief: Partial<BriefNews> = {}): string {
  const late = d.checked === null || +now / 1000 - d.checked > DAY / 1000;
  return `${brief.top ? `${brief.top}${brief.missed ?? ""}<h2 class="hs">The news</h2>` : `<h1>News</h1>${brief.missed ?? ""}`}${late ? `<p class="warn">New stories haven’t loaded for over a day, so this may be out of date.</p>` : ""}
${d.rows.length ? `<div class="sg nsg" role="group" aria-label="Which stories"><button type="button" data-k="" aria-pressed="true"><span>All</span></button><button type="button" data-k="on" aria-pressed="false"><span>On the court</span></button><button type="button" data-k="off" aria-pressed="false"><span>Off the court</span></button></div>
<ul class="nl" id="nl">${d.rows.map((r) => row(r, now, visitor)).join("")}</ul><p class="sub" id="none" hidden>Nothing here in the last three days.</p>` : `<p>No NBA stories in the last three days.</p>`}${brief.more ?? ""}${said(d.quotes ?? [])}`;
}

const CSS = `.hs{font-size:22px;margin:36px 0 12px}.nsg{margin:12px 0 14px}.nsg button{flex:1}.nsg button span{padding:7px 4px}.nl{list-style:none;margin:0;padding:0}.ns{border-top:1px solid var(--line)}
.nr{all:unset;box-sizing:border-box;display:block;width:100%;padding:15px 0;cursor:pointer;white-space:normal;-webkit-tap-highlight-color:transparent}.nr:focus-visible{outline:3px solid #2f6bff}.nr:active{opacity:.55}.nr.two{display:grid;grid-template-columns:minmax(0,1fr) 112px;gap:16px;align-items:center}
.nm{display:block;font-size:14px;line-height:1.4;font-weight:400;color:var(--mut)}.ng{padding:22px 0 9px;font-size:16px;color:var(--mut)}.ng:first-child{padding-top:4px}.nh{display:block;font-size:18px;font-weight:700;line-height:1.24;letter-spacing:-.015em;margin:1px 0 0;text-wrap:pretty}
.nf{display:block;font-size:16px;line-height:1.35;color:var(--body);margin-top:4px;text-wrap:pretty}.np{display:block}.np .gl{display:block}.np .pl{display:block;margin:0 auto}.pc{display:block;font-size:14px;line-height:1.3;color:var(--mut);margin-top:6px}.pc b{color:var(--fg);font-weight:700}
#sheet .src{font-size:14px;color:var(--mut)}.na{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}.qt{display:block;font-size:18px;font-weight:600;line-height:1.34;letter-spacing:-.01em;text-wrap:pretty}.qw{display:block;font-size:16px;line-height:1.4;color:var(--mut);margin-top:6px}.qw b{color:var(--fg);font-weight:600}.nr.qf{grid-template-columns:minmax(0,1fr) 72px}[hidden]{display:none!important}`;
type BriefNews = Awaited<ReturnType<typeof briefNews>>;
/**
 * The switch, and catching up: "generally I'm gonna open this page every day or so for news, maybe 1-2 days" (Daston, Dec 28 2026; his card "Yes, both parts").
 * What arrived since the last visit on this device comes first, biggest on top, so a big story missed for two days never sits under a small new one; what was seen follows in the usual order.
 * A brief written after that visit gets its one line. The first visit changes nothing: everything would be new. A reload within the hour keeps the page as it was.
 */
const JS = `{const L=document.getElementById("nl"),S=L?[...L.querySelectorAll(".ns")]:[],B=[...document.querySelectorAll(".nsg button")],G=[];
const show=k=>{B.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.k===k)));document.getElementById("none").hidden=S.filter(s=>!(s.hidden=!!k&&s.dataset.c!==k)).length>0;G.forEach(g=>{g.h.hidden=g.l.length>0&&g.l.every(s=>s.hidden)})};
B.forEach(b=>b.onclick=()=>show(b.dataset.k));
try{const n=Date.now(),v=JSON.parse(localStorage.getItem("newsSeen")||"null");let from=v&&v.from,last=v?v.last:0;if(v&&n-last>36e5)from=last;localStorage.setItem("newsSeen",JSON.stringify({from:from||0,last:n}));
if(from){const d=new Date(from),day=t=>new Date(t).toDateString(),h=d.getHours(),part=h<12?"morning":h<18?"afternoon":"evening",ago=n-from,since=day(from)===day(n)?"this "+part:day(from)===day(n-864e5)?"yesterday "+part:ago<6*864e5?d.toLocaleDateString("en-US",{weekday:"long"})+" "+part:d.toLocaleDateString("en-US",{month:"short",day:"numeric"});
document.querySelectorAll(".mb").forEach(a=>{a.hidden=+a.dataset.at<=from});
if(L){const nu=S.filter(s=>+s.dataset.at>from).sort((a,b)=>b.dataset.s-a.dataset.s||b.dataset.at-a.dataset.at),old=S.filter(s=>+s.dataset.at<=from),head=(t,l)=>{const e=document.createElement("li");e.className="ng";e.textContent=t;G.push({h:e,l});return e};
L.replaceChildren(head(nu.length?"New since "+since:"Nothing new since "+since,nu),...nu,...(nu.length&&old.length?[head("You’ve seen these",old)]:[]),...old)}}}catch(e){}}`;

export const newsHtml = (d: News, now: Date, visitor: boolean, brief?: Partial<BriefNews>): Response => page("News", `${nav("news")}${renderNews(d, now, visitor, brief)}`, { css: BRIEF_NEWS_CSS + CSS, script: JS });
export const newsPage = async (env: Env, visitor: boolean, now = new Date()): Promise<Response> => { const [d, brief] = await Promise.all([savedNews(env), briefNews(env, now)]); return newsHtml(d, now, visitor, brief); };
