import { sha } from "./norm";

export interface StoreKey { source: string; dataset: string; season: string; phase: string; split: string; asOf: string; url: string }
export interface StoreRow { pid: number; kind?: "player" | "team"; sample: number | null; vals: Record<string, number | null> }

/** Insert an ok snapshot, then write stat_rows + stat_latest only for rows whose hash changed. */
export async function storeRows(db: D1Database, k: StoreKey, rows: StoreRow[], now: string, snapRows: number, kind: "player" | "team" = "player") {
  const latest = new Map((await db.prepare("SELECT entity_id,row_hash FROM stat_latest WHERE source=? AND dataset=? AND season=? AND phase=? AND split=? AND entity_kind=?")
    .bind(k.source, k.dataset, k.season, k.phase, k.split, kind).all<{ entity_id: number; row_hash: string }>()).results.map(r => [r.entity_id, r.row_hash]));
  const snap = await db.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,source_as_of,fetched_at,url,row_count,status) VALUES(?,?,?,?,?,?,?,?,?,'ok')")
    .bind(k.source, k.dataset, k.season, k.phase, k.split, k.asOf, now, k.url, snapRows).run() as any;
  const sid = snap.meta.last_row_id as number; const stmts: D1PreparedStatement[] = []; let changed = 0;
  for (const r of rows) {
    const v = JSON.stringify(r.vals); const h = await sha(v);
    if (latest.get(r.pid) === h) continue;
    changed++;
    stmts.push(db.prepare("INSERT INTO stat_rows(snapshot_id,entity_kind,entity_id,sample,vals,row_hash) VALUES(?,?,?,?,?,?)").bind(sid, kind, r.pid, r.sample, v, h));
    stmts.push(db.prepare("INSERT INTO stat_latest(source,dataset,season,phase,split,entity_kind,entity_id,vals,row_hash,snapshot_id) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(source,dataset,season,phase,split,entity_kind,entity_id) DO UPDATE SET vals=excluded.vals,row_hash=excluded.row_hash,snapshot_id=excluded.snapshot_id")
      .bind(k.source, k.dataset, k.season, k.phase, k.split, kind, r.pid, v, h, sid));
  }
  for (let i = 0; i < stmts.length; i += 50) await db.batch(stmts.slice(i, i + 50));
  return { snapshotId: sid, changed };
}
export async function rejectSnapshot(db: D1Database, k: Omit<StoreKey, "asOf">, now: string, msg: string) {
  await db.prepare("INSERT INTO snapshots(source,dataset,season,phase,split,fetched_at,url,row_count,status,note) VALUES(?,?,?,?,?,?,?,0,'rejected',?)")
    .bind(k.source, k.dataset, k.season, k.phase, k.split, now, k.url, msg.slice(0, 300)).run();
}
