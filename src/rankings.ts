/**
 * /rankings. Daston, Dec 27 2026, after turning down three versions full of season lines: "make it the simplest thing that achieves that job", "maybe map shows first and the list is below it".
 * The map: what is each team good at? Offense and defense at once, which a list can't show. Places are the brief's and chat's own (leagueOf).
 * The list: how good is each team really? All thirty in order, in words. A note appears only where a team's record misleads or it has changed a lot in four weeks.
 * The rating is `asPlayed` from src/teamrating.ts. Worked out ahead of time by the cron and kept in kb_report, so nobody waits. $0: database reads.
 */
import { leagueOf } from "./briefdata";
import { EARLY_V } from "./gamereport";
import { readable } from "./gameline";
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { teamHref } from "./links";
import { nick } from "./rows";
import { teamRatings } from "./teamrating";
import { back, esc, nav, page } from "./ui";

/** Raise when what is saved, or how it is worked out, changes. */
const RANK_V = 1, KEY = "rankings:latest", DAY = 86400_000;
/** Games every team needs before a ranking means anything. */
const MIN_GAMES = 10;
/** What is worth a note: this many places between the ranking and the record, or this many points a game gained or lost in four weeks. */
const PLACES = 5, MOVED = 3, WEEKS = 4;
/** Neighbors closer than this many points can't be told apart: one rating is good to about 2 points either way. A stretch of at least MIN_TIED of them gets a line. */
const CLOSE = 0.8, MIN_TIED = 5;

export interface RankedTeam { name: string; record: string; place: number; /** place by wins and losses */ byRecord: number; /** points a game against an average team */ rating: number; /** change over four weeks, null when it is too early to say */ moved: number | null; abbr: string; color: string; /** places on offense and defense, null when the season numbers couldn't be read */ off: number | null; def: number | null }
export interface Rankings { v: number; sig: string; at: string; season: string; /** last night counted */ through: string; /** the night `moved` compares with */ since: string | null; /** the morning the offense and defense places were read: they count games through the night before */ statsAsOf: string | null; /** empty until every team has played enough */ teams: RankedTeam[] }

const ord = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
const day = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const qOf = (db: D1Database) => async (sql: string, binds: unknown[] = []) => (await db.prepare(sql).bind(...binds).all<any>()).results;
const share = (record: string) => { const [w, l] = record.split("-").map(Number); return w / (w + l || 1); };

/** Places by win percentage; equal records share one. */
export const placed = (teams: { record: string }[]): number[] => teams.map((t) => 1 + teams.filter((u) => share(u.record) > share(t.record) + 1e-9).length);

/** The longest run of places where no team is clearly ahead of the next. */
export function tiedStretch(teams: RankedTeam[]): { from: number; to: number } | null {
  let best: [number, number] = [0, 0], s = 0;
  teams.forEach((t, i) => { if (i && teams[i - 1].rating - t.rating >= CLOSE) s = i; if (i - s > best[1] - best[0]) best = [s, i]; });
  return best[1] - best[0] + 1 >= MIN_TIED ? { from: best[0] + 1, to: best[1] + 1 } : null;
}
export function notesOf(t: RankedTeam, since: string | null): string[] {
  const out: string[] = [];
  if (Math.abs(t.byRecord - t.place) >= PLACES) out.push(`${ord(t.byRecord)} by record`);
  if (since && t.moved !== null && Math.abs(t.moved) >= MOVED) out.push(`${Math.round(Math.abs(t.moved))} points a game ${t.moved > 0 ? "better" : "worse"} since ${day(since)}`);
  return out;
}

/** What the saved ranking was made from; when this changes, it is made again. */
const signature = async (env: Env, season: string) => {
  const r = await env.DB.prepare("SELECT COUNT(*) n, MAX(saved_at) at, MAX(night) night, SUM(v < ?2) old FROM game_reports WHERE status='ok' AND season=?1 AND phase='regular'").bind(season, EARLY_V).first<{ n: number; at: number | null; night: string | null; old: number | null }>();
  const s = await env.STATS_DB!.prepare("SELECT MAX(snapshot_id) id FROM snapshots WHERE source='pbpstats' AND dataset='team_totals' AND season=? AND status='ok'").bind(season).first<{ id: number | null }>();
  return { sig: `${RANK_V}:${season}:${r?.n ?? 0}:${r?.at ?? 0}:${r?.old ?? 0}:${s?.id ?? 0}`, night: r?.night ?? null, mixed: (r?.old ?? 0) > (r?.n ?? 0) / 20 };
};

export async function buildRankings(env: Env, season: string, sig: string, through: string, now: Date): Promise<Rankings> {
  const qs = qOf(env.STATS_DB!), qk = qOf(env.DB), then = new Date(Date.parse(through) - WEEKS * 7 * DAY).toISOString().slice(0, 10);
  const [cur, old, rows, ids, L] = await Promise.all([teamRatings(qs, qk, season), teamRatings(qs, qk, season, then),
    // ESPN's own record after each team's last game. It sends none for the Cup final, which doesn't count in the standings, so that game is passed over.
    qk(`SELECT abbr, short, color, record, MAX(night) night FROM (SELECT home abbr, night, json_extract(facts,'$.home.color') color, json_extract(facts,'$.home.short') short, json_extract(facts,'$.home.record') record FROM game_reports WHERE status='ok' AND season=?1 AND phase='regular'
      UNION ALL SELECT away, night, json_extract(facts,'$.away.color'), json_extract(facts,'$.away.short'), json_extract(facts,'$.away.record') FROM game_reports WHERE status='ok' AND season=?1 AND phase='regular') WHERE record <> '' GROUP BY abbr`, [season]),
    qs("SELECT espn_id id, abbr FROM teams"),
    leagueOf(env, now).catch((e) => { console.warn("rankings: no offense and defense places:", e); return null; })]); // the list still goes out, and the next run tries again
  const idOf = new Map(ids.map((t) => [t.abbr as string, String(t.id)])), full = (r: typeof cur) => r.teams.size === 30 && [...r.teams.values()].every((t) => t.games >= MIN_GAMES), since = full(old) ? then : null;
  const base = { v: RANK_V, sig: L ? sig : "", statsAsOf: L?.asOf.slice(0, 10) ?? null, at: now.toISOString(), season, through, since };
  if (!full(cur)) return { ...base, teams: [] };
  const list = rows.map((r) => ({ name: nick({ short: r.short }), record: r.record as string, abbr: r.abbr as string, color: r.color as string, id: idOf.get(r.abbr)! })).sort((a, b) => cur.teams.get(b.id)!.asPlayed - cur.teams.get(a.id)!.asPlayed);
  if (list.length !== 30) throw new Error(`rankings: records for ${list.length} teams, not 30`);
  const by = placed(list), r2 = (x: number) => Math.round(x * 100) / 100;
  return { ...base, teams: list.map((t, i) => { const now = cur.teams.get(t.id)!.asPlayed, k = L?.teams.find((x) => x.espn === t.id)?.rank; return { abbr: t.abbr, color: t.color, off: k?.off ?? null, def: k?.def ?? null, name: t.name, record: t.record, place: i + 1, byRecord: by[i], rating: r2(now), moved: since ? r2(now - old.teams.get(t.id)!.asPlayed) : null }; }) };
}

const saved = async (env: Env): Promise<Rankings | null> => { const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(KEY).first<{ value: string }>(); return r ? JSON.parse(r.value) : null; };

/** Cron, every ten minutes: works the ranking out again when a game has been added or reworked. Waits while over 5% of the saved games don't say yet when they were decided early: half with that rule, half without isn't a fair ranking. Any other new report version changes no margin, so it doesn't wait for one. */
export async function rankTick(env: Env, now = new Date()): Promise<boolean> {
  if (now.getUTCMinutes() % 10 !== 7 || !env.STATS_DB) return false;
  const season = seasonOf(now), { sig, night, mixed } = await signature(env, season);
  if (!night || mixed || (await saved(env))?.sig === sig) return false;
  const r = await buildRankings(env, season, sig, night, now);
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(KEY, JSON.stringify(r)).run();
  return true;
}

/** `behind`: a game that ended over two hours ago isn't counted, so something has stopped. */
export async function readRankings(env: Env, now = new Date()): Promise<(Rankings & { behind: boolean }) | null> {
  const r = await saved(env); if (!r || r.season !== seasonOf(now)) return null;
  const late = await env.DB.prepare("SELECT 1 x FROM game_reports WHERE status='ok' AND season=? AND phase='regular' AND night > ? AND saved_at < ? LIMIT 1").bind(r.season, r.through, Math.floor(+now / 1000) - 7200).first();
  return { ...r, behind: !!late };
}

/** The map's size in px: laid out for the narrowest phone, so on a wider one the teams only move apart. */
export const MAP = { w: 284, h: 356, chip: 40, tall: 25, top: 20 };
/** Each team at its places, nudged just enough that no two cover each other. x and y are the chip's top left corner. Several ways of nudging are tried, and the one that moves teams least is kept. */
export function spread(teams: { abbr: string; off: number; def: number }[]): { abbr: string; x: number; y: number }[] {
  const { w, h, chip, tall, top } = MAP, W = w - chip, H = h - 2 * top - tall;
  const lay = (lean: number) => {
    const P = teams.map((t, i) => { const x0 = ((30 - t.off) / 29) * W, y0 = top + ((t.def - 1) / 29) * H; return { abbr: t.abbr, x0, y0, x: x0 + (i % 2 ? lean : -lean), y: y0 }; });
    for (let n = 0; n < 900; n++) {
      if (n < 500) for (const p of P) { p.x += (p.x0 - p.x) * 0.04; p.y += (p.y0 - p.y) * 0.04; }
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        const a = P[i], b = P[j], ox = chip + 2 - Math.abs(a.x - b.x), oy = tall + 2 - Math.abs(a.y - b.y); if (ox <= 0 || oy <= 0) continue;
        if (oy <= ox) { const s = ((a.y === b.y ? a.y0 <= b.y0 : a.y < b.y) ? oy : -oy) / 2; a.y -= s; b.y += s; } else { const s = ((a.x === b.x ? a.x0 <= b.x0 : a.x < b.x) ? ox : -ox) / 2; a.x -= s; b.x += s; }
      }
      for (const p of P) { p.x = Math.max(0, Math.min(W, p.x)); p.y = Math.max(top, Math.min(top + H, p.y)); }
    }
    const hits = P.some((a, i) => P.some((b, j) => j > i && Math.abs(a.x - b.x) < chip && Math.abs(a.y - b.y) < tall));
    return { P, cost: Math.max(...P.map((p) => Math.hypot(p.x - p.x0, p.y - p.y0))) + (hits ? 1e4 : 0) };
  };
  return [0, 12, 24, 40, 60].map(lay).reduce((a, b) => (b.cost < a.cost ? b : a)).P.map(({ abbr, x, y }) => ({ abbr, x, y }));
}
const COUNT = ["No team is", "One team is", "Two teams are", "Three teams are", "Four teams are", "Five teams are", "Six teams are", "Seven teams are", "Eight teams are", "Nine teams are", "Ten teams are"];
function renderMap(d: Rankings): string {
  const T = d.teams.filter((t): t is RankedTeam & { off: number; def: number } => t.off !== null && t.def !== null); if (T.length !== 30) return "";
  const at = new Map(spread(T).map((p) => [p.abbr, p])), W = MAP.w - MAP.chip;
  const chips = T.map((t) => { const p = at.get(t.abbr)!; return `<button type="button" class="mc" style="background:${readable(t.color, 4.5)};left:calc((100% - ${MAP.chip}px)*${(p.x / W).toFixed(4)});top:${p.y.toFixed(1)}px" data-s="${esc(t.name)}: offense ${ord(t.off)}, defense ${ord(t.def)}" aria-label="${esc(t.name)}">${esc(t.abbr)}</button>`; }).join("");
  return `<p class="ms" id="ms" aria-live="polite">${COUNT[T.filter((t) => t.off <= 10 && t.def <= 10).length]} top ten at both ends</p><div class="mp" id="mp"><span>Better defense ↑</span><span>Good at both</span><span>Bad at both</span><span>Better offense →</span>${chips}</div>`;
}
/** Anywhere on the map picks the nearest team, so small chips are easy to hit. */
const JS = `{const m=document.getElementById("mp"),s=document.getElementById("ms");if(m){const C=[...m.querySelectorAll(".mc")];m.addEventListener("click",e=>{let b=e.target.closest(".mc");if(!b){const d=c=>{const r=c.getBoundingClientRect();return Math.hypot(r.x+r.width/2-e.clientX,r.y+r.height/2-e.clientY)};b=C.reduce((a,c)=>d(c)<d(a)?c:a)}C.forEach(c=>c.setAttribute("aria-pressed",String(c===b)));s.textContent=b.dataset.s})}}`;

const CSS = `.ms{margin:0 0 8px;font-weight:600;font-size:16px;min-height:23px}.mp{position:relative;height:${MAP.h}px;cursor:pointer;touch-action:manipulation;background:linear-gradient(#c3c9d2,#c3c9d2) 50% 0/1px 100% no-repeat,linear-gradient(#c3c9d2,#c3c9d2) 0 50%/100% 1px no-repeat}.mp span{position:absolute;font-size:14px;line-height:16px;color:var(--mut);background:#fff}.mp span:nth-of-type(1){left:0;top:0}.mp span:nth-of-type(2){right:0;top:0}.mp span:nth-of-type(3){left:0;bottom:0}.mp span:nth-of-type(4){right:0;bottom:0}
.mc{all:unset;position:absolute;width:${MAP.chip}px;height:${MAP.tall}px;border-radius:13px;color:#fff;font-size:14px;font-weight:700;letter-spacing:-.02em;line-height:${MAP.tall}px;text-align:center;cursor:pointer}.mc:focus-visible{outline:3px solid #2f6bff;outline-offset:2px}.mc[aria-pressed=true]{z-index:1;box-shadow:0 0 0 2px #fff,0 0 0 4px var(--fg)}.mp+h2{margin-top:16px}
.rh{display:flex;align-items:center;gap:2px;margin:-4px 0 6px}.rh .back,.rh h1{margin:0}.rh .back{margin-left:-12px}.rks{list-style:none;margin:8px 0 20px;padding:0}.rk{display:grid;grid-template-columns:32px minmax(0,1fr) auto;align-items:baseline;border-top:1px solid var(--line);padding:9px 0}.rk i{font-style:normal;color:var(--mut)}.rk i,.rk span{font-variant-numeric:tabular-nums}.rk b{font-size:18px;font-weight:600;letter-spacing:-.01em}.rk a{display:block;padding:9px 0;margin:-9px 0;text-decoration:none}.rk a:active{opacity:.55}.rk span{color:var(--mut)}.rk small{grid-column:2/4;font-size:15px}.rkt{font-size:15px;color:var(--mut);border-top:1px solid var(--line);padding:18px 0 10px}`;

const HEAD = `<div class="rh">${back("/games", "All games")}<h1>Team rankings</h1></div>`;
export function renderRankings(d: Awaited<ReturnType<typeof readRankings>>): string {
  if (!d?.teams.length) return `${HEAD}<p>No rankings yet. They start once every team has played ten games, and fill in by themselves.</p>`;
  const tied = tiedStretch(d.teams);
  const li = d.teams.map((t) => `${tied?.from === t.place ? `<li class="rkt">${ord(tied.from)} to ${ord(tied.to)} are close. Their order is a rough guess.</li>` : ""}<li class="rk"><i>${t.place}</i><b><a href="${teamHref(t.abbr)}">${esc(t.name)}</a></b><span>${esc(t.record)}</span>${notesOf(t, d.since).map((s) => `<small>${s}</small>`).join("")}</li>`).join("");
  const map = renderMap(d);
  return `${HEAD}${map}<h2>Best to worst, through ${day(d.through)}</h2>${d.behind ? `<p class="warn">The latest games aren’t counted yet, so this is out of date.</p>` : ""}<ol class="rks">${li}</ol><p class="sub">Ranked by margin and opponent, not wins. Blowout minutes left out.${map && d.statsAsOf! <= d.through ? ` Offense and defense as of ${day(d.statsAsOf!)}.` : ""}</p>`;
}
export const rankingsHtml = (d: Awaited<ReturnType<typeof readRankings>>): Response => page("Team rankings", `${nav("games")}${renderRankings(d)}`, { css: CSS, script: JS });
/** The way there from home and Games. Nothing until there is a ranking to show. */
export const rankLink = async (env: Env): Promise<string> => (await env.DB.prepare("SELECT 1 x FROM kb_report WHERE key = ?").bind(KEY).first()) ? `<a class="nx rl" href="/rankings"><b>Team rankings</b><span aria-hidden="true">›</span></a>` : "";
export const rankingsPage = async (env: Env, now = new Date()): Promise<Response> => rankingsHtml(await readRankings(env, now));
