import { ESPN } from "./espn";
import { sha } from "./norm";

export interface BoxRow { espn_id: string; team_espn_id: string; vals: Record<string, number | null>; dnp: boolean }
function num(s: string): number | null { const n = parseFloat(s); return Number.isFinite(n) ? n : null; }

export function parseBox(j: any): BoxRow[] {
  const teams = j?.boxscore?.players;
  if (!Array.isArray(teams)) throw new Error("espn summary: no boxscore.players");
  const out: BoxRow[] = [];
  for (const t of teams) {
    const st = t.statistics?.[0]; if (!st) continue;
    const labels: string[] = st.labels ?? [];
    for (const a of st.athletes ?? []) {
      const id = a.athlete?.id; if (!id) continue;
      const vals: Record<string, number | null> = {};
      (a.stats ?? []).forEach((s: string, i: number) => {
        const l = labels[i]; if (!l) return;
        const m = /^(\d+)-(\d+)$/.exec(s);
        if (m) { vals[l + "M"] = +m[1]; vals[l + "A"] = +m[2]; } else vals[l] = num(s);
      });
      out.push({ espn_id: String(id), team_espn_id: String(t.team?.id), vals, dnp: !!a.didNotPlay || (a.stats ?? []).length === 0 });
    }
  }
  return out;
}

/** Final games for an ET date (YYYYMMDD). One snapshot per game (split = event id), skipped if already stored. */
export async function runBoxscores(env: { DB: D1Database }, getJson: (u: string) => Promise<any>, date: string, now = new Date().toISOString()) {
  const db = env.DB; const done: string[] = []; const skipped: string[] = []; const failed: string[] = [];
  const sb = await getJson(ESPN + "/scoreboard?dates=" + date);
  const evs: any[] = sb.events ?? [];
  for (const ev of evs) {
    if (ev.status?.type?.name !== "STATUS_FINAL") continue;
    const eid = String(ev.id);
    const have = await db.prepare("SELECT 1 x FROM snapshots WHERE source='espn' AND dataset='boxscore' AND split=? AND status='ok'").bind(eid).first();
    if (have) { skipped.push(eid); continue; }
    const url = ESPN + "/summary?event=" + eid;
    try {
      const rows = parseBox(await getJson(url));
      const played = rows.filter(r => !r.dnp);
      if (played.length < 10) throw new Error("contract: only " + played.length + " players with stats");
      const pts = played.reduce((a, r) => a + (r.vals.PTS ?? 0), 0);
      const comp = ev.competitions?.[0]?.competitors ?? [];
      const final = comp.reduce((a: number, c: any) => a + (parseInt(c.score) || 0), 0);
      if (final && pts !== final) throw new Error("contract: player points " + pts + " != final score sum " + final);
      const ids = played.map(r => r.espn_id);
      const pmap = new Map<string, number>();
      for (let i = 0; i < ids.length; i += 50) {
        const ch = ids.slice(i, i + 50);
        for (const p of (await db.prepare("SELECT player_id, espn_id FROM players WHERE espn_id IN (" + ch.map(() => "?").join(",") + ")").bind(...ch).all<{ player_id: number; espn_id: string }>()).results) pmap.set(p.espn_id, p.player_id);
      }
      const snap = await db.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES('espn','boxscore',?,?,?,?,?,?,?,'ok')")
        .bind(String(sb.leagues?.[0]?.season?.displayName ?? ""), String(ev.season?.slug ?? "regular-season"), eid, String(ev.date).slice(0, 10), now, url, played.length).run() as any;
      const sid = snap.meta.last_row_id as number;
      const stmts: D1PreparedStatement[] = [];
      for (const r of played) {
        const pid = pmap.get(r.espn_id);
        if (!pid) { stmts.push(db.prepare("INSERT INTO id_unresolved(source,source_key,name,team_hint,first_seen,last_tried,tries,reason) VALUES('espn_box',?,NULL,?,?,?,1,'not_in_registry') ON CONFLICT(source,source_key) DO UPDATE SET last_tried=excluded.last_tried,tries=tries+1").bind(r.espn_id, r.team_espn_id, now, now)); continue; }
        const v = JSON.stringify(r.vals);
        stmts.push(db.prepare("INSERT INTO stat_rows(snapshot_id,entity_kind,entity_id,sample,vals,row_hash) VALUES(?,'player',?,?,?,?)").bind(sid, pid, r.vals.MIN ?? null, v, await sha(v)));
      }
      for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
      done.push(eid);
    } catch (e: any) {
      await db.prepare("INSERT INTO snapshots(source,dataset,split,fetched_at,url,row_count,status,note) VALUES('espn','boxscore',?,?,?,0,'rejected',?)").bind(eid, now, url, String(e.message).slice(0, 300)).run();
      failed.push(eid + ": " + e.message);
    }
  }
  // Ledger: a day is closed only when every game on it is final (or off) and none failed, so a gap fill never re-asks closed days and always re-asks open ones.
  const over = (ev: any) => ev.status?.type?.completed === true || ev.status?.type?.name === "STATUS_FINAL" || /POSTPONED|CANCELED/.test(ev.status?.type?.name ?? "");
  const finals = evs.filter(over).length;
  if (!failed.length && finals === evs.length) {
    await db.prepare("INSERT INTO box_days(day,games,final,checked_at) VALUES(?,?,?,?) ON CONFLICT(day) DO UPDATE SET games=excluded.games,final=excluded.final,checked_at=excluded.checked_at")
      .bind(date, evs.length, finals, now).run();
  }
  return { date, done, skipped, failed };
}

/** YYYYMMDD of the day after d. */
export const nextDay = (d: string) => { const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8) + 1)); return t.toISOString().slice(0, 10).replace(/-/g, ""); };

/** Season gap fill: walk from `from` to `to` (YYYYMMDD, ET) and store every day not yet closed in box_days, at most `maxDays` per call. Idempotent; games already stored are skipped. */
export async function fillBoxDays(env: { DB: D1Database }, getJson: (u: string) => Promise<any>, from: string, to: string, maxDays = 6, now = new Date().toISOString()) {
  const closed = new Set((await env.DB.prepare("SELECT day FROM box_days WHERE day>=? AND day<=?").bind(from, to).all<{ day: string }>()).results.map(r => r.day));
  const days: string[] = []; const failed: string[] = [];
  for (let d = from; d <= to && days.length < maxDays; d = nextDay(d)) if (!closed.has(d)) days.push(d);
  let games = 0;
  for (const d of days) {
    try { const r = await runBoxscores(env, getJson, d, now); games += r.done.length; failed.push(...r.failed); }
    catch (e: any) { failed.push(d + ": " + e.message); }
  }
  const left = (await env.DB.prepare("SELECT COUNT(*) n FROM box_days WHERE day>=? AND day<=?").bind(from, to).first<{ n: number }>())?.n ?? 0;
  return { days: days.length, games, failed, open_days_remaining: Math.max(0, daysBetween(from, to) + 1 - left) };
}
export function daysBetween(a: string, b: string) { return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6, 8)) - Date.UTC(+a.slice(0, 4), +a.slice(4, 6) - 1, +a.slice(6, 8))) / 86400000); }
