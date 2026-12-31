/**
 * Signs of good coaching: challenges won and what they gained, scoring after timeouts, and the three things Nate Duncan judges coaches on that our data can count (more shots than the opponent, hard shots for the opponent, not fouling).
 * Daston, Dec 31 2026: "I want something sm around ATOs efficiency or other markers of good coaching that Nate Duncan looks for", then "Accuracy on challenges is another, as well as maybe estimated points saved from challenges (we'd need to build model)". His pick the same day: "1. In words".
 * Nate Duncan on Dunc'd On: "how horrible they traditionally have been in the possession game" (Dec 22 2026, on Brian Keefe), "giving up the right shots and then getting every defensive rebound and not fouling" (Sep 7 2026, on Charles Lee).
 *
 * TESTED Dec 31 2026 on 4,160 regular season games since 2023-24, odd against even games of a season. Real: shots against opponents' .47 to .83, how hard opponents' shots are .59 to .77, their free throws .60 to .76, how OFTEN a coach challenges .51 to .67.
 * Mostly luck within a season: points after timeouts (.23, .17, .46, -.10) and the share of challenges won (coaches differ by .087 this season, luck alone gives .097). Those two get no color and never "good at". Two for ones (.22 to .49) were left out.
 *
 * Counted from the play list, because a coach who took over has only his own games: points agree with the final score in 483 of 484 games this season.
 * CHALLENGES: ESPN's list shows only the corrected call, so the first one is worked out from what came next. `worth` is the swing in expected points for an average team: a possession is worth 1.1, a free throw .78. An estimate, and every page says "about". A lost timeout isn't priced. "(replaycenter)" says no outcome and isn't counted.
 */
import type { Env } from "./ingest";
import { seasonOf } from "./live";
import { once } from "./once";
import { nightOf } from "./pairs";
import { unpack, type GamePlays, type Play } from "../stats/src/plays";

/** Raise when a game is read differently: every game of the season is then read again. */
export const SIGN_GAME_V = 1;
const POSS = 1.1, FT = 0.78, MIN_GAMES = 10, MIN_ATO = 60;
/** One team's side of a game: shots, free throws, turnovers, offensive rebounds, possessions and points after a timeout, challenges, won, points gained, then shots and points from five spots (rim, short, long two, corner three, other three). */
export type SignRow = number[];
const SPOT = 9, WIDTH = SPOT + 10;

const plain = (p: Play) => p.type.replace(/\s+/g, " "), left = (p: Play) => { const m = /^(\d+):(\d+)/.exec(p.clock); return m ? +m[1] * 60 + +m[2] : parseFloat(p.clock) || 0; }, isFt = (p: Play) => /^Free Throw/.test(plain(p));
function spot(p: Play): number {
  if (p.att === 3) return p.x != null && p.y != null && (p.x < 4 || p.x > 46) && p.y < 14 ? 3 : 4;
  const feet = p.x == null || p.y == null ? 9 : Math.hypot(p.x - 25, p.y); return /Layup|Dunk|Tip/i.test(p.type) || feet <= 4.5 ? 0 : feet <= 14 ? 1 : 2;
}
/** What an overturned call gained team `us`: the plays around the challenge at `i` say what the ruling became. */
export function worth(plays: Play[], i: number, us: string): number {
  const real = (p: Play) => !/Substitution|Challenge|Timeout/.test(p.type), before = plays.slice(Math.max(0, i - 14), i).filter(real).slice(-4), after = plays.slice(i + 1, i + 16).filter(real).slice(0, 4), at = [...before, ...after].filter((p) => p.clock === plays[i].clock && p.period === plays[i].period), them = (p: Play) => !!p.team && p.team !== us, mine = (p: Play) => p.team === us;
  if (at.some((p) => them(p) && /^Offensive (Foul|Charge)/.test(plain(p)))) return 1.3; // it was a foul on us, sometimes with free throws
  if (at.some((p) => them(p) && /turnover|traveling/i.test(p.type))) return POSS;
  if (at.some((p) => them(p) && /^(Shooting|Personal|Loose Ball|Flagrant).*Foul/.test(plain(p)))) { const n = at.filter((p) => mine(p) && isFt(p)).length; return n ? n * FT : POSS; }
  const miss = at.find((p) => them(p) && p.shot && !p.scoring && !isFt(p)); if (miss) return (miss.att === 3 ? 3 : 2) * FT - (at.some((p) => them(p) && /^Offensive Rebound/.test(plain(p))) ? POSS : 0); // their free throws are gone
  const made = at.find((p) => mine(p) && p.shot && p.scoring && !isFt(p)); if (made) return made.pts;
  if (at.some((p) => mine(p) && /Foul/.test(p.type))) return 0.5; // a smaller foul than it was
  const next = after.find((p) => p.team && !/Foul/.test(p.type)); return !next ? 0.5 : mine(next) ? POSS : 0.2; // the ball changed hands, or only a foul was taken off
}
export function signsIn(g: GamePlays): { team: string; row: SignRow }[] {
  const ids = [...g.teams].sort((a, b) => +b.home - +a.home).map((t) => t.id), R = new Map(ids.map((t) => [t, Array<number>(WIDTH).fill(0)])), P = g.plays, add = (t: string, i: number, n = 1) => { R.get(t)![i] += n; };
  // a possession after a timeout: from the first thing a team does with the ball to its basket, turnover or the other team's rebound
  let called = false, run: { team: string; pts: number; ato: boolean; left: number } | null = null; const end = () => { if (run?.ato && run.left >= 5) { add(run.team, 4); add(run.team, 5, run.pts); } run = null; };
  const ball = (t: string, p: Play) => { if (run?.team !== t || called) { end(); run = { team: t, pts: 0, ato: called, left: left(p) }; called = false; } };
  for (let i = 0; i < P.length; i++) {
    const p = P[i], type = plain(p), t = p.team && R.has(p.team) ? p.team : null;
    if (/Challenge \(/.test(type)) {
      const said = /Challenge \((\w+)/.exec(type)![1], b = P[i - 1], who = t ?? (b && /Challenge|Timeout/.test(b.type) && b.team && R.has(b.team) ? b.team : null);
      if (who && /^(Overturned|Supported|Stands)$/.test(said)) { add(who, 6); if (said === "Overturned") { add(who, 7); add(who, 8, worth(P, i, who)); } } called = false; continue;
    }
    if (/Timeout/i.test(type)) { let j = i + 1; while (j < P.length && /Substitution|Timeout|Challenge|Review|Technical/i.test(P[j].type)) j++; called = !(P[j] && isFt(P[j])); continue; } // before free throws there is no play to draw up
    if (/^End|^Jumpball/.test(type)) { end(); called = false; continue; }
    if (!t) continue;
    if (isFt(p)) { if (/Technical/.test(type)) continue; add(t, 1); ball(t, p); run!.pts += p.scoring ? p.pts : 0; const m = /(\d) of (\d)/.exec(type); if (p.scoring && (!m || m[1] === m[2])) end(); continue; }
    if (/turnover|^traveling|^palming|double dribble/i.test(type)) { add(t, 2); ball(t, p); end(); continue; }
    if (/Rebound$/.test(type)) { if (!/^Off/.test(type)) end(); else if (!/team rebound/.test(p.text)) add(t, 3); continue; }
    if (/Foul/.test(type) || !p.shot) continue;
    const z = SPOT + spot(p), pts = p.scoring ? p.pts : 0; add(t, 0); add(t, z); add(t, z + 5, pts); ball(t, p); run!.pts += pts;
    if (p.scoring) { let j = i + 1; while (j < P.length && left(P[j]) === left(p) && !isFt(P[j]) && !P[j].shot) j++; const n = P[j]; if (!(n && /^Free Throw - 1 of 1/.test(plain(n)) && left(n) === left(p) && n.team === t)) end(); }
  }
  end(); return ids.map((team) => ({ team, row: R.get(team)! }));
}

export const SIGNS = ["ch", "ato", "extra", "hard", "ft"] as const;
export type Sign = (typeof SIGNS)[number];
/** ch: points gained by challenges. ato: points per 100 possessions after a timeout. extra: shots per 100 possessions more than opponents, a trip to the line counting as about one. hard: what 100 of the opponents' shots are worth from the spots they come from. ft: opponents' free throws per 100 shots. */
export interface Signs { won: number; of: number; v: Record<Sign, number | null>; /** 1 = best */ place: Record<Sign, number | null> }
/** What's printed is what's ranked, so two who read the same share a place. */
export const asRead = (k: Sign, n: number) => (k === "extra" || k === "hard" ? Math.round(n * 10) / 10 : Math.round(n));
export const LOW_FIRST: Record<Sign, boolean> = { ch: false, ato: false, extra: false, hard: true, ft: true };
export interface SignGame { event: string; team: string; night: string; row: SignRow }
export type RawSigns = Omit<Signs, "place">;
/** Each coach's signs from his own games. A coach who took over gets no place for challenges: a total over fewer games. */
export function signsOf(list: { id: string; team: string; since: string | null }[], games: SignGame[]): { signs: Map<string, RawSigns>; avg: SignAvg } {
  const by = new Map<string, SignGame[]>(); for (const g of games) (by.get(g.event) ?? by.set(g.event, []).get(g.event)!).push(g);
  const sum = (rows: SignRow[]) => rows.reduce((s, r) => s.map((x, i) => x + r[i]), Array<number>(WIDTH).fill(0)), all = sum(games.map((g) => g.row)), per = [0, 1, 2, 3, 4].map((z) => all[SPOT + 5 + z] / (all[SPOT + z] || 1)), poss = (r: SignRow) => r[0] + 0.44 * r[1] + r[2] - r[3], shots = (r: SignRow) => (100 * (r[0] + 0.44 * r[1])) / poss(r);
  const signs = new Map(list.flatMap((c): [string, RawSigns][] => {
    const mine = games.filter((g) => g.team === c.team && (!c.since || g.night >= c.since)); if (mine.length < MIN_GAMES) return [];
    const us = sum(mine.map((g) => g.row)), them = sum(mine.flatMap((g) => by.get(g.event)!.filter((x) => x.team !== c.team).map((x) => x.row)));
    return [[c.id, { won: us[7], of: us[6], v: { ch: us[8], ato: us[4] < MIN_ATO ? null : (100 * us[5]) / us[4], extra: shots(us) - shots(them), hard: (100 * per.reduce((s, p, z) => s + p * them[SPOT + z], 0)) / them[0], ft: (100 * them[1]) / them[0] } }]];
  }));
  const whole = list.flatMap((c) => (!c.since && signs.has(c.id) ? [signs.get(c.id)!] : [])), mean = (f: (s: RawSigns) => number) => whole.reduce((n, s) => n + f(s), 0) / (whole.length || 1);
  return { signs, avg: { won: mean((s) => s.won), of: mean((s) => s.of), ch: mean((s) => s.v.ch!), ato: (100 * all[5]) / (all[4] || 1), extra: 0, hard: (100 * per.reduce((s, p, z) => s + p * all[SPOT + z], 0)) / (all[0] || 1), ft: (100 * all[1]) / (all[0] || 1) } };
}
export type SignAvg = Record<Sign | "won" | "of", number>;
export function placeSigns(list: { id: string; since: string | null }[], raw: Map<string, RawSigns>): Map<string, Signs> {
  const ranked = (k: Sign) => list.flatMap((c) => { const n = raw.get(c.id)?.v[k]; return n == null || (k === "ch" && c.since) ? [] : [{ id: c.id, n: asRead(k, n) }]; }), all = Object.fromEntries(SIGNS.map((k) => [k, ranked(k)])) as Record<Sign, ReturnType<typeof ranked>>;
  return new Map([...raw].map(([id, s]) => [id, { ...s, place: Object.fromEntries(SIGNS.map((k) => { const me = all[k].find((x) => x.id === id); return [k, me ? 1 + all[k].filter((x) => (LOW_FIRST[k] ? x.n < me.n : x.n > me.n)).length : null]; })) as Signs["place"] }]));
}
export interface SignLine { k: Sign; says: string; under: string; place: number | null; /** could be luck, so no color */ luck: boolean }
/** The five lines on his page. */
export function signLines(s: Signs, avg: SignAvg, since: string | null): SignLine[] {
  const r = Math.round, end = (k: Sign) => (s.place[k]! <= 8 ? 1 : s.place[k]! >= 23 ? -1 : 0), n = (k: Sign) => asRead(k, s.v[k]!), gap = n("extra"), out: SignLine[] = [];
  const pts = n("ch"), P = (x: number) => `${x} point${x === 1 ? "" : "s"}`;
  out.push({ k: "ch", says: s.of ? `Won ${s.won} of ${s.of} challenge${s.of === 1 ? "" : "s"}` : "Hasn’t used a challenge", under: s.of ? `Gained his team about ${P(pts)}${since ? ` in his games here` : `. The average is ${P(r(avg.ch))}`}` : "", place: s.place.ch, luck: true });
  if (s.v.ato !== null) out.push({ k: "ato", says: `Scores ${["little", "a normal amount", "well"][end("ato") + 1]} after timeouts`, under: `${n("ato")} points per 100 possessions, the average is ${r(avg.ato)}. Jumps around a lot, so it may be luck`, place: s.place.ato, luck: true });
  out.push({ k: "extra", says: Math.abs(gap) < 0.5 ? "About as many shots as opponents" : `Gets ${gap > 0 ? "more" : "fewer"} shots than opponents`, under: gap ? `${Math.abs(gap).toFixed(1)} ${gap > 0 ? "more" : "fewer"} per 100 possessions, counting turnovers and rebounds` : "Counting turnovers and rebounds", place: s.place.extra, luck: false });
  out.push({ k: "hard", says: ["Lets opponents take easy shots", "Opponents get normal shots", "Makes opponents take hard shots"][end("hard") + 1], under: "Going by the spots they shoot from", place: s.place.hard, luck: false });
  out.push({ k: "ft", says: ["Sends opponents to the line a lot", "Fouls a normal amount", "Rarely sends opponents to the line"][end("ft") + 1], under: `${n("ft")} free throws for every 100 shots. The average is ${r(avg.ft)}`, place: s.place.ft, luck: false });
  return out;
}

const DDL = "CREATE TABLE IF NOT EXISTS coach_games (event_id TEXT NOT NULL, team TEXT NOT NULL, season TEXT NOT NULL, night TEXT NOT NULL, v INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (event_id, team)) WITHOUT ROWID", STATE = "coaches:games", PER_RUN = 40;
/** Cron: every ten minutes it looks for new games, and every minute while games are waiting (a season takes about half an hour, once). $0: database reads. */
export async function signTick(env: Env, now = new Date()): Promise<number> {
  const S = env.STATS_DB; if (!S) return 0; const st = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(STATE).first<{ value: string }>(); if (now.getUTCMinutes() % 10 !== 4 && !(st && JSON.parse(st.value).left)) return 0;
  await once(env.DB, "coach_games", () => env.DB.prepare(DDL).run()); const season = seasonOf(now);
  const [all, have] = await Promise.all([S.prepare("SELECT event_id id FROM game_plays WHERE status='ok' AND phase='regular-season' AND season = ? ORDER BY tip_utc DESC").bind(season).all<{ id: string }>(), env.DB.prepare("SELECT DISTINCT event_id id FROM coach_games WHERE v = ? AND season = ?").bind(SIGN_GAME_V, season).all<{ id: string }>()]);
  const known = new Set(have.results.map((r) => r.id)), due = all.results.filter((r) => !known.has(r.id)), todo = due.slice(0, PER_RUN);
  if (todo.length) {
    const rows = (await S.prepare(`SELECT event_id id, tip_utc tip, data FROM game_plays WHERE event_id IN (${todo.map(() => "?").join()})`).bind(...todo.map((t) => t.id)).all<{ id: string; tip: string; data: number[] }>()).results, put = [env.DB.prepare("DELETE FROM coach_games WHERE season <> ?").bind(season)];
    for (const r of rows) for (const t of signsIn(await unpack(r.data))) put.push(env.DB.prepare("INSERT OR REPLACE INTO coach_games (event_id, team, season, night, v, data) VALUES (?,?,?,?,?,?)").bind(r.id, t.team, season, nightOf(r.tip), SIGN_GAME_V, JSON.stringify(t.row.map((x) => Math.round(x * 100) / 100))));
    await env.DB.batch(put);
  }
  await env.DB.prepare("INSERT OR REPLACE INTO kb_report (key, value) VALUES (?, ?)").bind(STATE, JSON.stringify({ at: now.toISOString(), season, v: SIGN_GAME_V, left: due.length - todo.length, n: all.results.length })).run(); return todo.length;
}
/** Every game read so far, or null while the season's first reading is under way. `sig` changes with them. */
export async function signGames(env: Env, season: string): Promise<{ sig: string; load: () => Promise<SignGame[]> } | null> {
  const r = await env.DB.prepare("SELECT value FROM kb_report WHERE key = ?").bind(STATE).first<{ value: string }>(), st = r && (JSON.parse(r.value) as { season: string; v: number; left: number; n: number }); if (!st || st.season !== season || st.v !== SIGN_GAME_V || st.left > PER_RUN || !st.n) return null;
  return { sig: `${st.v}/${st.n - st.left}`, load: async () => (await env.DB.prepare("SELECT event_id event, team, night, data FROM coach_games WHERE season = ? AND v = ?").bind(season, SIGN_GAME_V).all<{ event: string; team: string; night: string; data: string }>()).results.map(({ data, ...g }) => ({ ...g, row: JSON.parse(data) })) };
}
