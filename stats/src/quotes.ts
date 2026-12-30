import { normName } from "./norm";

/** Free postgame quotes (TalkBasket). Its robots.txt allows AI reading (ai-input=yes) but not training. We keep the quotes and a link, never the article. */
export const FEED = "https://www.talkbasket.net/feed";
export const MAX_QUOTE_TRIES = 3;
export interface Post { url: string; title: string; published: string; tags: string[]; summary: string }
export interface Quote { speaker: string | null; role: "player" | "coach" | null; team: string | null; text: string; lead: string; unchecked: string[] }
export interface Team { espn_id: string; abbr: string; name: string }
export interface Game { event_id: string; tip: string; home: Team; away: Team; home_score: number; away_score: number }

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const plain = (h: string) => h.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ")
  .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, x, n) => d ? String.fromCodePoint(+d) : x ? String.fromCodePoint(parseInt(x, 16)) : ENT[n] ?? m).replace(/\s+/g, " ").replace(/ ([,.;:’”])/g, "$1").trim();

export function parseFeed(xml: string): Post[] {
  const items = xml.split("<item>").slice(1);
  if (!items.length) throw new Error("contract: feed has no items");
  return items.map(i => {
    const one = (t: string) => plain(i.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`))?.[1] ?? "");
    const at = Date.parse(one("pubDate"));
    return { url: one("link"), title: one("title"), published: Number.isFinite(at) ? new Date(at).toISOString() : "", summary: one("description").replace(/ The post .*$/, ""),
      tags: [...i.matchAll(/<category>([\s\S]*?)<\/category>/g)].map(m => plain(m[1])) };
  }).filter(p => p.url.startsWith("https://www.talkbasket.net/") && p.published);
}

const has = (hay: string, needle: string) => (" " + hay + " ").includes(" " + needle + " ");
const nick = (t: Team) => normName(/Trail Blazers$/.test(t.name) ? "Blazers" : t.name.split(" ").pop()!);
const city = (t: Team) => normName(t.name.replace(/ (Trail Blazers|\S+)$/, ""));
/** Is this tag the team itself? ESPN says "LA Clippers", the posts say "Los Angeles Clippers". */
const isTeam = (tag: string, t: Team) => normName(tag).replace(/^los angeles/, "la") === normName(t.name).replace(/^los angeles/, "la");
/** Does normalized text name this team? Los Angeles is two teams, so that city never counts. */
const names = (n: string, t: Team) => has(n, nick(t)) || (!/^(los angeles|la)$/.test(city(t)) && has(n, city(t))) || (nick(t) === "76ers" && has(n, "sixers")) || (nick(t) === "timberwolves" && has(n, "wolves")) || (nick(t) === "cavaliers" && has(n, "cavs")) || (nick(t) === "mavericks" && has(n, "mavs"));

const SKIP = /\b(injury|trade|traded|rumou?rs?|waives?|signs?|signing|contract|extension|suspended|fined|arrest\w*|podcast|betting)\b/i;
/** Worth opening: an NBA post from the 20 hours after a game that names one of its teams or players. */
export function isCandidate(p: Post, games: Game[], playerTeam: Map<string, string>): boolean {
  if (!p.tags.includes("NBA") || (SKIP.test(p.title) && !/\b(loss|win|lose|beat|blowout)\b/i.test(p.title))) return false;
  const n = normName(p.title + " . " + p.summary + " . " + p.tags.join(" . ")), teams = new Set(p.tags.map(t => playerTeam.get(normName(t))));
  return games.some(g => inWindow(p, g) && [g.home, g.away].some(t => names(n, t) || teams.has(t.espn_id)));
}
const inWindow = (p: Post, g: Game) => { const h = (Date.parse(p.published) - Date.parse(g.tip)) / 3600_000; return h > 1.5 && h < 20; };

/** Only the writer's own paragraphs: embedded tweets, ads and the footer are left out. */
export function paragraphs(html: string): string[] {
  const at = html.indexOf('class="entry-content"');
  if (at < 0) throw new Error("contract: no article body");
  return [...html.slice(at).split("<aside")[0].matchAll(/<p class="wp-block-paragraph[^"]*">([\s\S]*?)<\/p>/g)].map(m => plain(m[1])).filter(Boolean);
}

/** The game a post is about: it must print that game's final score and name one of the teams. Two possible games means no match, never a guess. */
export function matchGame(p: Post, paras: string[], games: Game[]): Game | null {
  const text = p.title + " " + paras.join(" "), n = normName(text);
  const scores = new Set([...text.matchAll(/\b(\d{2,3})\s?[-–]\s?(\d{2,3})\b/g)].map(m => [+m[1], +m[2]].sort((a, b) => a - b).join("-")));
  let hit = games.filter(g => inWindow(p, g) && scores.has([g.home_score, g.away_score].sort((a, b) => a - b).join("-")) && (names(n, g.home) || names(n, g.away)));
  if (hit.length > 1) hit = hit.filter(g => names(n, g.home) && names(n, g.away));
  return hit.length === 1 ? hit[0] : null;
}

const SAID = "(?:said|says|added|explained|admitted|continued|noted|told|joked|stated)";
const STOP = new Set(["he", "she", "they", "the"]);
/** Pull quotes out with who said them. Without a game (a player answering a former team, say) no one is given a team from it. A name must come from the post's own tags or text; "he said" carries on from the last speaker. No name found = speaker null. */
export function extractQuotes(p: Post, paras: string[], g: Game | null, playerTeam: Map<string, string>): Quote[] {
  const teams = g ? [g.home, g.away] : [], all = paras.join(" ");
  const people = p.tags.filter(t => /\s/.test(t) && !teams.some(x => isTeam(t, x)) && all.includes(t.split(" ").pop()!));
  const caps = [...(p.title + ". " + all).matchAll(/\b([A-Z][\w’'.-]+(?: [A-Z][\w’'.-]+)+)/g)].map(m => m[1].replace(/[’']s$/, "").replace(/[.]$/, ""));
  const full = (last: string) => {
    const l = normName(last), ends = (x: string) => (" " + normName(x)).endsWith(" " + l) && normName(x) !== l;
    const c = [...new Set([...people.filter(ends), ...caps.filter(ends).filter(x => playerTeam.has(normName(x)))])];
    if (c.length) return new Set(c.map(normName)).size === 1 ? c[0] : null;
    const w = [...new Set(caps.filter(ends).map(x => x.split(" ").slice(-2).join(" ")))];
    return w.length === 1 ? w[0] : null;
  };
  const about = (who: string): Pick<Quote, "role" | "team"> => {
    const pt = playerTeam.get(normName(who));
    if (pt) return { role: "player", team: teams.find(t => t.espn_id === pt)?.abbr ?? null };
    const near = /\bcoach\b/i.test(all) && p.tags.includes(who); // not on a roster, tagged on the post, and the post mentions the coach
    const tagged = teams.filter(t => p.tags.some(x => isTeam(x, t)));
    const titled = teams.filter(t => names(normName(all.match(new RegExp(`([\\w’ ]{0,40}) (?:head )?coach ${who}`))?.[1] ?? ""), t));
    const mine = titled.length === 1 ? titled : tagged;
    return { role: near ? "coach" : null, team: mine.length === 1 ? mine[0].abbr : null };
  };
  const out: Quote[] = []; let last: string | null = null;
  paras.forEach((x, i) => {
    const qs = [...x.matchAll(/“([^”]+)(?:”|$)/g)].map(m => m[1].trim());
    if (!qs.length) return;
    const outside = x.replace(/“[^”]*(?:”|$)/g, " | ");
    const m = outside.match(new RegExp(`([A-Z][\\w’'-]+(?: Jr\\.?)?) ${SAID}\\b`)) ?? outside.match(new RegExp(`\\b${SAID} (?:[A-Z][\\w’'-]+ )?([A-Z][\\w’'-]+)`));
    const said = m && !STOP.has(m[1].toLowerCase()) ? m[1] : null;
    let who: string | null;
    if (said) who = full(said); else if (/\b[Hh]e\b/.test(outside) || !/[A-Za-z]{3}/.test(outside)) who = last ?? opener(p, people); else who = null;
    if (said || who) last = who;
    const text = qs.join(" … ");
    if (text.split(/\s+/).length < 5) return; // a two-word scare quote is not a quote
    const lead = i > 0 && !/“/.test(paras[i - 1]) ? paras[i - 1].slice(0, 300) : "";
    out.push({ speaker: who, ...(who ? about(who) : { role: null, team: null }), text: text.slice(0, 700), lead, unchecked: [] });
  });
  return out;
}
/** The one tagged person the title opens on, for a post that starts with "he said". */
const opener = (p: Post, people: string[]) => { const t = people.filter(x => normName(p.title).startsWith(normName(x))); return t.length === 1 ? t[0] : null; };

export interface Line { team: string | null; vals: Record<string, number | null> }
/** Shooting lines ("4-for-21") in a quote that no player or team line of the box score shows. They are kept but marked, because a coach can cite zones a box score lacks, or be wrong. */
export function uncheckedNumbers(text: string, box: Line[]): string[] {
  const seen = new Set<string>(), sum = new Map<string, number>();
  for (const b of box) for (const k of ["FG", "3PT", "FT"]) {
    seen.add(b.vals[k + "M"] + "-" + b.vals[k + "A"]);
    for (const s of ["M", "A"]) sum.set(b.team + k + s, (sum.get(b.team + k + s) ?? 0) + (b.vals[k + s] ?? 0));
  }
  for (const t of new Set(box.map(b => b.team))) for (const k of ["FG", "3PT", "FT"]) seen.add(sum.get(t + k + "M") + "-" + sum.get(t + k + "A"));
  return [...text.matchAll(/\b(\d+)[- ](?:for|of)[- ](\d+)\b/g)].filter(m => !seen.has(+m[1] + "-" + +m[2])).map(m => m[0]);
}

/** Read the feed, open at most `max` new posts about recent games, and save who said what. Idempotent; a failed page is asked again up to MAX_QUOTE_TRIES. */
export async function fillQuotes(env: { DB: D1Database }, getText: (u: string) => Promise<string>, max = 25, now = new Date().toISOString(), gapMs = 1000) {
  const db = env.DB, since = new Date(Date.parse(now) - 72 * 3600_000).toISOString().slice(0, 16);
  const rows = (await db.prepare(`SELECT g.event_id, g.tip_utc tip, g.home_score, g.away_score, h.espn_id hi, h.abbr ha, h.name hn, a.espn_id ai, a.abbr aa, a.name an
    FROM game_plays g JOIN teams h ON h.espn_id=g.home_espn_id JOIN teams a ON a.espn_id=g.away_espn_id WHERE g.status='ok' AND g.tip_utc>=?`).bind(since).all<any>()).results;
  const games: Game[] = rows.map(r => ({ event_id: r.event_id, tip: r.tip, home_score: r.home_score, away_score: r.away_score, home: { espn_id: r.hi, abbr: r.ha, name: r.hn }, away: { espn_id: r.ai, abbr: r.aa, name: r.an } }));
  const out = { games: games.length, opened: 0, saved: 0, failed: [] as string[] };
  if (!games.length) return out; // nothing recent to match, so nothing to ask for
  const posts = parseFeed(await getText(FEED));
  const playerTeam = new Map((await db.prepare("SELECT name_norm n, team_espn_id t FROM players WHERE active=1 AND team_espn_id IS NOT NULL").all<{ n: string; t: string }>()).results.map(r => [r.n, r.t]));
  const seen = new Map((await db.prepare("SELECT url, status, tries FROM game_quotes WHERE published>=?").bind(new Date(Date.parse(now) - 120 * 3600_000).toISOString()).all<{ url: string; status: string; tries: number }>()).results.map(r => [r.url, r]));
  const due = posts.filter(p => { const s = seen.get(p.url); return !s || (s.status === "failed" && s.tries < MAX_QUOTE_TRIES); }).filter(p => isCandidate(p, games, playerTeam)).slice(0, max);
  for (const p of due) {
    let status = "ok", event: string | null = null, quotes: Quote[] | null = null, note: string | null = null;
    try {
      if (out.opened++) await new Promise(r => setTimeout(r, gapMs));
      const paras = paragraphs(await getText(p.url)), g = matchGame(p, paras, games);
      event = g?.event_id ?? null;
      if (!g) { // not about one game: its players' words are kept for News (Durant answering former Cavaliers, Dec 24 2026, was read and thrown away), and nothing that reads quotes by game sees them
        status = "no_game"; quotes = extractQuotes(p, paras, null, playerTeam).filter((q) => q.role === "player"); if (!quotes.length) quotes = null;
      }
      else {
        quotes = extractQuotes(p, paras, g, playerTeam);
        const box = (await db.prepare(`SELECT p.team_espn_id team, r.vals FROM stat_rows r JOIN players p ON p.player_id=r.entity_id
          WHERE r.entity_kind='player' AND r.snapshot_id=(SELECT MAX(snapshot_id) FROM snapshots WHERE source='espn' AND dataset='boxscore' AND status='ok' AND split=?)`).bind(g.event_id).all<{ team: string; vals: string }>()).results;
        const lines = box.map(b => ({ team: b.team, vals: JSON.parse(b.vals) }));
        for (const q of quotes) q.unchecked = uncheckedNumbers(q.text, lines);
        if (!quotes.length) { status = "no_quotes"; quotes = null; } else out.saved++;
      }
    } catch (e: any) { status = "failed"; note = String(e.message).slice(0, 300); out.failed.push(p.url + ": " + note); }
    await db.prepare(`INSERT INTO game_quotes(url,title,source,published,event_id,status,quotes,tries,note,fetched_at) VALUES(?,?,'TalkBasket',?,?,?,?,1,?,?)
      ON CONFLICT(url) DO UPDATE SET title=excluded.title,event_id=excluded.event_id,status=excluded.status,quotes=excluded.quotes,tries=game_quotes.tries+1,note=excluded.note,fetched_at=excluded.fetched_at`)
      .bind(p.url, p.title, p.published, event, status, quotes ? JSON.stringify(quotes) : null, note, now).run();
  }
  return out;
}

/** Everything said about one game, oldest post first. */
export async function readQuotes(db: D1Database, eventId: string): Promise<(Quote & { url: string; title: string })[]> {
  const rows = (await db.prepare("SELECT url,title,quotes FROM game_quotes WHERE event_id=? AND status='ok' ORDER BY published").bind(eventId).all<{ url: string; title: string; quotes: string }>()).results;
  return rows.flatMap(r => (JSON.parse(r.quotes) as Quote[]).map(q => ({ ...q, url: r.url, title: r.title })));
}
export const quotesStatus = (db: D1Database) => db.prepare("SELECT COUNT(DISTINCT CASE WHEN status='ok' THEN event_id END) games_with_quotes, SUM(status='ok') posts, SUM(status='failed') failed, MAX(fetched_at) last_saved FROM game_quotes").first();
