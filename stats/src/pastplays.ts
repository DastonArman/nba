/** Play-by-play of past regular seasons, for the shot model. Saved in game_plays like this season's.
 *  Each season first loads a few sample days; the rest of it waits until those show the same detail as this season's plays. */
import { ESPN } from "./espn";
import { parsePlays, savePlays, unpack, type Play } from "./plays";

type J = (u: string) => Promise<any>;
/** First and last regular-season day of each season (ET). A day with no games costs one request. */
export const PAST: Record<string, [string, string]> = {
  "2025-26": ["2025-10-21", "2026-04-12"], "2024-25": ["2024-10-22", "2025-04-13"], "2023-24": ["2023-10-24", "2024-04-14"] };
/** Days after the season starts that are loaded first: early, middle and late. */
const SAMPLE = [14, 80, 140];
const DAY_TRIES = 3;
/** Failed requests in a row that end a run: ESPN is refusing or down, and asking on would use up every day's tries. */
const STOP_AFTER = 4;
/** Smallest share of shots that must have each detail before the rest of a season is loaded. */
export const BAR = { spots: 0.98, typed: 0.95, timed: 0.98, games: 0.85 };

const FT = /free throw/i;
export const isFieldGoal = (p: Play) => p.shot && !FT.test(p.type);

export async function seedDays(db: D1Database) {
  const rows: [string, string, number][] = [];
  for (const [season, [from, to]] of Object.entries(PAST)) {
    const a = Date.parse(from), n = Math.round((Date.parse(to) - a) / 864e5);
    for (let i = 0; i <= n; i++) rows.push([new Date(a + i * 864e5).toISOString().slice(0, 10).replace(/-/g, ""), season, SAMPLE.includes(i) ? 1 : 0]);
  }
  for (let i = 0; i < rows.length; i += 90) await db.batch(rows.slice(i, i + 90).map((r) => db.prepare("INSERT OR IGNORE INTO past_days(day,season,sample) VALUES(?,?,?)").bind(...r)));
}

/** Shot types in this season's latest games: the words the model learns from. */
async function typesNow(db: D1Database): Promise<Set<string>> {
  const rows = (await db.prepare("SELECT data FROM game_plays WHERE status='ok' AND phase='regular-season' AND season NOT IN (SELECT DISTINCT season FROM past_days) ORDER BY tip_utc DESC LIMIT 25").all<{ data: number[] }>()).results;
  const out = new Set<string>();
  for (const r of rows) for (const p of (await unpack(r.data)).plays) if (isFieldGoal(p)) out.add(p.type);
  return out;
}

export interface SeasonCheck { season: string; days: number; done: number; sample_left: number; games: number; saved: number; shots: number; spots: number; typed: number; timed: number }
/** Counts finished days only: a day still being retried says nothing about how good a season's data is. */
export async function pastStatus(db: D1Database): Promise<(SeasonCheck & { pass: boolean | null })[]> {
  const rows = (await db.prepare(`SELECT season, COUNT(*) days, SUM(done) done, SUM(sample=1 AND done=0) sample_left, SUM(done*COALESCE(games,0)) games, SUM(done*COALESCE(saved,0)) saved,
    SUM(done*COALESCE(shots,0)) shots, SUM(done*COALESCE(spots,0)) spots, SUM(done*COALESCE(typed,0)) typed, SUM(done*COALESCE(timed,0)) timed FROM past_days GROUP BY season ORDER BY season DESC`).all<SeasonCheck>()).results;
  return rows.map((r) => ({ ...r, pass: r.sample_left ? null : passes(r) }));
}
export const passes = (r: Pick<SeasonCheck, "games" | "saved" | "shots" | "spots" | "typed" | "timed">) =>
  r.shots > 0 && r.saved >= BAR.games * r.games && r.spots >= BAR.spots * r.shots && r.typed >= BAR.typed * r.shots && r.timed >= BAR.timed * r.shots;

/** Loads whole days until `max` games have been asked for. Idempotent: a saved game is never asked for again, a failed one is asked at most DAY_TRIES times. */
export async function fillPast(env: { DB: D1Database }, getJson: J, o: { max?: number; gapMs?: number } = {}, now = new Date().toISOString()) {
  const db = env.DB, max = o.max ?? 60, wait = () => new Promise((r) => setTimeout(r, o.gapMs ?? 400));
  if (!(await db.prepare("SELECT 1 x FROM past_days LIMIT 1").first())) await seedDays(db);
  // samples of every season first, then the seasons whose samples passed, newest first
  const open = (await pastStatus(db)).filter((s) => s.done < s.days);
  if (!open.length) return { asked: 0, finished: true };
  const go = open.filter((s) => s.pass).map((s) => s.season), held = open.filter((s) => s.pass === false).map((s) => s.season);
  const days = (await db.prepare(`SELECT day,season,tries FROM past_days WHERE done=0 AND (sample=1 OR season IN (SELECT value FROM json_each(?))) ORDER BY sample DESC, tries, season DESC, day LIMIT 40`).bind(JSON.stringify(go)).all<{ day: string; season: string; tries: number }>()).results;
  if (!days.length) return { asked: 0, held };
  const known = await typesNow(db), nba = new Set((await db.prepare("SELECT espn_id FROM teams").all<{ espn_id: string }>()).results.map((t) => String(t.espn_id)));
  if (known.size < 20) throw new Error(`past plays: only ${known.size} shot types to compare with`);
  let asked = 0, down = 0; const failed: string[] = [];
  for (const d of days) {
    if (asked >= max || down >= STOP_AFTER) break;
    const c = { games: 0, saved: 0, shots: 0, spots: 0, typed: 0, timed: 0 }, bad: string[] = [];
    try {
      const sb = await getJson(`${ESPN}/scoreboard?dates=${d.day}`).catch((e) => { down++; throw e; }); await wait();
      if (!Array.isArray(sb.events)) throw new Error("scoreboard without events");
      for (const ev of sb.events) {
        const sides = ev.competitions?.[0]?.competitors ?? [];
        if ((ev.season?.type ?? 2) !== 2 || !ev.status?.type?.completed || /POSTPONED|CANCELED/.test(ev.status.type.name ?? "") || sides.length !== 2 || !sides.every((s: any) => nba.has(String(s.id ?? s.team?.id)))) continue; // skips the All-Star game
        c.games++;
        const id = String(ev.id);
        try {
          const old = await db.prepare("SELECT data FROM game_plays WHERE event_id=? AND status='ok'").bind(id).first<{ data: number[] }>();
          let plays: Play[];
          if (old) plays = (await unpack(old.data)).plays;
          else {
            asked++;
            const raw = await getJson(`${ESPN}/summary?event=${id}`).catch((e) => { down++; throw e; }); down = 0; await wait();
            const { game, missing_pts } = parsePlays(raw, id);
            game.season = d.season; game.phase = "regular-season";
            await savePlays(db, game, missing_pts, now); plays = game.plays;
          }
          c.saved++;
          for (const p of plays) if (isFieldGoal(p)) { c.shots++; if (p.x !== null && p.y !== null) c.spots++; if (known.has(p.type)) c.typed++; if (p.who[0] && p.clock && p.period) c.timed++; }
        } catch (e: any) {
          if (down >= STOP_AFTER) throw e; // not this game's fault: leave the day for the next run
          bad.push(id + ": " + String(e.message).slice(0, 80));
          await db.prepare(`INSERT INTO game_plays(event_id,season,phase,status,tries,note,fetched_at) VALUES(?,?,'regular-season','rejected',1,?,?)
            ON CONFLICT(event_id) DO UPDATE SET tries=game_plays.tries+1,note=excluded.note,fetched_at=excluded.fetched_at`).bind(id, d.season, String(e.message).slice(0, 300), now).run();
        }
      }
      await db.prepare("UPDATE past_days SET tries=tries+1,done=?,games=?,saved=?,shots=?,spots=?,typed=?,timed=?,note=?,checked_at=? WHERE day=?")
        .bind(!bad.length || d.tries + 1 >= DAY_TRIES ? 1 : 0, c.games, c.saved, c.shots, c.spots, c.typed, c.timed, bad.length ? bad.join("; ").slice(0, 300) : null, now, d.day).run();
    } catch (e: any) { // the day itself could not be read: stays open for the next run
      bad.push(d.day + ": " + e.message);
      await db.prepare("UPDATE past_days SET tries=tries+1,note=?,checked_at=? WHERE day=?").bind(String(e.message).slice(0, 300), now, d.day).run();
    }
    failed.push(...bad);
  }
  return { asked, failed, held };
}
