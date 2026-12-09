import { sha } from "./norm";
import { ESPN } from "./espn";

export interface Inj { espn_id: string; name: string; team_espn_id: string; status: string; reported_at: string | null; short: string | null; long: string | null }

export function parseInjuries(j: any): Inj[] {
  const teams = j?.injuries;
  if (!Array.isArray(teams)) throw new Error("espn injuries: unexpected shape");
  const out: Inj[] = [];
  for (const t of teams) for (const i of t.injuries ?? []) {
    const a = i.athlete ?? {};
    let id = a.id ? String(a.id) : null;
    if (!id) for (const l of a.links ?? []) { const m = /\/id\/(\d+)\//.exec(l.href ?? ""); if (m) { id = m[1]; break; } }
    if (!id || !i.status) continue;
    out.push({ espn_id: id, name: String(a.displayName ?? ""), team_espn_id: String(t.id), status: String(i.status),
      reported_at: i.date ?? null, short: i.shortComment ?? null, long: i.longComment ? String(i.longComment).slice(0, 600) : null });
  }
  return out;
}

/** Apply today's injury feed: history written only when a player's row hash changes; players gone from the feed are cleared. */
export async function applyInjuries(db: D1Database, rows: Inj[], now: string, snapshotId: number) {
  const players = (await db.prepare("SELECT player_id, espn_id FROM players WHERE espn_id IS NOT NULL").all<{ player_id: number; espn_id: string }>()).results;
  const byEspn = new Map(players.map(p => [p.espn_id, p.player_id]));
  const latest = new Map((await db.prepare("SELECT player_id, row_hash FROM injury_latest").all<{ player_id: number; row_hash: string }>()).results.map(r => [r.player_id, r.row_hash]));
  const stmts: D1PreparedStatement[] = []; const seen = new Set<number>(); let unresolved = 0, changed = 0, cleared = 0;
  for (const r of rows) {
    const pid = byEspn.get(r.espn_id);
    if (!pid) {
      unresolved++;
      stmts.push(db.prepare("INSERT INTO id_unresolved(source,source_key,name,team_hint,first_seen,last_tried,tries,reason) VALUES('espn_injuries',?,?,?,?,?,1,'not_in_registry') ON CONFLICT(source,source_key) DO UPDATE SET last_tried=excluded.last_tried,tries=tries+1")
        .bind(r.espn_id, r.name, r.team_espn_id, now, now));
      continue;
    }
    seen.add(pid);
    const h = await sha([r.status, r.reported_at, r.short].join("|"));
    if (latest.get(pid) === h) { stmts.push(db.prepare("UPDATE injury_latest SET last_seen=? WHERE player_id=?").bind(now, pid)); continue; }
    changed++;
    stmts.push(db.prepare("INSERT INTO injury_history(player_id,kind,status,reported_at,short_comment,row_hash,seen_at,snapshot_id) VALUES(?,'set',?,?,?,?,?,?)").bind(pid, r.status, r.reported_at, r.short, h, now, snapshotId));
    stmts.push(db.prepare("INSERT INTO injury_latest(player_id,status,reported_at,short_comment,long_comment,row_hash,first_seen,last_seen) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(player_id) DO UPDATE SET status=excluded.status,reported_at=excluded.reported_at,short_comment=excluded.short_comment,long_comment=excluded.long_comment,row_hash=excluded.row_hash,last_seen=excluded.last_seen")
      .bind(pid, r.status, r.reported_at, r.short, r.long, h, now, now));
  }
  for (const pid of latest.keys()) if (!seen.has(pid)) {
    cleared++;
    stmts.push(db.prepare("INSERT INTO injury_history(player_id,kind,seen_at,snapshot_id) VALUES(?,'cleared',?,?)").bind(pid, now, snapshotId));
    stmts.push(db.prepare("DELETE FROM injury_latest WHERE player_id=?").bind(pid));
  }
  for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
  return { changed, cleared, unresolved };
}

export async function runInjuries(env: { DB: D1Database }, getJson: (u: string) => Promise<any>, now = new Date().toISOString()) {
  const db = env.DB; const url = ESPN + "/injuries";
  try {
    const j = await getJson(url);
    const rows = parseInjuries(j);
    if (!Array.isArray(j.injuries) || j.injuries.length < 25) throw new Error("contract: injuries feed has " + (j.injuries?.length ?? 0) + " teams");
    const snap = await db.prepare("INSERT INTO snapshots(source,dataset,source_as_of,fetched_at,url,row_count,status) VALUES('espn','injuries',?,?,?,?,'ok')").bind(String(j.timestamp ?? now), now, url, rows.length).run() as any;
    const id = snap.meta?.last_row_id ?? (await db.prepare("SELECT MAX(snapshot_id) m FROM snapshots").first<{ m: number }>())!.m;
    const r = await applyInjuries(db, rows, now, id);
    return { ok: true, rows: rows.length, ...r };
  } catch (e: any) {
    await db.prepare("INSERT INTO snapshots(source,dataset,fetched_at,url,row_count,status,note) VALUES('espn','injuries',?,?,0,'rejected',?)").bind(now, url, String(e.message).slice(0, 300)).run();
    return { ok: false, error: String(e.message) };
  }
}
