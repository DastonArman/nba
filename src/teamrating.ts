/**
 * How good each team is, in points a game against an average one, and what each regular is worth to it. The only home of both: the pregame margin (`paperOf` in
 * src/livepack.ts) reads it, and so does the page ranking all 30 teams (src/rankings.ts).
 * Method: ridge regression on margins with a term for home court. Minutes after a game was decided are left out (src/decided.ts), Daston's pick on Dec 27 2026:
 * on 2,144 games of 2023-24 and 2024-25 that predicted later games no better and no worse (squared error -0.2 +/- 0.6). Allowing for who was out did help (-7.2 +/- 2.3). Who counts as out, and from when: the comment on `rateTeams`.
 * No Worker bindings on purpose, like livepack.ts.
 */
import { DEAL } from "./hurt";
import { readReported, type Move } from "./reported";

type Q = (sql: string, binds?: unknown[]) => Promise<any[]>;

/** shrink = games of an average team mixed into each rating. home = where home court starts, held by homeWeight games. tired = a second night in a row. */
export const SHRINK = 12;
export const HOME = 2, HOME_WEIGHT = 100;
export const TIRED = 1.5;
/** Who counts as a regular: enough games and minutes for this team that his absence shows. */
const MIN_GAMES = 5, MIN_MPG = 12;

/** Points a night a player adds over a freely available one (rated -2): the average of EPM and DARKO, for the minutes he plays. Unrated counts as -1.5. */
export const worth = (epm: number | null | undefined, dpm: number | null | undefined, mpg: number) =>
  (Math.max(0, (epm != null && dpm != null ? (epm + dpm) / 2 : epm ?? dpm ?? -1.5) + 2) * mpg) / 48;

/** A freely available player's -2, split into offense and defense: what the men rated -3 to -1 average (151 players, Dec 29 2026). */
const FREE = [-1.4, -0.6] as const;
/** `worth` split into what he adds on offense and on defense; the two always add up to it. A poor defender has a minus on defense: without him the team defends better.
 * Checked on 478 games of 2026-27, points per 100 possessions for each point of worth that sat out: the offense half cost 1.3 +/- 0.3 of the team's scoring. The defense half gave opponents 2.1 +/- 0.6,
 * the right way but not a sure size, and the team's own scoring rose too (1.9 +/- 0.6). EPM and DARKO also agree less on defense (.77) than on offense (.90): the defense half is the rougher one. */
export function worthEnds(ends: [number, number] | undefined, total: number, mpg: number): [number, number] {
  if (!total) return [0, 0];
  return ends ? [((ends[0] - FREE[0]) * mpg) / 48, total - ((ends[0] - FREE[0]) * mpg) / 48] : [total / 2, total / 2];
}

/** A finished game. `margin` = home minus away, blowout minutes left out. `mins` = everyone who played, by the team he played for that night. Teams are named by whatever key the caller uses. */
export interface RatedGame { night: string; home: string; away: string; margin: number; mins: { home: Map<number, number>; away: Map<number, number> } }
export interface Rated {
  games: number;
  /** as they have played, injuries and all: what a ranking shows */ asPlayed: number;
  /** as if today's roster had played every game, with every man who counts in: take off tonight's absences to get tonight's team */ healthy: number;
  /** players whose absence counts: the regulars on the team today, a man who came in a trade included, and men back from a long absence (`Known.back`). Points a night. */ regulars: Map<number, number>;
  /** regulars who played for this team and are gone: what they did is taken out of `healthy` */ left: Map<number, number>;
  /** minutes a game this season, for whatever team (last season's for `Known.back`), of everyone in the two lists above */ mpg: Map<number, number>;
  /** the night after which a game a man missed counts as missed: "" = from the team's first game, otherwise his first one */ after: Map<number, string>;
}
export interface Ratings { home: number; teams: Map<string, Rated>; /** men in a trade ESPN has reported and not made yet (src/reported.ts): already counted for the new team, and out until ESPN moves them */ moving?: Map<number, Move & { name: string }> }
/** Gauss-Jordan; the matrix is symmetric with a positive diagonal, so no pivoting is needed. */
export function solve(A: number[][], B: number[][]): number[][] {
  const M = A.map((r, i) => [...r, ...B[i]]), n = A.length, w = M[0].length;
  for (let i = 0; i < n; i++) {
    const d = M[i][i]; for (let j = i; j < w; j++) M[i][j] /= d;
    for (let r = 0; r < n; r++) { const f = M[r][i]; if (r !== i && f) for (let j = i; j < w; j++) M[r][j] -= f * M[i][j]; }
  }
  return M.map((r) => r.slice(n));
}
export const nightBefore = (d: string) => new Date(Date.parse(d + "T12:00:00Z") - 86400_000).toISOString().slice(0, 10);

/**
 * What the box scores can't say. `was` = a regular last season. `back` = men the season has hardly seen who still belong to a team at full strength, by team, with last season's minutes a game:
 * on the roster, a regular last season, under five games this season, and hurt or back within the last five games (Holmgren, Dec 2026).
 * `on` = the team each man is on today; anyone missing from it is on none. Without it (a look back at an earlier night) a man is on the team he last played for. `knownMen` reads all three.
 */
export interface Known { was?: Set<number>; back?: Map<string, Map<number, number>>; on?: Map<number, string> }

/**
 * Who counts, and from when, is judged with everything known today, not as it stood on the night of each game. Until Dec 29 2026 a man's missed games were added back only from the day he
 * first counted as a regular, so a star who missed the first 30 games dragged his team's number down the night he played his fifth (Fable's check, Dec 29 2026; Daston's card "Fix it now").
 * A man's missed games count from the team's first game when he was a regular last season or came from another team this season, otherwise from his first game.
 * TRADES (Daston, Dec 30 2026: "team strength projections include the current roster after a trade"): every past game is read as if today's roster had played it. A regular who has come is added to the games before he came, one who has left is taken out of
 * the games he played. Until then a new man counted for nothing until his fifth game, never for the games before that, and his old team kept what he had done for it. A man's games for all his teams make him a regular.
 * Tested on 4,572 games of five seasons before it was built: squared error -0.80 +/- 0.43, and -2.55 +/- 1.45 on the 1,350 games where it matters, lower in four of five. Adding the new men without taking out the ones who left is worse (+0.73 +/- 0.62): always do both.
 * The pull toward an average team is on how the team played, not on the men it missed: a man out all season adds his whole worth to `healthy` (against a league that misses nobody more than usual) and takes it all off again while he is out.
 * Tested on 5,356 games of five seasons against the old rule: squared error -0.68 +/- 0.42, lower in four of five (a typical miss of 13.81 against 13.84). Small, and the right way.
 */
export function rateTeams(played: RatedGame[], value: (pid: number, mpg: number) => number, known: Known = {}): Ratings {
  const games = [...played].sort((a, b) => a.night.localeCompare(b.night)), teams = [...new Set(games.flatMap((g) => [g.home, g.away]))].sort(), at = new Map(teams.map((t, i) => [t, i]));
  const n = teams.length, A = Array.from({ length: n + 1 }, (_, r) => Array.from({ length: n + 1 }, (_, c) => (r !== c ? 0 : r === n ? HOME_WEIGHT : SHRINK))), B = Array.from({ length: n + 1 }, (_, r) => (r === n ? [HOME * HOME_WEIGHT, HOME * HOME_WEIGHT] : [0, 0]));
  const count = teams.map(() => 0), lost = teams.map(() => 0), last = new Map<string, string>(), lastTeam = new Map<number, string>(), had = new Map<number, Set<string>>(), log = new Map<number, { g: number; m: number; first: string }>();
  for (const g of games) for (const s of ["home", "away"] as const) for (const [pid, m] of g.mins[s]) {
    const p = log.get(pid) ?? { g: 0, m: 0, first: g.night }; log.set(pid, { g: p.g + 1, m: p.m + m, first: p.first });
    lastTeam.set(pid, g[s]); (had.get(pid) ?? had.set(pid, new Set()).get(pid)!).add(g[s]);
  }
  const on = (pid: number) => (known.on ? known.on.get(pid) : lastTeam.get(pid)), who = new Map(teams.map((t) => [t, new Map<number, { w: number; mpg: number; after: string }>()])), left = new Map(teams.map((t) => [t, new Map<number, { w: number; mpg: number }>()]));
  for (const [pid, x] of log) {
    const mpg = x.m / x.g; if (x.g < MIN_GAMES || mpg < MIN_MPG) continue;
    const w = value(pid, mpg), t = on(pid), teamsHad = had.get(pid)!, stayed = teamsHad.size === 1 && teamsHad.has(t ?? "");
    if (t !== undefined) who.get(t)?.set(pid, { w, mpg, after: stayed && !known.was?.has(pid) ? x.first : "" });
    for (const old of teamsHad) if (old !== t) left.get(old)!.set(pid, { w, mpg });
  }
  for (const [t, men] of known.back ?? []) for (const [pid, mpg] of men) if ((log.get(pid)?.g ?? 0) < MIN_GAMES) who.get(t)?.set(pid, { w: value(pid, mpg), mpg, after: "" });
  for (const g of games) {
    const boxed = g.mins.home.size >= 5 && g.mins.away.size >= 5; // a score saved before its box score: nobody is called absent
    /** what today's roster would have added to this game */ const out = (s: "home" | "away") => { let sum = 0; if (boxed) for (const [pid, x] of who.get(g[s])!) if (g.night > x.after && !g.mins[s].has(pid)) sum += x.w; if (boxed) for (const [pid, x] of left.get(g[s])!) if (g.mins[s].has(pid)) sum -= x.w; return sum; };
    const h = at.get(g.home)!, a = at.get(g.away)!, eve = nightBefore(g.night), tired = (last.get(g.home) === eve ? TIRED : 0) - (last.get(g.away) === eve ? TIRED : 0), oh = out("home"), oa = out("away");
    const y = [g.margin + tired, g.margin + tired + oh - oa], x: [number, number][] = [[h, 1], [a, -1], [n, 1]];
    for (const [r, v] of x) { for (const [c, u] of x) A[r][c] += v * u; y.forEach((z, k) => { B[r][k] += v * z; }); }
    count[h]++; count[a]++; lost[h] += oh; lost[a] += oa; last.set(g.home, g.night); last.set(g.away, g.night);
  }
  // pulled toward an average team that misses what this one missed; the league's own average is taken out again, so the 30 healthy ratings still add up to zero
  const miss = lost.map((x, i) => x / count[i]), usual = miss.reduce((x, y) => x + y, 0) / (n || 1);
  teams.forEach((_, i) => { B[i][1] += SHRINK * (miss[i] - usual); });
  const X = solve(A, B);
  const pick = <V, R>(m: Map<number, V>, f: (v: V) => R) => new Map([...m].map(([pid, v]) => [pid, f(v)] as const));
  return { home: X[n][1], teams: new Map(teams.map((t, i) => { const men = who.get(t)!, old = left.get(t)!; return [t, { games: count[i], asPlayed: X[i][0], healthy: X[i][1], regulars: pick(men, (x) => x.w), left: pick(old, (x) => x.w), mpg: new Map([...pick(old, (x) => x.mpg), ...pick(men, (x) => x.mpg)]), after: pick(men, (x) => x.after) }]; })) };
}

/** ESPN's note says he has stopped playing. When a trade has taken the place of that in the short note, the longer one still says it (Porzingis, Dec 29 2026). He is still on the roster and listed as out (Porzingis, Nov 6 2026), but he isn't part of the team at full strength. */
const QUIT = /\b(?:step(?:s|ped|ping)? away from (?:basketball|the (?:game|sport|NBA))|(?:announced|announces|announcing) his retirement|(?:has|is) retir(?:ed|ing))\b/i;
export const stopped = (note: string, longer?: string | null) => QUIT.test(note) || (DEAL.test(note) && QUIT.test(longer ?? ""));
/** Last season's games and minutes that make a man a regular while this season has hardly seen him. */
const LAST_GAMES = 20, LAST_MIN = 12;
/** The last night each man played, for whatever team. */
export const lastNights = (games: RatedGame[]) => { const out = new Map<number, string>(); for (const g of games) for (const s of ["home", "away"] as const) for (const pid of g.mins[s].keys()) if (g.night > (out.get(pid) ?? "")) out.set(pid, g.night); return out; };
/** How many of a team's games a man has missed: the ones since he last played for anyone. A man who came in a trade yesterday hasn't missed his new team's whole season. */
export const missedSince = (games: { night: string }[], last: string | undefined) => (last ? games.filter((g) => g.night > last).length : games.length);
/** Today's rosters, a reported trade counted as made (`moving`, src/reported.ts: his card, Dec 29 2026), with the injury list and last season's minutes, and what `rateTeams` needs from them. One read, shared by the pregame margin and the right-now numbers, so both count the same men. */
export async function knownMen(qs: Q, games: RatedGame[], prev: string, now = new Date()): Promise<{ known: Known; roster: any[]; moving: Map<number, Move & { name: string }> }> {
  const roster = await qs(`SELECT p.player_id pid, p.name, p.team_espn_id team, i.status, i.short_comment c, i.long_comment lc, i.reported_at ra, json_extract(l.vals,'$.GamesPlayed') lg, json_extract(l.vals,'$.Minutes') lm FROM players p LEFT JOIN injury_latest i ON i.player_id = p.player_id
      LEFT JOIN stat_latest l ON l.entity_id = p.player_id AND l.entity_kind='player' AND l.source='pbpstats' AND l.dataset='totals' AND l.phase='regular' AND l.split='player' AND l.season = ? WHERE p.active = 1 AND p.team_espn_id IS NOT NULL`, [prev]);
  const going = await readReported(qs, roster.map((r) => ({ pid: r.pid, name: String(r.name ?? ""), team: String(r.team), c: r.c })), now), moving = new Map<number, Move & { name: string }>();
  for (const r of roster) { const m = going.get(r.pid); if (m) { moving.set(r.pid, { ...m, name: r.name }); r.team = m.to; r.from = m.from; } }
  const nights = new Map<string, RatedGame[]>(); for (const g of [...games].sort((a, b) => b.night.localeCompare(a.night))) for (const s of ["home", "away"] as const) (nights.get(g[s]) ?? nights.set(g[s], []).get(g[s])!).push(g);
  const was = new Set<number>(), back = new Map<string, Map<number, number>>(), on = new Map<number, string>(), last = lastNights(games);
  for (const r of roster) {
    const quit = stopped(String(r.c ?? ""), r.lc); if (!quit) on.set(r.pid, String(r.team));
    if (!(r.lg >= LAST_GAMES && r.lm / r.lg >= LAST_MIN)) continue; was.add(r.pid);
    const t = String(r.team), since = last.get(r.pid);
    if (!quit && (r.status || r.from || (since && missedSince(nights.get(t) ?? [], since) < MIN_GAMES))) (back.get(t) ?? back.set(t, new Map()).get(t)!).set(r.pid, r.lm / r.lg);
  }
  return { known: { was, back, ...(on.size ? { on } : {}) }, roster, moving };
}
const seasonBefore = (s: string) => { const y = Number(s.slice(0, 4)) - 1; return `${y}-${String((y + 1) % 100).padStart(2, "0")}`; };

/** Which side a man in a box score played for. `teams` = his team now, then every team he has had this season. `seen` = the side the saved game has him on, which decides when both teams are his. */
export function sideOn(teams: string[], home: string, away: string, seen?: "home" | "away"): "home" | "away" | null {
  const h = teams.includes(home), a = teams.includes(away);
  if (h && a && seen) return seen;
  const t = teams.find((x) => x === home || x === away);
  return t ? (t === home ? "home" : "away") : null;
}
/** This season's ratings, by ESPN team id, or as they stood after the night `through`. */
export async function teamRatings(qs: Q, qk: Q, season: string, through = "9999", now = new Date()): Promise<Ratings> {
  const { games, epm, dpm } = await seasonGames(qs, qk, season, through);
  // a look back at an earlier night has no injury list from that night: only the box scores speak
  const men = through === "9999" ? await knownMen(qs, games, seasonBefore(season), now) : null;
  return { ...rateTeams(games, (pid, mpg) => worth(epm.get(pid), dpm.get(pid), mpg), men?.known), moving: men?.moving };
}
/** This season's finished games and today's player ratings. Scores come from the saved game reports (every finished game has one; the play lists don't), minutes from the box scores. */
export async function seasonGames(qs: Q, qk: Q, season: string, through = "9999"): Promise<{ games: RatedGame[]; epm: Map<number, number>; dpm: Map<number, number>; /** offense and defense, the average of the two sources like `worth` */ ends: Map<number, [number, number]> }> {
  const [finals, box, teams, vals, moved] = await Promise.all([
    qk("SELECT event_id id, night, home, away, home_score hs, away_score aws, json_extract(facts,'$.decided.full') early FROM game_reports WHERE status='ok' AND season=? AND phase='regular'", [season])
      .catch((e) => { if (/no such table/.test(String(e))) return []; throw e; }), // a fresh test copy: no games, so no ratings
    qs(`SELECT s.split id, r.entity_id pid, p.espn_id eid, p.team_espn_id team, json_extract(r.vals,'$.MIN') m FROM snapshots s JOIN stat_rows r ON r.snapshot_id = s.snapshot_id JOIN players p ON p.player_id = r.entity_id
      WHERE s.source='espn' AND s.dataset='boxscore' AND s.status='ok' AND s.season=? AND s.phase='regular-season' AND r.entity_kind='player'`, [season]),
    qs("SELECT espn_id id, abbr FROM teams"),
    qs("SELECT entity_id pid, source, vals FROM stat_latest WHERE entity_kind='player' AND season=? AND ((source='dunksandthrees' AND dataset='epm') OR (source='darko' AND dataset='dpm'))", [season]),
    qs("SELECT pt.player_id pid, t.espn_id team FROM player_teams pt JOIN teams t ON t.team_id = pt.team_id WHERE pt.season=?", [season]),
  ]);
  const idOf = new Map(teams.map((t) => [t.abbr as string, String(t.id)])), epm = new Map<number, number>(), dpm = new Map<number, number>(), had = new Map<number, string[]>(), byGame = new Map<string, any[]>();
  const halves = new Map<number, [number, number][]>();
  for (const r of vals) {
    const v = JSON.parse(r.vals), dk = r.source === "darko", e: [number, number] = dk ? [v.o_dpm, v.d_dpm] : [v.off, v.def];
    if (dk) dpm.set(r.pid, v.dpm); else epm.set(r.pid, v.tot);
    if (e.every(Number.isFinite)) halves.set(r.pid, [...(halves.get(r.pid) ?? []), e]);
  }
  const mean = (L: [number, number][], k: 0 | 1) => L.reduce((s, e) => s + e[k], 0) / L.length;
  const ends = new Map([...halves].filter(([pid, L]) => L.length === Number(epm.has(pid)) + Number(dpm.has(pid))).map(([pid, L]): [number, [number, number]] => [pid, [mean(L, 0), mean(L, 1)]]));
  for (const r of moved) had.set(r.pid, [...(had.get(r.pid) ?? []), String(r.team)]);
  for (const r of box) (byGame.get(r.id) ?? byGame.set(r.id, []).get(r.id)!).push(r);
  const played = finals.filter((f) => f.night <= through), mine = (r: any) => [String(r.team), ...(had.get(r.pid) ?? [])];
  // a game between a traded player's two teams: his teams alone can't say which he played for that night, the saved box score can
  const both = played.filter((f) => { const home = idOf.get(f.home), away = idOf.get(f.away); return (byGame.get(f.id) ?? []).some((r) => mine(r).includes(home!) && mine(r).includes(away!)); }).map((f) => f.id);
  const sides = new Map<string, Map<string, "home" | "away">>();
  if (both.length) for (const g of await qk("SELECT event_id id, json_extract(facts,'$.players') pl FROM game_reports WHERE event_id IN (SELECT value FROM json_each(?))", [JSON.stringify(both)]))
    sides.set(String(g.id), new Map((JSON.parse(g.pl ?? "[]") as { id: string; side: "home" | "away" }[]).map((p) => [String(p.id), p.side])));
  const games = played.flatMap((f): RatedGame[] => {
    const home = idOf.get(f.home), away = idOf.get(f.away); if (!home || !away || f.hs == null || f.aws == null) return [];
    const mins = { home: new Map<number, number>(), away: new Map<number, number>() };
    for (const r of byGame.get(f.id) ?? []) { // a traded player counts for the team he was on that night
      const side = sideOn(mine(r), home, away, sides.get(String(f.id))?.get(String(r.eid)));
      if (side && r.m > 0) mins[side].set(r.pid, r.m);
    }
    return [{ night: f.night, home, away, margin: f.early ?? f.hs - f.aws, mins }];
  });
  return { games, epm, dpm, ends };
}
