/**
 * /news: what a fan would have read on r/nba, without the junk (Daston, Dec 27 2026: "replace my browing r/nba for daily nba info"). The page's job: in a minute, what
 * changed since he last looked, and why it matters. "Why aren't you actually looking at all the news page [holistically] and thinking if it makes sense to me as a viewer" (Dec 29).
 * His picks "Tiles" and "All words" (Dec 29 2026, after "make it more clear what different sections are"): the front (src/newsfront.ts) has a tile for The Daily Lion, What happened, Who's hurt and What players said, in that order,
 * and each opens a page of its own (`PARTS`; The Daily Lion's is /brief). Nothing else gets a tile.
 * Stories and their size come from bigStories, their words from src/newslines.ts, the table from src/newshurt.ts. This file decides the order and what goes where.
 * No video list: a "Most watched on YouTube" group was live for a few minutes on Dec 27 2026 and he hated it ("just like highlights and jokes"). Views reward clips, not news.
 * A visitor gets our words and links. The opening lines of an article are shown only to someone signed in: they are another site's words.
 */
import { tradesOn } from "./tradepage";
import { briefNews, MISSED_CSS } from "./brief";
import { TEAMS } from "./briefoff";
import { bigStories, headline, judge, plain, sizeOf, type BigStory, type Kind } from "./bigstories";
import type { Env } from "./ingest";
import { teamNights, type TeamNight } from "./gamelog";
import type { GameReport } from "./gamereport";
import { getSetting } from "./jobs";
import { sourceLink } from "./kbnames";
import { seasonOf } from "./live";
import { episodeLink } from "./livepack";
import { caught } from "./log";
import { drawPic, gamePic, playerFact, type Pic } from "./newspic";
import { linesFor, textOf, writeLines, type Line, type Told } from "./newslines";
import { offLines, type OffLine } from "./offnews";
import { hurtShort } from "./hurt";
import { HURT_CARD_CSS, hurtTap } from "./hurtcard";
import { goFace } from "./nametap";
import { countHurt, hurtOn } from "./hurtlist";
import { comingGames, nextFor, type Coming } from "./nextgame";
import { backOn, pickHurt, soonest, without, withHim, type HurtNote, type HurtRow } from "./newshurt";
import { playerHref } from "./links";
import { hasPoster, poster } from "./playerart";
import { normName } from "../stats/src/norm";
import { todaysQuotes } from "./pquotes";
import { PRESS_CSS, pressQuotes, type Quoted } from "./pressquotes";
import { ideaTile, readIdea, TILE_CSS } from "./weekidea";
import { firstOf, FRONT_CSS, newsFront, type FrontStory } from "./newsfront";
import { nick } from "./rows";
import { readNow } from "./teamsnow";
import { inShort, shortName } from "./shortnames";
import { back, esc, nav, opens, page, topLine, typo } from "./ui";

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
export interface NewsRow { /** a big trade: what it means has a page of its own (src/tradepage.ts) */ trade?: true; /** he has played since: what the box score says took the story's place (`cameBack`) */ back?: { head: string; why: string; at: string } | null; /** its source is an episode, not an article */ ep?: boolean; id: number; title: string; what: string; court: "on" | "off"; rumor: boolean; at: string; size: number; rank: number; team: string | null; game: string | null; link: string | null; source: string | null; experts: string[]; /** the full names of the players in it, for the names fans use */ people?: string[]; pic?: Pic | null; /** one line under the headline: a record without him, minutes that fell */ fact?: string | null; /** the source's headline, when a newer injury report took its place (`overtake`) */ was?: string; kind?: Kind; /** the written headline and why it matters; without them the source's headline stands */ head?: string; why?: string }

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

/** The same trade saved a second time, because its headline wasn't read as a trade when it came in: Dec 29 2026, "Wizards Ship Anthony Davis to Warriors" stood under the trade it told again. */
const toldTwice = (s: BigStory, all: BigStory[]) => s.kind === "other" && s.happened && judge(s.title).kind === "trade" && all.some((o) => o !== s && o.kind === "trade" && o.happened && o.names[0] === s.names[0] && Math.abs(Date.parse(o.firstAt) - Date.parse(s.firstAt)) < 5 * DAY);
/** The experts are named only on a deal or a rumor, where bigStories checks that the take was about deals. On other stories it knows only that they talked about the same player or team, so saying they talked about the story would be a guess. */
export function newsRows(stories: BigStory[], items: Map<number, Article>, teamOf: (keys: string[]) => NewsRow["team"], now: Date, nameOf: (key: string) => { name: string; person: boolean } | undefined = () => undefined): NewsRow[] {
  return stories.filter((s) => !toldTwice(s, stories)).map((s) => {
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

export interface News { rows: NewsRow[]; checked: number | null; quotes?: Quoted[]; /** the last game report the drawings were made from */ drawn?: string; hurt?: HurtRow[]; /** how many are in the full list (src/hurtlist.ts); its row shows only when there is one */ all?: number; /** the biggest story, by the writer; the top of the list without it */ lead?: number }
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
/** A game a player played in, from its saved report. */
export interface Played { night: string; /** tip-off */ start: string; /** when the final was saved, in seconds */ saved: number; side: "home" | "away"; min: number; pts: number; hs: number; aws: number; home: string; away: string }
const COMING_BACK = /\b(?:return|back|available|probable|questionable|cleared|activated)/i, TO_A_TEAM = /\breturn\w* to (?:the )?\p{Lu}/u;
/**
 * A story about a hurt player ends when he plays again: on the morning of Dec 30 2026 the page still said McCollum was "probable to return Tuesday" and Lillard "available to return",
 * and both had played the night before. ESPN takes a healthy man off its report, so no newer note replaces the story (`overtake`). `g` = his first game that tipped after the story,
 * `nights` = his team's games. Only for someone who missed the game right before it, so a man who played through it all has nothing to come back from.
 */
export function cameBack(r: Pick<NewsRow, "title" | "people">, kind: string, g: Played, nights: TeamNight[]): NonNullable<NewsRow["back"]> | null {
  if (r.people?.length !== 1 || !(kind === "injury" || kind === "other" && COMING_BACK.test(r.title) && !TO_A_TEAM.test(r.title))) return null;
  const at = nights.findIndex((x) => x.night === g.night); let missed = 0; while (at - missed > 0 && nights[at - missed - 1].min === null) missed++; if (at < 0 || !missed) return null;
  const [us, them, our, their] = g.side === "home" ? [g.home, g.away, g.hs, g.aws] : [g.away, g.home, g.aws, g.hs], n = (x: number, w: string) => `${x} ${w}${x === 1 ? "" : "s"}`;
  const day = new Date(`${g.night}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  return { head: `${r.people[0]} returned ${day} with ${n(g.pts, "point")} in ${n(g.min, "minute")}`, why: `He had missed ${missed === 1 ? "one game" : `${missed} games in a row`}. The ${us} ${our > their ? "beat" : "lost to"} the ${them} ${Math.max(our, their)}-${Math.min(our, their)}.`,
    at: new Date(Math.min(g.saved * 1000, Date.parse(g.start) + 3.5 * 3600_000)).toISOString() };
}
/** His first game that tipped after `at`, or null. */
async function playedSince(env: Env, espn: string, at: string): Promise<Played | null> {
  const x = await env.DB.prepare(`SELECT g.night, json_extract(g.facts,'$.start') start, g.saved_at saved, g.home_score hs, g.away_score aws, json_extract(g.facts,'$.home') home, json_extract(g.facts,'$.away') away, p.value p FROM game_reports g, json_each(g.facts,'$.players') p
    WHERE g.status = 'ok' AND g.night >= ? AND json_extract(p.value,'$.id') = ? AND json_extract(p.value,'$.min') > 0 AND julianday(json_extract(g.facts,'$.start')) > julianday(?) ORDER BY g.night LIMIT 1`).bind(new Date(Date.parse(at) - DAY).toISOString().slice(0, 10), espn, at).first<any>();
  if (!x) return null; const p = JSON.parse(x.p); return { night: x.night, start: x.start, saved: x.saved, side: p.side, min: p.min, pts: p.pts, hs: x.hs, aws: x.aws, home: nick(JSON.parse(x.home)), away: nick(JSON.parse(x.away)) };
}
/** An off-court story links to the report the show or newsletter was talking about; without one, to the episode, never to a show's homepage (Dec 30 2026: the first one opened a sports site's front page). */
export const offLink = (link: string | null, r: Pick<NewsRow, "link" | "source">): Pick<NewsRow, "link" | "source" | "ep"> => (link ? { link, source: new URL(link).hostname.replace(/^www\./, "") } : { link: episodeLink(r.link, null), source: r.source, ep: true });
async function newsData(env: Env, now: Date, old: News | null): Promise<News & { told: Told[]; off: Map<number, OffLine> }> {
  const stories = await bigStories(env, new Date(+now - 10 * DAY), now, 0), ids = [...new Set(stories.flatMap((s) => s.itemIds))], keys = [...new Set(stories.flatMap((s) => s.names))];
  const [items, people, teams, last, quotes, drawn, off] = await Promise.all([
    env.DB.prepare("SELECT i.id, i.title, substr(i.body, 1, 2600) body, i.url, i.published_at at, o.name source FROM items i JOIN sources o ON o.id = i.source_id WHERE i.id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all<Article>(),
    env.DB.prepare("SELECT key, name, kind, coalesce(team, key) team, proof, stats_id pid FROM names WHERE key IN (SELECT value FROM json_each(?))").bind(JSON.stringify(keys)).all<Known>(),
    teamTags(env, now),
    env.DB.prepare("SELECT value FROM kb_report WHERE key = 'hoops:last'").first<{ value: string }>(),
    todaysQuotes(env, now).catch(caught("news quotes")),
    getSetting(env, "stories_report"),
    offLines(env, stories.map((s) => s.id)).then((x) => x, (e) => (caught("news off-court lines")(e), new Map<number, OffLine>()))]);
  const names = new Map(people.results.map((p) => [p.key, p])), by = new Map(stories.map((s) => [s.id, s]));
  const rows = newsRows(stories, new Map(items.results.map((i) => [i.id, i])), (ks) => ks.map((k) => teams.get(names.get(k)?.team ?? "")?.nick).find(Boolean) ?? null, now, (k) => { const n = names.get(k); return n && { name: n.name, person: n.kind === "person" }; });
  for (const r of rows) { const l = off.get(r.id); if (l) Object.assign(r, offLink(l.link, r)); }
  const trades = (await tradesOn(env, rows.filter((r) => r.kind === "trade").map((r) => r.id)).catch(caught("news trade pages"))) ?? new Set<number>(); for (const r of rows) if (trades.has(r.id)) r.trade = true;
  // these change only when another game is saved, so the last ones are kept until then: working one out reads every report of the season
  const same = !!old && !!drawn && old.drawn === drawn, had = new Map((same ? old.rows : []).filter((r) => r.fact !== undefined).map((r) => [`${r.id}|${r.was ?? r.title}`, { pic: r.pic?.k === "face" ? null : r.pic, fact: r.fact }]));
  for (const r of rows.slice(0, DRAWN)) { const k = `${r.id}|${r.title}`; const x = had.get(k) ?? (await picFor(env, r, by.get(r.id)!, names, teams, now).catch(caught("news drawing"))) ?? {}; r.pic = x.pic ?? null; r.fact = x.fact ?? null; }
  const pidOf = (r: NewsRow) => names.get(by.get(r.id)!.names[0] ?? "")?.pid; let hurt: HurtRow[] = [], notes: HurtNote[] = [];
  if (env.STATS_DB) {
    notes = (await env.STATS_DB.prepare("SELECT p.player_id pid, p.espn_id espn, p.name, t.abbr, p.team_espn_id team, i.status, i.short_comment c, i.long_comment lc, i.reported_at ra FROM injury_latest i JOIN players p ON p.player_id = i.player_id JOIN teams t ON t.espn_id = p.team_espn_id WHERE p.active = 1").all<HurtNote>().catch(caught("news injuries")))?.results ?? [];
    for (const r of rows) overtake(r, r.kind ?? "", notes.find((x) => x.pid === pidOf(r)));
    const told = rows.filter((r) => r.kind === "injury").map((r) => ({ id: r.id, pids: by.get(r.id)!.names.map((k) => names.get(k)).filter((x) => x?.kind === "person" && x.pid != null).map((x) => x!.pid!) }));
    const kept = new Map((same ? old.hurt ?? [] : []).filter((h) => !h.rec || h.on).map((h) => [h.pid, { rec: h.rec, on: h.on }])), qk = async (sql: string, b: unknown[] = []) => (await env.DB.prepare(sql).bind(...b).all<any>()).results;
    for (const { n, story } of pickHurt(notes, told, await readNow(env, now), now)) {
      let got = kept.get(n.pid); if (!got) { const g = await teamNights(qk, seasonOf(now), n.espn, n.abbr).catch(caught("news record")) ?? [], rec = without(g); got = { rec, on: rec ? withHim(g) : undefined }; }
      hurt.push({ pid: n.pid, espn: n.espn, name: n.name, team: n.team, back: backOn(n, now), what: hurtShort(n.c, n.lc, 16), rec: got.rec, ...(got.on ? { on: got.on } : {}), ...(story ? { story } : {}) });
    }
    const men = (await hurtOn(env, hurt.map((h) => h.team)).catch(caught("news injury cards"))) ?? []; for (const h of hurt) { h.man = men.find((m) => m.pid === h.pid); const n = notes.find((x) => x.pid === h.pid); if (h.man?.done && n) h.back = backOn({ ...n, done: h.man.done }, now); }
    hurt.sort((a, b) => soonest(a.back, now) - soonest(b.back, now));
  }
  for (const r of rows) {
    if (r.people?.length !== 1 || (r.kind !== "injury" && r.kind !== "other")) continue;
    const p = names.get(by.get(r.id)!.names[0] ?? ""), espn = p?.proof.match(/^espn:(\d+)$/)?.[1], team = p && teams.get(p.team)?.abbr; if (!espn || !team) continue;
    const b = (same && !r.was ? old?.rows.find((o) => o.id === r.id && o.was === r.title)?.back : null) ?? await (async () => { const g = await playedSince(env, espn, r.at); return g && cameBack(r, r.kind!, g, await teamNights(async (sql, a = []) => (await env.DB.prepare(sql).bind(...a).all<any>()).results, seasonOf(now), espn, team)); })().catch(caught("news return"));
    if (b) Object.assign(r, { back: b, head: b.head, why: b.why, was: r.was ?? r.title, title: b.head, what: "", at: b.at, link: null, source: "the box score" });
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
  const told = rows.filter((r) => !off.has(r.id) && !r.back).map((r): Told => { const own = by.get(r.id)!.itemIds.map((i) => items.results.find((x) => x.id === i)!).filter(Boolean).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), one = r.kind === "injury" && r.people?.length === 1 ? notes.find((x) => x.pid === pidOf(r)) : undefined;
    return { id: r.id, sig: `2|${r.title}|${r.game ? r.what : ""}`, title: r.title, rumor: r.rumor, text: textOf(own, one ? `${one.c ?? ""} ${one.lc ?? ""}` : null) || r.what }; });
  return { rows, checked: last ? JSON.parse(last.value).at : null, quotes: said, drawn: drawn ?? undefined, hurt, all: await countHurt(env).catch(caught("news hurt count")) ?? undefined, lead: old?.lead, told, off };
}
/** Puts the written lines on the rows. A story that only repeats another one on the page is left out, when they are about the same player or team. */
export function wordsOn(d: News, lines: Map<number, Line>): News {
  const at = new Map(d.rows.map((r) => [r.id, r])), alike = (a: NewsRow, b: NewsRow) => (a.people?.length && b.people?.length ? a.people.some((x) => b.people!.includes(x)) : !!a.team && a.team === b.team);
  const rows = d.rows.filter((r) => { const o = at.get(lines.get(r.id)?.same ?? -1); return !o || lines.get(o.id)?.same === r.id && o.size < r.size || !alike(r, o); });
  return { ...d, rows: rows.map((r) => { const l = lines.get(r.id); return l ? { ...r, head: l.head, why: l.why } : r; }) };
}

const SAVED = "news:page", EVERY = 5 * 60; // seconds
/** Works the page out every five minutes and saves it, so opening it reads one row and nobody's visit can load the database. */
export async function newsTick(env: Env, now = new Date()): Promise<boolean> {
  const at = Math.floor(+now / 1000), row = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(SAVED).first<{ value: string }>(), old = row ? (JSON.parse(row.value) as News & { at: number }) : null;
  if (old && at - old.at < EVERY - 20) return false;
  const { told, off, ...d } = await newsData(env, now, old), save = async (lines: Map<number, Line>, lead?: number) => env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(SAVED, JSON.stringify({ at, ...wordsOn({ ...d, lead: lead ?? d.lead }, lines) })).run();
  const has = await linesFor(env, told).catch(caught("news lines read")) ?? { lines: new Map<number, Line>(), missing: [] };
  for (const [id, l] of off) has.lines.set(id, l); // written already, with the story
  await save(has.lines); // first with what there is: writing takes a while, and the next tick must see that this one ran
  const got = has.missing.length ? await writeLines(env, told.filter((t) => has.missing.includes(t.id)), d.rows.filter((r) => has.lines.has(r.id)).map((r) => ({ id: r.id, head: has.lines.get(r.id)!.head })), now).catch(caught("news lines")) : null;
  if (got) await save(new Map([...(await linesFor(env, told)).lines, ...off]), got.lead ?? undefined);
  return true;
}
/** What was saved. Never works it out here: before the first save the page says it has no stories. */
export async function savedNews(env: Env): Promise<News> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(SAVED).first<{ value: string }>();
  return r ? JSON.parse(r.value) : { rows: [], checked: null };
}

/* ---------- the page ---------- */
export function ago(at: string, now: Date): string {
  const m = Math.max(0, Math.floor((+now - Date.parse(at)) / 60_000));
  return m < 60 ? `${Math.max(1, m)} min ago` : m < 24 * 60 ? `${Math.floor(m / 60)}h ago` : new Date(at).toLocaleDateString("en-US", { weekday: "long", timeZone: "America/New_York" });
}
const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);

/** The words of a story: ours, or the source's headline until there are any. */
const headOf = (r: NewsRow) => typo(inShort(r.head ?? r.title, r.people ?? [])), whyOf = (r: NewsRow) => (r.why ? typo(inShort(r.why, r.people ?? [])) : "");
const when = (at: string) => new Date(at).toLocaleString("en-US", { weekday: "long", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).replace(" at ", ", ");
/** The line of numbers as a sentence: a record needs its team, because it follows our own words. */
const factOf = (r: NewsRow) => (r.fact ? typo(/^\d/.test(r.fact) && r.team ? `The ${r.team} are ${r.fact.replace(", ", " and ")}.` : `${r.fact}.`) : "");
/** What a story opens. */
const articleOf = (r: NewsRow) => (r.link ? `<a class="btn" target="_blank" rel="noopener" href="${esc(r.link)}">${r.ep ? "Open the episode" : "Read the article"}</a>` : "");
/** What opens under a story: only what its row doesn't say already (his pick "1. Opens under it", Dec 31 2026). `bare` = the row is a man's in the hurt table, which holds none of the story's words. */
function cardOf(r: NewsRow, bare = false): string {
  return `${bare ? `<p><b>${headOf(r)}</b>${r.why ? `<br>${whyOf(r)}` : ""}</p>` : ""}${r.experts.length ? `<p>Talked about on the shows by ${typo(list(r.experts.slice(0, 4)))}.</p>` : ""}<p class="src">${when(r.at)}${r.link || r.was || r.ep ? `, from ${esc(r.source)}` : ""}</p><div class="na">${articleOf(r)}<a class="btn ghost" href="/ask#ask=${encodeURIComponent(`What's the story here: ${r.head ?? r.title}`)}">Ask about it</a></div>`;
}
/** One story, a row of the list. */
const rumorOf = (r: NewsRow) => (r.rumor && !r.head ? `<span class="nm">Rumor</span>` : "");
function row(r: NewsRow, visitor: boolean, page?: string): string {
  const art = r.pic ? (r.pic.k === "face" ? goFace(r.pic.pid, poster(r.pic, 64)) : drawPic(r.pic, `n${r.id}`)) : "", said = [whyOf(r), factOf(r)].filter(Boolean).join(" ");
  const cls = `nr${art ? (r.pic!.k === "face" ? " two" : " two wide") : ""}`, face = `<span class="nx">${rumorOf(r)}<span class="nh">${headOf(r)}</span>${said && `<span class="nf">${said}</span>`}</span>${art && `<span class="np">${art}</span>`}`, to = r.trade ? `/trade/${r.id}` : page ?? (r.game ? `/game/${r.game}` : "");
  return `<li class="ns" data-at="${Date.parse(r.at)}" data-s="${r.size}">${to ? `<a class="${cls}" href="${esc(to)}">${face}</a>` : opens(cls, face, headOf(r), cardOf(r), false, "f")}</li>`;
}
const everyone = (all = 0) => (all ? `<a class="er" href="/hurt"><span>Everyone who’s hurt<u>${all}</u></span></a>` : "");
function table(hurt: HurtRow[], rows: NewsRow[], visitor: boolean, now: Date, all = 0, coming: Coming[] = []): string {
  const tap = hurtTap(hurt.flatMap((h) => h.man ?? []), now, visitor, (t) => nextFor(coming, t, now)?.text);
  const line = (h: HurtRow) => {
    const s = rows.find((r) => r.id === h.story), inside = `${poster({ pid: h.pid, team: h.team }, 40, true, true)}<b>${typo(h.name)}${h.what ? `<small>${typo(h.what[0].toUpperCase() + h.what.slice(1))}</small>` : ""}</b><span>${esc(h.back)}</span><i>${h.rec}${h.rec && h.on ? `<small>${h.on} with</small>` : ""}</i>`;
    // the injury first, whoever he is; a story about him adds its line and its article
    if (h.man) return `<li>${tap(h.pid, inside, "hr", s && { news: { why: `<b>${headOf(s)}</b>${whyOf(s) && `<br>${whyOf(s)}`}`, link: articleOf(s) } })}</li>`;
    return `<li>${s ? opens("hr", inside, headOf(s), cardOf(s, true)) : `<a class="hr" href="${playerHref(h.espn)}">${inside}</a>`}</li>`;
  };
  return hurt.length ? `<section id="hu"><div class="hh"><span>Return</span><i>Without him</i></div><ul class="nl">${hurt.map(line).join("")}</ul>${everyone(all)}</section>` : "";
}

type BriefNews = Awaited<ReturnType<typeof briefNews>>;
/** The biggest story of the last day and a half first, whoever wrote it up: money, trades and drama stand in one list like any other news, because "on court" and "off court" only made sense to us (his words, Dec 29 2026: "regular ppl would be VERY confused").
 * The story written up at 7 AM (`brief.big`) keeps its own row and place, with the newest headline, and opens its page: on Dec 29 2026 "plan to waive DeRozan" stood over a bigger trade all day, after he had been waived. Without a row of its own it comes second.
 * The front and the list both read this, so they never disagree. */
function storiesOf(d: News, now: Date, brief: Partial<BriefNews>): { rows: NewsRow[]; own: BriefNews["big"]; extra: BriefNews["big"] } {
  const all = d.rows, own = brief.big && all.some((r) => r.id === brief.big!.id) ? brief.big : null, first = all.find((r) => r.id === d.lead && +now - Date.parse(r.at) < 1.5 * DAY) ?? all[0], listed = new Set((d.hurt ?? []).map((h) => h.story));
  return { rows: first ? [first, ...all.filter((r) => r !== first && (!listed.has(r.id) || r.id === own?.id))] : [], own, extra: brief.big && !own ? brief.big : null };
}
/** Above any story's size, so catching up never moves the list's first story down. */
const TOP = 1000;
const lateNote = (d: News, now: Date) => (d.checked === null || +now / 1000 - d.checked > DAY / 1000 ? `<p class="warn">New stories haven’t loaded for over a day, so this may be out of date.</p>` : "");

export function renderFront(d: News, now: Date, brief: Partial<BriefNews> = {}, idea = ""): string {
  const { rows, extra } = storiesOf(d, now, brief), of = (r: NewsRow): FrontStory => ({ head: `${rumorOf(r)}${headOf(r)}`, why: r.why ? typo(firstOf(inShort(r.why, r.people ?? []))) : "", art: (n) => (!r.pic ? "" : r.pic.k === "face" ? poster(r.pic, n, true, true) : drawPic(r.pic, `n${r.id}`)), size: r.size, at: Date.parse(r.at) });
  const list = rows.map(of); if (extra) list.splice(1, 0, { head: typo(extra.head), why: typo(firstOf(extra.why)), art: () => "", size: TOP, at: extra.at });
  return `${topLine("<h1>News</h1>")}${lateNote(d, now)}${newsFront({ lion: brief.lion ?? null, missed: brief.missed ?? "", stories: list, hurt: d.hurt ?? [], quotes: d.quotes ?? [], idea }, now)}`;
}
/** The sections with a page of their own under /news/. */
export const PARTS = { happened: "What happened", hurt: "Who’s hurt", said: "What players said" } as const;
export type Part = keyof typeof PARTS;
export const partOf = (path: string): Part | null => { const p = /^\/news\/(\w+)$/.exec(path)?.[1]; return p && Object.hasOwn(PARTS, p) ? (p as Part) : null; };
export function renderPart(part: Part, d: News, now: Date, visitor: boolean, brief: Partial<BriefNews> = {}, coming: Coming[] = []): string {
  const top = `${back("/news", "News")}<h1>${PARTS[part]}</h1>`;
  if (part === "hurt") return `${top}${table(d.hurt ?? [], d.rows, visitor, now, d.all, coming) || `<p class="sub">Nobody in the news is hurt right now.</p>${everyone(d.all)}`}`;
  // What players said this morning (src/pquotes.ts), drawn by src/pressquotes.ts. Each is a sentence or two with a link to its article, so a visitor sees them too
  if (part === "said") return `${top}${d.quotes?.length ? `<section id="qs">${pressQuotes(d.quotes)}</section>` : `<p class="sub">Nothing worth repeating today.</p>`}`;
  const { rows, own, extra } = storiesOf(d, now, brief), big = extra ? `<li class="ns" data-at="${extra.at}" data-s="${TOP - 1}"><a class="nr" href="${esc(extra.href)}"><span class="nx"><span class="nh">${typo(extra.head)}</span>${extra.why ? `<span class="nf">${typo(extra.why)}</span>` : ""}</span></a></li>` : "";
  const items = rows.map((r, i) => row(i ? r : { ...r, size: TOP }, visitor, r.id === own?.id ? own.href : undefined)); items.splice(1, 0, big);
  return `${top}${lateNote(d, now)}${rows.length || big ? `<ul class="nl" id="nl">${items.join("")}</ul>` : "<p>No NBA stories in the last three days.</p>"}`;
}

const CSS = `h1+#hu,h1+#nl,h1+#qs{margin-top:16px}.nl{list-style:none;margin:0;padding:0}.ns,#hu li{border-top:1px solid var(--line)}
.nr,.hr{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;white-space:normal;-webkit-tap-highlight-color:transparent}.nr{padding:15px 0}.nr:focus-visible,.hr:focus-visible{outline:3px solid #2f6bff}.nr:active,.hr:active{opacity:.55}.nr.two{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;align-items:center}.nr.wide{grid-template-columns:minmax(0,1fr) 112px}
.nm{display:block;font-size:14px;line-height:1.4;font-weight:400;color:var(--mut)}.nh{display:block;font-size:18px;font-weight:700;line-height:1.24;letter-spacing:-.015em;margin:0;text-wrap:pretty}.nf{display:block;font-size:16px;line-height:1.4;color:var(--body);margin-top:4px;text-wrap:pretty}.old .nh{font-weight:500;color:var(--mut)}.old .nf{color:var(--mut)}
.hh,.hr{display:grid;grid-template-columns:40px minmax(0,130fr) minmax(0,94fr) 66px;gap:8px;align-items:center;font-size:16px}.hh{font-size:14px;color:var(--mut);padding-bottom:6px}.hh span{grid-column:3}.hh i{grid-column:4;font-style:normal;white-space:nowrap;justify-self:end}.hr{padding:0;height:62px}.hr b{letter-spacing:-.015em}@media(max-width:380px){.hh,.hr{grid-template-columns:32px minmax(0,107fr) minmax(0,74fr) 60px;gap:4px}.hr :is(b,span){letter-spacing:-.045em}.hr small{letter-spacing:-.04em}.hr{font-size:14px;letter-spacing:-.025em}.hr .pl{width:32px;height:32px}}.hr b,.hr span{line-height:1.2}.hr small{display:block;white-space:nowrap;font-size:14px;line-height:1.3;font-weight:400;color:var(--mut)}.hr span{color:var(--body);text-wrap:balance}.hr i{font-style:normal;font-weight:700;text-align:right}
.er{text-decoration:none}.er u{text-decoration:none;color:var(--mut);margin-left:8px}.np{display:block}.np .gl{display:block}.np .pl{display:block;margin:0 auto}.pc{display:block;font-size:14px;line-height:1.3;color:var(--mut);margin-top:6px}.pc b{color:var(--fg);font-weight:700}
.tfi .src{font-size:14px;color:var(--mut)}.tfi p.src{margin:0}.na{display:flex;flex-wrap:wrap;gap:8px;margin-top:18px}[hidden]{display:none!important}`;
/**
 * Catching up: "generally I'm gonna open this page every day or so for news, maybe 1-2 days" (Daston, Dec 28 2026; his card "Yes, both parts"). What arrived since the last
 * visit on this device comes first in the list and what he has seen goes under it in gray. No line says how much is new: the top of the page is for the news.
 * A brief written after that visit gets its one line, on the front. The first visit changes nothing, and a reload within the hour keeps the page as it was.
 * The front and the list each keep their own last visit: a look at the tiles must not turn a story gray that he hasn't seen.
 */
const since = (key: string, first = key) => `const n=Date.now(),v=JSON.parse(localStorage.getItem("${key}")||localStorage.getItem("${first}")||"null");let from=v&&v.from,last=v?v.last:0;if(v&&n-last>36e5)from=last;localStorage.setItem("${key}",JSON.stringify({from:from||0,last:n}));`;
const FRONT_JS = `try{${since("newsFront", "newsSeen")}if(from)document.querySelectorAll(".mb[data-at]").forEach(a=>{a.hidden=+a.dataset.at<=from})}catch(e){}`;
const LIST_JS = `{const L=document.getElementById("nl");try{${since("newsSeen")}
if(from&&L){const S=[...L.children],old=s=>s.classList.contains("old");S.forEach(s=>s.classList.toggle("old",+s.dataset.at<=from));if(!S.every(old))L.replaceChildren(...S.filter(s=>!old(s)).sort((a,b)=>b.dataset.s-a.dataset.s||b.dataset.at-a.dataset.at),...S.filter(old));else S.forEach(s=>s.classList.remove("old"))}}catch(e){}}`;

export const newsHtml = (d: News, now: Date, visitor: boolean, brief?: Partial<BriefNews>, part: Part | null = null, idea = "", coming: Coming[] = []): Response => part
  ? page(PARTS[part], `${nav("news")}${renderPart(part, d, now, visitor, brief, coming)}`, { css: CSS + (part === "hurt" ? HURT_CARD_CSS : part === "said" ? PRESS_CSS : ""), ...(part === "happened" ? { script: LIST_JS } : {}) })
  : page("News", `${nav("news")}${renderFront(d, now, brief, idea)}`, { css: CSS + MISSED_CSS + FRONT_CSS + (idea ? TILE_CSS : ""), script: FRONT_JS });
export const newsPage = async (env: Env, visitor: boolean, part: Part | null = null, now = new Date()): Promise<Response> => { const [d, brief, idea, coming] = await Promise.all([savedNews(env), part === "hurt" || part === "said" ? undefined : briefNews(env, now), part ? undefined : readIdea(env, now).catch(caught("news week idea")), part === "hurt" ? comingGames(env, now).catch(caught("news next games")) : undefined]); return newsHtml(d, now, visitor, brief, part, ideaTile(idea ?? null), coming ?? []); };
